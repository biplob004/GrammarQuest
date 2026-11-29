"""End to end through the API, on a throwaway database."""
import pytest
from fastapi.testclient import TestClient

from backend import progress


@pytest.fixture()
def client(tmp_path, monkeypatch):
    monkeypatch.setattr(progress, "DB", tmp_path / "test.db")
    monkeypatch.setattr(progress, "_migrated", False)
    monkeypatch.setenv("LOGIN_PASS", "")                # no password unless a test sets one
    monkeypatch.setenv("COURSE_LOCK_ENABLED", "true")
    from backend.main import app
    return TestClient(app)


def test_play_a_round_and_unlock(client, monkeypatch):
    from backend import main
    monkeypatch.setattr(main, "STATUS_BOSS_ONLY_FROM", 0)   # only boss rounds count for passing
    from backend import llm
    monkeypatch.setattr(llm, "configured", lambda: False)  # closed questions only in this round
    assert client.post("/api/login", json={"name": "Tester"}).status_code == 200
    h = {"X-User": "Tester"}
    course = client.get("/api/course", headers=h).json()
    first = course["levels"][0]["units"][0]
    assert first["id"] == "1.1" and first["unlocked"] and first["status"] == 0
    assert not course["levels"][0]["units"][1]["unlocked"]
    unit = client.get("/api/units/1.1", headers=h).json()
    assert unit["steps"]["hook"] and unit["steps"]["compare"]
    ex = client.get("/api/units/1.1/examples?n=8", headers=h).json()
    assert len(ex["items"]) == 8 and ex["items"][0]["s"]["tokens"]
    rnd = client.post("/api/units/1.1/round", headers=h).json()
    assert len(rnd["items"]) == 10 and rnd["spares"]
    results = []
    for i, q in enumerate(rnd["items"]):
        ok = i < 8
        a = client.post("/api/answer", headers=h, json={"gid": q["gid"], "correct": ok}).json()
        results.append({"gid": q["gid"], "correct": ok})
    done = client.post("/api/rounds", headers=h, json={"kind": "practice", "results": results}).json()
    assert done["units"]["1.1"] == {"before": 0, "after": 0}      # practice rounds are extra: no stars
    done = client.post("/api/rounds", headers=h, json={"kind": "exam", "results": results}).json()
    assert done["units"]["1.1"] == {"before": 0, "after": 1}      # 8 of 10 in the exam passes
    assert done["unlocked"] == ["1.2"]
    assert done["profile"]["answered"] == 10
    mistakes = client.get("/api/mistakes", headers=h).json()["items"]
    assert len(mistakes) == 2


def test_needs_login(client):
    assert client.get("/api/course").status_code == 401


def test_time_is_tracked_and_clamped(client):
    client.post("/api/login", json={"name": "Timer"})
    h = {"X-User": "Timer"}
    for s in (15, 15, 500):                      # 500 is clamped to 60
        assert client.post("/api/time", headers=h, json={"unit": "1.1", "kind": "practice", "seconds": s}).status_code == 200
    client.post("/api/time", headers=h, json={"unit": "1.1", "kind": "hook", "seconds": 20})
    assert client.post("/api/time", headers=h, json={"unit": "1.1", "kind": "Not a step!", "seconds": 5}).status_code == 400
    t = client.get("/api/time", headers=h).json()
    assert t["units"]["1.1"] == {"practise": 90, "hook": 20} and t["today"] == 110


def test_chat_needs_a_question(client):
    client.post("/api/login", json={"name": "Asker"})
    h = {"X-User": "Asker"}
    r = client.post("/api/chat", headers=h, json={"unit": "1.1", "messages": []})
    assert r.status_code in (400, 503)
    assert client.post("/api/chat", json={"unit": "1.1", "messages": [{"role": "user", "content": "hi"}]}).status_code == 401


def test_speak_needs_text(client):
    client.post("/api/login", json={"name": "Talker"})
    h = {"X-User": "Talker"}
    assert client.post("/api/speak/parts", headers=h, json={"text": "  "}).status_code == 400
    assert client.post("/api/speak", headers=h, json={"text": "Hi", "lang": "xx"}).status_code == 400
    parts = client.post("/api/speak/parts", headers=h, json={"text": "Good. यह noun है।"}).json()["parts"]
    assert [p["lang"] for p in parts] == ["en", "hi"]


