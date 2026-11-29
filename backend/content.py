"""Course content: pydantic models (the one schema), YAML loading with validation,
API payloads (parsed sentences + audio URLs), and the list of texts that need audio.

content/
  course.yaml  tags.yaml  ui.yaml
  units/<folder>/unit.yaml  examples.yaml  practice.yaml
  audio/<hash>.mp3
"""
from __future__ import annotations

import functools
import re
from pathlib import Path
from typing import Annotated, Literal, Union

import yaml
from pydantic import BaseModel, ConfigDict, Field, TypeAdapter, ValidationError

from . import worddiff
from .audio import clip_url
from .notation import parse, plain, targets, words

CONTENT = Path(__file__).resolve().parent.parent / "content"


class M(BaseModel):
    model_config = ConfigDict(extra="forbid")


# ---------------- taxonomy ----------------

class Tag(M):
    name: str
    short: str
    colour: str
    icon: str
    ask: str
    job: str
    job_hi: str                 # what this word job means, in Hindi (said in every question about it)
    ask_hi: str                 # the short question that finds it, in Hindi (shown on answer tiles)


class Tags(M):
    pos: dict[str, Tag]
    helpers: dict[str, Tag]
    roles: dict[str, Tag]
    forms: dict[str, Tag] = {}  # verb forms and noun kinds (Units 1.5–1.9): state verb, present continuous, countable…

    def all(self) -> dict[str, Tag]:
        return {**self.pos, **self.helpers, **self.roles, **self.forms}


# ---------------- lesson blocks (hook / concept / compare steps) ----------------

class Checks(M):
    """Questions asked right after a card in the guided session. `skills` are skill keys or
    prefixes (see skill(): "job:adj", "gap:", "pair", "order"); empty = any question in the unit."""
    skills: list[str] = []
    n: int = Field(default=2, ge=0, le=5)

class Hook(M):
    type: Literal["hook"]
    wrong: str
    question: str
    question_hi: str            # the instruction in Hindi, shown and spoken before the learner tries
    right: str
    why: str
    hi: str
    spot: list[str] = []        # the words to tap in `wrong`; empty = worked out from wrong vs right


class Rule(M):
    type: Literal["rule"]
    title: str
    text: str
    sentences: list[str] = []
    hi: str
    checks: Checks | None = None


class Lens(M):
    tag: str
    s: str
    ask: str


class Lenses(M):
    type: Literal["lenses"]
    title: str
    note: str = ""
    items: list[Lens]
    hi: str = ""
    checks: Checks | None = None


class SwapDemo(M):
    type: Literal["swap"]
    title: str
    before: str
    after: str
    note: str
    hi: str = ""
    checks: Checks | None = None


class PairLine(M):
    s: str
    answer: str


class Pairs(M):
    type: Literal["pairs"]
    title: str
    note: str
    items: list[PairLine]
    hi: str = ""
    checks: Checks | None = None


class Trap(M):
    wrong: str
    right: str
    why: str
    hi: str


class Traps(M):
    type: Literal["traps"]
    title: str
    items: list[Trap]
    checks: Checks | None = None


class Machine(M):
    type: Literal["machine"]
    title: str
    note: str
    chunks: list[str]          # role-tagged chunks in the correct order
    hi: str = ""
    checks: Checks | None = None


class L1Order(M):
    type: Literal["l1order"]
    title: str
    hindi: str
    english: str
    note: str
    hi: str = ""
    checks: Checks | None = None


class Chooser(M):
    """Pick a subject (I, you, he…) and watch each verb change to its form (am/is/are, have/has, do/does)."""
    type: Literal["chooser"]
    title: str
    note: str
    subjects: list[str]
    columns: list["ChooserColumn"]
    hi: str = ""
    checks: Checks | None = None


class ChooserColumn(M):
    label: str
    forms: dict[str, str]        # subject → the verb form
    after: str = ""              # the rest of the sentence shown after the form ("happy.")


class TimelineItem(M):
    s: str
    when: Literal["habit", "now", "past", "future", "plan"]
    hi: str


class Timeline(M):
    """Place each sentence on a time line: again and again, right now, before, later, or planned."""
    type: Literal["timeline"]
    title: str
    note: str
    items: list[TimelineItem]
    hi: str = ""
    checks: Checks | None = None


class MorphCard(M):
    steps: list[str]             # one word in each form: go → went → didn't go


class Morph(M):
    """Cards that flip through a word's forms (go → went → didn't go)."""
    type: Literal["morph"]
    title: str
    note: str
    labels: list[str]            # what each step is (Today, Yesterday, Not yesterday)
    items: list[MorphCard]
    hi: str = ""
    checks: Checks | None = None


class FlipItem(M):
    statement: str
    question: str
    negative: str
    hi: str


