"""Housekeeping for the course clips (Gemini 2.5 Flash TTS through OpenRouter).

Clips are normally made on demand: the first time anyone plays a text, the backend generates
and saves it (backend/audio.py). This tool is for cleaning up and, if wanted, pre-rendering:

    python tools/make_audio.py            # delete stale clips, report how many are not made yet
    python tools/make_audio.py --check    # only report (exit 1 if any clip is stale)
    python tools/make_audio.py --render   # also render every missing clip now (uses OpenRouter credits)
    python tools/make_audio.py --force    # re-render everything

The set of texts comes from backend.content.speakables(): every Hindi explanation (`hi`).
English sentences are never spoken (the chat's spoken replies are made on demand, not saved). Clips live in content/audio/, named by a
hash of (voice, language, text), so a text shared by two units has one clip, an edited text
gets a new clip, and the old one becomes stale and is deleted. Needs the OpenRouter key in .env;
the model, voice and style are set there too (see .env.example and backend/gemini_tts.py).
"""
from __future__ import annotations

import os
import sys
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from dotenv import load_dotenv  # noqa: E402

load_dotenv(ROOT / ".env")

from backend.audio import AUDIO_DIR, clip_name, write_clip  # noqa: E402
from backend.content import speakables  # noqa: E402
from backend.gemini_tts import TTSError, synthesize  # noqa: E402


def wanted() -> dict[str, tuple[str, str]]:
    """clip file name -> (text, lang) for everything the content can play."""
    return {clip_name(t, lang): (t, lang) for t, lang in speakables()}


def audit() -> dict[str, list[str]]:
    want = wanted()
    have = {f.name for f in AUDIO_DIR.glob("*.mp3")}
    return {"missing": sorted(set(want) - have), "stale": sorted(have - set(want))}


def render(name: str, text: str, lang: str) -> None:
    for attempt in range(6):
        try:
            audio = synthesize(text, lang)
            break
        except TTSError:
            if attempt == 5:
                raise
            time.sleep(2 ** attempt)  # mostly rate limits: back off and retry
    write_clip(name, audio)


def main():
    if "--check" in sys.argv:
        diff = audit()
        print(", ".join(f"{len(v)} {k}" for k, v in diff.items()))
        sys.exit("stale clips: run python tools/make_audio.py" if diff["stale"] else 0)

    AUDIO_DIR.mkdir(parents=True, exist_ok=True)
    for leftover in AUDIO_DIR.glob(".*.part"):  # from an interrupted run
        leftover.unlink()
    want = wanted()
    missing = audit()["missing"]
    todo = sorted(want) if "--force" in sys.argv else missing if "--render" in sys.argv else []
    print(f"{len(want)} clips used, {len(missing)} not made yet, {len(todo)} to render now")
    failed = []
    with ThreadPoolExecutor(int(os.getenv("TTS_THREADS", "4"))) as pool:
        jobs = {pool.submit(render, n, *want[n]): n for n in todo}
        for i, f in enumerate(as_completed(jobs), 1):
            text, lang = want[jobs[f]]
            try:
                f.result()
                print(f"[{i}/{len(todo)}] {lang} {text[:60]}", flush=True)
            except TTSError as e:
                failed.append(jobs[f])
                print(f"[{i}/{len(todo)}] FAILED {lang} {text[:60]}: {e}", flush=True)
    stale = audit()["stale"]  # content that changed or was removed leaves its old clip behind
    for name in stale:
        (AUDIO_DIR / name).unlink()
    print(f"done: rendered {len(todo) - len(failed)}, removed {len(stale)} stale")
    if failed:
        sys.exit(f"{len(failed)} clips failed; run again to retry them")


if __name__ == "__main__":
    main()