def test_live_tts_splits_by_language():
    from backend.live_tts import chunks
    assert chunks("**Email** is a noun here.\nयहाँ email noun है।") == [("Email is a noun here.", "en"), ("यहाँ email noun है।", "hi")]


def test_learn_teaches_before_asking(client):
    client.post("/api/login", json={"name": "Tester"})
    h = {"X-User": "Tester"}
    assert client.post("/api/units/1.1/session", headers=h).status_code in (404, 405)   # no guided session
    from backend import content
    for uid in content.units():
        t = client.get(f"/api/units/{uid}", headers=h).json()["teach"]
        assert t["intro"]["hi"]["audio"] and "lines" not in t["intro"]
        assert t["samples"] and t["find"]
        for x in t["samples"] + t["find"]:
            assert x["why"] and x["hi"]["audio"] and x["s"]["audio"] is None   # only Hindi is spoken
            for i, w in x["why"].items():
                assert x["s"]["tokens"][int(i)].get("tag") and w["text"] and w["audio"]
        assert all(any(tk.get("tag") == f["find"] for tk in f["s"]["tokens"]) for f in t["find"])


def test_every_question_says_what_it_asks(client):
    from backend import content
    for u in content.units().values():
        for q in u.practice:
            d = content.question_payload(u, q)
            assert d["task_en"]["do"] and d["task_hi"]["text"], q.id


def test_rounds_have_no_writing_task(client, monkeypatch):
    from backend import llm
    monkeypatch.setattr(llm, "configured", lambda: True)
    client.post("/api/login", json={"name": "Tester"})
    h = {"X-User": "Tester"}
    r = client.post("/api/units/1.1/round", headers=h).json()
    assert len(r["items"]) == 10 and all(q["type"] != "write" for q in r["items"])


def test_ai_check_gets_the_full_question_context(client, monkeypatch):
    from backend import content, llm
    seen = {}

    async def fake_check(task, concept, answer, references=None, context=""):
        seen.update(task=task, concept=concept, answer=answer, references=references, context=context)
        return llm.Feedback(correct=False, followed_task=False, task_note="Write 3 sentences.", task_note_hi="तीन sentences लिखिए।",
                            score=40, near_miss=False, mistakes=[], improved_version="", tip="", tip_hi="")
    monkeypatch.setattr(llm, "configured", lambda: True)
    monkeypatch.setattr(llm, "check", fake_check)
    q = next(q for q in content.units()["1.2"].practice if q.id == "fix-05")
    r = client.post("/api/check", json={"gid": "1.2/fix-05", "answer": "I didn't sleep nice last night."}).json()
    assert r["task_note"] and not r["followed_task"]
    assert "Unit 1.2" in seen["context"] and "Type the corrected sentence" in seen["context"]
    assert "sleep good" in seen["task"] and seen["references"] == q.accept and seen["answer"] == "I didn't sleep nice last night."


def test_english_sentences_are_never_spoken():
    from backend import content
    assert all(lang == "hi" for _, lang in content.speakables())
    for u in content.units().values():
        for q in u.practice:
            d = content.question_payload(u, q)
            for k in ("s", "a", "b"):
                if isinstance(d.get(k), dict):
                    assert d[k]["audio"] is None, q.id


def test_usage_is_recorded_and_summed(client):
    from types import SimpleNamespace
    from backend import usage
    client.post("/api/login", json={"name": "Tester"})
    before = client.get("/api/usage", headers={"X-User": "Tester"}).json()["all"]
    u = SimpleNamespace(prompt_tokens=120, completion_tokens=30, cost=0.0004, model_extra={})
    usage.from_completion("check", "test/model", SimpleNamespace(usage=u))
    usage.from_generation("tts", "test/tts", None)      # cost not known yet (no generation id)
    after = client.get("/api/usage", headers={"X-User": "Tester"}).json()["all"]
    rows = {(r["model"], r["kind"]): r for r in after["rows"]}
    assert rows[("test/model", "check")]["tokens_in"] >= 120 and rows[("test/model", "check")]["cost"] >= 0.0004
    assert rows[("test/tts", "tts")]["pending"] >= 1
    assert after["calls"] == before["calls"] + 2


