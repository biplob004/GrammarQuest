"""Fails when content/audio/ holds clips the course no longer uses. Missing clips are fine:
they are made the first time someone plays them. Fix by running: python tools/make_audio.py"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "tools"))
import make_audio  # noqa: E402


def test_no_stale_audio():
    diff = make_audio.audit()
    assert not diff["stale"], f"{len(diff['stale'])} stale clips no longer used by the content"


def test_clip_made_on_first_play(tmp_path, monkeypatch):
    from fastapi.testclient import TestClient
    from backend import audio, content, main
    calls = []
    monkeypatch.setattr(audio, "AUDIO_DIR", tmp_path)
    monkeypatch.setattr(audio, "synthesize", lambda t, lang: calls.append((t, lang)) or b"ID3fake")
    text, lang = sorted(content.speakables())[0]
    url = audio.clip_url(text, lang)
    c = TestClient(main.app)
    assert c.get(url).content == b"ID3fake" and c.get(url).status_code == 200
    assert calls == [(text, lang)]                       # made once, then served from disk
    assert c.get("/api/audio/0123456789abcd.mp3").status_code == 404   # not a course text
