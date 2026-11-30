"""Проверка озвучки: то ли слово звучит в файле и нет ли лишних слов.

Длинную запись из ElevenLabs мы режем на отдельные слова по паузам.
Здесь каждый mp3 распознаётся моделью Whisper (faster-whisper, base.en),
и файл убирается (слово тогда озвучит голос браузера), если:

  * слышно на 2+ слова больше, чем нужно — модель «додумала» контекст;
  * услышанное больше похоже на соседнее слово из той же пачки —
    значит, нарезка сдвинулась.

Слова, которые распознались плохо, но не попали под эти правила,
попадают в отчёт как "unclear" — их стоит послушать человеку.

Проверяются слова из последнего импорта (report.json → "imported")
и все слова манифеста, которых ещё нет в отчёте проверки.
Запуск: pip install faster-whisper && python scripts/check-audio.py [--all]
"""

import difflib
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
IMPORT_REPORT = ROOT / "scripts/audio-import/report.json"
REPORT = ROOT / "scripts/audio-import/check-report.json"

PAD = np.zeros(8000, dtype=np.float32)  # 0,5 с тишины по краям помогает Whisper


def load(path):
    """mp3 → 16 кГц моно float32 через ffmpeg (без лишних библиотек)."""
    raw = subprocess.run(
        ["ffmpeg", "-loglevel", "error", "-i", str(path), "-f", "f32le", "-ac", "1", "-ar", "16000", "-"],
        check=True,
        capture_output=True,
    ).stdout
    return np.concatenate([PAD, np.frombuffer(raw, dtype=np.float32), PAD])


def words(text):
    return re.findall(r"[a-zA-Z']+", text)


def letters(text):
    return re.sub(r"[^a-z]", "", text.lower())


def similarity(heard, word):
    return difflib.SequenceMatcher(None, letters(heard), letters(word)).ratio()


def main():
    manifest = json.loads(MANIFEST.read_text())
    old = json.loads(REPORT.read_text()) if REPORT.exists() else {}
    heard = old.get("heard", {})
    removed = old.get("removed", [])

    imported = []
    if IMPORT_REPORT.exists():
        imported = [w.lower() for w in json.loads(IMPORT_REPORT.read_text()).get("imported", [])]
    if "--all" in sys.argv:
        targets = list(manifest["files"])
    else:
        targets = imported + [w for w in manifest["files"] if w not in heard and w not in imported]

    # Соседи по пачке: порядок "imported" совпадает с порядком слов в записи.
    order = imported + [w for w in targets if w not in imported]
    neighbours = {
        w: [order[j] for j in (i - 1, i + 1) if 0 <= j < len(order)] for i, w in enumerate(order)
    }

    model = WhisperModel("base.en", device="cpu", compute_type="int8")
    for word in targets:
        file = manifest["files"].get(word)
        if not file:
            continue
        segments, _ = model.transcribe(
            load(AUDIO / file),
            language="en",
            beam_size=5,
            condition_on_previous_text=False,
            without_timestamps=True,
        )
        text = " ".join(s.text.strip() for s in segments).strip()
        heard[word] = text

        own = similarity(text, word)
        best_other = max(
            ((similarity(text, n), n) for n in neighbours.get(word, [])), default=(0, None)
        )
        reason = None
        if len(words(text)) >= len(words(word)) + 2:
            reason = "extra words"
        elif best_other[0] >= 0.75 and best_other[0] > own + 0.15:
            reason = f"sounds like «{best_other[1]}»"
        if reason:
            removed.append({"word": word, "heard": text, "reason": reason})
            del manifest["files"][word]
            heard.pop(word, None)
            (AUDIO / file).unlink(missing_ok=True)
            print(f"✗ {word!r}: {reason}, услышано {text!r}")

    unclear = sorted(
        ({"word": w, "heard": t} for w, t in heard.items() if similarity(t, w) < 0.6),
        key=lambda x: x["word"],
    )
    MANIFEST.write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n")
    REPORT.write_text(
        json.dumps(
            {"checked": len(heard), "removed": removed, "unclear": unclear, "heard": dict(sorted(heard.items()))},
            indent=2,
            ensure_ascii=False,
        )
        + "\n"
    )
    print(f"Проверено: {len(targets)}, убрано всего: {len(removed)}, неясных: {len(unclear)}")


if __name__ == "__main__":
    main()
