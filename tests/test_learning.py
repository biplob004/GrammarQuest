"""Teaching rules: Leitner boxes, round building, passing, unlocks."""
import random

from backend import learning as L

NOW = 1_800_000_000.0


def cands(unit, n, types=("job", "gap", "fix", "highlight")):
    return [L.Cand(f"{unit}/q{i}", unit, types[i % len(types)], f"s{i % 7}") for i in range(n)]


def test_boxes():
    assert L.next_box(0, True, True, NOW) == (1, NOW + L.DAY)
    assert L.next_box(3, True, True, NOW) == (4, NOW + 21 * L.DAY)
    assert L.next_box(5, True, True, NOW)[0] == 5
    assert L.next_box(4, False, True, NOW) == (1, NOW + L.DAY)
    assert L.next_box(2, True, False, NOW) == (2, NOW + L.DAY)  # a lucky guess doesn't move up


def test_round_is_ten_distinct_and_mixed():
    picked, spares = L.build_round(cands("1.1", 100), [], {}, NOW, random.Random(1))
    assert len(picked) == 10 and len({c.gid for c in picked}) == 10
    assert max(sum(c.type == t for c in picked) for t in {c.type for c in picked}) <= 4
    assert spares and not {c.gid for c in spares} & {c.gid for c in picked}


def test_missed_and_due_come_first():
    bank = cands("1.1", 100)
    states = {c.gid: {"last_right": 1, "due": NOW + 9 * L.DAY} for c in bank}
    states["1.1/q5"] = {"last_right": 0, "due": NOW + L.DAY}      # missed
    states["1.1/q6"] = {"last_right": 1, "due": NOW - 10}         # due
    picked, _ = L.build_round(bank, [], states, NOW, random.Random(2))
    assert {"1.1/q5", "1.1/q6"} <= {c.gid for c in picked}


def test_interleaves_earlier_units():
    picked, _ = L.build_round(cands("1.2", 100), cands("1.1", 100), {}, NOW, random.Random(3))
    assert sum(c.unit == "1.1" for c in picked) == 3


def test_review_only_due_seen_items():
    bank = cands("1.1", 10)
    states = {"1.1/q1": {"due": NOW - 5}, "1.1/q2": {"due": NOW + 5 * L.DAY}}
    assert [c.gid for c in L.due_review(bank, states, NOW)] == ["1.1/q1"]


def test_exam_pass_then_master_days_later():
    r = lambda right, ts, total=50, **k: {"right": right, "total": total, "ts": ts, **k}
    assert L.unit_status([]) == L.NEW
    assert L.unit_status([r(39, NOW)]) == L.NEW
    assert L.unit_status([r(40, NOW)]) == L.PASSED
    assert L.unit_status([r(40, NOW), r(50, NOW + L.DAY)]) == L.PASSED        # too soon to master
    assert L.unit_status([r(40, NOW), r(44, NOW + 3 * L.DAY)]) == L.PASSED    # 44 isn't enough
    assert L.unit_status([r(40, NOW), r(45, NOW + 3 * L.DAY)]) == L.MASTERED
    assert L.unit_status([r(40, NOW), r(45, NOW + 3 * L.DAY), r(0, NOW + 9 * L.DAY)]) == L.MASTERED  # never goes down
    assert L.unit_status([r(3, NOW, total=5, legacy=True)]) == L.PASSED       # old rounds: old 60% rule


def test_exam_covers_every_card():
    bank = cands("1.1", 100, types=("job", "gap", "fix", "highlight", "sort"))   # exam is 50 of these
    pools = [[c for c in bank if c.type == t] for t in ("job", "gap", "fix", "highlight", "sort")]
    exam = L.build_exam(pools, bank, {}, NOW, random.Random(3))
    assert len(exam) == L.EXAM_SIZE and len({c.gid for c in exam}) == L.EXAM_SIZE
    assert {c.type for c in exam} == {"job", "gap", "fix", "highlight", "sort"}


def test_unlocks_follow_passing():
    order = ["1.1", "1.2", "1.3"]
    assert L.unlocked(order, {}) == {"1.1"}
    assert L.unlocked(order, {"1.1": 1}) == {"1.1", "1.2"}
    assert L.unlocked(order, {"1.1": 2, "1.2": 0, "1.3": 3}) == {"1.1", "1.2"}


