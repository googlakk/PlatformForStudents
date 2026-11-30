"""Импорт озвучки слов SpellingBee, сгенерированной в ElevenLabs.

Как это работает:
  1. Слова озвучиваются пачками (~100 слов) через коннектор ElevenLabs:
     «word. <break time="1s"/> word. …».
  2. Ссылки на готовые mp3 пачек записываются в scripts/audio-import/batches.json.
  3. Workflow «Import audio» запускает этот скрипт. Для каждой пачки он:
     - находит участки звука (между ними тишина);
     - распознаёт каждый участок моделью Whisper;
     - сопоставляет услышанное со списком слов пачки по порядку;
     - режет запись по границам участков (внутри общего участка — в самом
       тихом месте между словами);
     - сохраняет mp3 каждого слова и обновляет manifest.json.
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


def islands(level, quiet=-45.0, bridge=0.06, shortest=0.04):
    """Участки звука: кадры громче quiet дБ; очень короткие паузы склеиваем
    (тишина перед «p» в «backpack» — ещё внутри слова), щелчки убираем."""
    loud = level > quiet
    parts, start = [], None
    for k, on in enumerate(loud):
        if on and start is None:
            start = k
        elif not on and start is not None:
            parts.append([start * FRAME, k * FRAME])
            start = None
    if start is not None:
        parts.append([start * FRAME, len(loud) * FRAME])
    merged = []
    for part in parts:
        if merged and part[0] - merged[-1][1] < bridge:
            merged[-1][1] = part[1]
        else:
            merged.append(part)
    return [p for p in merged if p[1] - p[0] >= shortest]


def listen(model, audio16k, parts):
    """Распознаём каждый участок звука отдельно.

    Возвращает «услышанные слова» по порядку: (буквы, начало, конец, участок).
    Если в участке ничего не распознано, он всё равно попадает в список
    с пустым текстом — его место в последовательности тоже подсказка.
    """
    pad = np.zeros(8000, dtype=np.float32)
    tokens = []
    for n, (start, end) in enumerate(parts):
        clip = audio16k[int(start * 16000) : int(end * 16000)]
        segments, _ = model.transcribe(
            np.concatenate([pad, clip, pad]),
            language="en",
            beam_size=5,
            word_timestamps=True,
            condition_on_previous_text=False,
            without_timestamps=False,
        )
        words = [w for seg in segments for w in (seg.words or []) if letters(w.word)]
        if not words:
            tokens.append(("", start, end, n))
            continue
        for w in words:
            a = min(max(start, start + w.start - 0.5), end)
            b = min(max(a, start + w.end - 0.5), end)
            tokens.append((letters(w.word), a, b, n))
    return tokens


def similarity(a, b):
    if not a or not b:
        return 0.0
    return difflib.SequenceMatcher(None, a, b, autojunk=False).ratio()


def align(words, tokens):
    """Сопоставляем слова списка с услышанным по порядку (динамическое программирование).

    Слово может занять 1–3 услышанных куска (длинное слово Whisper иногда
    делит на части), кусок может оказаться лишним (вдох, «додуманные» слова),
    слово может не найтись. Порядок слов в записи тот же, что в списке, поэтому
    даже плохо распознанный кусок между двумя уверенно найденными словами
    почти наверняка и есть пропущенное слово.
    Возвращает для каждого слова (первый кусок, последний кусок, похожесть) или None.
    """
    m, n = len(words), len(tokens)
    skip_token, skip_word = -0.35, -0.6
    best = np.full((m + 1, n + 1), -1e9)
    back = {}
    best[0][0] = 0.0
    for i in range(m + 1):
        for j in range(n + 1):
            here = best[i][j]
            if here <= -1e9:
                continue
            if j < n and here + skip_token > best[i][j + 1]:
                best[i][j + 1] = here + skip_token
                back[(i, j + 1)] = (i, j, None)
            if i < m and here + skip_word > best[i + 1][j]:
                best[i + 1][j] = here + skip_word
                back[(i + 1, j)] = (i, j, None)
            if i < m:
                target = letters(words[i])
                for k in (1, 2, 3):
                    if j + k > n:
                        break
                    heard = "".join(t[0] for t in tokens[j : j + k])
                    sim = similarity(target, heard)
                    score = here + sim - 0.3 - 0.1 * (k - 1)
                    if score > best[i + 1][j + k]:
                        best[i + 1][j + k] = score
                        back[(i + 1, j + k)] = (i, j, (j, j + k - 1, sim))
    result = [None] * m
    i, j = m, n
    while (i, j) != (0, 0):
        pi, pj, match = back[(i, j)]
        if match and pi == i - 1:
            result[pi] = match
        i, j = pi, pj
    return result


def accepted(matches):
    """Какие сопоставления оставить: похожее слово или «зажатое» между уверенными соседями."""
    keep = {}
    for i, match in enumerate(matches):
        if not match:
            continue
        sure = match[2] >= 0.55
        prev_ok = i > 0 and matches[i - 1] and matches[i - 1][2] >= 0.55
        next_ok = i + 1 < len(matches) and matches[i + 1] and matches[i + 1][2] >= 0.55
        if sure or (prev_ok and next_ok and match[1] - match[0] == 0):
            keep[i] = match
    return keep


def cut_points(keep, tokens, level, total):
    """Границы слов: целые участки звука, а внутри общего участка — самое тихое место."""
    smooth = np.convolve(level, np.ones(5) / 5, mode="same")

    def quietest(a, b):
        lo, hi = max(0, int(a / FRAME)), min(len(smooth) - 1, int(b / FRAME))
        if hi <= lo:
            return (a + b) / 2
        return (lo + int(np.argmin(smooth[lo : hi + 1]))) * FRAME

    def piece_start(j):
        t = tokens[j]
        if j > 0 and tokens[j - 1][3] == t[3]:  # тот же участок: делим между кусками
            return quietest(tokens[j - 1][2] - 0.05, t[1] + 0.05)
        return island_bounds[t[3]][0]

    def piece_end(j):
        t = tokens[j]
        if j + 1 < len(tokens) and tokens[j + 1][3] == t[3]:
            return quietest(t[2] - 0.05, tokens[j + 1][1] + 0.05)
        return island_bounds[t[3]][1]

    island_bounds = {}
    for _, a, b, n in tokens:
        lo, hi = island_bounds.get(n, (a, b))
        island_bounds[n] = (min(lo, a), max(hi, b))

    raw = {i: (piece_start(first), piece_end(last)) for i, (first, last, _) in keep.items()}
    ordered = sorted(raw.items(), key=lambda kv: kv[1][0])
    bounds = {}
    for k, (i, (a, b)) in enumerate(ordered):
        prev_end = ordered[k - 1][1][1] if k > 0 else 0.0
        next_start = ordered[k + 1][1][0] if k + 1 < len(ordered) else total
        bounds[i] = (max(a - 0.08, (prev_end + a) / 2, 0.0), min(b + 0.12, (b + next_start) / 2, total))
    return bounds


def plausible(word, seconds):
    """Отсекаем явно неверные куски: слишком короткие или слишком длинные."""
    n = len(letters(word))
    return 0.2 + 0.03 * n <= seconds <= 1.0 + 0.16 * n


def import_batch(model, batch, work, index):
    source = work / f"batch-{index}.mp3"
    with urllib.request.urlopen(batch["url"], timeout=120) as response:
        source.write_bytes(response.read())
    audio = decode(source, RATE)
    total = len(audio) / RATE
    level = loudness(audio)
    parts = islands(level)
    tokens = listen(model, decode(source, 16000), parts)
    keep = accepted(align(batch["words"], tokens))
    bounds = cut_points(keep, tokens, level, total)

    files, skipped = {}, []
    for i, word in enumerate(batch["words"]):
        if i not in bounds:
            skipped.append({"word": word, "reason": "не найдено в записи"})
            continue
        a, b = bounds[i]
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

    model = WhisperModel("base.en", device="cpu", compute_type="int8")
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
