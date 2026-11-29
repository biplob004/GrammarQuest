"""Teaching logic: review boxes, round building, passing and unlocks.

Pure functions (no database) so the rules are easy to test:
- Leitner boxes: right moves an item up a box (1, 3, 7, 21, 60 days), wrong sends it to box 1.
  A right answer marked as a guess stays in its box and comes back tomorrow.
- A practice round draws 10 items: due or missed ones first, then unseen, then known; types and
  skills are capped so a round stays mixed; about 3 in 10 come from earlier units once there
  are some; spares are sent along for in-round retries of missed items.
- A unit is Passed with 40 of 50 in its exam (one try a day; this opens the next unit), and Mastered
  with 45 of 50 at least 3 days after first passing. Computed from history, so it never goes down.
"""
from __future__ import annotations

import datetime as dt
import math
import random
from collections import Counter
from dataclasses import dataclass

DAY = 86400.0
INTERVAL_DAYS = {1: 1, 2: 3, 3: 7, 4: 21, 5: 60}
ROUND_SIZE = 10
EARLIER_SHARE = 0.3
GEM_CHANCE = 0.4   # chance that a round or session has one gem (a rare find) in it


def next_box(box: int, correct: bool, sure: bool, now: float) -> tuple[int, float]:
    """New (box, due) after an answer."""
    if not correct:
        return 1, now + DAY
    if not sure:
        b = max(1, box)
        return b, now + DAY
    b = min(5, box + 1)
    return b, now + INTERVAL_DAYS[b] * DAY


@dataclass
class Cand:
    gid: str
    unit: str
    type: str
    skill: str
    gem: bool = False


def _priority(c: Cand, states: dict, now: float) -> int:
    """0 = due or missed, 1 = unseen, 2 = known and not due."""
    st = states.get(c.gid)
    if st is None:
        return 1
    if not st.get("last_right") or (st.get("due") or 0) <= now:
        return 0
    return 2


def _pick(cands: list[Cand], states: dict, k: int, rng: random.Random, now: float) -> list[Cand]:
    pools: dict[int, list[Cand]] = {0: [], 1: [], 2: []}
    for c in cands:
        pools[_priority(c, states, now)].append(c)
    for p in pools.values():
        rng.shuffle(p)
    ordered = pools[0][:4] + pools[1] + pools[0][4:] + pools[2]
    type_cap = max(2, math.ceil(k / max(1, len({c.type for c in cands})) * 1.5))
    picked: list[Cand] = []
    types: Counter = Counter()
    skills: Counter = Counter()
    for strict in (True, False):  # first respect the caps, then fill up
        for c in ordered:
            if len(picked) >= k:
                break
            if c in picked:
                continue
            if strict and (types[c.type] >= type_cap or skills[c.skill] >= 2):
                continue
            picked.append(c)
            types[c.type] += 1
            skills[c.skill] += 1
    return picked


def _spread(items: list[Cand], rng: random.Random) -> list[Cand]:
    """Shuffle so the same question type doesn't come three times in a row."""
    rng.shuffle(items)
    for _ in range(3):
        for i in range(2, len(items)):
            if items[i].type == items[i - 1].type == items[i - 2].type:
                j = next((j for j in range(len(items)) if items[j].type != items[i].type
                          and (j < i - 2 or j > i)), None)
                if j is not None:
                    items[i], items[j] = items[j], items[i]
    return items


def _no_gems(cands: list[Cand], states: dict, now: float) -> list[Cand]:
    """Gems stay out of the normal draw (so they stay rare), except when missed or due."""
    return [c for c in cands if not c.gem or _priority(c, states, now) == 0]


def _add_gem(picked: list[Cand], cands: list[Cand], states: dict, now: float, rng: random.Random) -> list[Cand]:
    """Now and then, swap one question for a gem the player hasn't collected yet (unseen first)."""
    if any(c.gem for c in picked) or not picked or rng.random() >= GEM_CHANCE:
        return picked
    used = {c.gid for c in picked}
    gems = [c for c in cands if c.gem and c.gid not in used and not (states.get(c.gid) or {}).get("last_right")]
    if not gems:
        return picked
    unseen = [c for c in gems if c.gid not in states]
    gem = rng.choice(unseen or gems)
    # replace a question that wasn't due or missed
    k = next((j for j in range(len(picked) - 1, -1, -1) if _priority(picked[j], states, now) != 0), len(picked) - 1)
    return picked[:k] + [gem] + picked[k + 1:]


