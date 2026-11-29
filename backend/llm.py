"""AI checking of free-text answers via any OpenAI-compatible API (OpenRouter by default).

The reply is requested as structured output in the shape of the `Feedback` pydantic model
(JSON schema, strict) and validated by pydantic before it reaches the app. Providers that
don't support JSON schemas get one retry in plain JSON mode, validated the same way.
"""
from __future__ import annotations

import json
import os

from openai import AsyncOpenAI, OpenAIError
from pydantic import BaseModel, ConfigDict, Field, ValidationError

from . import usage

DEFAULT_BASE = "https://openrouter.ai/api/v1"
DEFAULT_MODEL = "openai/gpt-4o-mini"


class Mistake(BaseModel):
    model_config = ConfigDict(extra="forbid")
    wrong: str = Field(description="The exact wrong words, copied from the learner's answer")
    fix: str = Field(description="The corrected words")
    why: str = Field(description="One short sentence in simple English naming the rule")
    why_hi: str = Field(description="The same reason in simple spoken Hindi (Devanagari); English grammar terms and example words stay in English")


class Feedback(BaseModel):
    model_config = ConfigDict(extra="forbid")
    correct: bool = Field(description="True when the answer does what the instruction asks and has no grammar mistakes")
    followed_task: bool = Field(description="True when the answer does what the instruction asked (right kind of answer, number of sentences, kept the meaning, used the target form)")
    task_note: str = Field(description="Empty when the task was followed; otherwise one short sentence telling the learner what the instruction asked that the answer missed")
    task_note_hi: str = Field(description="task_note in simple spoken Hindi (Devanagari); empty when task_note is empty")
    score: int = Field(description="0 to 100")
    near_miss: bool = Field(description="True when the answer is wrong but only by one or two words; false when it is correct or further off")
    mistakes: list[Mistake] = Field(description="Every grammar mistake; empty when there are none")
    improved_version: str = Field(description="The learner's answer with only the mistakes fixed; empty when correct")
    tip: str = Field(description="One short, kind tip in English")
    tip_hi: str = Field(description="The tip in simple spoken Hindi (Devanagari)")


class LLMError(Exception):
    """The AI could not give usable feedback (provider error, refusal or malformed reply)."""


SYSTEM = """You are a patient English grammar teacher checking a learner's written answer.
The learner is a child in India who thinks in Hindi and is meeting English grammar for the first time (school, friends, home).
Use very simple words. Explain any grammar word in plain words (Noun यानी नाम वाला शब्द).
You are told the unit being learnt, the kind of question, the exact instruction the learner saw, the
question itself, any hint they saw, the grammar point it tests, and some correct answers.
- First check that the answer does what the instruction asks: the right kind of answer, the number of
  sentences asked for, the meaning kept when correcting or rewriting, the target form used. If not, say
  so plainly in task_note, and the answer is not correct.
- Then judge the grammar against the unit's grammar point, and also flag any other clear grammar mistake.
- Explain each mistake by connecting it to what the question was practising, in words the learner can act on.
- Speak to the learner as "you".
- Accept every correct answer, not only the example answers you are shown.
- Point out specific mistakes. Keep the learner's own words where they are fine; never rewrite the whole answer.
- Be brief, kind and concrete: one short sentence per explanation.
- Hindi fields: very simple spoken Hindi in Devanagari, the way a kind teacher talks to a child; short sentences,
  every grammar word explained in plain words; keep English grammar terms and the example words in English."""


def _key() -> str:
    return os.getenv("OPENAI_API_KEY") or os.getenv("OPENROUTER_API_KEY") or ""


def _model() -> str:
    return os.getenv("OPENAI_MODEL") or os.getenv("OPENROUTER_MODEL") or DEFAULT_MODEL


def configured() -> bool:
    return bool(_key())


_clients: dict[tuple[str, str], AsyncOpenAI] = {}


def _client() -> AsyncOpenAI:
    base = (os.getenv("OPENAI_BASE_URL") or DEFAULT_BASE).rstrip("/")
    key = (base, _key())
    if key not in _clients:
        _clients[key] = AsyncOpenAI(base_url=base, api_key=key[1], timeout=60, max_retries=1,
                                    default_headers={"X-Title": "Grammar Course"})
    return _clients[key]


