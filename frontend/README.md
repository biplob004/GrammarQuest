# GrammarQuest frontend

Vite + React + TypeScript. See the [main README](../README.md) for how to run the whole app.

```bash
npm install
npm run dev     # http://localhost:5173, with the backend running on port 8000
npm run build   # writes dist/, which the backend serves
```

- `src/kit/`: shared plumbing (API client, voice, settings, limits, chat)
- `src/blocks/`: lesson cards
- `src/questions/`: question types
- `src/play/`: rounds, exams and results
- `src/pages/`: pages