class Flip(M):
    """One sentence turned into a question and a negative: the helper jumps to the front, not slides in."""
    type: Literal["flip"]
    title: str
    note: str
    items: list[FlipItem]
    hi: str = ""
    checks: Checks | None = None


class CounterItem(M):
    word: str
    tag: str                     # cn (countable) or un (uncountable)
    plural: str = ""             # countable: pencils
    measure: str = ""            # uncountable: glass (a glass of milk)
    measures: str = ""           # glasses
    hi: str


class Counter(M):
    """Tap + to add more: a countable noun turns plural; an uncountable one never does (2 glasses of milk)."""
    type: Literal["counter"]
    title: str
    note: str
    items: list[CounterItem]
    hi: str = ""
    checks: Checks | None = None


Chooser.model_rebuild()

Block = Annotated[Union[Hook, Rule, Lenses, SwapDemo, Pairs, Traps, Machine, L1Order, Chooser, Timeline, Morph, Flip, Counter],
                  Field(discriminator="type")]


# ---------------- banks ----------------

class Example(M):
    id: str
    s: str
    note: str
    hi: str


class Item(M):
    id: str
    why: str
    hi: str
    # a rare find: a short, surprising note (why this mistake is famous, what a listener hears).
    # Gems turn up now and then in rounds and are kept in the Gem book once answered right.
    gem: str = ""
    gem_hi: str = ""


class Job(Item):
    type: Literal["job"]
    s: str
    answer: str
    options: list[str] | None = None


class Highlight(Item):
    type: Literal["highlight"]
    s: str
    find: str


class SwapQ(Item):
    type: Literal["swap"]
    s: str
    options: list[str]
    answer: str


class Pair(Item):
    type: Literal["pair"]
    a: str
    a_answer: str
    b: str
    b_answer: str
    options: list[str] | None = None


class Gap(Item):
    type: Literal["gap"]
    s: str                      # contains ___
    options: list[str]
    answer: str
    skill: str = ""


class Fix(Item):
    type: Literal["fix"]
    wrong: str
    accept: list[str]
    focus: str


class Transform(Item):
    type: Literal["transform"]
    prompt: str
    prompt_hi: str              # the instruction in Hindi (the learner sees no English explanation)
    source: str
    accept: list[str]


class Sort(Item):
    type: Literal["sort"]
    words: list[str]            # "word/tag"


class Order(Item):
    type: Literal["order"]
    tiles: list[str]            # "{chunk}/ROLE" or "word/ROLE"
    accept: list[str]


Question = Annotated[Union[Job, Highlight, SwapQ, Pair, Gap, Fix, Transform, Sort, Order], Field(discriminator="type")]


# ---------------- teach (the Learn part: intro → coloured samples → guided find) ----------------

# Learn speaks Hindi only: every reason must be complete on its own (no English explanation is shown).

class TeachIntro(M):
    hi: str


class Sample(M):
    """A sentence shown already coloured. `why`: word text ("word#2" for a repeat) → Hindi reason."""
    s: str
    why: dict[str, str]
    hi: str


class Find(M):
    """A plain sentence: the learner taps every word with tag `find`, or asks for the answer."""
    s: str
    find: str
    hint_hi: str
    why: dict[str, str]
    hi: str


class Teach(M):
    intro: TeachIntro
    samples: list[Sample] = Field(min_length=1)
    find: list[Find] = Field(min_length=1)


class UnitMeta(M):
    id: str
    slug: str
    level: int
    title: str
    subtitle: str
    taxonomy: Literal["pos", "roles", "forms"]    # forms: any tag; verb forms and noun kinds on top of roles or word jobs
    compare: list[str]
    intro_hi: str
    goal: str
    can_do: list[str]
    goal_hi: str
    teach: Teach
    hook: list[Block]
    concept: list[Block]
    compare_blocks: list[Block]


class Unit(M):
    meta: UnitMeta
    folder: str
    examples: list[Example]
    practice: list[Question]

    @property
    def id(self) -> str:
        return self.meta.id


class UnitRef(M):
    id: str
    title: str
    hint: str
    compare: str
    folder: str | None = None


class Level(M):
    n: int
    name: str
    subtitle: str
    weeks: str
    colour: str
    units: list[UnitRef]


class Course(M):
    title: str
    levels: list[Level]


class UI(M):
    praise: list[str]
    encourage: list[str]
    perfect: str
    goal_done: str = ""
    guides: dict[str, str]


# ---------------- loading + validation ----------------

class ContentError(Exception):
    pass


class _Loader(yaml.SafeLoader):
    """YAML without the 1.1 surprises: only true/false are booleans, so on/off/yes/no stay words."""


_Loader.yaml_implicit_resolvers = {
    k: [r for r in v if r[0] != "tag:yaml.org,2002:bool"] for k, v in yaml.SafeLoader.yaml_implicit_resolvers.items()}
