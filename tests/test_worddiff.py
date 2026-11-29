"""Word-level differences for puzzle targets."""
from backend import worddiff as W


def test_wrong_indices():
    wrong = "She speaks English very good, and her slides look nicely."
    right = "She speaks English very well, and her slides look nice."
    assert [wrong.split()[i] for i in W.wrong_indices(wrong, right)] == ["good,", "nicely."]


def test_extra_words_are_wrong():
    wrong = "Let’s discuss about the bug after we will reach to the office."
    right = "Let’s discuss the bug after we reach the office."
    assert [wrong.split()[i] for i in W.wrong_indices(wrong, right)] == ["about", "will", "to"]


def test_same_words():
    assert W.same_words("Yesterday I the report sent.", "Yesterday I sent the report.")
    assert not W.same_words("I sent it.", "I send it.")
