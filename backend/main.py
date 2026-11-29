from __future__ import annotations

import asyncio
import datetime as dt
import os
import random
import time
from pathlib import Path
from urllib.parse import unquote

from dotenv import load_dotenv
from fastapi import Depends, FastAPI, Header, HTTPException, Request
from fastapi.responses import FileResponse, JSONResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

ROOT = Path(__file__).resolve().parent.parent
load_dotenv(ROOT / ".env")

from . import audio, auth, content, learning, live_tts, llm, progress, usage  # noqa: E402

app = FastAPI(title="GrammarQuest")
content.load()  # validate all course content at startup: a broken file fails loudly here

LIMIT_MESSAGES = {
    "llm": "आज के लिए AI से सवाल पूछने की सीमा पूरी हो गई। कल फिर से पूछना।",
    "tts": "आज के लिए आवाज़ की सीमा पूरी हो गई। कल फिर से सुनना।",
}


@app.exception_handler(usage.LimitReached)
def limit_reached(_req, e: usage.LimitReached):
    """A daily AI limit is used up (see usage.quota): 429 with a message the learner can read."""
    return JSONResponse({"detail": LIMIT_MESSAGES.get(str(e), LIMIT_MESSAGES["llm"])}, status_code=429)


# ---------------- password and players ----------------

@app.middleware("http")
async def need_password(request: Request, call_next):
    """With LOGIN_PASS set, every API call needs the cookie from a password login (see auth.py)."""
    path = request.url.path
    if path.startswith("/api/") and path not in auth.OPEN and not auth.valid(request.cookies.get(auth.COOKIE)):
        return JSONResponse({"detail": "Log in first"}, status_code=401)
    return await call_next(request)


def current_user(x_user: str | None = Header(default=None)) -> int:
    """The logged-in player, from the X-User header (URL-encoded name)."""
    if not x_user:
        raise HTTPException(401, "Log in first")
    uid = progress.user_id(unquote(x_user))
    if uid is None:
        raise HTTPException(401, "Unknown player; log in again")
    return uid


class LoginIn(BaseModel):
    name: str
    password: str = ""


@app.get("/api/auth")
def auth_state(request: Request):
    """Whether a password is needed, and whether this browser has already given it."""
    return {"required": auth.required(), "ok": auth.valid(request.cookies.get(auth.COOKIE))}


@app.post("/api/login")
def login(body: LoginIn, request: Request):
    """Log in by name. With LOGIN_PASS set, the password is needed too, unless this browser
    already gave it (then it just switches player)."""
    ip = request.client.host if request.client else "?"
    if auth.required() and not auth.valid(request.cookies.get(auth.COOKIE)):
        if auth.blocked(ip):
            raise HTTPException(429, "Too many wrong passwords. Try again in 15 minutes. "
                                     "बहुत बार गलत पासवर्ड। 15 मिनट बाद फिर से कोशिश करो।")
        if not auth.check_password(body.password):
            auth.failed(ip)
            raise HTTPException(401, "Wrong password. पासवर्ड गलत है।")
        auth.succeeded(ip)
    try:
        player = progress.login(body.name)
    except ValueError as e:
        raise HTTPException(400, str(e))
    r = JSONResponse(player)
    if auth.required():
        r.set_cookie(auth.COOKIE, auth.token(), max_age=auth.MAX_AGE, httponly=True, samesite="lax",
                     secure=request.url.scheme == "https", path="/")
    return r


@app.get("/api/users")
def list_users():
    return progress.users()


class ActivityIn(BaseModel):
    kind: str
    detail: str = ""


@app.post("/api/activity")
def add_activity(a: ActivityIn, uid: int = Depends(current_user)):
    progress.log_activity(uid, a.kind, a.detail)
    return {"ok": True}


@app.get("/api/activity")
def get_activity(uid: int = Depends(current_user)):
    return progress.activity(uid)


@app.get("/api/profile")
def get_profile(uid: int = Depends(current_user)):
    return progress.profile(uid)


# ---------------- course and units ----------------

def _cands(unit_ids: list[str]) -> list[learning.Cand]:
    us = content.units()
    return [learning.Cand(f"{uid}/{q.id}", uid, q.type, content.skill(q), bool(q.gem))
            for uid in unit_ids for q in us[uid].practice]


