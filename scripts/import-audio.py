"""Импорт озвучки слов SpellingBee, сгенерированной в ElevenLabs.

Как это работает:
  1. Слова озвучиваются пачками (~100 слов) через коннектор ElevenLabs:
     «word. <break time="1s"/> word. …».
  2. Ссылки на готовые mp3 пачек записываются в scripts/audio-import/batches.json.
  3. Workflow «Import audio» запускает этот скрипт. Для каждой пачки он:
     - распознаёт запись моделью Whisper и получает время каждого слова;
     - сопоставляет услышанное со списком слов пачки (по буквам);
     - режет запись в самых тихих местах между соседними словами;
     - сохраняет mp3 каждого слова и обновляет manifest.json.
  Пачка с "method": "pauses" (короткие слова, которые Whisper пропускает)
  режется по самым длинным паузам, а каждый кусок проверяется Whisper.
  Слово, которое не удалось уверенно найти в записи, пропускается
  (его озвучит голос браузера) и попадает в отчёт report.json.

Почему не просто «по паузам»: ElevenLabs не всегда выдерживает паузу между
словами, а внутри слова бывают тихие места (abroad = «a» + «broad»).
Нарезка по паузам из-за этого сдвигалась и резала слова пополам.

Нужны ffmpeg и faster-whisper. Запуск: python scripts/import-audio.py
"""

import difflib
import json
import re
import subprocess
import sys
import tempfile
import unicodedata
import urllib.request
from pathlib import Path

import numpy as np
from faster_whisper import WhisperModel

ROOT = Path(__file__).resolve().parent.parent
BATCHES = ROOT / "scripts/audio-import/batches.json"
REPORT = ROOT / "scripts/audio-import/report.json"
OUT = ROOT / "public/audio/spelling-bee"
MANIFEST = OUT / "manifest.json"

RATE = 44100
FRAME = 0.01  # шаг анализа громкости, секунды
MIN_COVERAGE = 0.7  # какая доля букв слова должна совпасть с услышанным


def letters(text):
    text = unicodedata.normalize("NFD", text)
    return re.sub(r"[^a-z]", "", text.lower())


def file_name(word):
    """Как wordToFileName в src/shared/audio.js: "café" → "cafe.mp3"."""
    slug = unicodedata.normalize("NFD", word)
    slug = "".join(c for c in slug if not unicodedata.combining(c)).lower()
    slug = re.sub(r"[^a-z0-9]+", "-", slug).strip("-")
    return f"{slug}.mp3"


def decode(path, rate):
    raw = subprocess.run(
        ["ffmpeg", "-loglevel", "error", "-i", str(path), "-f", "f32le", "-ac", "1", "-ar", str(rate), "-"],
        check=True,
        capture_output=True,
    ).stdout
    return np.frombuffer(raw, dtype=np.float32)


def encode(samples, path):
    subprocess.run(
        ["ffmpeg", "-loglevel", "error", "-y", "-f", "f32le", "-ar", str(RATE), "-ac", "1", "-i", "-",
         "-b:a", "64k", str(path)],
        input=samples.astype(np.float32).tobytes(),
        check=True,
    )


