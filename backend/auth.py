"""The shared password (LOGIN_PASS in .env) that keeps strangers out.

Logging in with the right password gives the browser a signed cookie; every /api call except
the ones in OPEN needs it. The cookie proves the password once per browser, so switching player
on the same device does not ask again. Changing LOGIN_PASS signs every browser out.
Without LOGIN_PASS (local use) there is no password at all."""
from __future__ import annotations

import hashlib
import hmac
import os
import threading
import time

COOKIE = "gq_session"
MAX_AGE = 180 * 86400                 # seconds the browser stays signed in
OPEN = {"/api/login", "/api/status", "/api/auth"}
MAX_FAILS, FAIL_WINDOW = 5, 15 * 60   # wrong passwords per IP before a 15-minute block

_fails: dict[str, list[float]] = {}
_lock = threading.Lock()


def password() -> str:
    return (os.getenv("LOGIN_PASS") or "").strip()


def required() -> bool:
    return bool(password())


def token() -> str:
    return hmac.new(password().encode(), b"grammarquest-session-v1", hashlib.sha256).hexdigest()


def valid(cookie: str | None) -> bool:
    """True when no password is set, or the cookie was made with the current password."""
    return not required() or bool(cookie) and hmac.compare_digest(cookie, token())


def check_password(given: str) -> bool:
    return hmac.compare_digest(given.encode(), password().encode())


def blocked(ip: str) -> bool:
    now = time.time()
    with _lock:
        recent = [t for t in _fails.get(ip, []) if now - t < FAIL_WINDOW]
        _fails[ip] = recent
        return len(recent) >= MAX_FAILS


def failed(ip: str) -> None:
    with _lock:
        _fails.setdefault(ip, []).append(time.time())


def succeeded(ip: str) -> None:
    with _lock:
        _fails.pop(ip, None)