# Passing and mastering come from the unit exam. Boss rounds, and rounds of any kind played before
# the boss-only rule, still count under the old 60% / 80% rule, so nobody loses what they earned.
STATUS_BOSS_ONLY_FROM = dt.datetime.combine(learning.GOAL_START, dt.time()).timestamp()


def course_lock_enabled() -> bool:
    """COURSE_LOCK_ENABLED in .env (default true). false: every unit is open from the start."""
    return os.getenv("COURSE_LOCK_ENABLED", "true").strip().lower() not in ("false", "0", "no", "off")


def _unlocked(order: list[str], status: dict[str, int]) -> set[str]:
    return learning.unlocked(order, status) if course_lock_enabled() else set(order)


def _status_map(uid: int) -> dict[str, int]:
    by_unit: dict[str, list[dict]] = {}
    for r in progress.rounds(uid):
        if r["kind"] == "exam":
            by_unit.setdefault(r["unit"], []).append(r)
        elif r["kind"] == "boss" or r["ts"] < STATUS_BOSS_ONLY_FROM:   # from before the exam: old rule
            by_unit.setdefault(r["unit"], []).append({**r, "legacy": True})
    return {u: learning.unit_status(rs) for u, rs in by_unit.items()}


def _status(uid: int) -> dict:
    order = content.unit_order()
    status = _status_map(uid)
    open_ = _unlocked(order, status)
    st = progress.states(uid)
    due = learning.due_review(_cands(order), st, time.time(), limit=10_000)
    due_by: dict[str, int] = {}
    for c in due:
        due_by[c.unit] = due_by.get(c.unit, 0) + 1
    seen: dict[str, int] = {}
    for s in st.values():
        seen[s["unit"]] = seen.get(s["unit"], 0) + 1
    now = time.time()
    units = {u: {"status": status.get(u, 0), "unlocked": u in open_, "seen": seen.get(u, 0),
                 "total": len(content.units()[u].practice), "due": due_by.get(u, 0),
                 "strength": learning.strength(_cands([u]), st, now)} for u in order}
    nxt = next((u for u in order if u in open_ and status.get(u, 0) == 0), None) or \
        next((u for u in reversed(order) if u in open_), order[0])
    return {"units": units, "review_due": len(due), "next_unit": nxt}


@app.get("/api/course")
def get_course(uid: int = Depends(current_user)):
    s = _status(uid)
    levels = []
    for lvl in content.course().levels:
        units = []
        for ref in lvl.units:
            u = {"id": ref.id, "title": ref.title, "hint": ref.hint, "compare": ref.compare, "available": ref.folder is not None}
            if ref.folder:
                u |= s["units"][ref.id] | {"goal": content.units()[ref.id].meta.goal}
            units.append(u)
        levels.append({**lvl.model_dump(exclude={"units"}), "units": units})
    return {"title": content.course().title, "levels": levels, "review_due": s["review_due"], "next_unit": s["next_unit"]}


@app.get("/api/tags")
def get_tags():
    return content.tags_payload()


@app.get("/api/ui")
def get_ui():
    return content.ui_payload()


def _unit(unit_id: str) -> content.Unit:
    u = content.units().get(unit_id)
    if not u:
        raise HTTPException(404, "No such unit")
    return u


@app.get("/api/units/{unit_id}")
def get_unit(unit_id: str, uid: int = Depends(current_user)):
    u = _unit(unit_id)
    return {**content.unit_payload(u), "status": {**_status(uid)["units"][unit_id],
                                                 "exam_today": _exam_taken_today(uid, unit_id)}}


@app.get("/api/units/{unit_id}/examples")
def get_examples(unit_id: str, n: int = 8, page: int = 0, uid: int = Depends(current_user)):
    u = _unit(unit_id)
    order = list(u.examples)
    random.Random(f"{uid}-{unit_id}-{time.strftime('%Y-%m-%d')}").shuffle(order)  # a fresh mix each day
    n = max(1, min(n, 20))
    chunk = order[page * n:(page + 1) * n] or order[:n]
    return {"items": [content.example_payload(e) for e in chunk], "total": len(order),
            "more": (page + 1) * n < len(order)}


def _items(cands: list[learning.Cand]) -> list[dict]:
    out = []
    for c in cands:
        u, q = content.find_item(c.gid)
        if q:
            out.append(content.question_payload(u, q))
    return out


