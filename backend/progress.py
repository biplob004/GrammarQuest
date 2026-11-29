"""SQLite store: players (simple username login), every answer, and an activity log."""
from __future__ import annotations

import datetime as dt
import os
import re
import sqlite3
import time
import unicodedata
from contextlib import closing
from pathlib import Path

from . import learning

# PROGRESS_DB lets test runs use a scratch database instead of the learner's own progress
DB = Path(os.getenv("PROGRESS_DB") or Path(__file__).resolve().parent.parent / "progress.db")


_migrated = False


def _connect() -> sqlite3.Connection:
    global _migrated
    c = sqlite3.connect(DB)
    c.row_factory = sqlite3.Row
    c.execute("PRAGMA foreign_keys = ON")
    if not _migrated:
        _migrate(c)
        _migrated = True
    return c


def _migrate(c: sqlite3.Connection) -> None:
    """Create or upgrade the schema. Only ever adds tables, columns and indexes."""
    c.executescript("""
        CREATE TABLE IF NOT EXISTS users(
            id INTEGER PRIMARY KEY,
            name TEXT NOT NULL UNIQUE COLLATE NOCASE,
            created REAL NOT NULL,
            last_seen REAL NOT NULL);
        CREATE TABLE IF NOT EXISTS attempts(
            id INTEGER PRIMARY KEY, chapter TEXT, section TEXT, item_id TEXT,
            correct INTEGER, answer TEXT, expected TEXT, note TEXT, ts REAL,
            user_id INTEGER REFERENCES users(id));
        CREATE TABLE IF NOT EXISTS item_state(
            user_id INTEGER NOT NULL REFERENCES users(id),
            item_id TEXT NOT NULL,              -- "1.1/job-mix-01"
            unit TEXT NOT NULL,
            box INTEGER NOT NULL DEFAULT 0,     -- Leitner box 1-5 (0 = never answered right)
            due REAL,                           -- when it should be reviewed next
            seen INTEGER NOT NULL DEFAULT 0,
            right INTEGER NOT NULL DEFAULT 0,
            last REAL, last_right INTEGER,
            PRIMARY KEY (user_id, item_id));
        CREATE TABLE IF NOT EXISTS rounds(
            id INTEGER PRIMARY KEY,
            user_id INTEGER NOT NULL REFERENCES users(id),
            unit TEXT NOT NULL, kind TEXT NOT NULL,
            right INTEGER NOT NULL, total INTEGER NOT NULL, ts REAL NOT NULL);
        CREATE TABLE IF NOT EXISTS time_spent(
            user_id INTEGER NOT NULL REFERENCES users(id),
            unit TEXT NOT NULL, kind TEXT NOT NULL, day TEXT NOT NULL,
            seconds INTEGER NOT NULL DEFAULT 0,
            PRIMARY KEY (user_id, unit, kind, day));
        CREATE TABLE IF NOT EXISTS activity(
            id INTEGER PRIMARY KEY,
            user_id INTEGER NOT NULL REFERENCES users(id),
            kind TEXT NOT NULL, detail TEXT NOT NULL DEFAULT '', ts REAL NOT NULL);
        CREATE TABLE IF NOT EXISTS ai_usage(        -- one row per paid AI call (whole app, not per learner)
            id INTEGER PRIMARY KEY, ts REAL NOT NULL,
            kind TEXT NOT NULL,                     -- check, chat, tts (course clip), tts-chat (spoken reply)
            model TEXT NOT NULL,
            tokens_in INTEGER NOT NULL DEFAULT 0, tokens_out INTEGER NOT NULL DEFAULT 0,
            cost REAL,                              -- US dollars; NULL until OpenRouter reports it
            generation_id TEXT);
    """)
    if "user_id" not in {r["name"] for r in c.execute("PRAGMA table_info(attempts)")}:
        c.execute("ALTER TABLE attempts ADD COLUMN user_id INTEGER REFERENCES users(id)")
    c.execute("CREATE INDEX IF NOT EXISTS attempts_by_user ON attempts(user_id, chapter, item_id, ts)")
    c.execute("CREATE INDEX IF NOT EXISTS activity_by_user ON activity(user_id, ts)")
    c.execute("CREATE INDEX IF NOT EXISTS state_due ON item_state(user_id, due)")
    c.execute("CREATE INDEX IF NOT EXISTS rounds_by_user ON rounds(user_id, unit, ts)")
    c.execute("CREATE INDEX IF NOT EXISTS usage_by_time ON ai_usage(ts)")
    c.commit()


