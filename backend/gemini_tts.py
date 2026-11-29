"""Text to speech: Google Gemini 2.5 Flash TTS through OpenRouter (POST /api/v1/audio/speech).
Used for the course clips (made on first play, tools/make_audio.py) and the doubt chat's spoken replies.

The API returns WAV (24 kHz mono); clips are stored as MP3 (64 kbps, via ffmpeg) to keep them small.
How it should sound is given as `instructions` (tone and accent), not written into the text.

Settings (.env): the OpenRouter key (OPENROUTER_API_KEY, or OPENAI_API_KEY when OPENAI_BASE_URL is
OpenRouter), TTS_MODEL (default google/gemini-2.5-flash-tts), TTS_VOICE (default Sulafat; any of
the 30 Gemini voices), TTS_STYLE (the delivery instructions)."""
from __future__ import annotations

import hashlib
import os
import subprocess
from functools import lru_cache

MAX_CHARS = 3000

DEFAULT_STYLE = ("Speak like a warm, patient teacher explaining to a child: clear, calm and friendly, "
                 "at an easy pace. Read the Hindi naturally, and say the English words with a clear "
                 "Indian English accent.")


class TTSError(Exception):
    pass


def model() -> str:
    return os.getenv("TTS_MODEL", "google/gemini-2.5-flash-tts")


def speaker(lang: str) -> str:
    """The voice, plus a short hash of the style, so changing either makes fresh clips."""
    return f"{voice()}~{hashlib.sha1(style(lang).encode()).hexdigest()[:6]}"


def voice() -> str:
    return os.getenv("TTS_VOICE", "Sulafat")


def style(lang: str) -> str:
    s = os.getenv("TTS_STYLE", DEFAULT_STYLE)
    return s if lang == "hi" else s + " This part is in English."


@lru_cache(maxsize=1)
def _client():
    from .usage import openrouter_key
    key = openrouter_key()
    if not key:
        raise TTSError("No OpenRouter API key in .env (OPENROUTER_API_KEY, or OPENAI_API_KEY with OpenRouter)")
    from openai import OpenAI
    return OpenAI(base_url="https://openrouter.ai/api/v1", api_key=key, timeout=120)


def synthesize(text: str, lang: str, kind: str = "tts") -> bytes:
    """MP3 bytes (mono, 24 kHz, 64 kbps) for `text` ("hi": Hindi with English words, or "en").
    `kind` labels the call in the usage log: "tts" for a course clip, "tts-chat" for a spoken reply."""
    if lang not in ("hi", "en") or not text.strip():
        raise TTSError("Nothing to read")
    try:
        raw = _client().audio.speech.with_raw_response.create(
            model=model(), input=text[:MAX_CHARS], voice=voice(), response_format="wav",
            extra_body={"instructions": style(lang)})
        from . import usage
        usage.from_generation(kind, model(), raw.headers.get("x-generation-id"))
        wav = raw.content
        if not wav:
            raise TTSError("The TTS API returned no audio")
        return subprocess.run(
            ["ffmpeg", "-loglevel", "error", "-i", "-", "-ac", "1", "-b:a", "64k", "-f", "mp3", "-"],
            input=wav, capture_output=True, check=True).stdout
    except TTSError:
        raise
    except Exception as e:  # network errors, credits, bad key: one message for the caller
        raise TTSError(f"TTS failed: {e}"[:300]) from e
