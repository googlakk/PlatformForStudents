"""Generate English and Kyrgyz word recordings for the spelling games with OmniVoice, cloned from tts/refs/."""
import json, os, subprocess, sys, wave
from pathlib import Path

import numpy as np
import torch
import torchaudio.functional as AF


ROOT = Path.home()/"spelling-bee"
OUT = Path(os.environ.get("TTS_OUTPUT_DIR", ROOT / "audio")).resolve()
SR = 24000
GAP = 0.4   # seconds of silence between clips in a sprite
PAD = 0.12  # each clip window starts/ends this much inside the silence, so MP3 decoder delay never clips a word
DEV = "cuda" if torch.cuda.is_available() else "cpu"
VOICE_ASSETS = Path(os.environ.get("TTS_VOICE_ASSETS", Path.home() / ".local/share/spelling-bee-voices"))

PLAT = Path(os.environ["PLAT"])
data = json.loads((ROOT / "data.js").read_text().split("=", 1)[1].strip().rstrip(";"))

# OmniVoice (k2-fsa): one voice per language, cloned from a short reference recording the user picked,
# so every word sounds like the same person. Short single words are unreliable without a reference.
from omnivoice import OmniVoice
REFS = {
    "bee": (ROOT / "tts/refs/en.wav", "Anchor. Ancient. Anxious.", "en"),
    "tab": (ROOT / "tts/refs/ky.wav", "Мектеп. Үй. Көпөлөк. Чабалекей. Жөргөмүш.", "ky"),
}
ov = OmniVoice.from_pretrained("k2-fsa/OmniVoice", device_map=DEV, dtype=torch.float16)
prompts = {k: ov.create_voice_clone_prompt(ref_audio=str(a), ref_text=t) for k, (a, t, _) in REFS.items()}
GEN = dict(num_step=64, guidance_scale=2.0, position_temperature=1.0, speed=0.88, fade_duration=0.02, pad_duration=0.08)

def trim(x, thr=0.01):
    idx = np.where(np.abs(x) > thr)[0]
    if len(idx) == 0: return x
    a = max(idx[0] - int(0.03 * SR), 0); b = min(idx[-1] + int(0.08 * SR), len(x))
    return x[a:b]

def norm(x):
    p = np.max(np.abs(x)) or 1.0
    return (x / p * 0.89).astype(np.float32)

def max_gap(a):
    """Longest silence inside the spoken part — a stutter or a dropout sounds like a lag."""
    env = np.convolve(np.abs(a), np.ones(240) / 240, "same") > 0.015
    idx = np.where(env)[0]
    if len(idx) < 2: return 9.0
    inner = env[idx[0]:idx[-1]]
    gap = run = 0
    for v in inner:
        run = 0 if v else run + 1
        gap = max(gap, run)
    return gap / SR

def take(text, lang, seed):
    torch.manual_seed(seed)
    a = ov.generate(text=text, language=REFS[lang][2], voice_clone_prompt=prompts[lang], **GEN)[0]
    a = np.asarray(a, dtype=np.float32).reshape(-1)
    return AF.resample(torch.from_numpy(a), ov.sampling_rate, SR).numpy() if ov.sampling_rate != SR else a

import hashlib as _h
CACHE = Path(os.environ.get("TTS_CACHE", Path.home() / ".cache/spelling-bee-tts")); CACHE.mkdir(parents=True, exist_ok=True)
_REFSIG = _h.sha1(b"".join(open(r[0], "rb").read() for r in REFS.values()) + repr(GEN).encode()).hexdigest()[:10]

def say_word(word, lang):
    """Cached per word, so an interrupted run continues where it stopped."""
    f = CACHE / f"{_REFSIG}-{lang}-{_h.sha1(word.encode()).hexdigest()[:12]}.npy"
    if f.exists(): return np.load(f)
    a = _say_word(word, lang)
    np.save(f, a)
    return a

def _say_word(word, lang):
    """English: first good take. Kyrgyz: best of three takes (fewest pauses inside the word)."""
    text = word[0].upper() + word[1:] + "."
    letters = len(word.replace(" ", ""))
    good = []
    for seed in (7, 19, 31, 43, 59, 71):
        try:
            a = take(text, lang, seed)
        except Exception:
            continue
        voiced = (np.abs(a) > 0.02).sum() / SR
        dur = len(a) / SR
        if voiced < 0.12 or dur > 0.45 + 0.25 * letters:
            continue
        good.append((max_gap(a), dur, a))
        if lang == "bee" and good[-1][0] < 0.16:
            return a
        if lang == "tab" and len(good) >= 3:
            break
    if not good:
        raise ValueError("no usable take")
    good.sort(key=lambda g: (g[0] > 0.16, g[0], g[1]))
    return good[0][2]


mine = {w.lower(): w for l in data["bee"]["rounds"] for w in l["words"]}
manifest = json.loads((PLAT / "public/audio/spelling-bee/manifest.json").read_text())
outdir = Path(os.environ["OUTDIR"]); outdir.mkdir(parents=True, exist_ok=True)
LEAD, TAIL, RATE = 0.25, 0.4, 44100
only_cached = os.environ.get("ONLY_CACHED") == "1"
failed, done = [], 0
N, K = int(os.environ.get("NSHARD", "1")), int(os.environ.get("SHARD", "0"))
for idx, (key, fname) in enumerate(manifest["files"].items()):
    if idx % N != K: continue
    out = outdir / fname
    if out.exists(): done += 1; continue
    word = mine.get(key, key)
    cf = CACHE / f"{_REFSIG}-bee-{_h.sha1(word.encode()).hexdigest()[:12]}.npy"
    if only_cached and not cf.exists(): continue
    try:
        x = norm(trim(say_word(word, "bee")))
    except Exception as e:
        failed.append((key, str(e))); print("FAILED", key, e, flush=True); continue
    x = AF.resample(torch.from_numpy(x), SR, RATE).numpy()
    pcm = np.concatenate([np.zeros(int(LEAD*RATE)), x, np.zeros(int(TAIL*RATE))]).astype(np.float32)
    subprocess.run(["ffmpeg","-y","-loglevel","error","-f","f32le","-ar",str(RATE),"-ac","1","-i","-","-b:a","96k",str(out)],
                   input=pcm.tobytes(), check=True)
    done += 1
    if done % 25 == 0: print(done, "/", len(manifest["files"]), flush=True)
print("DONE", done, "failed", len(failed), failed[:20], flush=True)