@app.post("/api/units/{unit_id}/round")
def new_round(unit_id: str, uid: int = Depends(current_user)):
    _unit(unit_id)
    order = content.unit_order()
    st = progress.states(uid)
    started = {s["unit"] for s in st.values()}
    earlier = [u for u in order[:order.index(unit_id)] if u in started]
    rng = random.Random()
    picked, spares = learning.build_round(_cands([unit_id]), _cands(earlier), st, time.time(), rng)
    return {"kind": "practice", "unit": unit_id, "items": _items(picked), "spares": _items(spares)}


def _card_pools(u: content.Unit, unit_cands: list[learning.Cand]) -> list[tuple[object, list[learning.Cand], int]]:
    """For each lesson card: the card, the questions that test it (its `checks`), and how many to ask."""
    out = []
    for b in u.meta.hook + u.meta.concept + u.meta.compare_blocks:
        ch = getattr(b, "checks", None)
        n = 0 if isinstance(b, content.Hook) else (ch.n if ch else 2)
        out.append((b, [c for c in unit_cands if content.skill_matches(c.skill, ch.skills if ch else [])], n))
    return out


@app.post("/api/units/{unit_id}/exam")
def new_exam(unit_id: str, uid: int = Depends(current_user)):
    """The unit exam: 50 questions covering every lesson card; 40 right passes the unit.
    One try a day per unit: starting it uses the day's try, even if the learner leaves."""
    u = _unit(unit_id)
    if _exam_taken_today(uid, unit_id):
        raise HTTPException(409, "You have already taken this unit's exam today. Try again tomorrow.")
    progress.log_activity(uid, "exam", unit_id)
    unit_cands = _cands([unit_id])
    pools = [pool for b, pool, n in _card_pools(u, unit_cands) if n and pool]
    items = learning.build_exam(pools, unit_cands, progress.states(uid), time.time(), random.Random())
    return {"kind": "exam", "unit": unit_id, "items": _items(items), "spares": []}


def _exam_taken_today(uid: int, unit_id: str) -> bool:
    return unit_id in progress.today_activity(uid, "exam")


@app.get("/api/review")
def review(uid: int = Depends(current_user)):
    st = progress.states(uid)
    due = learning.due_review(_cands(content.unit_order()), st, time.time())
    return {"kind": "review", "items": _items(due), "spares": [], "due_total": _status(uid)["review_due"]}


@app.get("/api/mistakes")
def mistakes(uid: int = Depends(current_user)):
    st = progress.states(uid)
    wrong = [c for c in _cands(content.unit_order()) if c.gid in st and not st[c.gid]["last_right"]]
    wrong.sort(key=lambda c: -(st[c.gid]["last"] or 0))
    return {"kind": "mistakes", "items": _items(wrong[:30]), "spares": []}


@app.get("/api/today")
def today(uid: int = Depends(current_user)):
    """Today's goal, and what was learnt today (for the Today card and the goal message)."""
    p = progress.profile(uid)
    units = content.units()
    per: dict[str, dict] = {}
    gems = []
    answers = right = 0
    for a in progress.today_attempts(uid):
        u = per.setdefault(a["chapter"], {"id": a["chapter"], "answered": 0, "right": 0, "new": 0})
        u["answered"] += 1
        u["right"] += a["correct"]
        u["new"] += a["new"]
        answers += 1
        right += a["correct"]
        _, q = content.find_item(a["item_id"])
        if q and getattr(q, "gem", "") and a["correct"] and a["item_id"] not in {g["gid"] for g in gems}:
            gems.append({"gid": a["item_id"], "note": q.gem})
    for uid_, u in per.items():
        u["title"] = units[uid_].meta.title if uid_ in units else uid_
    written = len(progress.today_activity(uid, "produce"))
    return {"goal": p["goal"], "streak": p["streak"], "counted_today": p["counted_today"],
            "learnt": {"units": list(per.values()), "answers": answers, "right": right,
                       "written": written, "gems": gems, "minutes": p["goal"]["minutes"]}}


@app.get("/api/recall")
def recall(uid: int = Depends(current_user)):
    return progress.recall(uid)


@app.get("/api/usage")
def ai_usage(uid: int = Depends(current_user)):
    """Tokens and cost of every AI call on this computer (the checker, the chat, speech), per model."""
    return usage.summary()


