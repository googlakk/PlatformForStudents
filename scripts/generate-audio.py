"""Озвучка слов SpellingBee через API ElevenLabs: одно слово — одна генерация.

Почему так: в первой версии слова озвучивались пачками и резались на куски,
и слова получались обрывками по 0,6 с. Здесь каждое слово — отдельный запрос,
внутри слова ничего не режется.

Что делает скрипт для каждого слова:
  1. Запрашивает у ElevenLabs запись «Word.» (голос и настройки — ниже, их
     выбрал Эмир 2026-12-01: ровная дикторская речь без эмоций).
  2. Убирает тишину только по краям, с запасом, чтобы не съесть согласные.
  3. Проверяет запись: длина правдоподобна, внутри нет длинной паузы (значит,
     голос не добавил лишних слов), Whisper слышит то же слово.
     Брак (тишина, лишние слова, странная длина) — запрашивает ещё раз
     (до MAX_TRIES попыток). Несовпадение с Whisper только попадает в отчёт.
  4. Добавляет ровные паузы (LEAD в начале, TAIL в конце), выравнивает
     громкость и сохраняет mp3 в public/audio/spelling-bee.

Нужны ffmpeg, faster-whisper и переменная окружения ELEVENLABS_API_KEY.
Запуск:
  python scripts/generate-audio.py                 # все слова
  python scripts/generate-audio.py --words dog,cat # только эти слова
  python scripts/generate-audio.py --limit 20      # первые 20 слов (проба)
  python scripts/generate-audio.py --missing       # только слов без файла
"""

import argparse
import difflib
import json
import os
import re
import subprocess
import sys
import time
import unicodedata
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
WORDS = ROOT / "trainers/spelling-bee/words"
OUT = ROOT / "public/audio/spelling-bee"
MANIFEST = OUT / "manifest.json"
REPORT = ROOT / "scripts/audio-import/generate-report.json"
DONE = ROOT / "scripts/audio-import/generated.json"  # слова, уже озвученные этим скриптом

VOICE = "gZCWomFGzIIC7LfrTS2J"  # Mark, британский RP
MODEL = "eleven_multilingual_v2"
SETTINGS = {"stability": 1.0, "similarity_boost": 0.75, "style": 0.0, "use_speaker_boost": False, "speed": 0.9}

RATE = 44100
FRAME = 0.01  # шаг анализа громкости, секунды
LEAD = 0.25  # тишина перед словом, секунды
TAIL = 0.4  # тишина после слова
MARGIN = 0.06  # запас при обрезке краёв
MAX_TRIES = 3
WORKERS = 4  # одновременных запросов к ElevenLabs


def letters(text):
    text = unicodedata.normalize("NFD", text)
    return re.sub(r"[^a-z]", "", text.lower())


def file_name(word):
    """Как wordToFileName в src/shared/audio.js: "café" → "cafe.mp3"."""
    slug = unicodedata.normalize("NFD", word)
    slug = "".join(c for c in slug if not unicodedata.combining(c)).lower()
    slug = re.sub(r"[^a-z0-9]+", "-", slug).strip("-")
    return f"{slug}.mp3"


def all_words():
    """Все слова из списков, без повторов (без учёта регистра)."""
    seen = {}
    for path in sorted(WORDS.glob("*.json")):
        for round_ in json.loads(path.read_text())["rounds"]:
            for item in round_["words"]:
                seen.setdefault(item["word"].lower(), item["word"])
    return sorted(seen.values(), key=str.lower)


def synthesize(word):
    """mp3 одного слова от ElevenLabs (байты)."""
    text = word[0].upper() + word[1:] + "."
    body = json.dumps({"text": text, "model_id": MODEL, "language_code": "en", "voice_settings": SETTINGS}).encode()
    request = urllib.request.Request(
        f"https://api.elevenlabs.io/v1/text-to-speech/{VOICE}?output_format=mp3_44100_128",
        data=body,
        headers={"xi-api-key": os.environ["ELEVENLABS_API_KEY"], "Content-Type": "application/json"},
    )
    for attempt in range(5):
        try:
            with urllib.request.urlopen(request, timeout=60) as response:
                return response.read()
        except urllib.error.HTTPError as error:
            # 429 — слишком много запросов одновременно: ждём и повторяем.
            if error.code in (429, 500, 502, 503) and attempt < 4:
                time.sleep(2 + attempt * 3)
                continue
            raise RuntimeError(f"ElevenLabs {error.code}: {error.read()[:300]!r}") from error
    raise RuntimeError("ElevenLabs не ответил")


def decode(data, rate):
    return np.frombuffer(
        subprocess.run(
            ["ffmpeg", "-loglevel", "error", "-i", "-", "-f", "f32le", "-ac", "1", "-ar", str(rate), "-"],
            input=data,
            check=True,
            capture_output=True,
        ).stdout,
        dtype=np.float32,
    )