def test_daily_goal_needs_time_in_every_part():
    g = L.daily_goal({"concept": 600, "hook": 300, "notice": 540, "practise": 900, "review": 540, "produce": 720})
    assert g["done"] and g["progress"] == 1.0                  # 15 min learn, 9 examples, 36 practise (writing counts)
    g = L.daily_goal({"practise": 3600})                       # an hour of practice alone isn't the goal
    assert not g["done"] and [p["done"] for p in g["parts"]] == [False, False, True]
    assert g["progress"] == round(36 * 60 / (60 * 60), 3)


def test_streak_counts_goal_days_and_today_never_breaks_it():
    import datetime as dt
    mon = dt.date(2026, 3, 2)
    day = lambda i: mon + dt.timedelta(days=i)
    s = L.streak({day(0), day(1)}, day(2), day(0))
    assert s["streak"] == 2 and not s["counted_today"]
    s = L.streak({day(0), day(1), day(2)}, day(2), day(0))
    assert s["streak"] == 3 and s["week"][:3] == [True, True, True] and s["week_done"] == 3
    assert L.streak({day(0), day(2)}, day(3), day(0))["streak"] == 1   # day 1 missed, no freeze yet


def test_full_week_earns_a_freeze_that_covers_a_missed_day():
    import datetime as dt
    mon = dt.date(2026, 3, 2)
    day = lambda i: mon + dt.timedelta(days=i)
    week = {day(i) for i in range(7)}
    s = L.streak(week | {day(8)}, day(8), day(0))              # skip next Monday, play Tuesday
    assert s["streak"] == 8 and s["freezes"] == 0 and s["week_frozen"][0]
    assert L.streak(week | {day(9)}, day(9), day(0))["streak"] == 1   # two missed days: one freeze isn't enough


def test_strength_fades_when_due():
    bank = [L.Cand("1.2/a", "1.2", "job", "job:adj"), L.Cand("1.2/b", "1.2", "fix", "fix:adj"),
            L.Cand("1.2/c", "1.2", "gap", "gap:well")]
    fresh = {"1.2/a": {"box": 5, "last_right": 1, "due": NOW + L.DAY}, "1.2/b": {"box": 5, "last_right": 1, "due": NOW + L.DAY}}
    s = {x["key"]: x for x in L.strength(bank, fresh, NOW)}
    assert s["adj"]["strength"] == 1.0 and s["adj"]["n"] == 2 and s["gap"]["strength"] == 0
    due = {k: {**v, "due": NOW - 1} for k, v in fresh.items()}
    assert {x["key"]: x for x in L.strength(bank, due, NOW)}["adj"]["strength"] == 0.5


def test_gems_are_rare_but_turn_up():
    bank = cands("1.1", 100) + [L.Cand(f"1.1/g{i}", "1.1", "fix", "fix:v", gem=True) for i in range(5)]
    with_gem = 0
    for seed in range(200):
        picked, spares = L.build_round(bank, [], {}, NOW, random.Random(seed))
        n = sum(c.gem for c in picked)
        assert n <= 1 and not any(c.gem for c in spares)
        with_gem += n
    assert 40 < with_gem < 120                      # about GEM_CHANCE of rounds


def test_a_missed_gem_comes_back_like_any_question():
    bank = cands("1.1", 100) + [L.Cand("1.1/g0", "1.1", "fix", "fix:v", gem=True)]
    states = {"1.1/g0": {"last_right": 0, "due": NOW + L.DAY}}
    picked, _ = L.build_round(bank, [], states, NOW, random.Random(1))
    assert "1.1/g0" in {c.gid for c in picked}


def test_delayed_recall_counts_only_answers_after_a_gap():
    t0 = NOW
    attempts = [("a", False, t0), ("a", True, t0 + 60),           # same day retry: not counted
                ("a", True, t0 + 4 * L.DAY),                       # 4 days later, right: counted
                ("b", True, t0), ("b", False, t0 + 3 * L.DAY)]     # 3 days later, missed: counted
    r = L.delayed_recall(attempts, t0 + 5 * L.DAY)
    assert (r["right"], r["total"]) == (1, 2)
    assert sum(w["total"] for w in r["weeks"]) == 2
