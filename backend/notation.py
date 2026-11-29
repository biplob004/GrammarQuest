"""The one sentence notation used by all course content.

    Ravi/n fixed/v the/det bug/n .        word/tag tokens; punctuation stands alone
    {The new intern}/S joined/V today/M .  {multi word chunk}/tag
    I will [email] you the details.        [target] marks the word a question is about
    I will [email/v] you.                  a target can carry its tag too

Untagged words are allowed (tag None). `plain()` gives the readable sentence, which is
also the exact text the English voice reads.
"""
from __future__ import annotations

import re
from dataclasses import dataclass

PUNCT = re.compile(r"^[^\w]+$")
_TOKEN = re.compile(r"\{[^}]*\}(?:/[A-Za-z]+)?|\[[^\]]*\]|\S+")
NO_SPACE_BEFORE = set(",.!?;:)”’…")


@dataclass
class Token:
    text: str
    tag: str | None = None
    target: bool = False
    punct: bool = False

    def as_dict(self) -> dict:
        d: dict = {"t": self.text}
        if self.tag:
            d["tag"] = self.tag
        if self.target:
            d["target"] = True
        if self.punct:
            d["punct"] = True
        return d


def _split(raw: str) -> tuple[str, str | None]:
    """'{multi word}/tag', 'word/tag' or plain text → (text, tag)."""
    m = re.fullmatch(r"\{(.*)\}(?:/([A-Za-z]+))?", raw)
    if m:
        return m.group(1).strip(), m.group(2)
    m = re.fullmatch(r"(.+?)/([A-Za-z]+)", raw)
    if m:
        return m.group(1), m.group(2)
    return raw, None


def parse(s: str) -> list[Token]:
    out: list[Token] = []
    for raw in _TOKEN.findall(s.strip()):
        target = raw.startswith("[") and raw.endswith("]")
        text, tag = _split(raw[1:-1].strip() if target else raw)
        if not target and PUNCT.match(text):
            out.append(Token(text, punct=True))
            continue
        # punctuation glued to an untagged word ("bug." / "you?") becomes its own token
        m = re.fullmatch(r"(.*?\w)([^\w\s]+)", text) if tag is None and not raw.startswith("{") else None
        if m and set(m.group(2)) <= NO_SPACE_BEFORE:
            out.append(Token(m.group(1), None, target))
            out.append(Token(m.group(2), punct=True))
            continue
        out.append(Token(text, tag, target))
    return out


def plain(tokens: list[Token] | str) -> str:
    if isinstance(tokens, str):
        tokens = parse(tokens)
    s = ""
    for t in tokens:
        if s and not (t.punct and t.text[0] in NO_SPACE_BEFORE) and not s.endswith(("(", "“", "‘")):
            s += " "
        s += t.text
    return s


def targets(tokens: list[Token]) -> list[Token]:
    return [t for t in tokens if t.target]


def words(tokens: list[Token]) -> list[Token]:
    return [t for t in tokens if not t.punct]