def _clean(name: str) -> str:
    return " ".join(name.split())


def _valid(name: str) -> bool:
    """1–24 characters: letters or digits in any script (Hindi vowel signs count),
    with spaces, dots, dashes or apostrophes allowed between them."""
    def letter(ch: str) -> bool:
        return ch.isalnum() or unicodedata.category(ch).startswith("M")
    return 1 <= len(name) <= 24 and letter(name[0]) and letter(name[-1]) \
        and all(letter(ch) or ch in " .'-" for ch in name)


# ---------------- players ----------------

def login(name: str) -> dict:
    """Log in by name, creating the player on first use. No password: this is a local app."""
    name = _clean(name)
    if not _valid(name):
        raise ValueError("Use 1–24 letters or numbers (spaces, dots, dashes and apostrophes allowed inside).")
    now = time.time()
    with closing(_connect()) as c, c:
        row = c.execute("SELECT id, name FROM users WHERE name = ?", (name,)).fetchone()
        claimed = 0
        if row is None:
            first = c.execute("SELECT COUNT(*) FROM users").fetchone()[0] == 0
            uid = c.execute("INSERT INTO users(name, created, last_seen) VALUES (?, ?, ?)", (name, now, now)).lastrowid
            if first:  # answers saved before logins existed belong to the first player
                claimed = c.execute("UPDATE attempts SET user_id = ? WHERE user_id IS NULL", (uid,)).rowcount
        else:
            uid, name = row["id"], row["name"]
            c.execute("UPDATE users SET last_seen = ? WHERE id = ?", (now, uid))
        c.execute("INSERT INTO activity(user_id, kind, detail, ts) VALUES (?, 'login', '', ?)", (uid, now))
    return {"name": name, "new": row is None, "claimed": claimed}


def user_id(name: str) -> int | None:
    with closing(_connect()) as c:
        row = c.execute("SELECT id FROM users WHERE name = ?", (_clean(name),)).fetchone()
    return row["id"] if row else None


def users() -> list[dict]:
    with closing(_connect()) as c:
        return [dict(r) for r in c.execute("SELECT name, last_seen FROM users ORDER BY last_seen DESC")]


def log_activity(uid: int, kind: str, detail: str = "") -> None:
    with closing(_connect()) as c, c:
        c.execute("INSERT INTO activity(user_id, kind, detail, ts) VALUES (?, ?, ?, ?)",
                  (uid, kind[:40], detail[:300], time.time()))
        c.execute("UPDATE users SET last_seen = ? WHERE id = ?", (time.time(), uid))


def activity(uid: int, limit: int = 50) -> list[dict]:
    with closing(_connect()) as c:
        return [dict(r) for r in c.execute(
            "SELECT kind, detail, ts FROM activity WHERE user_id = ? ORDER BY ts DESC LIMIT ?", (uid, limit))]


# ---------------- answers ----------------

def record(uid: int, chapter: str, section: str, item_id: str, correct: bool,
           answer: str = "", expected: str = "", note: str = "") -> None:
    with closing(_connect()) as c, c:
        c.execute("INSERT INTO attempts(user_id, chapter, section, item_id, correct, answer, expected, note, ts)"
                  " VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
                  (uid, chapter, section, item_id, int(correct), answer, expected, note, time.time()))


