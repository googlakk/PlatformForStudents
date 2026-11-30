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
import sys
from pathlib import Path

from faster_whisper import WhisperModel

ROOT = Path(__file__).resolve().parent.parent
AUDIO = ROOT / "public/audio/spelling-bee"
MANIFEST = AUDIO / "manifest.json"
REPORT = ROOT / "scripts/audio-import/check-report.json"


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
            str(AUDIO / file),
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