_Loader.add_implicit_resolver("tag:yaml.org,2002:bool", re.compile(r"^(?:true|false)$"), list("tf"))


def _yaml(p: Path):
    with p.open(encoding="utf-8") as f:
        return yaml.load(f, Loader=_Loader)  # noqa: S506 - SafeLoader subclass


def _norm(s: str) -> str:
    return re.sub(r"\s+", " ", re.sub(r"[^\w\s']", " ", s.lower().replace("’", "'"))).strip()


def check_unit(u: Unit, tags: Tags) -> list[str]:
    """Rules pydantic can't express. Returns human-readable problems (empty = fine)."""
    errs: list[str] = []
    known = {"roles": set(tags.roles), "pos": set(tags.pos) | set(tags.helpers), "forms": set(tags.all())}[u.meta.taxonomy]
    where = u.meta.id

    def tagged(s: str, ctx: str, full: bool = False):
        toks = parse(s)
        for t in words(toks):
            if t.tag and t.tag not in known:
                errs.append(f"{where} {ctx}: unknown tag {t.tag!r} in {s!r}")
            if full and not t.tag:
                errs.append(f"{where} {ctx}: untagged word {t.text!r} in {s!r}")
        return toks

    for q in u.practice:
        if bool(q.gem) != bool(q.gem_hi):
            errs.append(f"{where} {q.id}: a gem needs both gem and gem_hi")

    def one_target(s: str, ctx: str):
        toks = parse(s)
        if len(targets(toks)) != 1:
            errs.append(f"{where} {ctx}: needs exactly one [target] in {s!r}")
        return toks

    for c in u.meta.compare:
        if c not in known:
            errs.append(f"{where}: compare tag {c!r} unknown")
    ids: set[str] = set()
    for kind, bank in (("example", u.examples), ("item", u.practice)):
        for x in bank:
            if x.id in ids:
                errs.append(f"{where}: duplicate id {x.id}")
            ids.add(x.id)
    for e in u.examples:
        tagged(e.s, e.id, full=True)
    for q in u.practice:
        ctx = q.id
        opts = getattr(q, "options", None) or u.meta.compare
        if isinstance(q, Job):
            one_target(q.s, ctx)
            if q.answer not in opts:
                errs.append(f"{where} {ctx}: answer {q.answer!r} not in options {opts}")
            for o in opts:
                if o not in known:
                    errs.append(f"{where} {ctx}: option {o!r} unknown")
        elif isinstance(q, Highlight):
            toks = tagged(q.s, ctx, full=True)
            if not any(t.tag == q.find for t in toks):
                errs.append(f"{where} {ctx}: nothing to find ({q.find})")
        elif isinstance(q, Pair):
            one_target(q.a, ctx)
            one_target(q.b, ctx)
            for a in (q.a_answer, q.b_answer):
                if a not in opts:
                    errs.append(f"{where} {ctx}: pair answer {a!r} not in options {opts}")
        elif isinstance(q, SwapQ):
            one_target(q.s, ctx)
            if q.answer not in q.options:
                errs.append(f"{where} {ctx}: answer not in options")
        elif isinstance(q, Gap):
            if q.s.count("___") != 1:
                errs.append(f"{where} {ctx}: gap needs exactly one ___")
            if q.answer not in q.options:
                errs.append(f"{where} {ctx}: answer not in options")
        elif isinstance(q, (Fix, Transform)):
            if not q.accept:
                errs.append(f"{where} {ctx}: accept is empty")
            if isinstance(q, Fix) and _norm(q.wrong) in {_norm(a) for a in q.accept}:
                errs.append(f"{where} {ctx}: the wrong sentence is also accepted")
        elif isinstance(q, Sort):
            for w in q.words:
                t = parse(w)[0]
                if t.tag not in known:
                    errs.append(f"{where} {ctx}: sort word {w!r} needs a known tag")
        elif isinstance(q, Order):
            tiles = sorted(_norm(parse(t)[0].text) for t in q.tiles)
            for a in q.accept:
                if sorted(_norm(x) for x in _tile_split(a, q.tiles)) != tiles:
                    errs.append(f"{where} {ctx}: accepted order {a!r} doesn't use exactly the tiles")
    def reasons(s: str, why: dict[str, str], ctx: str):
        toks = tagged(s, ctx, full=True)
        try:
            got = why_index(toks, why)
        except KeyError as e:
            errs.append(f"{where} {ctx}: why key {e.args[0]!r} is not a word in {s!r}")
            return toks
        for i, t in enumerate(toks):
            if t.tag in u.meta.compare and i not in got:
                errs.append(f"{where} {ctx}: {t.text!r} ({t.tag}) needs a why in {s!r}")
        return toks

    te = u.meta.teach
    for k, sm in enumerate(te.samples):
        reasons(sm.s, sm.why, f"teach sample {k + 1}")
    for k, f in enumerate(te.find):
        toks = reasons(f.s, f.why, f"teach find {k + 1}")
        if f.find not in u.meta.compare:
            errs.append(f"{where} teach find {k + 1}: find tag {f.find!r} is not in compare")
        if not any(t.tag == f.find for t in toks):
            errs.append(f"{where} teach find {k + 1}: nothing to find ({f.find}) in {f.s!r}")

    for b in u.meta.hook + u.meta.concept + u.meta.compare_blocks:
        if isinstance(b, Hook):
            have = {worddiff.norm_word(w) for w in worddiff.split(b.wrong)}
            for w in b.spot:
                if worddiff.norm_word(w) not in have:
                    errs.append(f"{where} hook: spot word {w!r} is not in {b.wrong!r}")
        elif isinstance(b, Rule):
            for s in b.sentences:
                tagged(s, "rule", full=True)
        elif isinstance(b, Lenses):
            for li in b.items:
                tagged(li.s, "lens", full=True)
        elif isinstance(b, SwapDemo):
            tagged(b.before, "swap", full=True)
            tagged(b.after, "swap", full=True)
        elif isinstance(b, Pairs):
            for p in b.items:
                one_target(p.s, "pairs")
        elif isinstance(b, Machine):
            for c in b.chunks:
                tagged(c, "machine", full=True)
        elif isinstance(b, L1Order):
            tagged(b.english, "l1order", full=True)
            tagged(b.hindi, "l1order", full=True)
        elif isinstance(b, Chooser):
            for c in b.columns:
                if set(c.forms) != set(b.subjects):
                    errs.append(f"{where} chooser {c.label!r}: forms must cover exactly the subjects {b.subjects}")
        elif isinstance(b, Timeline):
            for it in b.items:
                tagged(it.s, "timeline", full=True)
        elif isinstance(b, Morph):
            for c in b.items:
                if len(c.steps) != len(b.labels):
                    errs.append(f"{where} morph {c.steps}: needs one step per label {b.labels}")
        elif isinstance(b, Flip):
            for it in b.items:
                for s in (it.statement, it.question, it.negative):
                    tagged(s, "flip", full=True)
        elif isinstance(b, Counter):
            for it in b.items:
                if it.tag not in known:
                    errs.append(f"{where} counter {it.word!r}: unknown tag {it.tag!r}")
                if it.tag == "cn" and not it.plural or it.tag == "un" and not (it.measure and it.measures):
                    errs.append(f"{where} counter {it.word!r}: countable needs plural; uncountable needs measure(s)")
        ch = getattr(b, "checks", None)
        if ch and ch.skills:
            have = [q for q in u.practice if skill_matches(skill(q), ch.skills)]
            if len(have) < ch.n * 3:  # enough for a fresh draw on most visits
                errs.append(f"{where} {b.type} {getattr(b, 'title', '')!r}: checks {ch.skills} match only "
                            f"{len(have)} questions (want at least {ch.n * 3})")
    return errs


