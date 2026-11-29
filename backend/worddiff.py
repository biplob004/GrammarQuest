"""Word-level differences between two sentences (pure functions).

Used to mark the wrong words in a puzzle sentence. (Typed answers get the same kind of diff in the
browser, frontend/src/kit/worddiff.ts, so "one word off" shows instantly.)
"""
from __future__ import annotations

import difflib
import re


def norm_word(w: str) -> str:
    return re.sub(r"[^\w']", "", w.lower().replace("’", "'"))


def split(s: str) -> list[str]:
    return s.split()


def wrong_indices(wrong: str, right: str) -> list[int]:
    """Indices of the words in `wrong` (split on spaces) that are changed or extra in `right`."""
    a = [norm_word(w) for w in split(wrong)]
    b = [norm_word(w) for w in split(right)]
    out: list[int] = []
    for op, i1, i2, _j1, _j2 in difflib.SequenceMatcher(a=a, b=b, autojunk=False).get_opcodes():
        if op in ("replace", "delete"):
            out += [i for i in range(i1, i2) if a[i]]
    return out


def same_words(a: str, b: str) -> bool:
    """True when the two sentences use the same words, maybe in another order."""
    return sorted(filter(None, map(norm_word, split(a)))) == sorted(filter(None, map(norm_word, split(b))))