_LATEST = """SELECT {cols} FROM attempts a
             WHERE a.user_id = ? {where}
               AND a.ts = (SELECT MAX(b.ts) FROM attempts b
                           WHERE b.user_id = a.user_id AND b.chapter = a.chapter AND b.item_id = a.item_id)"""


def summary(uid: int, chapter: str) -> dict:
    """Latest result per item, grouped by section, plus first/last practice time per section."""
    with closing(_connect()) as c:
        rows = c.execute(_LATEST.format(cols="section, item_id, correct", where="AND a.chapter = ?"),
                         (uid, chapter)).fetchall()
        times = c.execute("SELECT section, MIN(ts) first, MAX(ts) last FROM attempts"
                          " WHERE user_id = ? AND chapter = ? GROUP BY section", (uid, chapter)).fetchall()
    sections: dict[str, dict] = {}
    for r in rows:
        s = sections.setdefault(r["section"], {"done": 0, "correct": 0, "items": {}})
        s["done"] += 1
        s["correct"] += r["correct"]
        s["items"][r["item_id"]] = bool(r["correct"])
    for t in times:
        s = sections.setdefault(t["section"], {"done": 0, "correct": 0, "items": {}})
        s["first"], s["last"] = t["first"], t["last"]
    return sections


def mistakes(uid: int, chapter: str | None = None) -> list[dict]:
    """Items whose latest attempt was wrong."""
    where, args = "AND a.correct = 0", [uid]
    if chapter:
        where += " AND a.chapter = ?"
        args.append(chapter)
    q = _LATEST.format(cols="chapter, section, item_id, answer, expected, note, ts", where=where)
    with closing(_connect()) as c:
        return [dict(r) for r in c.execute(q + " ORDER BY a.ts DESC", args).fetchall()]


def reset(uid: int, chapter: str) -> None:
    with closing(_connect()) as c, c:
        c.execute("DELETE FROM attempts WHERE user_id = ? AND chapter = ?", (uid, chapter))


# ---------------- profile: answers, comebacks, daily goal, streak ----------------

def profile(uid: int) -> dict:
    with closing(_connect()) as c:
        rows = c.execute("SELECT chapter, item_id, correct, ts FROM attempts WHERE user_id = ? ORDER BY ts",
                         (uid,)).fetchall()
        name = c.execute("SELECT name FROM users WHERE id = ?", (uid,)).fetchone()["name"]
        written = c.execute("SELECT COUNT(*) FROM activity WHERE user_id = ? AND kind = 'produce'", (uid,)).fetchone()[0]
    last: dict[tuple[str, str], tuple[bool, dt.date]] = {}
    comebacks = 0
    counts: dict[dt.date, int] = {}
    today = dt.date.today()
    for r in rows:
        d = dt.date.fromtimestamp(r["ts"])
        counts[d] = counts.get(d, 0) + 1
        k = (r["chapter"], r["item_id"])
        prev = last.get(k)
        if r["correct"] and prev and not prev[0] and prev[1] < d:
            comebacks += 1   # right on a later day than a miss
        last[k] = (bool(r["correct"]), d)
    by_day = time_by_day(uid)
    goal_days = {d for d, kinds in by_day.items() if learning.daily_goal(kinds)["done"]}
    counted = set(goal_days)
    counted |= {d for d, n in counts.items() if d < learning.GOAL_START and n >= learning.DAY_MIN}
    first = min([*counts, *by_day], default=None)
    st = learning.streak(counted, today, first)
    goal = learning.daily_goal(by_day.get(today, {}))
    return {"name": name, "played_today": st["counted_today"], "answered": len(rows),
            "goal": goal, "goal_days": len(goal_days), "comebacks": comebacks, "written": written, **st}