def loudness(samples):
    """Громкость (дБ относительно пика) по кадрам FRAME секунд, сглаженная."""
    step = int(RATE * FRAME)
    frames = samples[: len(samples) // step * step].reshape(-1, step)
    rms = np.sqrt((frames**2).mean(axis=1)) + 1e-9
    level = 20 * np.log10(rms / rms.max())
    return np.convolve(level, np.ones(3) / 3, mode="same")


def check(word, audio):
    """(начало, конец) звука в секундах или текст ошибки."""
    level = loudness(audio)
    sound = np.flatnonzero(level > -45)
    if len(sound) == 0:
        return "тишина"
    # Пауза длиннее 0,45 с внутри записи — голос сказал что-то лишнее.
    if sound.size > 1 and np.diff(sound).max() * FRAME > 0.45:
        return "в записи больше одного слова"
    start = max(0.0, sound[0] * FRAME - MARGIN)
    end = min(len(audio) / RATE, (sound[-1] + 1) * FRAME + MARGIN)
    n = len(letters(word))
    seconds = end - start
    if not 0.25 + 0.02 * n <= seconds <= 1.2 + 0.14 * n:
        return f"странная длина {seconds:.2f} с"
    return start, end


def heard_ok(word, heard):
    """Whisper слышит то же слово? Короткие слова он путает (bag → back),
    поэтому для них достаточно сходства, а не точного совпадения."""
    want = letters(word)
    if not heard:
        return False
    ratio = difflib.SequenceMatcher(None, want, heard).ratio()
    return heard == want or ratio >= (0.6 if len(want) <= 4 else 0.75)


def finish(piece, path):
    """Ровная громкость, паузы по краям, mp3.

    Громкость выравниваем сами (RMS звучащей части к -20 дБ, пик не выше
    -1,5 дБ): фильтр loudnorm у ffmpeg на записях короче 3 с меняет их длину.
    """
    voiced = piece[np.abs(piece) > 0.02 * np.abs(piece).max()]
    rms = np.sqrt((voiced**2).mean()) + 1e-9
    gain = min(10 ** (-20 / 20) / rms, 10 ** (-1.5 / 20) / (np.abs(piece).max() + 1e-9))
    padded = np.concatenate([np.zeros(int(LEAD * RATE)), piece * gain, np.zeros(int(TAIL * RATE))]).astype(np.float32)
    subprocess.run(
        ["ffmpeg", "-loglevel", "error", "-y", "-f", "f32le", "-ar", str(RATE), "-ac", "1", "-i", "-",
         "-b:a", "96k", str(path)],
        input=padded.tobytes(),
        check=True,
    )


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--words", default="")
    parser.add_argument("--limit", type=int, default=0)
    parser.add_argument("--missing", action="store_true")
    args = parser.parse_args()

    from faster_whisper import WhisperModel  # noqa: PLC0415 — тяжёлый импорт только при запуске

    words = all_words()
    if args.words.strip():
        wanted = {w.strip().lower() for w in args.words.split(",") if w.strip()}
        words = [w for w in words if w.lower() in wanted]
    OUT.mkdir(parents=True, exist_ok=True)
    manifest = json.loads(MANIFEST.read_text()) if MANIFEST.exists() else {"files": {}}
    done = set(json.loads(DONE.read_text())) if DONE.exists() else set()
    if args.missing:
        words = [w for w in words if w.lower() not in done]
    if args.limit:
        words = words[: args.limit]
    print(f"Слов к озвучке: {len(words)}")

    model = WhisperModel("small.en", device="cpu", compute_type="int8")
    report = {"ok": [], "failed": [], "retried": {}, "check": []}
    # Список «проверить на слух» копится между запусками (скрипт гоняют порциями).
    if REPORT.exists():
        report["check"] = [c for c in json.loads(REPORT.read_text()).get("check", []) if c["word"].lower() not in {w.lower() for w in words}]

    def fetch(word):
        try:
            return word, synthesize(word), None
        except Exception as error:  # noqa: BLE001 — слово попадёт в отчёт
            return word, None, str(error)

    def save():
        manifest["voice"] = VOICE
        manifest["model"] = MODEL
        manifest["settings"] = SETTINGS
        manifest["files"] = dict(sorted(manifest["files"].items()))
        MANIFEST.write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n")
        REPORT.parent.mkdir(parents=True, exist_ok=True)
        DONE.write_text(json.dumps(sorted(done), indent=0, ensure_ascii=False) + "\n")
        REPORT.write_text(json.dumps(report, indent=2, ensure_ascii=False) + "\n")

    pending = list(words)
    try:
        run(pending, model, fetch, manifest, done, report, save)
    finally:
        save()
    print(f"Готово: {len(report['ok'])} озвучено, не удалось {len(report['failed'])}, всего новых файлов {len(done)}.")


def run(pending, model, fetch, manifest, done, report, save):
    for attempt in range(1, MAX_TRIES + 1):
        if not pending:
            break
        retry = []
        with ThreadPoolExecutor(WORKERS) as pool:
            for word, data, error in pool.map(fetch, pending):
                if error:
                    print(f"✗ {word}: {error}")
                    retry.append((word, error))
                    continue
                audio = decode(data, RATE)
                span = check(word, audio)
                if isinstance(span, str):
                    print(f"↻ {word}: {span}")
                    retry.append((word, span))
                    continue
                piece = audio[int(span[0] * RATE) : int(span[1] * RATE)]
                segments, _ = model.transcribe(decode(data, 16000), language="en", beam_size=5)
                heard = letters(" ".join(s.text for s in segments))
                # Редкие слова (argillaceous) Whisper не знает и слышит иначе,
                # поэтому повтор не поможет: такие слова только отмечаем в
                # отчёте для ручной проверки. Повторяем лишь явный брак выше.
                if not heard_ok(word, heard):
                    report["check"].append({"word": word, "heard": heard})
                finish(piece, OUT / file_name(word))
                manifest["files"][word.lower()] = file_name(word)
                done.add(word.lower())
                report["ok"].append(word)
                if attempt > 1:
                    report["retried"][word] = attempt
                note = "" if heard_ok(word, heard) else f" (Whisper слышит «{heard}», проверить на слух)"
                print(f"✓ {word} {span[1] - span[0]:.2f} с{note}")
                if len(report["ok"]) % 50 == 0:
                    save()
        pending = [w for w, _ in retry]
        if attempt == MAX_TRIES:
            report["failed"] = [{"word": w, "reason": r} for w, r in retry]


if __name__ == "__main__":
    sys.exit(main())