def why_index(toks: list, why: dict[str, str]) -> dict[int, str]:
    """Resolve "word" / "word#2" keys to token indices. Raises KeyError(key) for a word not there."""
    out: dict[int, str] = {}
    for key, w in why.items():
        text, _, nth = key.partition("#")
        hits = [i for i, t in enumerate(toks) if not t.punct and t.text == text]
        n = int(nth) if nth.isdigit() else 1
        if len(hits) < n:
            raise KeyError(key)
        out[hits[n - 1]] = w
    return out


def teach_payload(u: Unit) -> dict:
    te = u.meta.teach

    def whys(s: str, why: dict[str, str]) -> dict:
        return {str(i): hi(w) for i, w in why_index(parse(s), why).items()}

    return {
        "intro": {"hi": hi(te.intro.hi)},
        "samples": [{"s": sent(x.s), "why": whys(x.s, x.why), "hi": hi(x.hi)} for x in te.samples],
        "find": [{"s": sent(x.s), "find": x.find, "hint": hi(x.hint_hi),
                  "why": whys(x.s, x.why), "hi": hi(x.hi)} for x in te.find],
    }


def hook_targets(b: Hook) -> list[int]:
    """Indices (in wrong.split()) of the words the learner should tap in a puzzle."""
    if not b.spot:
        return worddiff.wrong_indices(b.wrong, b.right)
    want = [worddiff.norm_word(w) for w in b.spot]
    out = []
    for i, w in enumerate(worddiff.split(b.wrong)):
        if worddiff.norm_word(w) in want:
            want.remove(worddiff.norm_word(w))
            out.append(i)
    return out


