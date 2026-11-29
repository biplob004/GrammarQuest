"""Speech made on demand (the doubt chat's replies), as opposed to the pre-rendered clips.

Text is split into short parts, each spoken in Hindi or English depending on its script; the app
fetches and plays them one after another, so the first part starts playing quickly. Audio comes
from Gemini TTS through OpenRouter (gemini_tts.py) and is returned in memory: no speech is ever saved.
"""
from __future__ import annotations

import asyncio
import re

from . import usage
from .gemini_tts import TTSError, synthesize

__all__ = ["TTSError", "chunks", "speak_part"]

MAX_CHARS = 1500
_DEVANAGARI = re.compile(r"[ऀ-ॿ]")


def chunks(text: str) -> list[tuple[str, str]]:
    """[(sentence, lang)]: clean markdown-ish symbols, split into sentences, pick the language by script."""
    text = re.sub(r"[*_#`>|]+", " ", text[:MAX_CHARS])
    text = re.sub(r"[“”]", '"', text).replace("→", ", ")
    parts = [re.sub(r"[ \t]+", " ", p).strip() for p in re.split(r"(?<=[.!?।])\s+|\n+", text) if p.strip()]
    out: list[tuple[str, str]] = []
    for p in parts:
        if not re.search(r"\w", p):
            continue
        lang = "hi" if _DEVANAGARI.search(p) else "en"
        if out and out[-1][1] == lang and len(out[-1][0]) + len(p) < 140:
            out[-1] = (out[-1][0] + " " + p, lang)       # fewer, longer calls are faster and sound smoother
        else:
            out.append((p, lang))
    return out


async def speak_part(text: str, lang: str) -> bytes:
    """MP3 bytes for one short part (see chunks()), made now and not stored."""
    if lang not in ("hi", "en") or not text.strip():
        raise TTSError("Nothing to read")
    with usage.quota("tts"):
        return await asyncio.to_thread(synthesize, text[:400], lang, "tts-chat")
