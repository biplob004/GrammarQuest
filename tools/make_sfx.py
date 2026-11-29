"""Synthesises the game's sound effects into frontend/public/sfx/*.mp3 (run once; needs numpy + ffmpeg)."""
import subprocess
import tempfile
import wave
from pathlib import Path

import numpy as np

SR = 44100
OUT = Path(__file__).resolve().parent.parent / "frontend" / "public" / "sfx"


def tone(freq, dur, kind="sine", vol=0.5, attack=0.005, decay=None, slide=0.0):
    t = np.linspace(0, dur, int(SR * dur), endpoint=False)
    f = freq + slide * t / dur
    phase = 2 * np.pi * np.cumsum(f) / SR
    if kind == "sine":
        w = np.sin(phase)
    elif kind == "square":
        w = np.sign(np.sin(phase)) * 0.5
    elif kind == "tri":
        w = 2 / np.pi * np.arcsin(np.sin(phase))
    else:
        w = np.random.uniform(-1, 1, len(t))
    env = np.minimum(1, t / attack) * np.exp(-t / (decay or dur / 3))
    return w * env * vol


def seq(*notes, gap=0.0):
    parts = []
    for n in notes:
        parts.append(n)
        if gap:
            parts.append(np.zeros(int(SR * gap)))
    return np.concatenate(parts)


def mix(*tracks):
    n = max(len(x) for x in tracks)
    out = np.zeros(n)
    for x in tracks:
        out[: len(x)] += x
    return out


def chord(freqs, dur, **kw):
    return mix(*[tone(f, dur, **kw) for f in freqs]) / len(freqs) * 1.6


N = {"C5": 523.25, "D5": 587.33, "E5": 659.25, "F5": 698.46, "G5": 783.99, "A5": 880.0, "B5": 987.77,
     "C6": 1046.5, "E6": 1318.5, "G6": 1568.0, "C4": 261.63, "G4": 392.0, "E4": 329.63, "A4": 440.0}

SOUNDS = {
    "click": tone(1200, 0.05, "tri", 0.35, decay=0.012),
    "pop": tone(500, 0.09, "sine", 0.5, decay=0.03, slide=500),
    "correct": seq(tone(N["E5"], 0.09, "tri", 0.45), tone(N["A5"], 0.22, "tri", 0.45, decay=0.09)),
    "wrong": mix(tone(220, 0.28, "square", 0.22, decay=0.12, slide=-90), tone(233, 0.28, "square", 0.18, decay=0.12, slide=-90)),
    "combo": seq(*[tone(f, 0.07, "tri", 0.4, decay=0.04) for f in (N["C5"], N["E5"], N["G5"], N["C6"])]),
    "star": mix(tone(N["E6"], 0.5, "sine", 0.35, decay=0.18), tone(N["G6"], 0.5, "sine", 0.2, decay=0.12)),
    "unlock": seq(tone(N["G4"], 0.08, "tri", 0.4), tone(N["C5"], 0.08, "tri", 0.4), chord([N["E5"], N["G5"], N["C6"]], 0.45, kind="tri", decay=0.2)),
    "levelup": seq(*[tone(f, 0.1, "square", 0.2, decay=0.08) for f in (N["C5"], N["E5"], N["G5"])],
                   chord([N["C5"], N["E5"], N["G5"], N["C6"]], 0.8, kind="square", vol=0.25, decay=0.35)),
    "win": seq(*[tone(f, 0.12, "tri", 0.4, decay=0.1) for f in (N["G4"], N["C5"], N["E5"], N["G5"], N["E5"])],
               chord([N["G4"], N["C5"], N["E5"], N["C6"]], 1.0, kind="tri", vol=0.4, decay=0.4)),
    "lose": seq(tone(N["G4"], 0.2, "tri", 0.35), tone(N["E4"], 0.2, "tri", 0.35), tone(N["C4"], 0.5, "tri", 0.35, decay=0.25)),
    # moving on (next step, next question): two soft notes, gentle start, no noise
    "step": mix(tone(N["G5"], 0.16, "sine", 0.3, attack=0.012, decay=0.05),
                np.concatenate([np.zeros(int(SR * 0.06)), tone(N["C6"], 0.24, "sine", 0.26, attack=0.012, decay=0.08)])),
    "tick": tone(1800, 0.03, "sine", 0.25, decay=0.008),
    "drop": seq(tone(300, 0.06, "sine", 0.5, decay=0.03, slide=-120), tone(700, 0.08, "tri", 0.3, decay=0.04)),
}


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        for name, x in SOUNDS.items():
            x = x / max(1e-9, np.abs(x).max()) * 0.8
            fade = min(len(x), int(SR * 0.01))
            x[-fade:] *= np.linspace(1, 0, fade)
            wav = Path(tmp) / f"{name}.wav"
            with wave.open(str(wav), "wb") as w:
                w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
                w.writeframes((x * 32767).astype("<i2").tobytes())
            subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", str(wav), "-b:a", "96k", str(OUT / f"{name}.mp3")], check=True)
            print(name)
    for f in OUT.glob("*.mp3"):  # sounds removed from SOUNDS
        if f.stem not in SOUNDS:
            f.unlink()
            print("removed stale", f.name)


if __name__ == "__main__":
    main()