def build_round(current: list[Cand], earlier: list[Cand], states: dict, now: float,
                rng: random.Random, n: int = ROUND_SIZE, spares: int = 8) -> tuple[list[Cand], list[Cand]]:
    k_earlier = round(n * EARLIER_SHARE) if earlier else 0
    from_earlier = _pick(_no_gems(earlier, states, now), states, k_earlier, rng, now) if k_earlier else []
    main = _add_gem(_pick(_no_gems(current, states, now), states, n - len(from_earlier), rng, now), current, states, now, rng)
    picked = _spread(main + from_earlier, rng)
    used = {c.gid for c in picked}
    wanted_skills = {c.skill for c in main}
    rest = [c for c in _no_gems(current, states, now) if c.gid not in used]
    rng.shuffle(rest)
    rest.sort(key=lambda c: c.skill not in wanted_skills)
    return picked, rest[:spares]


def due_review(cands: list[Cand], states: dict, now: float, limit: int = 15, slack: float = 2 * 3600) -> list[Cand]:
    """Items due for review (oldest first). Only items the player has seen."""
    due = [c for c in cands if c.gid in states and (states[c.gid].get("due") or 0) <= now + slack]
    due.sort(key=lambda c: states[c.gid].get("due") or 0)
    return due[:limit]


NEW, PASSED, MASTERED = 0, 1, 2
EXAM_SIZE = 50
PASS_SHARE, MASTER_SHARE = 0.8, 0.9      # exam: 40 of 50 passes, 45 of 50 (3+ days later) masters
OLD_PASS, OLD_MASTER = 0.6, 0.8          # rounds from before the exam (old boss and practice rounds)
MASTER_GAP = 3 * DAY                     # mastering means still knowing it days later


def unit_status(rounds: list[dict]) -> int:
    """Passed: 40 of 50 in the unit's exam (this opens the next unit). Mastered: 45 of 50 in an exam at
    least 3 days after first passing. rounds: [{right, total, ts, legacy?}] for one unit; `legacy`
    rounds (from before the exam) are judged by the old 60% / 80% rule so nothing earned is lost.
    Computed from history, so it never goes down."""
    def ok(r, master):
        need = (OLD_MASTER if master else OLD_PASS) if r.get("legacy") else (MASTER_SHARE if master else PASS_SHARE)
        return r["total"] and r["right"] / r["total"] >= need
    passed = [r["ts"] for r in rounds if ok(r, False)]
    if not passed:
        return NEW
    first = min(passed)
    return MASTERED if any(ok(r, True) and r["ts"] >= first + MASTER_GAP for r in rounds) else PASSED


def build_exam(card_pools: list[list[Cand]], unit: list[Cand], states: dict, now: float,
               rng: random.Random, n: int = EXAM_SIZE) -> list[Cand]:
    """The unit exam: one question on each lesson card's skills, the rest from the whole unit.
    Missed and due questions come first; no gems (the exam stays even)."""
    plain = [c for c in unit if not c.gem]
    picked: list[Cand] = []
    for pool in card_pools:
        got = _pick([c for c in pool if not c.gem and c not in picked], states, 1, rng, now)
        picked += got[: max(0, n - len(picked))]
    picked += _pick([c for c in plain if c not in picked], states, n - len(picked), rng, now)
    return _spread(picked, rng)


def unlocked(order: list[str], status: dict[str, int]) -> set[str]:
    """A unit opens when the unit before it is passed."""
    out: set[str] = set()
    for i, uid in enumerate(order):
        if i == 0 or status.get(order[i - 1], 0) >= PASSED:
            out.add(uid)
        else:
            break
    return out


# ---------------- the daily goal and the streak ----------------

# The daily goal is time in each part, not just answers: about an hour, spread over learning,
# examples, practice and writing. Only active time counts (tab in front, input in the last minute).
GOAL = [("learn", "Learn", 15), ("notice", "Examples", 9), ("practise", "Practise", 36)]   # practise includes writing and the exam

# recorded time kinds (step ids, old names, the session's beats) → goal part
GOAL_PART = {"learn": "learn", "rules": "learn", "hook": "learn", "concept": "learn", "compare": "learn", "session": "learn",
             "notice": "notice", "examples": "notice",
             "practise": "practise", "practice": "practise", "review": "practise", "mistakes": "practise",
             "produce": "practise", "writing": "practise", "exam": "practise"}

DAY_MIN = 8                       # before the goal existed, a day counted with this many answers
GOAL_START = dt.date(2026, 11, 30)
WEEK_TARGET = 5                   # days a week; a full week earns a freeze
MAX_FREEZES = 2


def goal_seconds(by_kind: dict[str, int]) -> dict[str, int]:
    out = {k: 0 for k, _, _ in GOAL}
    for kind, sec in by_kind.items():
        part = GOAL_PART.get(kind)
        if part:
            out[part] += sec
    return out