def skill_matches(sk: str, wanted: list[str]) -> bool:
    """A check's skill list: exact keys ("pair") or prefixes ("job:", "gap:adv")."""
    return not wanted or any(sk == w or (w.endswith(":") and sk.startswith(w)) or sk.startswith(w + ":") for w in wanted)


def _tile_split(answer: str, tiles: list[str]) -> list[str]:
    """Split an accepted sentence back into tile texts (longest tiles first)."""
    rest = _norm(answer)
    texts = sorted((_norm(parse(t)[0].text) for t in tiles), key=len, reverse=True)
    found: list[str] = []
    for t in texts:
        m = re.search(rf"(?<!\w){re.escape(t)}(?!\w)", rest)
        if m:
            found.append(t)
            rest = rest[:m.start()] + " " + rest[m.end():]
    return found + [w for w in rest.split() if w]


@functools.lru_cache(maxsize=1)
def load() -> tuple[Course, Tags, UI, dict[str, Unit]]:
    try:
        course = Course.model_validate(_yaml(CONTENT / "course.yaml"))
        tags = Tags.model_validate(_yaml(CONTENT / "tags.yaml"))
        ui = UI.model_validate(_yaml(CONTENT / "ui.yaml"))
        units: dict[str, Unit] = {}
        for lvl in course.levels:
            for ref in lvl.units:
                if not ref.folder:
                    continue
                d = CONTENT / "units" / ref.folder
                u = Unit(meta=UnitMeta.model_validate(_yaml(d / "unit.yaml")), folder=ref.folder,
                         examples=[Example.model_validate(x) for x in _yaml(d / "examples.yaml") or []],
                         practice=[_question(x) for x in _yaml(d / "practice.yaml") or []])
                if u.meta.id != ref.id:
                    raise ContentError(f"{ref.folder}: unit id {u.meta.id} != course id {ref.id}")
                units[ref.id] = u
    except ValidationError as e:
        raise ContentError(str(e)) from e
    return course, tags, ui, units


_QA = TypeAdapter(Question)


def _question(x: dict):
    try:
        return _QA.validate_python(x)
    except ValidationError as e:
        raise ContentError(f"practice item {x.get('id')}: {e}") from e


def course() -> Course:
    return load()[0]


def tags() -> Tags:
    return load()[1]


def ui() -> UI:
    return load()[2]


def units() -> dict[str, Unit]:
    return load()[3]


def unit_order() -> list[str]:
    return [r.id for lvl in course().levels for r in lvl.units if r.folder]


def find_item(gid: str):
    """'1.1/j01' → (unit, practice question) or (None, None)."""
    uid, _, iid = gid.partition("/")
    u = units().get(uid)
    if not u:
        return None, None
    return u, next((q for q in u.practice if q.id == iid), None)


CHECK_INSTRUCTION = {
    "fix": "This sentence has a mistake. Type the corrected sentence.",
    "transform": None,   # the question's own prompt
}


def check_context(gid: str) -> dict | None:
    """Everything the AI checker should know about a typed question, from the course content (so it
    is complete and can't be changed by the browser): unit, kind, instruction, question, hint,
    grammar point and correct answers."""
    u, q = find_item(gid)
    if not q:
        return None
    m = u.meta
    unit = f"Unit {m.id}: {m.title}. {m.subtitle}"
    if isinstance(q, Fix):
        return {"unit": unit, "kind": "fix the sentence", "instruction": CHECK_INSTRUCTION["fix"],
                "task": f'Correct the mistake in: "{q.wrong}"', "hint": "", "concept": q.why, "references": q.accept}
    if isinstance(q, Transform):
        return {"unit": unit, "kind": "rewrite the sentence", "instruction": q.prompt,
                "task": f"{q.prompt} {q.source}", "hint": "", "concept": q.why, "references": q.accept}
    return None


def context_text(c: dict) -> str:
    lines = [c["unit"], f"Kind of question: {c['kind']}", f"Instruction the learner saw: {c['instruction']}"]
    if c.get("hint"):
        lines.append(f"Hint the learner saw: {c['hint']}")
    return "\n".join(lines)


def skill(q) -> str:
    """What a question practises, for balancing rounds and picking similar retries."""
    if isinstance(q, Job):
        return f"job:{q.answer}"
    if isinstance(q, Highlight):
        return f"highlight:{q.find}"
    if isinstance(q, Pair):
        return "pair"
    if isinstance(q, Gap):
        return f"gap:{q.skill or q.answer}"
    if isinstance(q, Fix):
        return f"fix:{q.focus}"
    return q.type


# ---------------- API payloads ----------------

def sent(s: str) -> dict:
    """A parsed sentence. English sentences are never read aloud: the learner reads them.
    Audio is only for explanations (Hindi) and the chat's spoken replies (made on demand)."""
    toks = parse(s)
    return {"text": plain(toks), "tokens": [t.as_dict() for t in toks], "audio": None}