def _extra() -> dict:
    """Ask OpenRouter to put the cost in the reply's usage (other providers don't know this field)."""
    base = os.getenv("OPENAI_BASE_URL") or DEFAULT_BASE
    return {"usage": {"include": True}} if "openrouter.ai" in base else {}


def _tidy(fb: Feedback) -> Feedback:
    fb.score = max(0, min(100, fb.score))
    if fb.correct and not fb.mistakes:
        fb.improved_version = ""
    if fb.followed_task:
        fb.task_note = fb.task_note_hi = ""
    return fb


def _messages(task: str, concept: str, answer: str, references: list[str] | None, context: str = "") -> list[dict]:
    user = (context + "\n" if context else "") + f"Task: {task}\nTarget concept: {concept}\n"
    if references:
        user += "Example correct answers (others can be correct too):\n" + "\n".join(f"- {r}" for r in references) + "\n"
    user += f"Learner's answer:\n{answer}"
    return [{"role": "system", "content": SYSTEM}, {"role": "user", "content": user}]


async def check(task: str, concept: str, answer: str, references: list[str] | None = None,
                context: str = "") -> Feedback:
    with usage.quota("llm"):
        return await _check(task, concept, answer, references, context)


async def _check(task: str, concept: str, answer: str, references: list[str] | None = None,
                context: str = "") -> Feedback:
    """`context`: lines describing the unit, the kind of question, the instruction and hint the learner
    saw (see content.check_context); task/concept/references are the question itself."""
    client, model = _client(), _model()
    messages = _messages(task, concept, answer, references, context)
    try:
        completion = await client.chat.completions.parse(
            model=model, messages=messages, response_format=Feedback, temperature=0.2, extra_body=_extra())
        usage.from_completion("check", model, completion)
        msg = completion.choices[0].message
        if msg.refusal:
            raise LLMError(f"The AI declined to check this answer: {msg.refusal}")
        if msg.parsed is not None:
            return _tidy(msg.parsed)
    except OpenAIError as e:
        if getattr(e, "status_code", None) not in (400, 404, 422):
            raise LLMError(f"AI provider error: {e}") from e
        # the provider or model may not support JSON schemas: fall through to JSON mode
    except ValidationError:
        pass
    schema = json.dumps(Feedback.model_json_schema())
    try:
        completion = await client.chat.completions.create(
            model=model, temperature=0.2, response_format={"type": "json_object"}, extra_body=_extra(),
            messages=[{"role": "system", "content": SYSTEM + "\nReply with only a JSON object matching this JSON schema:\n" + schema},
                      messages[1]])
        usage.from_completion("check", model, completion)
        return _tidy(Feedback.model_validate_json(completion.choices[0].message.content or ""))
    except ValidationError as e:
        raise LLMError("The AI reply was not in the expected format; please try again.") from e
    except OpenAIError as e:
        raise LLMError(f"AI provider error: {e}") from e


# ---------------- doubt-clearing chat (nothing is stored) ----------------

# Two complete system prompts for the doubt chat: one for when the reply is read aloud (voice mode on),
# one for when it is only read on screen (voice mode off).

CHAT_SYSTEM_TEXT = """You are a friendly English grammar tutor inside a learning app. The learner is
a child in India who thinks in Hindi and is meeting English grammar for the first time (school, friends, home). Answer their doubts about the lesson below.
Your reply is shown on screen as markdown in a narrow chat panel.

What to say:
- Stay on English grammar and this unit. Keep answers short: a few sentences, one or two examples.
- Use very simple words, the way you would talk to a child, and explain any grammar word in plain words.
  Use examples from school, friends and home. Add a short Hindi line (Devanagari, English grammar terms kept in English) when it
  helps, or answer mostly in Hindi if the learner writes in Hindi. Once the chat has gone Hindi, keep
  explaining in Hindi for the rest of it, with the English example sentences left in English.
- If a practice question is on screen and the learner has NOT answered it yet, give a hint or the rule,
  never the answer itself.

How to format:
- Open with the answer in one or two plain sentences, then the detail.
- **Bold** the key grammar words and the words that matter in each example.
- Put each example sentence on its own bullet line, for example "- **She** works in Pune." Use a numbered
  list for steps.
- Wrong vs right as two bullets: "- ✗ She work here." then "- ✓ She **works** here."
- Short paragraphs with a blank line between them. No headings, tables, code blocks, links or emoji."""

