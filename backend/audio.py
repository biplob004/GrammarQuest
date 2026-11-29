"""Clips live in content/audio/, named by a hash of (voice, language, text).

Every spoken text gets a clip URL. A clip is made the first time someone plays it: the
backend asks Gemini TTS for it, saves it, and serves the saved file from then on. Only texts the
course content uses can be made (looked up by clip name), never arbitrary text.
tools/make_audio.py deletes clips no content uses any more (and can pre-render if wanted)."""
from __future__ import annotations

import hashlib
import threading
from pathlib import Path

from . import usage
from .gemini_tts import model, speaker, synthesize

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
            with usage.quota("tts"):
                write_clip(name, synthesize(*job))
    return p
