"""Проверка озвучки: не добавила ли модель лишних слов.

ElevenLabs иногда «додумывает» контекст к одиночному слову. Скрипт распознаёт
каждый mp3 моделью Whisper (faster-whisper, base.en) и сравнивает число
услышанных слов с ожидаемым. Если слышно на 2+ слова больше, файл убирается
из manifest.json (слово озвучит голос браузера) и попадает в отчёт.

Запуск: pip install faster-whisper && python scripts/check-audio.py [--all]
Без --all проверяет только слова, импортированные последним запуском
(список "imported" в scripts/audio-import/report.json).
"""

import json
import re
import subprocess
import sys
from pathlib import Path

import numpy as np
from faster_whisper import WhisperModel

ROOT = Path(__file__).resolve().parent.parent
AUDIO = ROOT / "public/audio/spelling-bee"
MANIFEST = AUDIO / "manifest.json"
REPORT = ROOT / "scripts/audio-import/check-report.json"


def load(path):
    """mp3 → 16 кГц моно float32 через ffmpeg (без лишних библиотек)."""
    raw = subprocess.run(
        ["ffmpeg", "-loglevel", "error", "-i", str(path), "-f", "f32le", "-ac", "1", "-ar", "16000", "-"],
        check=True,
        capture_output=True,
    ).stdout
    return np.frombuffer(raw, dtype=np.float32)


def words(text):
    return re.findall(r"[a-zA-Z']+", text)


def main():
    manifest = json.loads(MANIFEST.read_text())
    if "--all" in sys.argv:
        targets = list(manifest["files"])
    else:
        report_path = ROOT / "scripts/audio-import/report.json"
        report = json.loads(report_path.read_text()) if report_path.exists() else {}
        targets = [w.lower() for w in report.get("imported", [])]
    model = WhisperModel("base.en", device="cpu", compute_type="int8")

    removed, heard = [], {}
    for word in targets:
        file = manifest["files"].get(word)
        if not file:
            continue
        segments, _ = model.transcribe(
            load(AUDIO / file),
            language="en",
            beam_size=1,
            condition_on_previous_text=False,
            initial_prompt=word,
        )
        text = " ".join(s.text.strip() for s in segments)
        heard[word] = text
        if len(words(text)) >= len(words(word)) + 2:
            removed.append({"word": word, "heard": text})
            del manifest["files"][word]
            (AUDIO / file).unlink(missing_ok=True)
            print(f"✗ {word!r}: услышано {text!r}")

    MANIFEST.write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n")
    REPORT.write_text(
        json.dumps({"checked": len(heard), "removed": removed}, indent=2, ensure_ascii=False)
        + "\n"
    )
    print(f"Проверено: {len(heard)}, убрано: {len(removed)}")


if __name__ == "__main__":
    main()
