"""Кыргызские слова «Так табыш»: берём готовые записи из кэша «Слово и счёт» (голос «Голос 1») и сохраняем по одному mp3 на слово."""
import hashlib, json, os, subprocess, sys
from pathlib import Path
import numpy as np
import torch
import torchaudio.functional as AF

SR, RATE, LEAD, TAIL = 24000, 44100, 0.25, 0.4
CACHE = Path.home() / ".cache/spelling-bee-tts"
SIG = "8ec73b7d29"   # подпись образца голоса и настроек в именах файлов кэша (см. tts/gen.py)
PLAT = Path(sys.argv[1]); out = PLAT / "public/audio/tak-tabysh"; out.mkdir(parents=True, exist_ok=True)

def trim(x, thr=0.01):
    idx = np.where(np.abs(x) > thr)[0]
    if len(idx) == 0: return x
    return x[max(idx[0] - int(0.03 * SR), 0): min(idx[-1] + int(0.08 * SR), len(x))]
def norm(x):
    p = np.max(np.abs(x)) or 1.0
    return (x / p * 0.89).astype(np.float32)

data = json.loads((PLAT / "trainers/tak-tabysh/words/tabysh.json").read_text())
files, missing = {}, []
n = 0
for r in data["rounds"]:
    for w in r["words"]:
        word = w["word"]; n += 1
        f = CACHE / f"{SIG}-tab-{hashlib.sha1(word.encode()).hexdigest()[:12]}.npy"
        if not f.exists(): missing.append(word); continue
        x = norm(trim(np.load(f)))
        x = AF.resample(torch.from_numpy(x), SR, RATE).numpy()
        pcm = np.concatenate([np.zeros(int(LEAD * RATE)), x, np.zeros(int(TAIL * RATE))]).astype(np.float32)
        name = f"tt-{n:02d}.mp3"
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "f32le", "-ar", str(RATE), "-ac", "1", "-i", "-", "-b:a", "96k", str(out / name)], input=pcm.tobytes(), check=True)
        files[word.lower()] = name
print("exported", len(files), "missing", missing)
(out / "manifest.json").write_text(json.dumps({
    "voice": "Голос 1 (клон из tts/refs/ky.wav)", "model": "k2-fsa/OmniVoice", "files": files}, ensure_ascii=False, indent=2) + "\n")