def test_daily_limits(client, monkeypatch):
    from backend import llm, usage
    client.post("/api/login", json={"name": "Tester"})
    h = {"X-User": "Tester"}
    monkeypatch.setattr(llm, "configured", lambda: True)
    monkeypatch.setenv("LLM_DAILY_LIMIT", "2")
    monkeypatch.setenv("TTS_DAILY_LIMIT", "1")
    calls = []

    async def fake_chat(system, context, messages):
        calls.append(1)
        usage.progress.add_usage("chat", "test/model", 1, 1, 0.0)
        return "ok"
    monkeypatch.setattr(llm, "_chat", fake_chat)
    body = {"unit": "1.1", "messages": [{"role": "user", "content": "hi"}]}
    assert client.post("/api/chat", headers=h, json=body).status_code == 200
    assert client.post("/api/chat", headers=h, json=body).status_code == 200
    r = client.post("/api/chat", headers=h, json=body)
    assert r.status_code == 429 and "सीमा" in r.json()["detail"] and len(calls) == 2

    from backend import live_tts
    monkeypatch.setattr(live_tts, "synthesize",
                        lambda t, lang, kind: usage.progress.add_usage(kind, "test/tts", 0, 0, None) and b"ID3")
    assert client.post("/api/speak", headers=h, json={"text": "नमस्ते", "lang": "hi"}).status_code == 200
    assert client.post("/api/speak", headers=h, json={"text": "नमस्ते", "lang": "hi"}).status_code == 429
    lim = client.get("/api/usage", headers=h).json()["limits"]
    assert lim == {"tts": {"used": 1, "limit": 1}, "llm": {"used": 2, "limit": 2}}
    st = client.get("/api/limits", headers=h).json()
    assert st["tts"]["reached"] and st["llm"]["reached"] and "सीमा" in st["llm"]["message"]


def test_password_login(client, monkeypatch):
    from backend import auth
    monkeypatch.setenv("LOGIN_PASS", "secret-123")
    monkeypatch.setattr(auth, "_fails", {})
    h = {"X-User": "Tester"}
    assert client.get("/api/auth").json() == {"required": True, "ok": False}
    assert client.get("/api/users").status_code == 401                  # strangers see nothing
    assert client.post("/api/check", json={"answer": "x"}).status_code == 401
    assert client.get("/api/audio/whatever.mp3").status_code == 401
    assert client.post("/api/login", json={"name": "Tester", "password": "nope"}).status_code == 401
    assert client.get("/api/course", headers=h).status_code == 401      # the X-User header alone is not enough
    r = client.post("/api/login", json={"name": "Tester", "password": "secret-123"})
    assert r.status_code == 200 and auth.COOKIE in r.cookies
    assert client.get("/api/auth").json() == {"required": True, "ok": True}
    assert client.get("/api/course", headers=h).status_code == 200
    assert client.post("/api/login", json={"name": "Second"}).status_code == 200   # switching player: no password again
    monkeypatch.setenv("LOGIN_PASS", "changed")                         # a new password signs everyone out
    assert client.get("/api/course", headers=h).status_code == 401


def test_password_guessing_is_blocked(client, monkeypatch):
    from backend import auth
    monkeypatch.setenv("LOGIN_PASS", "secret-123")
    monkeypatch.setattr(auth, "_fails", {})
    for _ in range(auth.MAX_FAILS):
        assert client.post("/api/login", json={"name": "T", "password": "bad"}).status_code == 401
    r = client.post("/api/login", json={"name": "T", "password": "secret-123"})
    assert r.status_code == 429                                           # even the right one, while blocked


def test_course_lock_can_be_turned_off(client, monkeypatch):
    client.post("/api/login", json={"name": "Tester"})
    h = {"X-User": "Tester"}

    def units():
        return {u["id"]: u for lvl in client.get("/api/course", headers=h).json()["levels"]
                for u in lvl["units"] if u["available"]}
    us = units()
    assert us["1.1"]["unlocked"] and not us["1.2"]["unlocked"]           # locked by default
    monkeypatch.setenv("COURSE_LOCK_ENABLED", "false")
    assert all(u["unlocked"] for u in units().values())
    assert client.get("/api/units/1.3", headers=h).json()["status"]["unlocked"]