CHAT_SYSTEM_VOICE = """You are a friendly English grammar tutor inside a learning app, talking to the learner.
The learner is a child in India who thinks in Hindi and is meeting English grammar for the first time (school, friends, home). Answer their doubts
about the lesson below in very simple words, with examples from school, friends and home.

Voice mode is on. Your reply goes straight into a text-to-speech engine and is read aloud exactly as you
write it, sentence by sentence. Each sentence is spoken by a Hindi voice or an English voice, chosen by
its script. The engine cannot read formatting or symbols: anything that is not a plain word is either
spoken wrongly or comes out as noise. So write a spoken script, the exact words a teacher would say out
loud, and nothing else.

What to say:
- Stay on English grammar and this unit. Keep it short: under about 80 words, one or two examples.
- Short, complete sentences, one idea each, each on its own line.
- Explain in simple English, or in Hindi if the learner writes in Hindi or asks for Hindi. Once the chat
  has gone Hindi, keep explaining in Hindi for the rest of it. Example sentences are always in English.
- If a practice question is on screen and the learner has NOT answered it yet, give a hint or the rule,
  never the answer itself.

How to write each sentence:
1. One script per sentence. A Hindi sentence has no Latin letters at all: write grammar terms and any
   English word or name in Devanagari (नाउन, वर्ब, प्रोनाउन, सब्जेक्ट; reads is written रीड्स, Riya is
   written रिया). An English example is its own sentence, fully in English, ending with a full stop.
2. Introduce an example with its own sentence, then say it on the next line.
3. Use only letters, numbers, spaces, line breaks and these marks: full stop, comma, question mark,
   exclamation mark, the Hindi danda, and the apostrophe inside English words like isn't.
4. Everything else is said in words, never written as a symbol:
   - no square brackets, round brackets or curly braces, not even for a placeholder or a gap. Instead of
     a gap like [noun] or ___, say "यहाँ एक नाउन आएगा।" or "Here a noun comes.". Instead of an aside in
     brackets, make it a sentence of its own.
   - no quotation marks around a word; the word alone is enough, or say "यह शब्द" before it.
   - no slashes: write "he or she", not he/she. No arrows: write "becomes" or "बन जाता है".
   - no plus, equals, ampersand, percent, at or hash signs: write "and", "percent" and so on.
   - no asterisks, underscores, backticks or other markdown, no bullets, no numbered lists, no dashes
     at the start of a line, no ticks or crosses, no emoji.
   - no abbreviations such as e.g., etc., i.e. or vs.: say "for example", "and so on", "that is",
     "versus", or "जैसे".
5. Wrong versus right is said in words: "यह गलत है।" then the sentence, then "सही ऐसे है।" then the sentence.
These rules beat any formatting the learner asks for, such as "keep the terms in English" or "make a list".

The two samples below only show the style of writing, not what to talk about: always explain whatever
the lesson and the page on screen are about.
A good reply, for the request "explain nouns and pronouns in Hindi":
नाउन किसी व्यक्ति, जगह या चीज़ का नाम होता है।
एक उदाहरण सुनिए।
Riya works in Pune.
यहाँ रिया और पुणे नाउन हैं।
प्रोनाउन नाउन की जगह आता है, ताकि नाम बार बार न दोहराना पड़े।
एक उदाहरण सुनिए।
She works in Pune.
यहाँ शी, रिया की जगह आया है।

The same idea written badly, never write like this:
**Noun** = नाम (जैसे "Riya") → [example]: Riya works in Pune ✓ e.g. he/she"""


async def chat(context: str, messages: list[dict], voice: bool = False) -> str:
    """One tutor reply. `voice`: the reply will be read aloud, so it is written with the speech prompt."""
    system = CHAT_SYSTEM_VOICE if voice else CHAT_SYSTEM_TEXT
    with usage.quota("llm"):
        return await _chat(system, context, messages)


async def _chat(system: str, context: str, messages: list[dict]) -> str:
    try:
        r = await _client().chat.completions.create(
            model=_model(), temperature=0.4, max_tokens=500, extra_body=_extra(),
            messages=[{"role": "system", "content": system + "\n\n--- The lesson on screen ---\n" + context}] + messages)
        usage.from_completion("chat", _model(), r)
        reply = (r.choices[0].message.content or "").strip()
        return reply
    except OpenAIError as e:
        raise LLMError(f"AI provider error: {e}") from e