def loudness(samples):
    """Громкость (дБ относительно пика) по кадрам FRAME секунд."""
    step = int(RATE * FRAME)
    frames = samples[: len(samples) // step * step].reshape(-1, step)
    rms = np.sqrt((frames**2).mean(axis=1)) + 1e-9
    return 20 * np.log10(rms / rms.max())


def recognise(model, audio16k, words):
    segments, _ = model.transcribe(
        audio16k,
        language="en",
        beam_size=5,
        word_timestamps=True,
        condition_on_previous_text=False,
        # Без подсказки со списком слов: с ней Whisper иногда пропускает
        # первые 30 секунд записи. VAD убирает длинные паузы и не даёт
        # модели «досочинять» текст в тишине.
        vad_filter=True,
        vad_parameters={"min_silence_duration_ms": 300},
    )
    tokens = []
    for segment in segments:
        for w in segment.words or []:
            if letters(w.word):
                tokens.append((letters(w.word), w.start, w.end))
    return tokens


def align(words, tokens):
    """Для каждого слова списка — (начало, конец) в записи или None.

    Сравниваем две строки из одних букв: ожидаемую (слова списка подряд) и
    услышанную (слова Whisper подряд). Совпавшие куски показывают, какие
    услышанные слова относятся к какому слову списка.
    """
    expected, owner = "", []
    for i, word in enumerate(words):
        expected += letters(word)
        owner += [i] * len(letters(word))
    heard, token_of = "", []
    for t, (text, _, _) in enumerate(tokens):
        heard += text
        token_of += [t] * len(text)

    hits = [[] for _ in words]  # номера совпавших услышанных букв для каждого слова
    matcher = difflib.SequenceMatcher(None, expected, heard, autojunk=False)
    for a, b, size in matcher.get_matching_blocks():
        for k in range(size):
            hits[owner[a + k]].append(b + k)

    spans = []
    for i, word in enumerate(words):
        need = len(letters(word))
        per_token = {}
        for pos in hits[i]:
            per_token[token_of[pos]] = per_token.get(token_of[pos], 0) + 1
        # Услышанные слова, которые в основном состоят из букв этого слова.
        chosen = [t for t, n in per_token.items() if n >= len(tokens[t][0]) / 2]
        if not chosen and per_token:
            chosen = [max(per_token, key=per_token.get)]
        got = sum(per_token[t] for t in chosen)
        size = sum(len(tokens[t][0]) for t in chosen)
        # Мало букв слова услышано или услышано много лишнего — пропускаем.
        if need == 0 or not chosen or got / need < MIN_COVERAGE or got / size < 0.6:
            spans.append(None)
            continue
        spans.append((tokens[min(chosen)][1], tokens[max(chosen)][2]))
    return spans


def cut_points(spans, level, total):
    """Границы слов.

    Между серединами двух соседних найденных слов ищем самое тихое место,
    сглаживая громкость окном ~0,15 с: настоящая пауза между словами длиннее
    короткой тишины внутри слова (например, перед «p» в «backpack»).
    Если сосед не найден, ищем не дальше разумной длины слова.
    """
    smooth = np.convolve(level, np.ones(15) / 15, mode="same")

    def quietest(a, b):
        lo, hi = max(0, int(a / FRAME)), min(len(smooth) - 1, int(b / FRAME))
        if hi <= lo:
            return (a + b) / 2
        return (lo + int(np.argmin(smooth[lo : hi + 1]))) * FRAME

    centre = {i: (s[0] + s[1]) / 2 for i, s in enumerate(spans) if s}
    bounds = {}
    for i, c in centre.items():
        reach = 0.6
        left_edge = centre[i - 1] if i - 1 in centre else max(0.0, spans[i][0] - reach)
        right_edge = centre[i + 1] if i + 1 in centre else min(total, spans[i][1] + reach)
        bounds[i] = (quietest(left_edge, spans[i][0]), quietest(spans[i][1], right_edge))
    return bounds


def refine(a, b, span, level):
    """Уточняем границы куска по громкости всей пачки.

    1. Если граница режет звук (слово начинается раньше, чем думал Whisper),
       сдвигаем её наружу до ближайшей тишины, но не дальше 0,35 с.
    2. Если внутри куска есть пауза длиннее 0,2 с, в нём два слова
       (обычно хвост соседнего). Оставляем ту часть, что совпадает со временем
       нашего слова по Whisper.
    """
    smooth = np.convolve(level, np.ones(5) / 5, mode="same")
    quiet = smooth < -45
    last = len(quiet) - 1
    lo, hi = max(0, int(a / FRAME)), min(last, int(b / FRAME))
    limit = max(0, lo - 35)
    while lo > limit and not quiet[lo]:
        lo -= 1
    limit = min(last, hi + 35)
    while hi < limit and not quiet[hi]:
        hi += 1

    parts = []
    for k in range(lo, hi + 1):
        if quiet[k]:
            continue
        if parts and k - parts[-1][1] <= 20:
            parts[-1][1] = k
        else:
            parts.append([k, k])
    if not parts:
        return None
    s0, s1 = span[0] / FRAME, span[1] / FRAME

    def overlap(part):
        return min(part[1], s1) - max(part[0], s0)

    best = max(parts, key=lambda p: (overlap(p), -abs((p[0] + p[1]) / 2 - (s0 + s1) / 2)))
    start = max(lo, best[0] - 15) * FRAME
    end = min(hi, best[1] + 18) * FRAME
    return start, end


def plausible(word, seconds):
    """Отсекаем явно неверные куски: слишком короткие или слишком длинные."""
    n = len(letters(word))
    return 0.2 + 0.03 * n <= seconds <= 1.0 + 0.16 * n


def split_by_pauses(audio, count):
    """Режет запись на count кусков по самым длинным паузам.

    Подходит для небольших пачек коротких слов (day, cat, dog…): Whisper их
    часто пропускает, а паузы между ними длинные и надёжные.
    Возвращает [(начало, конец), ...] или None, если кусков не столько.
    """
    level = np.convolve(loudness(audio), np.ones(5) / 5, mode="same")
    sound = level > -40
    islands = []
    for k, on in enumerate(sound):
        if not on:
            continue
        if islands and k - islands[-1][1] <= 8:  # паузы короче 0,08 с — внутри слова
            islands[-1][1] = k
        else:
            islands.append([k, k])
    islands = [i for i in islands if i[1] - i[0] >= 5]  # щелчки короче 0,05 с не слова
    if len(islands) < count:
        return None
    gaps = sorted(range(len(islands) - 1), key=lambda g: islands[g + 1][0] - islands[g][1])
    cuts = sorted(gaps[len(gaps) - (count - 1) :]) if count > 1 else []
    spans, start = [], 0
    for g in cuts + [len(islands) - 1]:
        spans.append((max(0, islands[start][0] - 10) * FRAME, (islands[g][1] + 15) * FRAME))
        start = g + 1
    return spans


def import_by_pauses(model, batch, audio, index):
    words = batch["words"]
    spans = split_by_pauses(audio, len(words))
    files, skipped = {}, []
    if spans is None:
        print(f"✗ пачка {index + 1}: не удалось разделить на {len(words)} слов")
        return files, [{"word": w, "reason": "пачка не разделилась"} for w in words]
    for word, (a, b) in zip(words, spans):
        piece = audio[int(a * RATE) : int(b * RATE)]
        # Проверка Whisper: в куске должно звучать именно это слово.
        clip16 = resample16k(piece)
        segments, _ = model.transcribe(clip16, language="en", beam_size=5, condition_on_previous_text=False)
        heard = letters(" ".join(seg.text for seg in segments))
        score = difflib.SequenceMatcher(None, heard, letters(word)).ratio()
        if score < 0.6 or not plausible(word, len(piece) / RATE):
            skipped.append({"word": word, "reason": f"услышано «{heard}»"})
            continue
        encode(piece, OUT / file_name(word))
        files[word.lower()] = file_name(word)
    print(f"✓ пачка {index + 1} ({words[0]}…, по паузам): {len(files)} из {len(words)}")
    return files, skipped


def import_single(model, batch, audio):
    """Запись одного слова: обрезаем тишину по краям.

    Если внутри есть пауза длиннее 0,4 с, значит голос добавил что-то лишнее
    (такое бывает у ElevenLabs с одиночными словами) — слово пропускаем.
    Короткие слова Whisper часто слышит неточно (bag → back), поэтому его ответ
    только записываем в отчёт, а решают длина и паузы.
    """
    word = batch["words"][0]
    spans = split_by_pauses(audio, 1)
    level = np.convolve(loudness(audio), np.ones(5) / 5, mode="same")
    sound = np.flatnonzero(level > -40)
    if spans is None or len(sound) == 0:
        return {}, [{"word": word, "reason": "тишина"}]
    gaps = np.diff(sound)
    if gaps.size and gaps.max() > 40:
        return {}, [{"word": word, "reason": "в записи больше одного слова"}]
    a, b = spans[0]
    piece = audio[int(a * RATE) : int(b * RATE)]
    if not plausible(word, len(piece) / RATE):
        return {}, [{"word": word, "reason": f"странная длина {len(piece) / RATE:.2f} с"}]
    segments, _ = model.transcribe(resample16k(piece), language="en", beam_size=5)
    heard = letters(" ".join(seg.text for seg in segments))
    encode(piece, OUT / file_name(word))
    print(f"✓ {word} (Whisper слышит «{heard}»)")
    return {word.lower(): file_name(word)}, []


def resample16k(piece):
    """Перевод куска в 16 кГц для Whisper (через ffmpeg)."""
    raw = subprocess.run(
        ["ffmpeg", "-loglevel", "error", "-f", "f32le", "-ar", str(RATE), "-ac", "1", "-i", "-",
         "-f", "f32le", "-ar", "16000", "-ac", "1", "-"],
        input=piece.astype(np.float32).tobytes(),
        check=True,
        capture_output=True,
    ).stdout
    return np.frombuffer(raw, dtype=np.float32)


def import_batch(model, batch, work, index):
    source = work / f"batch-{index}.mp3"
    with urllib.request.urlopen(batch["url"], timeout=120) as response:
        source.write_bytes(response.read())
    audio = decode(source, RATE)
    if batch.get("method") == "single":
        files, skipped = import_single(model, batch, audio)
        return files, skipped, {"first": batch["words"][0], "method": "single", "seconds": round(len(audio) / RATE, 1)}
    if batch.get("method") == "pauses":
        files, skipped = import_by_pauses(model, batch, audio, index)
        return files, skipped, {"first": batch["words"][0], "method": "pauses", "seconds": round(len(audio) / RATE, 1)}
    total = len(audio) / RATE
    tokens = recognise(model, decode(source, 16000), batch["words"])
    spans = align(batch["words"], tokens)
    level = loudness(audio)
    bounds = cut_points(spans, level, total)

    files, skipped = {}, []
    for i, word in enumerate(batch["words"]):
        if i not in bounds:
            skipped.append({"word": word, "reason": "не найдено в записи"})
            continue
        refined = refine(*bounds[i], spans[i], level)
        if refined is None:
            skipped.append({"word": word, "reason": "тишина вместо слова"})
            continue
        a, b = refined
        piece = audio[int(a * RATE) : int(b * RATE)]
        seconds = len(piece) / RATE
        if not plausible(word, seconds):
            skipped.append({"word": word, "reason": f"странная длина {seconds:.2f} с"})
            continue
        encode(piece, OUT / file_name(word))
        files[word.lower()] = file_name(word)
    print(f"✓ пачка {index + 1} ({batch['words'][0]}…): {len(files)} из {len(batch['words'])}")
    heard = " ".join(t[0] for t in tokens)
    return files, skipped, {"first": batch["words"][0], "heard": heard[:300], "seconds": round(total, 1)}


def main():
    config = json.loads(BATCHES.read_text())
    OUT.mkdir(parents=True, exist_ok=True)
    manifest = json.loads(MANIFEST.read_text()) if MANIFEST.exists() else {"files": {}}
    if "--fresh" in sys.argv or config.get("fresh"):
        for old in OUT.glob("*.mp3"):
            old.unlink()
        manifest["files"] = {}

    model = WhisperModel("small.en", device="cpu", compute_type="int8")
    imported, skipped, failed, errors, batches_info = [], [], [], [], []
    with tempfile.TemporaryDirectory() as tmp:
        for index, batch in enumerate(config["batches"]):
            try:
                files, missed, info = import_batch(model, batch, Path(tmp), index)
                batches_info.append(info)
            except Exception as error:  # noqa: BLE001 — пачку покажем в отчёте
                failed.append(batch)
                errors.append({"first": batch["words"][0], "error": str(error)})
                print(f"✗ пачка {index + 1}: {error}")
                continue
            manifest["files"].update(files)
            imported += list(files)
            skipped += missed

    manifest["voice"] = config.get("voice", manifest.get("voice"))
    manifest["model"] = config.get("model", manifest.get("model"))
    manifest["files"] = dict(sorted(manifest["files"].items()))
    MANIFEST.write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n")

    # Неудачные пачки остаются в файле, чтобы их можно было повторить.
    config["batches"] = failed
    config.pop("fresh", None)
    BATCHES.write_text(json.dumps(config, indent=2, ensure_ascii=False) + "\n")
    REPORT.write_text(
        json.dumps(
            {"imported": len(imported), "skipped": skipped, "failedBatches": len(failed), "errors": errors, "batches": batches_info},
            indent=2,
            ensure_ascii=False,
        )
        + "\n"
    )
    print(f"Готово: {len(imported)} слов, пропущено {len(skipped)}, в манифесте {len(manifest['files'])}.")


if __name__ == "__main__":
    main()