def time_by_day(uid: int) -> dict[dt.date, dict[str, int]]:
    """Active seconds per day and recorded kind, across all units."""
    out: dict[dt.date, dict[str, int]] = {}
    with closing(_connect()) as c:
        for r in c.execute("SELECT day, kind, SUM(seconds) s FROM time_spent WHERE user_id = ? GROUP BY day, kind", (uid,)):
            d = out.setdefault(dt.date.fromisoformat(r["day"]), {})
            d[r["kind"]] = d.get(r["kind"], 0) + r["s"]
    return out


def today_attempts(uid: int) -> list[dict]:
    """Today's answers, each marked `new` when it was the first time that question was met."""
    start = dt.datetime.combine(dt.date.today(), dt.time()).timestamp()
    with closing(_connect()) as c:
        rows = c.execute("""SELECT a.chapter, a.item_id, a.correct, a.ts,
                                   NOT EXISTS (SELECT 1 FROM attempts b WHERE b.user_id = a.user_id
                                               AND b.item_id = a.item_id AND b.ts < ?) AS new
                            FROM attempts a WHERE a.user_id = ? AND a.ts >= ? ORDER BY a.ts""",
                         (start, uid, start)).fetchall()
    return [dict(r) for r in rows]


def today_activity(uid: int, kind: str) -> list[str]:
    start = dt.datetime.combine(dt.date.today(), dt.time()).timestamp()
    with closing(_connect()) as c:
        return [r["detail"] for r in c.execute(
            "SELECT detail FROM activity WHERE user_id = ? AND kind = ? AND ts >= ?", (uid, kind, start))]


# ---------------- review state (Leitner boxes) and rounds ----------------

def states(uid: int, unit: str | None = None) -> dict[str, dict]:
    q, args = "SELECT * FROM item_state WHERE user_id = ?", [uid]
    if unit:
        q += " AND unit = ?"
        args.append(unit)
    with closing(_connect()) as c:
        return {r["item_id"]: dict(r) for r in c.execute(q, args)}


def save_state(uid: int, gid: str, unit: str, box: int, due: float, correct: bool) -> dict:
    now = time.time()
    with closing(_connect()) as c, c:
        c.execute("""INSERT INTO item_state(user_id, item_id, unit, box, due, seen, right, last, last_right)
                     VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?)
                     ON CONFLICT(user_id, item_id) DO UPDATE SET
                       box = excluded.box, due = excluded.due, seen = seen + 1,
                       right = right + excluded.right, last = excluded.last, last_right = excluded.last_right""",
                  (uid, gid, unit, box, due, int(correct), now, int(correct)))
        return dict(c.execute("SELECT * FROM item_state WHERE user_id = ? AND item_id = ?", (uid, gid)).fetchone())


def recall(uid: int) -> dict:
    with closing(_connect()) as c:
        rows = c.execute("SELECT item_id, correct, ts FROM attempts WHERE user_id = ? ORDER BY ts", (uid,)).fetchall()
    return learning.delayed_recall([(r["item_id"], bool(r["correct"]), r["ts"]) for r in rows], time.time())


def set_box(uid: int, gid: str, box: int, due: float) -> None:
    with closing(_connect()) as c, c:
        c.execute("UPDATE item_state SET box = ?, due = ? WHERE user_id = ? AND item_id = ?", (box, due, uid, gid))


def ever_right(uid: int, gid: str) -> bool:
    with closing(_connect()) as c:
        return c.execute("SELECT 1 FROM attempts WHERE user_id = ? AND item_id = ? AND correct = 1 LIMIT 1",
                         (uid, gid)).fetchone() is not None


def add_round(uid: int, unit: str, kind: str, right: int, total: int) -> None:
    with closing(_connect()) as c, c:
        c.execute("INSERT INTO rounds(user_id, unit, kind, right, total, ts) VALUES (?, ?, ?, ?, ?, ?)",
                  (uid, unit, kind, right, total, time.time()))


def rounds(uid: int, unit: str | None = None) -> list[dict]:
    q, args = "SELECT unit, kind, right, total, ts FROM rounds WHERE user_id = ?", [uid]
    if unit:
        q += " AND unit = ?"
        args.append(unit)
    with closing(_connect()) as c:
        return [dict(r) for r in c.execute(q + " ORDER BY ts", args)]


