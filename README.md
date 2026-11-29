# GrammarQuest

A game-style English grammar course for Hindi-speaking kids. Every rule is explained in simple,
spoken-style Hindi. Practice sentences come from a child's world: school, friends and home.

All lessons, examples and exercises are written in advance as YAML. An LLM is used only for two
things: checking typed answers that don't match the pre-written ones, and an "Ask" doubt chat.

![Today page: daily goal, streak and the World 1 unit map](docs/screenshots/today.png)

![A practice question with Hindi instructions, feedback, and the Ask a doubt chat](docs/screenshots/practice-and-chat.png)

## Features

- **Course map**: 4 worlds and 35 units, following
  [English Grammar Topic List and Learning Map.md](English%20Grammar%20Topic%20List%20and%20Learning%20Map.md).
  Units that have content can be played; the rest show as "coming soon".
- **Each unit has four parts**:
  - **Learn**: teaches before it asks. A Hindi intro comes first, then coloured example sentences
    (tap a word to see why it is a noun, a pronoun…), then guided finds where the learner taps
    the word.
  - **Examples**
  - **Practise**: rounds of 10 questions.
  - **Exam**: 40 of 50 passes the unit and opens the next one. There is one try a day. 45 of 50,
    at least 3 days later, masters the unit.
- **Spaced review**: questions come back when they are due. The **Review** tab shows today's due
  questions and the latest mistakes.
- **Daily goal**: about 60 active minutes, split across Learn, Examples and Practise. Meeting the
  goal keeps a streak going, and 5 goal days in a week earn a streak freeze.
- **Small rewards**:
  - "So close" feedback for answers that are a word or two off.
  - An "I guessed" button.
  - Challenge questions after a run of right answers.
  - Rare **gems** (famous traps with a surprising note), kept in a Gem book.
  - Badges and a memory map that fades as questions come due.
- **Hindi narration** for every explanation (Gemini 2.5 Flash TTS). Plain English sentences are
  never spoken; the learner reads them.
- **"Ask" doubt chat** on every unit page. It sees only what's on the screen, has an optional
  voice mode, and saves nothing.
- **Daily AI limits** keep costs predictable (see [Configuration](#configuration)).

## Requirements

- Python 3.11+
- Node.js 22+ and npm, to build the frontend
- `ffmpeg`, which turns the TTS output into MP3 clips
- An [OpenRouter](https://openrouter.ai) API key. This is optional: without it the course still
  works, but there is no AI answer checking, no doubt chat and no narration.

## Quick start

```bash
pip install -r requirements.txt
cp .env.example .env        # then put your OpenRouter key in OPENAI_API_KEY
python run.py               # builds the frontend the first time, then opens http://127.0.0.1:8000
```

`python run.py --build` rebuilds the frontend, and `--no-browser` stops it opening a browser.

For development with hot reload, run `python run.py --no-browser` in one terminal and
`cd frontend && npm run dev` in another, then open http://localhost:5173.

## Configuration

All settings live in `.env` (see [.env.example](.env.example)):

| Variable | Default | What it does |
|---|---|---|
| `OPENAI_BASE_URL` | `https://openrouter.ai/api/v1` | Any OpenAI-compatible API |
| `OPENAI_API_KEY` | – | API key (or set `OPENROUTER_API_KEY`) |
| `OPENAI_MODEL` | – | Model for the answer checker and the chat |
| `APP_PORT` | `8000` | Port the app runs on |
| `TTS_MODEL` | `google/gemini-2.5-flash-tts` | Speech model (through OpenRouter) |
| `TTS_VOICE` | `Sulafat` | Any of the 30 Gemini voices |
| `TTS_STYLE` | warm, patient teacher | How the voice should sound |
| `TTS_DAILY_LIMIT` | `100` | Spoken chat replies per day for the whole app (course clips are not limited) |
| `LLM_DAILY_LIMIT` | `500` | Text AI calls per day for the whole app (chat + answer checker) |

The limits reset at local midnight. When the speech limit is used up, the chat's voice mode
turns off. When the text limit is used up, the Ask button shows a short message instead of
opening the chat. You can see usage and cost per model at `/api/usage`.

## Audio

Clips are made on demand. The first time anyone plays a text, the backend generates it, saves it
to `content/audio/` and serves the saved file from then on. Clips are named by a hash of the
voice, language and text, so an edited text gets a new clip. Spoken chat replies are never saved.

Generated audio is **not in git** (`*.mp3` is ignored). Only the small UI sound effects in
`frontend/public/sfx/` are committed.

```bash
python tools/make_audio.py           # delete clips the content no longer uses
python tools/make_audio.py --check   # only report (exit 1 if any clip is stale)
python tools/make_audio.py --render  # pre-render every missing clip now (uses credits)
```

## Players and data

Login is a simple username with no password, because this is meant to run locally or for a
small group. Progress is stored in SQLite (`progress.db`, which is gitignored):

- **Players** (`users`)
- **Every answer** (`attempts`), with each question's review state
- **Rounds and exams**
- **Time spent per unit**
- **Activity** (logins, page views, finished rounds)
- **AI usage**: tokens and cost per call

## Project structure

```
backend/    FastAPI: content schema (content.py), learning rules, progress (SQLite), AI checks, chat, speech, usage limits
content/    course.yaml, tags.yaml, ui.yaml, units/<id>-<slug>/ (unit, examples, practice)
frontend/   Vite + React + TypeScript: kit/ (shared plumbing), blocks/, questions/, play/, pages/
tools/      make_audio.py (course clips), make_sfx.py (UI sounds)
tests/      content, learning, API and audio checks
docs/       COURSE_BUILDING_GUIDE.md
```

## Adding a unit

Read [docs/COURSE_BUILDING_GUIDE.md](docs/COURSE_BUILDING_GUIDE.md) first. It covers the teaching
style (teach before asking, kid-simple Hindi, sentences from a child's world) and the YAML format.
After editing content, run the tests. Content is validated at startup, so a broken file fails
loudly:

```bash
python -m pytest -q tests
```
