# Course building guide

For anyone adding the next unit to GrammarQuest, or building a new course in the same style.
**Part 1** is the owner's style rules. They came from real feedback on Units 1.1–1.4 (1.5–1.9 follow them too) and are not
optional. **Part 2** is the how-to. Read Part 1 before you write any content or code.

---

## Part 1: Style rules

### 1. The learners are kids: Hindi that is simple and complete

The learners are kids who think in Hindi and are meeting this grammar for the first time.
Every explanation they see is **Hindi only**. English `why` and `note` fields stay in the content,
but only the AI checker and the doubt chat read them. So every Hindi text must pass two tests.

**Simple: a child can follow it.**
- Assume they know nothing yet. Teach the idea; don't just name it.
- Use short sentences and everyday words, with one idea per sentence. Write in Devanagari and keep
  English grammar words in English letters ("Subject के लिए I आता है, me नहीं").
- Say what each grammar word means whenever it matters: "Noun यानी नाम वाला शब्द", "Pronoun यानी
  वो शब्द जो किसी के नाम की जगह आए", "Preposition यानी छोटा जोड़ने वाला शब्द, जिसके ठीक बाद कोई
  नाम आता है", "Subject यानी काम करने वाला, कौन?".
- Never leave a hard term unexplained (subject, object, complement, clause, uncountable, state verb,
  reflexive, plural…). Say it in plain words instead: "जिसे हम गिनते नहीं", "खुद को", "पूरी बात,
  जिसमें अपना काम वाला शब्द हो".
- Give one easy test the child can repeat: "आगे the लग सके तो noun", "कैसा है? तो adjective. कैसे
  किया? तो adverb", "ठीक बाद नाम आया तो preposition, पूरी बात आई तो conjunction".
- **Show it, don't just tell it.** This is the owner's own example: "यहाँ He एक pronoun है, क्योंकि ये किसी
  के नाम की जगह इस्तेमाल हुआ शब्द है। जैसे Ram called Priya, यहाँ हमने Ram की जगह He लगाया है,
  इसलिए He pronoun है।" Each word job has its demo:
  - pronoun: put the name back;
  - verb: change the time (fixes, fixed, will fix);
  - the other jobs: ask the question (कौन? क्या किया? कैसा है? कब?).
- Hindi equivalents help: Oops = उफ़!, Wow = वाह!, because = क्योंकि, so = इसलिए.

**Complete: the Hindi carries the whole explanation.**
- Say what the word is, **why**, and the rule or test it follows.
- In a sentence, explain **every coloured word**, not just the one the card is about.
- After an answer, say the right answer, why it is right, and why the tempting wrong one is wrong
  ("सही जवाब है well… good चीज़ के लिए, well काम के लिए").
- The Hindi never says less than the English `why` next to it, and never points to the English
  ("ऊपर लिखे निर्देश के हिसाब से"). Say the instruction itself.

**Every instruction has Hindi too**, not only explanations:
- each question (`task_hi`, built in `backend/content.py` from `job_hi` in `tags.yaml`, under a
  short English task line `task_en`);
- each puzzle (`question_hi`);
- each page (`guides` in `content/ui.yaml`, shown with a speaker by `PageGuide`);
- the answer tiles (`ask_hi`).

A new question type must add both `task_en` and `task_hi`.

### 2. Teach before you ask, and teach by contrast

- **Never quiz a learner on something they haven't been shown yet.** A unit opens on **Learn**,
  one screen at a time:
  1. a Hindi intro of what the unit teaches;
  2. about 8 coloured samples (tap any word to hear why it does its job);
  3. about 8 guided finds ("Tap every pronoun" with a Hindi hint; a wrong tap only explains, it is
     never marked);
  4. a "Next: Rules" button.

  Nothing in Learn is graded. Its place is remembered, and it starts from the beginning once
  finished. The parts of a unit are **Learn, Rules, Examples, Practise, Exam**. **Rules** has the
  rule cards, side-by-side cards, "Watch out" and the puzzle ("Try it"); its time counts toward
  the Learn goal. Questions come only in **Practise** and the **Exam**. There is no guided session.
- Teach confusable things **together**: noun vs pronoun vs verb, adjective vs adverb. Each unit
  names what it compares (`compare: [adj, adv]`) and keeps returning to the difference.
