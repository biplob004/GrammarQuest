"""The doubt chat has two separate system prompts: one written for speech, one for markdown."""
from backend.llm import CHAT_SYSTEM_TEXT, CHAT_SYSTEM_VOICE


def test_two_separate_prompts():
    assert CHAT_SYSTEM_VOICE != CHAT_SYSTEM_TEXT
    assert "text-to-speech" in CHAT_SYSTEM_VOICE and "markdown" in CHAT_SYSTEM_TEXT
    assert "square brackets" in CHAT_SYSTEM_VOICE
