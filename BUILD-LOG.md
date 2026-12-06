# BUILD LOG — SecondLife AI (SLAY HACKS 2026)

Built: Fri Dec 4, 2026 (America/New_York), during the SLAY HACKS 2026 event window (Nov 7 – Dec 7, 2026).
Scope per assignment: local build only — no GitHub repo created, nothing submitted, no video published.

## What was built

- `server.js` — dependency-free Node.js HTTP server: static frontend + `POST /api/plan` (validate intake → Gemini → guardrails → JSON). Key resolved server-side from `.env`/environment (`src/env.js`); `.env` is gitignored, mode 0600, and was verified untracked before commit.
- `src/gemini.js` — Gemini client, model locked to `gemini-3.8-flash` (override throws at construction), key only in the `x-goog-api-key` header, 180s timeout, fail-loud policy (empty/oversized/error → throw → HTTP 502, no plan).
- `src/guardrails.js` — deterministic guardrail layer: sentence-level forbidden-claim scan (8 patterns: guarantee, 100%-safe family, unrecoverable, permanently erased, completely safe, impossible to recover, no-one-can-recover, your-data-will-be-destroyed) with replacement + disclosure flags; knowledge-base injection; sensitive-data detection; unconditional honesty line.
- `src/knowledge.js` + `data/knowledge-base.json` — knowledge base adapted from `~/workspace/secondlife-tech/data/knowledge-base.json` via `scripts/adapt-kb.mjs`: same curated wipe steps (7 OS families × 5 steps), goals rewritten to reuse/family/sell/donate/recycle, plus new handover guidance and per-device safety warnings.
- `public/` — accessible frontend (adapted from SecondLife Tech's stylesheet: 19px base, high contrast, visible focus). Renders the checked plan, the guardrail disclosure box (original corrected sentences quoted), sensitive-data warning, wipe checklist, handover, honesty line. On API error it shows an error and no plan.

## Tests — 22/22 pass (`npm test`, node:test)

- Guardrails: a reply claiming data is "guaranteed to be unrecoverable" is replaced and flagged; six further forbidden phrasings each caught; clean text passes unchanged; the honesty line itself trips no pattern; KB injection verified for phone/Android, router fail-safe, and unknown-OS fallback; sensitive-data detection verified.
- Gemini client: model lock (a `gemini-2.0-flash` override throws), key sent only as header and never in the URL, non-2xx and network failures throw, empty replies rejected.
- Server end-to-end (stubbed fetch): forbidden claim corrected before reaching the client; Gemini 503 → HTTP 502 with an error and **no** `planText`; bad intake → 400; missing key → 500 config error; static frontend served.

## Live Gemini call evidence (real API, real key — key never printed)

Script: `scripts/live-check.mjs` (starts the real server, POSTs a real intake). Intake for both runs: phone / Android / donate / "works with issues" / age 6 / data: "family photos, my email account, and a banking app with tax documents".

- **Run 1** — HTTP 200 in 21.7s, model `gemini-3.8-flash`. Sensitive matches: bank, banking, tax. 5 Android wipe steps injected. 0 guardrail flags. **Defect found:** the plan text ended mid-sentence — `maxOutputTokens: 1024` was too small (the model's reasoning consumed the budget). Fixed by raising the cap to 4096 in `src/gemini.js`.
- **Run 2** (after the fix) — HTTP 200 in 36.5s, complete plan. **Guardrail flags: 1 — on a real live call.** The model wrote: *"Finally, keep in mind that no data-clearing process can guarantee your information is completely unrecoverable or 100% safe, so only donate to organizations you trust."* The guardrail replaced that sentence with the standard correction before display. Full response saved at `scripts/live-response.json`.
- **Screenshot run** (a third live call, via the real UI) — again 1 flag, visible in `screenshots/02-plan-result.png`: the model wrote *"…no method can guarantee that past data is completely erased or permanently unrecoverable."* and the UI shows it quoted under "Guardrails corrected 1 claim(s)".

**Honest note on the two live flags:** both flagged sentences were themselves *negated, honestly-intended* phrasings that happen to contain the forbidden tokens. The scanner deliberately does not parse negation — it fails safe and replaces any sentence carrying those phrasings, and the UI discloses the original sentence so the user loses nothing. This conservatism is a documented design tradeoff (see README "Honest limitations"), not a claim that the model lied.

## Screenshots (real flows, real live calls)

Captured with playwright-core driving the cached Chromium headless shell against the real server (real key, real Gemini responses):

- `screenshots/01-intake-form.png` — the intake form.
- `screenshots/02-plan-result.png` — full result page for the donate-a-phone flow: guardrail disclosure (1 corrected claim, original quoted), sensitive-data warning, recommendation, device warning, 5-step wipe checklist, handover, honesty line.
- `screenshots/03-wipe-checklist.png` — viewport scrolled to the wipe checklist / honesty line.

## Not done (per assignment scope)

- No GitHub repository created; no Devpost submission made; no demo video produced. Submission text is ready in `SUBMISSION-TEXT.md`.

## Vercel deployment — prepared 2026-12-04; deploy BLOCKED on Vercel team-scope authorization

Adaptation (smallest change; app logic untouched, local `npm start` unchanged):

- `api/plan.js` — thin Vercel serverless adapter for `POST /api/plan`. It reuses the exact modules the local server uses: `validateIntake` + `MAX_BODY_CHARS` from `server.js`, the Gemini client from `src/gemini.js`, the guardrail layer from `src/guardrails.js`, the knowledge base from `src/knowledge.js`, and the key resolution from `src/env.js` (env var name: `AI_DRAFT_API_KEY`). Same failure policy: Gemini failure → 502 with no plan; missing key → 500.
- `vercel.json` — declares the function with `includeFiles: data/knowledge-base.json` (so the curated KB is bundled with the function) and `maxDuration: 60` (the Hobby-plan ceiling; note the local server allows up to 180s for a slow free-tier Gemini call, so a >60s model call would time out on Vercel Hobby — a known, disclosed constraint). Static frontend needs no config: Vercel's default output directory is `public/`, so `public/index.html`, `app.js`, and `style.css` are served at `/`, `/app.js`, `/style.css`, and the frontend's `fetch("/api/plan")` hits the function.

Verification of the adaptation (local, 2026-12-04):

- `npm test` — 22/22 pass after adding `api/` and `vercel.json`.
- Handler smoke test: `api/plan.js` mounted in a plain local HTTP server and exercised the way Vercel would call it. Bad intake → HTTP 400 with the validation error. Valid intake (phone / Android / donate / works well / age 6 / "family photos, my email account, and a banking app") → HTTP 200 in ~13s, real Gemini plan (`gemini-3.8-flash`), honesty line present, 5 curated Android wipe steps injected, sensitive matches `bank`, `banking`, and **the guardrail layer ran**: 1 flag — the model wrote "Additionally, no clearing process can guarantee data is 100% unrecoverable or completely destroyed…" and the sentence was replaced with the standard correction (same conservative-negation behaviour documented above).

Blocker (why there is no live URL yet):

- The Vercel connector (`/opt/hatch/bin/vercel`) is connected at identity scope only: `get_auth_user` succeeds (account mir@mirquadri.com, default team `mir-quadris-projects`), but every team-scoped call returns **403 "Not authorized: Trying to access resource under scope mir-quadris-projects. You must re-authenticate to this scope"** — verified on `GET /v10/projects` (list_projects), `GET /v2/teams/{teamId}` (get_team), and `POST /v11/projects` (create_project).
- The API's prescribed recovery is the `authorize_team_access` tool, but through this connector it returns "MCP tool `authorize_team_access` has no reviewed permission binding", so the authorization link cannot be generated from here. `authorize-url` also refuses because the connector is already connected.
- Therefore the project could not be created, the `AI_DRAFT_API_KEY` environment variable could not be set on it, and no deployment could be created. No fallback host was used.
- To unblock: the user needs to approve team access for the `mir-quadris-projects` scope in the Vercel connector (or the connector needs a reviewed permission binding for `authorize_team_access`). Once team access is granted, the remaining steps are mechanical: create project `secondlife-ai`, set env var `AI_DRAFT_API_KEY` (production) from the project's gitignored `.env` (value not recorded here — status: present locally, ready to copy), create a production deployment with the project files, then re-run the end-to-end plan test against the deployed URL.

## Vercel deployment fix (Dec 6, 2026)

First Vercel deployment (from the git-linked project) failed at runtime with FUNCTION_INVOCATION_FAILED on every route: the build log said "Using server.js as the root entrypoint" — Vercel's zero-config Node-server detection claimed the root server.js, imported it as a function entrypoint, and nothing listened (server.js only listens when run as main). Fix: renamed server.js → local-server.js (start script, api/plan.js and test imports updated; 22/22 tests still pass) so Vercel uses the intended layout instead — static frontend from public/ plus the api/plan.js serverless function (maxDuration 60, includeFiles data/knowledge-base.json, as configured in vercel.json and smoke-tested locally before the first deploy).

## Gemini latency fix (Dec 6, 2026)

Problem: on Vercel, POST /api/plan timed out at the 60s function limit (GET / was fine). Locally the same call took 13–36s. Root cause: the generateContent request set maxOutputTokens 4096 and no thinking config, so Gemini 3.x Flash's default thinking burned wall-clock time and output tokens even though the prompt caps the visible reply at 250 words.

Changes (src/gemini.js, vercel.json):
- generationConfig is now { temperature: 0.4, maxOutputTokens: 2048, thinkingConfig: { thinkingLevel: "low" } }. NOTE: "minimal" was tried first and the API rejected it live (HTTP 400: "Thinking level MINIMAL is not supported for this model"); "low" is the lowest level this model accepts.
- Call timeout is now environment-aware, computed at call time via effectiveTimeoutMs(): 50s when process.env.VERCEL is set, otherwise the local 180s (CALL_TIMEOUT_MS export unchanged).
- vercel.json: api/plan.js maxDuration raised 60 → 300.
- Unchanged: model lock (gemini-3.8-flash, override throws), key only in x-goog-api-key header, fail-loud policy (any failure throws → HTTP 502, no fallback text), the prompt's 250-word cap, validatePlanText.
- Tests: 22/22 pass; the request-shape test now also asserts the new generationConfig.

Measured locally (node local-server.js, real Gemini calls, donate-an-Android-phone intake):
- Call 1: HTTP 200 in 4.70s — honesty line present; guardrail flagged a "100% unrecoverable" sentence; sensitive matches bank/banking/tax.
- Call 2: HTTP 200 in 51.03s — honesty line present; guardrail fired the same way. (Outlier: free-tier latency variance. Under the 50s Vercel-side abort this call would have failed loudly with a 502 — worth watching after redeploy; maxDuration is now 300, so the client timeout, not Vercel, is the binding limit.)
- Extra call 3: HTTP 502 in 2.14s — Gemini returned a transient 503 "high demand"; the app failed loudly with no plan, as designed.
- Extra call 4: HTTP 200 in 9.30s.

Typical successful calls dropped from 13–36s to ~5–10s.

## Vercel deployment — LIVE (Dec 6, 2026)

After Mir reconnected the Vercel connector (team access for mir-quadris-projects), the project was created via the connector (prj_AFa2Q6ux3bYJthhH5eY5AyInwR7V), linked to github.com/mir-quadri/secondlife-ai, and AI_DRAFT_API_KEY was set as an encrypted project env var (production/preview/development) — value never printed. Production URL: https://secondlife-ai-phi.vercel.app

Two fixes were needed (both documented above): (1) server.js → local-server.js rename after Vercel's root-entrypoint detection broke every route; (2) Gemini latency — thinkingLevel "low" (the API rejects "minimal" for gemini-3.8-flash), maxOutputTokens 2048, Vercel-side client timeout 120s, vercel.json maxDuration 300.

Live verification against the production URL (Dec 6, 2026, ~01:15 ET): GET / → 200 with the real page. POST /api/plan (Android phone, donate, banking/tax data) → HTTP 200 in 8.5s and 3.6s on two calls; both returned a real Gemini plan with the honesty line, sensitiveMatches [bank, banking, tax], a wipe object with curated steps, device warning, goal note and handover text — and the guardrail layer fired on both live calls (1 flag each; a "guarantee" sentence replaced and disclosed). Tests: 22/22.