- Use **minimal pairs**: the same word doing two jobs ("your *email*" vs "I'll *email* you").
- Every unit has a **"Watch out"** list of real mistakes Indian learners make ("Myself Riya",
  "discuss about", "I am having two brothers").
- **Sentences come from a child's world: school, friends and home.** Classroom, homework, the
  playground, cricket, kites, birthdays, Diwali, Grandma, a puppy; kid names like Riya, Aarav, Kabir,
  Meera, Diya, Rohan. No office life (emails, clients, meetings, bugs). Avoid textbook London weather.

### 3. Every unit gets its own interaction

Don't pour every topic into one exercise engine. Ask what a good teacher would do with a whiteboard
for *this* topic, and build that. For example:
- word order: tap chunks into place;
- tenses: a timeline;
- prepositions of place: drop the object *in*, *on* or *at*.

The blocks and question types in `frontend/src/blocks` and `frontend/src/questions` are a starter
toolkit, not a template. Every new unit adds at least one interaction of its own. Only the plumbing
is shared: login, progress, review, the daily goal, passing, audio, the doubt chat, time tracking,
the AI checker and the app shell.

### 4. Big banks, random draws

- About **100 practice questions** and **40 examples** per unit.
- A round draws 10, mixing question types, with about 30% from units already started. Missed
  items come back by spaced review.
- `backend/learning.py` handles all this; you only supply the banks.

### 5. Plain, minimal, game-style UI

- Names say what they teach ("Adjective and adverb"), not clever names. Each unit has a one-line
  goal and three "After this unit you can…" points.
- **One thing on screen at a time.** A question shows at most one label, the English task and its
  Hindi. The answer sheet shows the result, the Hindi explanation and Continue, with AI detail
  behind "More detail".
- Line icons, never emoji icons; the one exception is the large 🎉 when the daily goal is met.
- No click sounds, and every button has the pointer cursor.
- Dark text on gold buttons.
- The design follows the "Night Quest" colour tokens in `frontend/src/index.css`.

### 6. Audio

- Audio is **only for Hindi explanations and the chat**. Plain English sentences are never spoken;
  the learner reads them (`sent()` always returns `audio: None`).
- Only one clip plays at a time, and audio stops when the page changes. Always use `kit/voice.ts`,
  never a bare `new Audio()`.
- A wrong answer plays its Hindi explanation. Opening an example plays its Hindi straight away.
- The header **Voice on / off** button stops all speech, so no new clips are made and no speech
  credit is spent.

### 7. AI only where needed, and every call counted

- Lessons, examples and closed questions are pre-written and checked instantly.
- The LLM checks only typed answers (`fix`, `transform`) that don't match `accept`. It uses Pydantic
  structured output (`backend/llm.py`) and gets the full context from the server
  (`content.check_context`): the unit, the instruction the learner saw, the grammar point and the
  correct answers. It first checks that the answer did what was asked, then the grammar.
- The doubt chat is stateless and sees only the page and the open conversation.
- The app works without an API key: learners then see model answers.
- Every paid call is recorded in `backend/usage.py` (table `ai_usage`): tokens and OpenRouter cost
  per model and use. Trophies shows the totals.
  - Chat calls pass `extra_body=_extra()` and call `usage.from_completion`.
  - Speech logs its generation id, and the cost is filled in later.
  - A new AI call must be recorded the same way.

### 8. Honest progress, healthy engagement

- **Passing:** a unit is **Passed** at 40 of 50 in its exam and **Mastered** at 45 of 50, taken
  3 or more days later.
  - One exam try a day. The exam is the only way to pass, and passing opens the next unit.
  - There are no XP, levels or stars.
- **Daily goal:** active time in every part: Learn 15 min, Examples 9, Practise 36 (`GOAL` in
  `learning.py`). Time counts only while the tab is in front and the learner is active.
- **Streak:** a streak day is a goal day. Five goal days in a week earn a freeze, which covers one
  missed day.
- **Trophies headline:** long-term memory, meaning answers right when a question comes back 3+ days
  later. Judge features by that.