def hi(text: str) -> dict:
    return {"text": text, "audio": clip_url(text, "hi")}


def block_payload(b) -> dict:
    d = b.model_dump()
    if not isinstance(b, Traps) and getattr(b, "hi", ""):
        d["hi"] = hi(b.hi)
    if isinstance(b, Hook):
        d["question_hi"] = hi(b.question_hi)
        # the learner taps the words they think are wrong; a word-order puzzle is only guessed
        d["mode"] = "order" if worddiff.same_words(b.wrong, b.right) else "spot"
        d["words"] = worddiff.split(b.wrong)
        d["wrong_words"] = hook_targets(b)
    elif isinstance(b, Rule):
        d["sentences"] = [sent(s) for s in b.sentences]
    elif isinstance(b, Lenses):
        d["items"] = [{**li.model_dump(), "s": sent(li.s)} for li in b.items]
    elif isinstance(b, SwapDemo):
        d["before"], d["after"] = sent(b.before), sent(b.after)
    elif isinstance(b, Pairs):
        d["items"] = [{"s": sent(p.s), "answer": p.answer} for p in b.items]
    elif isinstance(b, Traps):
        d["items"] = [{**t.model_dump(), "hi": hi(t.hi)} for t in b.items]
    elif isinstance(b, Machine):
        d["chunks"] = [parse(c)[0].as_dict() for c in b.chunks]
    elif isinstance(b, L1Order):
        d["hindi"], d["english"] = sent(b.hindi), sent(b.english)
    elif isinstance(b, Timeline):
        d["items"] = [{"s": sent(x.s), "when": x.when, "hi": hi(x.hi)} for x in b.items]
    elif isinstance(b, Flip):
        d["items"] = [{"statement": sent(x.statement), "question": sent(x.question), "negative": sent(x.negative),
                       "hi": hi(x.hi)} for x in b.items]
    elif isinstance(b, Counter):
        d["items"] = [{**x.model_dump(), "hi": hi(x.hi)} for x in b.items]
    return d




def task_hi(u: Unit, q) -> str:
    """What the question asks and how to decide, in Hindi. It is the only explanation of the task the
    learner sees (the English line only names the task), so it says what each word job means."""
    t = tags()
    pool = t.all()
    opts = getattr(q, "options", None) or u.meta.compare
    forms = u.meta.taxonomy == "forms"

    def meanings(codes) -> str:
        return " ".join(pool[c].job_hi for c in codes if c in pool)

    if isinstance(q, Highlight):
        tg = pool[q.find]
        n = sum(1 for x in parse(q.s) if x.tag == q.find)
        count = "एक है" if n == 1 else f"{n} हैं"
        return f"{tg.job_hi} इस sentence में हर {tg.name} पर tap कीजिए, यहाँ {count}। सारे चुनने के बाद Check दबाइए।"
    if isinstance(q, Job) and forms:
        return ("Highlight किया गया हिस्सा देखिए। ये किस तरह का है? " + meanings(opts) +
                " बाकी sentence भी पढ़िए, जैसे now, every day, yesterday या tomorrow जैसे शब्द, वो भी मदद करते हैं। फिर सही option चुनिए।")
    if isinstance(q, Pair) and forms:
        return ("दो sentences हैं। हर sentence में highlight किया हिस्सा किस तरह का है? " + meanings(opts) +
                " पूरा sentence पढ़िए, फिर हर एक के लिए सही option चुनिए और Check दबाइए।")
    if isinstance(q, Job):
        return ("Highlight किया गया शब्द देखिए। ये इस sentence में क्या काम कर रहा है? " + meanings(opts) +
                " एक ही शब्द अलग अलग काम कर सकता है, इसलिए देखिए यहाँ कैसे use हुआ है, फिर सही option चुनिए।")
    if isinstance(q, Pair):
        return ("दोनों sentences में एक ही शब्द है, पर उसका काम अलग है। " + meanings(opts) +
                " उस शब्द से ठीक पहले वाले शब्द देखिए, फिर हर sentence में उसका काम चुनिए और Check दबाइए।")
    if isinstance(q, Sort):
        return "हर शब्द को उसके डिब्बे में डालिए। " + meanings(opts) + " शब्द खींचिए, या पहले शब्द पर tap कीजिए, फिर डिब्बे पर।"
    if isinstance(q, SwapQ):
        return ("Highlight किए गए शब्दों की जगह कौन सा शब्द आ सकता है? सोचिए, ये लोग काम कर रहे हैं, "
                "तो I, he, she, we, they. इन्हें काम मिल रहा है, तो me, him, her, us, them. "
                "और अगर बताना है किसका है, तो mine, hers, theirs. फिर सही शब्द चुनिए।")
    if isinstance(q, Gap):
        return "एक शब्द गायब है। पहले पूरा sentence पढ़िए, फिर हर option को खाली जगह में रखकर देखिए, और जो सही बैठे वो चुनिए।"
    if isinstance(q, Fix):
        tg = pool.get(q.focus)
        look = f" ध्यान से देखिए: {tg.job_hi}" if tg else ""
        return "इस sentence में एक गलती है।" + look + " सिर्फ गलत हिस्सा बदलकर पूरा sentence नीचे type कीजिए, फिर Check दबाइए।"
    if isinstance(q, Transform):
        return q.prompt_hi + " मतलब वही रखिए। पूरा नया sentence type कीजिए, फिर Check दबाइए।"
    if isinstance(q, Order) and any(parse(x)[0].tag == "aux" for x in q.tiles):
        return ("Parts को सही क्रम में tap कीजिए और सवाल बनाइए। English के सवाल में helper, जैसे do, does, did, is, are या will, "
                "कौन से पहले आता है। फिर कौन, यानी subject, फिर काम वाला शब्द, और फिर बाकी बातें। What या where हो, तो वो सबसे पहले।")
    if isinstance(q, Order) and forms:
        return ("Parts को English के सही क्रम में tap कीजिए। पहले कौन, यानी subject, फिर verb, यानी काम या है वाला हिस्सा, "
                "फिर किसे या क्या, और आख़िर में कब, कहाँ या कैसे।")
    if isinstance(q, Order):
        return ("Parts को English के सही क्रम में tap कीजिए। पहले कौन, यानी subject, फिर क्या किया, यानी verb, "
                "फिर किस पर, यानी object, और आख़िर में कब, कहाँ या कैसे।")
    return ""