@app.get("/api/limits")
def ai_limits(uid: int = Depends(current_user)):
    """Whether today's speech and text AI limits are used up, with the message to show the learner."""
    out = {}
    for g in usage.GROUPS:
        used, lim = usage.used_today(g), usage.limit(g)
        out[g] = {"used": used, "limit": lim, "reached": used >= lim, "message": LIMIT_MESSAGES[g]}
    return out


@app.get("/api/gems")
def gems(uid: int = Depends(current_user)):
    """The Gem book: every gem in the course, and which ones this player has collected (got right)."""
    st = progress.states(uid)
    out = []
    for c in _cands(content.unit_order()):
        if c.gem:
            got = (st.get(c.gid) or {}).get("right", 0) > 0
            u, q = content.find_item(c.gid)
            out.append({"gid": c.gid, "unit": c.unit, "got": got, "q": content.question_payload(u, q) if got else None})
    return {"gems": out}


class AnswerIn(BaseModel):
    gid: str
    kind: str = "practice"
    correct: bool
    sure: bool = True
    answer: str = ""
    expected: str = ""


@app.post("/api/answer")
def answer(a: AnswerIn, uid: int = Depends(current_user)):
    u, q = content.find_item(a.gid)
    if not q:
        raise HTTPException(404, "No such question")
    progress.record(uid, u.id, a.kind, a.gid, a.correct, a.answer[:500], a.expected[:500], "")
    prev = progress.states(uid).get(a.gid, {})
    box, due = learning.next_box(prev.get("box", 0), a.correct, a.sure, time.time())
    state = progress.save_state(uid, a.gid, u.id, box, due, a.correct)
    return {"profile": progress.profile(uid), "state": {"box": state["box"], "due": state["due"]}}


class GuessIn(BaseModel):
    gid: str


@app.post("/api/answer/guess")
def mark_guess(g: GuessIn, uid: int = Depends(current_user)):
    """The learner says their right answer was a guess: undo the step up and ask again tomorrow."""
    st = progress.states(uid).get(g.gid)
    if not st or not st["last_right"]:
        raise HTTPException(400, "Only a right answer can be marked as a guess")
    box = max(1, st["box"] - 1)
    progress.set_box(uid, g.gid, box, time.time() + learning.DAY)
    return {"state": {"box": box}}


class RoundResult(BaseModel):
    gid: str
    correct: bool


class RoundIn(BaseModel):
    kind: str
    results: list[RoundResult]


@app.post("/api/rounds")
def finish_round(r: RoundIn, uid: int = Depends(current_user)):
    """Store one row per unit in the round; report unit status (new/passed/mastered) before/after and new unlocks."""
    before = _status_map(uid)
    open_before = _unlocked(content.unit_order(), before)
    per: dict[str, list[int]] = {}
    for x in r.results:
        u, q = content.find_item(x.gid)
        if q:
            per.setdefault(u.id, [0, 0])
            per[u.id][0] += int(x.correct)
            per[u.id][1] += 1
    for unit_id, (right, total) in per.items():
        progress.add_round(uid, unit_id, r.kind, right, total)
    progress.log_activity(uid, "round", f"{r.kind} " + ", ".join(f"{u}: {a}/{b}" for u, (a, b) in per.items()))
    after = _status_map(uid)
    open_after = _unlocked(content.unit_order(), after)
    return {"units": {u: {"before": before.get(u, 0), "after": after.get(u, 0)} for u in per},
            "unlocked": [u for u in content.unit_order() if u in open_after and u not in open_before],
            "profile": progress.profile(uid)}


class TimeIn(BaseModel):
    unit: str
    kind: str
    seconds: int


@app.post("/api/time")
def add_time(t: TimeIn, uid: int = Depends(current_user)):
    try:
        progress.add_time(uid, t.unit, t.kind, t.seconds)
    except ValueError as e:
        raise HTTPException(400, str(e))
    return {"ok": True}


@app.get("/api/time")
def get_time(uid: int = Depends(current_user)):
    return progress.time_summary(uid)


class ChatMsg(BaseModel):
    role: str
    content: str


class ChatIn(BaseModel):
    unit: str
    step: str = ""
    gid: str = ""
    answered: bool = False
    answer: str = ""
    correct: bool | None = None
    screen: str = ""
    voice: bool = False          # voice mode: the reply will be read aloud, so write it for speech
    messages: list[ChatMsg]