- **Hooks we use:**
  - guided finds (retrieval right after teaching);
  - honest near misses ("So close: one word off", still wrong);
  - rare **gems** (content, not points);
  - a memory map that fades as questions come due;
  - a harder question after 4 right, an easier one after 2 misses.
- **Red lines:** never celebrate a wrong answer, no guilt or streak-fear copy, and every round ends
  with a clear stop.

---

## Part 2: How to build

### 1. The pieces

```
content/
  course.yaml            the map: levels and units (title, hint, compare, folder)
  tags.yaml              word jobs, helpers, sentence roles, forms: name, colour, icon, ask, job, job_hi, ask_hi
  ui.yaml                shared Hindi lines: praise, encouragement, page guides
  units/<id>-<slug>/
    unit.yaml            meta, goal, teach (Learn), puzzle, rule cards, compare blocks
    examples.yaml        ~40 tagged example sentences
    practice.yaml        ~100 questions
  audio/                 clips made on first play (gitignored, never hand-edited)
backend/
  content.py             the schema (Pydantic), extra checks, API payloads, task_en/task_hi, speakables()
  notation.py            the sentence notation parser
  learning.py            review, rounds, passing, unlocks, daily goal, streak (pure functions)
  progress.py            SQLite: users, attempts, item_state, rounds, time, activity, ai_usage
  llm.py / usage.py      AI checker and doubt chat / cost tracking
  gemini_tts.py          Gemini 2.5 Flash TTS through OpenRouter (clips and chat)
  live_tts.py, main.py   on-demand chat speech; FastAPI endpoints
frontend/src/
  kit/                   shared plumbing: api, voice, ui parts, Sentence, Speaker, Guide, ChatDock
  blocks/                lesson blocks, and Teach.tsx (the Learn flow)
  questions/  play/      question views; the round runner, answer flow and results
  pages/                 Today, Unit, Review, Trophies
tools/make_audio.py      deletes stale clips (and can pre-render)
tests/                   content, learning, API and audio checks
```

### 2. Sentence notation

| Write | Meaning |
|---|---|
| `Riya/n kicked/v it/pro .` | each word tagged with its job; punctuation untagged |
| `{the client}/O` | a multi-word chunk with one tag |
| `I will [email] you.` | `[target]`: the word a question asks about |

Tags come from `content/tags.yaml`:
- word jobs: `n pro v adj adv prep conj int`;
- helpers: `det` and `x` (the "to" before a verb);
- sentence roles: `S V O C M`;
- forms (verb forms and noun kinds, Units 1.5–1.9): `state act` (state / action verb), `simple cont`
  (present simple / continuous), `past will going`, `aux neg` (helper verb / not), `cn un`
  (countable / uncountable noun).

A unit uses word jobs (`taxonomy: pos`), roles (`taxonomy: roles`), or `taxonomy: forms`, which allows
every tag: tag the parts by role (`{Riya}/S {is playing}/cont {cricket}/O .`) or the words by job
(`I/pro have/v some/det milk/un .`), with the unit's own form tags in `compare`. In a forms unit the
`job` and `pair` tasks ask "which kind is the highlighted part?", and an `order` question whose tiles
include `aux` asks to build a question. A new tag needs a
colour, an icon, `ask`/`job` in English, and `job_hi`/`ask_hi` in Hindi.

### 3. Add a unit

1. **Plan the teaching:**
   - what the unit compares;
   - the three most common mistakes;
   - the Learn samples and finds;
   - the interaction you will build.
2. **Add it to `content/course.yaml`.** A unit without `folder` shows as "coming soon".
   ```yaml
   - {id: "1.5", title: "Be, do and have", hint: "When to say am / is, do or have",
      compare: state verbs · action verbs, folder: 1.5-be-do-have}
   ```
