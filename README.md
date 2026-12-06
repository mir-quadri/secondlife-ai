# SecondLife AI

**Give an old device a safe second life — with an AI advisor whose output is checked before you ever see it.**

You describe a device (type, operating system, age, condition, what data is on it, and your goal: reuse it, give it to family, sell it, donate it, or recycle it). SecondLife AI asks Google's Gemini model to draft a personalised plan — the best next life for the device and why it fits — and then runs that draft through a **deterministic guardrail layer** before displaying anything:

1. **Forbidden-claim scan.** The model text is scanned sentence by sentence for promises no one can honestly make about data destruction — "guaranteed", "100% safe", "unrecoverable", "permanently erased", and similar. Any offending sentence is replaced with a fixed, honest correction, and the replacement is **disclosed in the UI** with the original sentence quoted.
2. **Curated knowledge injection.** The wipe checklist, per-device safety warnings, and handover guidance come from a local, human-curated knowledge base — the model never writes wipe steps, so it cannot invent a procedure.
3. **The honesty line, always.** Every plan ends with: *"Important: a factory reset alone may not erase all data. For highly sensitive data, physical destruction of the storage is the only certainty."*
4. **Sensitive-data detection.** If your description mentions banking, tax, medical, passwords, or similar, the plan carries a stronger warning.

If the Gemini call fails, the app shows a clear error and **no plan** — it never fabricates a plan or silently falls back to canned output presented as AI.

## Setup

Requirements: Node.js 20 or newer. No npm dependencies.

1. Provide a Gemini API key (Google AI Studio) in a `.env` file at the project root — the file is gitignored; never commit it:

   ```
   AI_DRAFT_API_KEY=your-key-here
   ```

   (Or set `AI_DRAFT_API_KEY` in the environment instead.)

2. Start the server:

   ```
   npm start
   ```

3. Open http://127.0.0.1:3200/ (override the port with `PORT`).

The key stays server-side: it is sent only in the `x-goog-api-key` header of the outbound Gemini request and is never exposed to the browser, a URL, a log, or a response.

## Tests

```
npm test
```

22 tests (node:test) cover the guardrail scanner (including a model reply claiming data is "guaranteed unrecoverable" — replaced and flagged end-to-end), the Gemini client (model lock, key handling, failure policy), intake validation, and the HTTP behaviour for success, AI failure (502, no plan), bad input (400), and missing configuration (500).

## Layout

- `local-server.js` — HTTP server: static frontend + `POST /api/plan`.
- `src/gemini.js` — Gemini client. Model locked to `gemini-3.8-flash`; any override throws.
- `src/guardrails.js` — the deterministic guardrail layer (pure, fully tested).
- `src/knowledge.js`, `data/knowledge-base.json` — curated wipe steps, warnings, goal notes, handover guidance (adapted from the author's earlier SecondLife Tech knowledge base).
- `public/` — accessible vanilla HTML/CSS/JS frontend (large text, high contrast, visible focus).
- `scripts/live-check.mjs` — runs a real end-to-end call against the live Gemini API and saves the response as evidence.
- `screenshots/` — screenshots of real flows, captured against the live app.

## Honest limitations

- Guidance is generic, per device type and OS family — not a substitute for your manufacturer's steps for your exact model.
- The guardrail scanner is deliberately conservative: it matches forbidden phrasings without parsing negation, so even an honestly-worded sentence like "no process can guarantee…" is replaced with the standard correction. The original sentence is always shown in the UI, so nothing is hidden.
- This app gives guidance only. It never wipes a device.

## License

MIT — see `LICENSE`.