@app.post("/api/chat")
async def chat(body: ChatIn, uid: int = Depends(current_user)):
    """Doubt-clearing chat. Stateless: the conversation lives only in the open chat panel."""
    if not llm.configured():
        raise HTTPException(503, "Set OPENAI_API_KEY in .env to use the chat.")
    u = _unit(body.unit)
    msgs = [{"role": m.role if m.role in ("user", "assistant") else "user", "content": m.content[:1500]}
            for m in body.messages[-20:] if m.content.strip()]
    if not msgs or msgs[-1]["role"] != "user":
        raise HTTPException(400, "Send a question")
    try:
        ctx = content.unit_context(u, body.step, body.gid, body.answered, body.answer[:300], body.correct)
        if body.screen.strip():
            ctx += "\n\n--- What the learner sees on the page right now ---\n" + body.screen[:8000]
        reply = await llm.chat(ctx, msgs, body.voice)
    except llm.LLMError as e:
        raise HTTPException(502, str(e)[:400])
    return {"reply": reply}


class SpeakIn(BaseModel):
    text: str
    lang: str = ""


@app.post("/api/speak/parts")
def speak_parts(body: SpeakIn, uid: int = Depends(current_user)):
    """Split a chat reply into short parts to speak one after another."""
    parts = live_tts.chunks(body.text)
    if not parts:
        raise HTTPException(400, "Nothing to read")
    return {"parts": [{"text": t, "lang": lang} for t, lang in parts]}


@app.post("/api/speak")
async def speak(body: SpeakIn, uid: int = Depends(current_user)):
    """Speak one part now (on-demand TTS). The audio is sent back directly and never saved."""
    try:
        mp3 = await live_tts.speak_part(body.text, body.lang)
    except live_tts.TTSError as e:
        raise HTTPException(400 if "Nothing" in str(e) else 503, str(e)[:300])
    return Response(mp3, media_type="audio/mpeg", headers={"Cache-Control": "no-store"})


@app.get("/api/units/{unit_id}/audio")
def unit_audio_status(unit_id: str, uid: int = Depends(current_user)):
    """How many of the unit's clips are made, and whether a load is running."""
    _unit(unit_id)
    return audio.unit_status(unit_id)


@app.post("/api/units/{unit_id}/audio")
def unit_audio_load(unit_id: str, uid: int = Depends(current_user)):
    """Make all of the unit's missing clips now, in the background, so nobody waits for them later."""
    _unit(unit_id)
    return audio.load_unit(unit_id)


@app.get("/api/audio/{name}")
async def get_audio(name: str):
    """A course clip; made with Gemini TTS and saved the first time anyone plays it."""
    try:
        path = await asyncio.to_thread(audio.clip_path, name)
    except FileNotFoundError:
        raise HTTPException(404, "not found")
    except live_tts.TTSError as e:
        raise HTTPException(503, str(e)[:300])
    return FileResponse(path, media_type="audio/mpeg",
                        headers={"Cache-Control": "public, max-age=31536000, immutable"})


# ---------------- AI checking ----------------

class CheckIn(BaseModel):
    answer: str
    gid: str = ""          # a course question: the server looks up its full context
    task: str = ""         # otherwise, the task as shown
    concept: str = ""
    references: list[str] = []


@app.get("/api/status")
def status():
    return {"llm": llm.configured()}


@app.post("/api/check", response_model=llm.Feedback)
async def check(body: CheckIn):
    if not llm.configured():
        raise HTTPException(503, "Set OPENAI_API_KEY in .env to enable AI feedback.")
    if not body.answer.strip():
        raise HTTPException(400, "Empty answer")
    ctx = content.check_context(body.gid) if body.gid else None
    try:
        if ctx:
            return await llm.check(ctx["task"], ctx["concept"], body.answer[:3000], ctx["references"],
                                   content.context_text(ctx))
        return await llm.check(body.task, body.concept, body.answer[:3000], body.references)
    except llm.LLMError as e:
        raise HTTPException(502, str(e)[:400])


# ---------------- the web app ----------------

DIST = ROOT / "frontend" / "dist"
if DIST.exists():
    app.mount("/assets", StaticFiles(directory=DIST / "assets"), name="assets")

    @app.get("/{full_path:path}")
    def spa(full_path: str):
        f = (DIST / full_path).resolve()
        if full_path and DIST.resolve() in f.parents and f.is_file():
            return FileResponse(f)
        return FileResponse(DIST / "index.html")
