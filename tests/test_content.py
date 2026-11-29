"""Course content: schema, notation rules, bank sizes, Hindi everywhere."""
import re

import pytest

from backend import content
from backend.notation import parse, plain

HINDI = re.compile(r"[ऀ-ॿ]")
UNITS = list(content.units().values())


def test_content_loads():
    course, tags, ui, units = content.load()
    assert units and course.levels


@pytest.mark.parametrize("u", UNITS, ids=lambda u: u.id)
def test_unit_rules(u):
    assert content.check_unit(u, content.tags()) == []


@pytest.mark.parametrize("u", UNITS, ids=lambda u: u.id)
def test_bank_sizes(u):
    assert len(u.practice) >= 90, "about 100 practice questions per unit"
    assert len(u.examples) >= 40, "about 40 examples per unit"


@pytest.mark.parametrize("u", UNITS, ids=lambda u: u.id)
def test_hindi_everywhere(u):
    texts = [u.meta.intro_hi, u.meta.goal_hi] + [q.hi for q in u.practice] + [q.gem_hi for q in u.practice if q.gem] + [e.hi for e in u.examples]
    for b in u.meta.hook + u.meta.concept + u.meta.compare_blocks:
        texts += [getattr(b, "hi", "")] if b.type != "traps" else [t.hi for t in b.items]
    missing = [t for t in texts if not HINDI.search(t or "")]
    assert not missing, missing[:3]


def test_notation():
    t = parse("{The new intern}/S joined/V [today/M] .")
    assert [x.text for x in t] == ["The new intern", "joined", "today", "."]
    assert t[2].target and t[2].tag == "M" and t[3].punct
    assert plain("Wow/int , she/pro left/v !") == "Wow, she left!"
    assert plain("I will [email] you.") == "I will email you."


def test_every_unit_is_in_the_course():
    ids = {r.id for lvl in content.course().levels for r in lvl.units if r.folder}
    assert ids == set(content.units())