def task_en(u: Unit, q) -> dict:
    """The task in one short English line (what to do). How to decide is said in Hindi (task_hi)."""
    t = tags()
    pool = t.all()
    forms = u.meta.taxonomy == "forms"
    if isinstance(q, Highlight):
        n = sum(1 for x in parse(q.s) if x.tag == q.find)
        return {"do": f"Tap every {pool[q.find].name.lower()} in this sentence ({'there is 1' if n == 1 else f'there are {n}'}), then press Check."}
    do = {
        Job: "What job does the highlighted word do here? Pick one.",
        Pair: "Choose the job of the same word in each sentence, then press Check.",
        Sort: "Put each word in the box for its job.",
        SwapQ: "Which word can take the place of the highlighted words?",
        Gap: "Pick the word that fills the gap.",
        Fix: CHECK_INSTRUCTION["fix"],
        Order: "Tap the parts in the right English order.",
    }
    if isinstance(q, Transform):
        return {"do": q.prompt}
    if forms and isinstance(q, Job):
        return {"do": "Which kind is the highlighted part? Pick one."}
    if forms and isinstance(q, Pair):
        return {"do": "Choose the kind of the highlighted part in each sentence, then press Check."}
    if isinstance(q, Order) and any(parse(x)[0].tag == "aux" for x in q.tiles):
        return {"do": "Tap the parts in the right order to make the question."}
    return {"do": next((v for k, v in do.items() if isinstance(q, k)), "")}


def question_payload(u: Unit, q) -> dict:
    d = q.model_dump()
    d["task_hi"] = hi(task_hi(u, q))
    d["task_en"] = task_en(u, q)
    d["gid"] = f"{u.id}/{q.id}"
    d["unit"] = u.id
    d["skill"] = skill(q)
    d["hi"] = hi(q.hi)
    d.pop("gem_hi")
    d["gem"] = {"note": q.gem, "hi": hi(q.gem_hi)} if q.gem else None
    if isinstance(q, (Job, Pair)):
        d["options"] = q.options or u.meta.compare
    if isinstance(q, (Job, Highlight, SwapQ)):
        d["s"] = sent(q.s)
    elif isinstance(q, Pair):
        d["a"], d["b"] = sent(q.a), sent(q.b)
    elif isinstance(q, Sort):
        d["words"] = [parse(w)[0].as_dict() for w in q.words]
        d["options"] = sorted({parse(w)[0].tag for w in q.words}, key=u.meta.compare.index) \
            if all(parse(w)[0].tag in u.meta.compare for w in q.words) else u.meta.compare
    elif isinstance(q, Order):
        d["tiles"] = [parse(t)[0].as_dict() for t in q.tiles]
    return d


def example_payload(e: Example) -> dict:
    return {"id": e.id, "s": sent(e.s), "note": e.note, "hi": hi(e.hi)}


