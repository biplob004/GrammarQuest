"""Clips live in content/audio/, named by a hash of (voice, language, text).

Every spoken text gets a clip URL. A clip is made the first time someone plays it: the
backend asks Gemini TTS for it, saves it, and serves the saved file from then on. Only texts the
course content uses can be made (looked up by clip name), never arbitrary text.
A unit's clips can also be made all at once ahead of time (load_unit(), the "Load audio" button), so
the learner never waits for a clip while studying.
tools/make_audio.py deletes clips no content uses any more (and can pre-render if wanted)."""
from __future__ import annotations

import hashlib
import os
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from .gemini_tts import TTSError, model, speaker, synthesize

ROOT = Path(__file__).resolve().parent.parent
AUDIO_DIR = ROOT / "content" / "audio"

_known: dict[str, tuple[str, str]] = {}   # clip name -> (text, lang), filled as payloads are built
_locks: dict[str, threading.Lock] = {}
_locks_guard = threading.Lock()


def voice_for(lang: str) -> str:
    """Part of every clip's name, so changing the model or speaker re-renders the clips."""
    return f"gemini:{model()}:{speaker(lang)}"


def clip_name(text: str, lang: str) -> str:
    return hashlib.sha1(f"{voice_for(lang)}|{lang}|{text}".encode()).hexdigest()[:14] + ".mp3"


def clip_url(text: str | None, lang: str) -> str | None:
    if not text:
        return None
    name = clip_name(text, lang)
    _known[name] = (text, lang)
    return f"/api/audio/{name}"


def _lookup(name: str) -> tuple[str, str] | None:
    if name not in _known:   # e.g. a URL from a page loaded before a restart
        from .content import speakables
        for t, lang in speakables():
            _known.setdefault(clip_name(t, lang), (t, lang))
    return _known.get(name)


def write_clip(name: str, audio: bytes) -> None:
    AUDIO_DIR.mkdir(parents=True, exist_ok=True)
    tmp = AUDIO_DIR / f".{name}.part"
    tmp.write_bytes(audio)
    tmp.replace(AUDIO_DIR / name)  # never leave a half-written clip behind


def clip_path(name: str) -> Path:
    """The saved clip, made now (once, even if several people ask at the same moment) if missing.
    Raises FileNotFoundError for names the content does not use, TTSError if speech fails."""
    p = (AUDIO_DIR / name).resolve()
    if p.parent != AUDIO_DIR.resolve() or p.suffix != ".mp3":
        raise FileNotFoundError(name)
    if p.is_file():
        return p
    job = _lookup(name)
    if job is None:
        raise FileNotFoundError(name)
    with _locks_guard:
        lock = _locks.setdefault(name, threading.Lock())
    with lock:
        if not p.is_file():
            write_clip(name, synthesize(*job))   # course clips are made once and kept: no daily limit
    return p


# ---------------- making a whole unit's clips ahead of time ----------------

_jobs: dict[str, dict] = {}   # unit id -> {"running", "failed"} of its latest load
_jobs_guard = threading.Lock()


def unit_clips(unit_id: str) -> dict[str, tuple[str, str]]:
    """clip name -> (text, lang) for everything a learner can hear in this unit (shared lines too)."""
    from .content import shared_speakables, unit_speakables, units
    clips = {clip_name(t, lang): (t, lang) for t, lang in shared_speakables() | unit_speakables(units()[unit_id])}
    _known.update(clips)
    return clips


def unit_status(unit_id: str) -> dict:
    clips = unit_clips(unit_id)
    ready = sum((AUDIO_DIR / n).is_file() for n in clips)
    job = _jobs.get(unit_id, {})
    return {"total": len(clips), "ready": ready, "running": bool(job.get("running")), "failed": job.get("failed", 0)}


def _make(name: str) -> None:
    for attempt in range(3):
        try:
            clip_path(name)
            return
        except TTSError:
            if attempt == 2:
                raise
            time.sleep(2 ** attempt)   # mostly rate limits: back off and retry


def _load(unit_id: str, todo: list[str]) -> None:
    job = _jobs[unit_id]

    def one(name: str) -> None:
        try:
            _make(name)
        except Exception:              # noqa: BLE001 - one bad clip must not stop the others
            job["failed"] += 1

    try:
        with ThreadPoolExecutor(max(1, int(os.getenv("TTS_THREADS", "4")))) as pool:
            list(pool.map(one, todo))
    finally:
        job["running"] = False


def load_unit(unit_id: str) -> dict:
    """Start making every missing clip of the unit in the background (once at a time per unit)."""
    clips = unit_clips(unit_id)
    with _jobs_guard:
        if not _jobs.get(unit_id, {}).get("running"):
            todo = sorted(n for n in clips if not (AUDIO_DIR / n).is_file())
            if todo:
                _jobs[unit_id] = {"running": True, "failed": 0}
                threading.Thread(target=_load, args=(unit_id, todo), daemon=True).start()
    return unit_status(unit_id)