def daily_goal(by_kind: dict[str, int]) -> dict:
    """Progress on today's goal from active seconds per recorded kind."""
    have = goal_seconds(by_kind)
    parts = [{"key": k, "label": label, "need": m * 60, "have": min(have[k], m * 60), "done": have[k] >= m * 60}
             for k, label, m in GOAL]
    need = sum(p["need"] for p in parts)
    return {"parts": parts, "done": all(p["done"] for p in parts),
            "progress": round(sum(p["have"] for p in parts) / need, 3), "minutes": round(sum(have.values()) / 60)}


def streak(counted: set[dt.date], today: dt.date, first: dt.date | None = None) -> dict:
    """The streak, from the days that counted (the daily goal was met).

    A week (Mon–Sun) with WEEK_TARGET counted days earns a freeze (at most MAX_FREEZES are kept);
    a freeze covers one missed day so the streak survives. Today never breaks the streak: it only
    adds to it once it counts. `first` is the first day the player did anything.
    """
    frozen: set[dt.date] = set()
    run = freezes = 0
    if first:
        d = first
        while d < today:
            if d in counted:
                run += 1
            elif run and freezes:
                freezes -= 1
                frozen.add(d)
            else:
                run = 0
            if d.weekday() == 6:  # Sunday closes a week
                monday = d - dt.timedelta(days=6)
                if sum((monday + dt.timedelta(days=i)) in counted for i in range(7)) >= WEEK_TARGET:
                    freezes = min(MAX_FREEZES, freezes + 1)
            d += dt.timedelta(days=1)
    if today in counted:
        run += 1
    monday = today - dt.timedelta(days=today.weekday())
    week = [monday + dt.timedelta(days=i) for i in range(7)]
    return {"streak": run, "freezes": freezes, "counted_today": today in counted,
            "week": [d in counted for d in week], "week_frozen": [d in frozen for d in week],
            "week_done": sum(d in counted for d in week), "week_target": WEEK_TARGET}


def skill_group(skill: str) -> str:
    """Skills grouped for the memory map: by the word job they test ("job:adj", "fix:adj" → "adj"),
    otherwise by kind of task ("gap", "pair", "order"…)."""
    kind, _, rest = skill.partition(":")
    return rest if kind in ("job", "highlight", "fix") and rest else kind


def strength(cands: list[Cand], states: dict, now: float) -> list[dict]:
    """How well each skill group is held in memory, 0..1: the average Leitner box of the questions
    met so far (n and seen say how much of the bank that is). An item that is due, or was last
    missed, counts half: memory fades until it is reviewed."""
    total: Counter = Counter()
    held: dict[str, list[float]] = {}
    for c in cands:
        g = skill_group(c.skill)
        total[g] += 1
        st = states.get(c.gid)
        if st:
            v = min(5, st.get("box") or 0) / 5
            if not st.get("last_right") or (st.get("due") or 0) <= now:
                v /= 2
            held.setdefault(g, []).append(v)
    out = [{"key": g, "strength": round(sum(held.get(g, [])) / len(held[g]), 3) if g in held else 0.0,
            "n": n, "seen": len(held.get(g, []))} for g, n in total.items()]
    return sorted(out, key=lambda x: -x["n"])


RECALL_GAP = 3 * DAY


def delayed_recall(attempts: list[tuple[str, bool, float]], now: float, weeks: int = 6) -> dict:
    """Long-term memory, the number that says whether the course works: of the answers given at
    least RECALL_GAP after the previous try at the same question, how many were right.
    attempts: (gid, correct, ts) in time order. Returns overall and per week (oldest first)."""
    last: dict[str, float] = {}
    week0 = dt.date.fromtimestamp(now)
    week0 -= dt.timedelta(days=week0.weekday())
    starts = [week0 - dt.timedelta(weeks=i) for i in range(weeks - 1, -1, -1)]
    per = {s: [0, 0] for s in starts}
    right = total = 0
    for gid, correct, ts in attempts:
        prev = last.get(gid)
        last[gid] = ts
        if prev is None or ts - prev < RECALL_GAP:
            continue
        right += int(correct)
        total += 1
        d = dt.date.fromtimestamp(ts)
        w = d - dt.timedelta(days=d.weekday())
        if w in per:
            per[w][0] += int(correct)
            per[w][1] += 1
    return {"right": right, "total": total, "gap_days": int(RECALL_GAP / DAY),
            "weeks": [{"start": s.isoformat(), "right": r, "total": t} for s, (r, t) in per.items()]}
