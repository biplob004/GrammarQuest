"""Counts what every paid AI call used: tokens in and out, and the cost OpenRouter reports.

- Chat completions (the answer checker, the doubt chat) carry `usage.cost` in the reply itself.
- Speech (Gemini TTS) does not: the reply only has a generation id, and the cost appears on
  OpenRouter's /generation endpoint a few seconds later. The call is logged straight away and a
  background thread fills in the tokens and cost when they are ready.

Recording never breaks the call it measures: every error here is swallowed.

Daily limits (whole app, reset at local midnight): at most TTS_DAILY_LIMIT spoken chat replies (default 100;
course clips are not limited: each is made once and kept) and LLM_DAILY_LIMIT text calls (default 500; the chat
and the answer checker together). `quota()` refuses a call once the day's count is used up."""
from __future__ import annotations

import logging
import os
import threading
import time
from contextlib import contextmanager

from . import progress

log = logging.getLogger(__name__)
GENERATION_URL = "https://openrouter.ai/api/v1/generation"
_WAITS = (4, 4, 6, 10, 20, 40, 60)   # seconds between lookups; OpenRouter usually has it after ~8 s


GROUPS = {"tts": ("tts-chat",), "llm": ("check", "chat")}   # course clips ("tts") have no limit
_DEFAULT_LIMITS = {"tts": 100, "llm": 500}
_inflight = {"tts": 0, "llm": 0}     # calls started but not logged yet, so parallel calls can't overshoot
_quota_lock = threading.Lock()


class LimitReached(Exception):
    """Today's AI calls of this kind are used up."""


def limit(group: str) -> int:
    try:
        return max(0, int(os.getenv(f"{group.upper()}_DAILY_LIMIT", "")))
    except ValueError:
        return _DEFAULT_LIMITS[group]


def _midnight(now: float) -> float:
    return time.mktime(time.localtime(now)[:3] + (0, 0, 0, 0, 0, -1))


def used_today(group: str) -> int:
    return progress.usage_count(GROUPS[group], _midnight(time.time()))


@contextmanager
def quota(group: str):
    """Wrap one paid call: raises LimitReached when today's limit for `group` ("tts" or "llm") is used up."""
    with _quota_lock:
        if used_today(group) + _inflight[group] >= limit(group):
            raise LimitReached(group)
        _inflight[group] += 1
    try:
        yield
    finally:
        with _quota_lock:
            _inflight[group] -= 1


def openrouter_key() -> str:
    key = (os.getenv("OPENROUTER_API_KEY") or "").strip()
    if not key and "openrouter.ai" in os.getenv("OPENAI_BASE_URL", ""):
        key = os.getenv("OPENAI_API_KEY", "").strip()
    return "" if key.endswith("...") else key


def from_completion(kind: str, model: str, completion) -> None:
    """Log a chat completion's usage (tokens and, from OpenRouter, the cost)."""
    try:
        u = getattr(completion, "usage", None)
        if u is None:
            progress.add_usage(kind, model, 0, 0, None)
            return
        cost = getattr(u, "cost", None)
        if cost is None and getattr(u, "model_extra", None):
            cost = u.model_extra.get("cost")
        progress.add_usage(kind, model, int(u.prompt_tokens or 0), int(u.completion_tokens or 0),
                           float(cost) if cost is not None else None)
    except Exception as e:  # noqa: BLE001
        log.warning("could not record usage: %s", e)


def from_generation(kind: str, model: str, generation_id: str | None) -> None:
    """Log a call whose cost is looked up later by its OpenRouter generation id (speech)."""
    try:
        row = progress.add_usage(kind, model, 0, 0, None, generation_id)
    except Exception as e:  # noqa: BLE001
        log.warning("could not record usage: %s", e)
        return
    if generation_id and openrouter_key():
        threading.Thread(target=_fill, args=(row, generation_id), daemon=True).start()


def _fill(row: int, generation_id: str) -> None:
    import httpx
    for wait in _WAITS:
        time.sleep(wait)
        try:
            r = httpx.get(GENERATION_URL, params={"id": generation_id}, timeout=20,
                          headers={"Authorization": f"Bearer {openrouter_key()}"})
            if r.status_code == 404:      # not ready yet
                continue
            r.raise_for_status()
            d = r.json()["data"]
            cost = d.get("total_cost", d.get("usage"))
            progress.set_usage(row, int(d.get("native_tokens_prompt") or d.get("tokens_prompt") or 0),
                               int(d.get("native_tokens_completion") or d.get("tokens_completion") or 0),
                               float(cost) if cost is not None else None)
            return
        except Exception as e:  # noqa: BLE001
            log.warning("usage lookup for %s failed: %s", generation_id, e)
    log.warning("usage for %s never became available", generation_id)


def summary() -> dict:
    """Usage for today, the last 7 days and all time: per model and kind, plus totals."""
    now = time.time()
    midnight = _midnight(now)
    out = {}
    for name, since in (("today", midnight), ("week", now - 7 * 86400), ("all", 0.0)):
        rows = progress.usage_summary(since)
        out[name] = {"rows": rows, "cost": sum(r["cost"] for r in rows), "calls": sum(r["calls"] for r in rows),
                     "pending": sum(r["pending"] for r in rows)}
    out["limits"] = {g: {"used": used_today(g), "limit": limit(g)} for g in GROUPS}
    return out