def unit_payload(u: Unit) -> dict:
    m = u.meta
    return {
        "id": m.id, "slug": m.slug, "level": m.level, "title": m.title, "subtitle": m.subtitle,
        "taxonomy": m.taxonomy, "compare": m.compare, "intro": hi(m.intro_hi),
        "goal": m.goal, "can_do": m.can_do, "goal_hi": hi(m.goal_hi),
        "teach": teach_payload(u),
        "steps": {
            "hook": [block_payload(b) for b in m.hook],
            "concept": [block_payload(b) for b in m.concept],
            "compare": [block_payload(b) for b in m.compare_blocks],
        },
        "counts": {"examples": len(u.examples), "practice": len(u.practice)},
    }


def tags_payload() -> dict:
    return tags().model_dump()


def ui_payload() -> dict:
    x = ui()
    return {"praise": [hi(t) for t in x.praise], "encourage": [hi(t) for t in x.encourage],
            "perfect": hi(x.perfect), "goal_done": hi(x.goal_done), "guides": {k: hi(v) for k, v in x.guides.items()}}


# ---------------- what needs audio ----------------

def _walk_hi(v, out: set[tuple[str, str]]) -> None:
    if isinstance(v, dict):
        for k, x in v.items():
            if k == "hi" and isinstance(x, dict) and x.get("text"):
                out.add((x["text"], "hi"))
            else:
                _walk_hi(x, out)
    elif isinstance(v, list):
        for x in v:
            _walk_hi(x, out)


def shared_speakables() -> set[tuple[str, str]]:
    """Lines every unit can play: praise, encouragement, the goal message, step guides."""
    x = ui()
    return {(t, "hi") for t in [*x.praise, *x.encourage, x.perfect, x.goal_done, *x.guides.values()] if t}


def unit_speakables(u: Unit) -> set[tuple[str, str]]:
    """Every (text, lang) this unit's own pages and questions can play."""
    out: set[tuple[str, str]] = set()
    p = unit_payload(u)
    p.pop("teach")   # its Hindi is added below
    te = u.meta.teach
    out.add((te.intro.hi, "hi"))
    for x in [*te.samples, *te.find]:
        out.add((x.hi, "hi"))
        out.update((w, "hi") for w in x.why.values())
    out.update((f.hint_hi, "hi") for f in te.find)
    out.add((u.meta.intro_hi, "hi"))
    out.update((b.question_hi, "hi") for b in u.meta.hook if isinstance(b, Hook))
    out.add((u.meta.goal_hi, "hi"))
    out.update((task_hi(u, q), "hi") for q in u.practice)
    out.update((e.hi, "hi") for e in u.examples)
    _walk_hi([p, [question_payload(u, q) for q in u.practice]], out)
    return {(t, lang) for t, lang in out if t}


def speakables() -> set[tuple[str, str]]:
    """Every (text, lang) the app can play. tools/make_audio.py renders exactly this set."""
    out = shared_speakables()
    for u in units().values():
        out |= unit_speakables(u)
    return out


# ---------------- context for the doubt chat ----------------

def unit_context(u: Unit, step: str = "", gid: str = "", answered: bool = False,
                 answer: str = "", correct: bool | None = None) -> str:
    """A compact, plain-text picture of what the learner is studying (for the chat's system prompt)."""
    m = u.meta
    t = tags()
    pool = {"roles": t.roles, "pos": {**t.pos, **t.helpers}, "forms": t.all()}[m.taxonomy]
    lines = [f"Unit {m.id}: {m.title}. {m.subtitle}",
             "Compares: " + "; ".join(f"{pool[c].name} ({pool[c].job})" for c in m.compare if c in pool)]
    for b in m.hook + m.concept + m.compare_blocks:
        if isinstance(b, Hook):
            lines.append(f"Hook: wrong “{b.wrong}” → right “{b.right}”. {b.why}")
        elif isinstance(b, Rule):
            lines.append(f"Rule – {b.title}:\n{b.text.strip()}")
        elif isinstance(b, (Lenses, Pairs, Machine, L1Order, SwapDemo, Chooser, Timeline, Morph, Flip, Counter)):
            lines.append(f"{b.title}: {getattr(b, 'note', '')}")
        elif isinstance(b, Traps):
            lines.append("Common mistakes: " + "; ".join(f"“{x.wrong}” → “{x.right}” ({x.why})" for x in b.items))
    if step:
        lines.append(f"The learner is on the “{step}” step.")
    if gid:
        uu, q = find_item(gid)
        if q:
            d = q.model_dump(exclude={"hi"})
            if not answered:
                for k in ("answer", "a_answer", "b_answer", "accept", "why", "references"):
                    d.pop(k, None)
                lines.append(f"Question on screen (NOT answered yet, don't reveal the answer): {d}")
            else:
                lines.append(f"Question on screen (already answered; you may explain it fully): {d}")
                if answer:
                    lines.append(f"The learner answered: {answer!r} — {'correct' if correct else 'wrong'}.")
    return "\n".join(lines)