3. **Write `unit.yaml`:**
   ```yaml
   id: "1.5"
   slug: be-do-have
   level: 1
   title: "Be, do and have"
   subtitle: One line on what the unit is about.
   taxonomy: pos
   compare: [v]
   intro_hi: "Hindi intro."
   goal: "Plain one-sentence goal."
   can_do: ["Three concrete things the learner can do"]
   goal_hi: "The goal in Hindi."
   teach:                              # Learn
     intro: {hi: "What this unit teaches, in simple Hindi (spoken when Learn opens)"}
     samples:                          # ~8; every word whose tag is in `compare` needs a why
       - s: "Riya/n kicked/v the/det ball/n ."
         why:
           Riya: "यहाँ Riya एक noun है, क्योंकि ये एक लड़की का नाम है।"
           kicked: "यहाँ kicked एक verb है… समय बदलकर देखिए: kicks, kicked, will kick."
           ball: "…"
         hi: "Hindi for the whole sentence"
     find:                             # ~8; the learner taps every word tagged `find`
       - s: "He/pro called/v her/pro ."
         find: pro
         hint_hi: "यहाँ कोई नाम नहीं है। कौन से शब्द लोगों के नाम की जगह आए हैं?"
         why: {He: "...", called: "...", her: "..."}
         hi: "Hindi reasoning, spoken after the answer"
   hook:                               # the puzzle, shown at the end of Learn as "Try it"
     - {type: hook, wrong: "...", right: "...", question: "...", question_hi: "...", why: "...", hi: "..."}
   concept: [ ... ]                    # rule cards
   compare_blocks: [ ... ]             # side by side, minimal pairs, "Watch out"
   ```
   - **Block types:** `hook`, `rule`, `lenses`, `swap`, `pairs`, `traps`, `machine`, `l1order`, and
     (in `frontend/src/blocks/forms.tsx`) `chooser` (pick a subject, see am/is/are, has/have… change; 1.5),
     `timeline` (tap when a sentence happens: habit, now, past, plan, later; 1.6, 1.7), `morph` (cards that
     flip go → went → didn't go; 1.7), `flip` (one sentence as telling, question and no, the helper jumps;
     1.8), `counter` (+ adds one: two pencils, but two glasses of milk; 1.9). Add your own when none fits (§5).
   - **`why` keys:** the word as written (`word#2` for a repeat; the chunk's text in role units).
   - **Exam checks:** every block except the hook has `checks: {skills: ["job:adj", "gap:"], n: 2}`,
     naming the questions that test it. Skills are keys or prefixes; quote them. Each needs at least
     `n × 3` matching questions. To list a bank's skills:
     `python -c "from backend import content; from collections import Counter; print(Counter(content.skill(q) for q in content.units()['1.2'].practice))"`.
   - **Puzzle words:** the hook finds the words to tap by comparing `wrong` with `right`. If that
     guess is off, list them in `spot:`.
4. **Write `examples.yaml`** (~40). Every word is tagged. Tapping a sentence shows and plays only
   its Hindi, so it must explain every coloured word (§1). `note` is English, for the chat only.
   ```yaml
   - id: bdh-01
     s: She/pro has/v two/adj brothers/n .
     note: "have" for owning is a state: no -ing.
     hi: "Has एक verb है, यानी काम वाला शब्द, पर यहाँ ये कोई चलता हुआ काम नहीं, बस बताता है उसके पास क्या है। इसलिए ing नहीं लगता, she is having गलत है। Two बताता है कितने brothers."
   ```
5. **Write `practice.yaml`** (~100, mixed). Every item has `id`, `type`, `why` (English, for the
   AI) and `hi` (what the learner sees).

   | type | the learner… | key fields |
   |---|---|---|
   | `job` | picks the job of the `[target]` word | `s`, `answer`, `options?` |
   | `highlight` | taps every word with a job | `s` (fully tagged), `find` |
   | `swap` | replaces the `[target]` | `s`, `options`, `answer` |
   | `pair` | labels one word in two sentences | `a`, `a_answer`, `b`, `b_answer` |
   | `gap` | fills the `___` | `s`, `options`, `answer` |
   | `fix` | corrects a sentence | `wrong`, `accept[]`, `focus` |
   | `transform` | rewrites a sentence | `prompt`, `prompt_hi`, `source`, `accept[]` |
   | `sort` / `order` | sorts words / orders tiles | `words` / `tiles`, `accept[]` |

   - **Typed answers:** they're matched against `accept` first. An answer one or two words off gets
     "So close"; anything else goes to the AI.
   - **Gems:** about five per unit are famous traps, with a surprising note in `gem` and `gem_hi`.
     They turn up about 1 round in 3.
6. **Build the unit's own interaction** (§5).
7. **Run the checks** (§6) and play the unit yourself.

### 4. What the checks enforce

`content.check_unit()` and the tests fail when:
- **Tags:** a word is untagged where tagging is required, or uses an unknown tag.
- **Questions:**
  - a `job`, `swap` or `pair` sentence lacks exactly one `[target]`;
  - an answer isn't among its options;
  - a `gap` lacks exactly one `___`;
  - a `fix` accepts the wrong sentence;
  - an `order` answer doesn't use exactly the tiles.
- **Learn:** a `why` key isn't in its sentence, a compared word has no `why`, or a find tag is
  missing from its sentence.
- **Content:**
  - an id repeats;
  - a bank is too small (under 90 questions or 40 examples);
  - a `hi` has no Hindi;
  - a gem has only one of `gem` and `gem_hi`;
  - a card's `checks` match too few questions;
  - a question lacks `task_en` or `task_hi`;
  - an English sentence has audio.
- **Audio:** stale clips are left in `content/audio/`.

YAML note: only `true`/`false` are booleans, so `on`, `off`, `yes` and `no` stay words.

### 5. A new block, question type or page

- **Block** (e.g. a tense timeline):
  1. add a model to the `Block` union in `backend/content.py`, with checks in `check_unit()` and a
     payload in `block_payload()`;
  2. add its TypeScript type in `kit/types.ts`;
  3. write a view in `frontend/src/blocks/` with a case in `BlockView`.
- **Question type:** the same steps, using the `Question` union and `QuestionView`. Then add its
  `task_en` and `task_hi`, and add it to `check_context` if it is typed. The component gets
  `{ q, tags, done, onAnswer }` and calls `onAnswer({ correct, answer, expected })` once. Build on
  `play/flow.tsx` (`useAnswerFlow`, `QuestionCard`, `Sheet`); don't copy it.
- **Every interaction** gives instant feedback with the Hindi explanation, works by keyboard and
  touch, and plays audio only through the voice channel.
- **A fully custom unit page** (a story, a simulation) doesn't exist yet. Suggested route:
  1. add an optional `page:` field to `UnitMeta`;
  2. build `frontend/src/units/<id>/Page.tsx` with a small registry;
  3. render it from `Unit.tsx`.

  Keep using `Runner`, `useTimeTracker`, `ChatDock` and `useVoice`/`Say` inside it.
- **A new course (another subject)** keeps the plumbing and Part 1. It needs a new `course.yaml`
  and `tags.yaml`, its own interactions, and its own prompts in `llm.py`.

### 6. Checks before you finish

```bash
python -m pytest -q tests                    # content rules, learning logic, API, audio
cd frontend && npx tsc -b && npm run build   # types and build
python tools/make_audio.py                   # delete stale clips (--check only reports)
```

Then play the unit in a browser:
- all of Learn: tap words, make a wrong tap, use Show answer;
- each part;
- an exam;
- a round with right and wrong answers.

**Never use the real progress database.** Run a scratch server:

```bash
PROGRESS_DB=/tmp/scratch.db APP_PORT=8001 python run.py --no-browser
```

Clips are made on first play with Gemini TTS (voice and tone set by `TTS_VOICE` and `TTS_STYLE` in
`.env`). A clip's name is a hash of voice, language and text, so an edited text gets a new clip and
`make_audio.py` deletes the old one. `content.speakables()` lists every text that may be spoken; a
new payload that uses `hi(...)` is covered automatically.

---

## Checklist for a new unit

- [ ] Plain name in `course.yaml` and `unit.yaml`; a plain goal, three can-do points, goal in Hindi
- [ ] Compares confusable items; `teach:` with intro, ~8 samples and ~8 finds; a "Watch out" list
- [ ] **At least one interaction built for this topic**
- [ ] ~40 examples and ~100 mixed practice questions, all from school, friends and home
- [ ] Hindi is **simple for kids** (grammar words explained, one easy test, a demo) and **complete**
      (what, why and the rule; every coloured word; never less than the English `why`)
- [ ] Every instruction has Hindi: `task_hi`, puzzle `question_hi`, page `guides`, `prompt_hi`
- [ ] `checks:` on every card; `spot:` on the puzzle if needed; about five gems
- [ ] Tests, type check and build pass; no stale clips; played in a browser on a scratch server