# ---------------- time spent (learning / examples / practice / writing / review) ----------------

TIME_KIND = re.compile(r"^[a-z][a-z0-9_-]{0,23}$")  # a step id (hook, concept, practise…) or "review"
# time saved before it was recorded per step: groups that match one step are shown as that step
# ("learn" covered three steps, so it stays as it is)
OLD_KINDS = {"practice": "practise", "writing": "produce", "examples": "notice"}


def add_time(uid: int, unit: str, kind: str, seconds: int) -> None:
    """Add active seconds (the app sends a small beat at a time; anything odd is clamped)."""
    if not TIME_KIND.match(kind):
        raise ValueError("kind must be a short step id")
    seconds = max(0, min(int(seconds), 60))
    day = dt.date.today().isoformat()
    with closing(_connect()) as c, c:
        c.execute("""INSERT INTO time_spent(user_id, unit, kind, day, seconds) VALUES (?, ?, ?, ?, ?)
                     ON CONFLICT(user_id, unit, kind, day) DO UPDATE SET seconds = seconds + excluded.seconds""",
                  (uid, unit[:20], kind, day, seconds))


def time_summary(uid: int) -> dict:
    """{"units": {unit: {kind: seconds}}, "today": seconds, "total": seconds}"""
    today = dt.date.today().isoformat()
    out: dict = {"units": {}, "today": 0, "total": 0}
    with closing(_connect()) as c:
        for r in c.execute("SELECT unit, kind, day, seconds FROM time_spent WHERE user_id = ?", (uid,)):
            u = out["units"].setdefault(r["unit"], {})
            k = OLD_KINDS.get(r["kind"], r["kind"])
            u[k] = u.get(k, 0) + r["seconds"]
            out["total"] += r["seconds"]
            if r["day"] == today:
                out["today"] += r["seconds"]
    return out


# ---------------- AI usage and cost (backend/usage.py writes it) ----------------

def add_usage(kind: str, model: str, tokens_in: int, tokens_out: int, cost: float | None,
              generation_id: str | None = None) -> int:
    with _connect() as c:
        cur = c.execute("INSERT INTO ai_usage(ts, kind, model, tokens_in, tokens_out, cost, generation_id) "
                        "VALUES (?,?,?,?,?,?,?)", (time.time(), kind, model, tokens_in, tokens_out, cost, generation_id))
        return int(cur.lastrowid)


def set_usage(row: int, tokens_in: int, tokens_out: int, cost: float | None) -> None:
    with _connect() as c:
        c.execute("UPDATE ai_usage SET tokens_in = ?, tokens_out = ?, cost = ? WHERE id = ?",
                  (tokens_in, tokens_out, cost, row))


def usage_count(kinds: tuple[str, ...], since: float) -> int:
    """How many AI calls of these kinds were made since `since` (whole app)."""
    with _connect() as c:
        q = ",".join("?" * len(kinds))
        return int(c.execute(f"SELECT COUNT(*) FROM ai_usage WHERE ts >= ? AND kind IN ({q})",
                             (since, *kinds)).fetchone()[0])


def usage_summary(since: float = 0.0) -> list[dict]:
    """Per model and kind since `since`: calls, tokens in and out, cost, and calls whose cost is not known yet."""
    with _connect() as c:
        rows = c.execute(
            "SELECT model, kind, COUNT(*) AS calls, SUM(tokens_in) AS tokens_in, SUM(tokens_out) AS tokens_out, "
            "COALESCE(SUM(cost), 0) AS cost, SUM(cost IS NULL) AS pending FROM ai_usage WHERE ts >= ? "
            "GROUP BY model, kind ORDER BY cost DESC, calls DESC", (since,)).fetchall()
    return [dict(r) for r in rows]
