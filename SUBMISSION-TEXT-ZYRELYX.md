# SecondLife AI — Devpost submission text (Zyrelyx Global AI Hackathon)

## Project name

SecondLife AI

## Elevator pitch

SecondLife AI is a four-stage agent pipeline that gives old devices a safe second life: structured intake → Google Gemini drafts a personalised reuse / donate / sell / recycle plan → a deterministic verification layer checks every sentence before display → the user receives a safe handover plan with a curated wipe checklist. The generative model proposes; deterministic code disposes — so the AI can never promise your data is "gone for good".

## Live demo

- **Live deployed build:** `[PLACEHOLDER — live deployment URL to be inserted]`
- **Source repository:** https://github.com/mir-quadri/secondlife-ai
- **Technical walkthrough video:** https://www.youtube.com/watch?v=wyGkJANK4bY

## The problem

Millions of usable devices sit in drawers or go to landfill because their owners don't know what to do with them — and the moment a device changes hands is exactly when personal data leaks. Generic AI advice makes this worse: chatbots confidently give wipe advice and sometimes imply a factory reset guarantees your data is destroyed. It doesn't. A reset can leave data recoverable, accounts can stay signed in, and an unsupported router reused as a "security device" endangers a whole home network. People need advice that is personalised *and* honest about its limits — and a system architecture that enforces that honesty instead of merely requesting it in a prompt.

## The solution — an agent pipeline with a deterministic verification stage

SecondLife AI is built as a pipeline of four explicit stages, each with a defined contract:

1. **Intake (structured input).** The user describes the device: type, operating system, age, condition, what data is on it, and their goal (reuse, give to family, sell, donate, recycle). Intake is validated server-side; malformed input is rejected with HTTP 400 before any model call.
2. **Generation (Google Gemini).** The server calls Gemini to draft the recommendation narrative: the best next life for that device, why it fits the owner's goal, and the limits to know. The model is deliberately *not* asked to write wipe steps or safety procedures.
3. **Verification (deterministic guardrail layer).** Before anything reaches the user, the draft passes through a pure, deterministic Node.js layer:
   - Every sentence is scanned for forbidden claims about data destruction ("guaranteed", "100% safe", "unrecoverable", "permanently erased", and similar — 8 patterns). An offending sentence is replaced with a fixed honest correction, and the UI **discloses the correction and quotes the original sentence** — nothing is silently edited.
   - The wipe checklist is injected from a curated local knowledge base (per OS family: back up → sign out → remove SIM/card → encrypt where offered → factory reset). The model is never allowed to write wipe steps, so it cannot invent a procedure.
   - A per-device safety warning is injected (e.g. an unsupported router must not be used in any network role).
   - If the user mentions sensitive data (banking, tax, medical, passwords), a stronger warning is added.
   - Every plan ends with the honesty line: a factory reset alone may not erase all data; for highly sensitive data, physical destruction of the storage is the only certainty.
4. **Safe handover (checked output).** The user sees the verified plan, any guardrail corrections with their originals, the sensitive-data warning if triggered, the curated wipe checklist, and handover guidance for the chosen goal.

**Fail loudly, never fabricate.** If the Gemini call fails, the API returns HTTP 502 and the user sees a clear error and **no plan**. There is no canned fallback dressed up as AI output.

## Technical architecture (rubric: Technical Architecture)

- **Runtime:** dependency-free Node.js HTTP server (`local-server.js`) serving a static frontend plus `POST /api/plan`. The same modules power a thin Vercel serverless adapter (`api/plan.js`) for deployment, so local and deployed behaviour share one code path.
- **Model client (`src/gemini.js`):** Google Gemini, model locked in code to `gemini-3.8-flash` — an attempted override throws at construction. The API key is read server-side from the environment and sent only in the `x-goog-api-key` header; it never reaches the browser, a URL, a log, or a response.
- **Guardrail layer (`src/guardrails.js`):** pure deterministic functions — sentence-level forbidden-claim scanning with replacement + disclosure flags, knowledge-base injection, sensitive-data detection, and the unconditional honesty line. No model output bypasses it.
- **Knowledge base (`src/knowledge.js`, `data/knowledge-base.json`):** curated wipe steps (7 OS families × 5 steps), per-device warnings, goal notes, and handover guidance, injected deterministically per device type.
- **Testing:** 22 tests (`node:test`), all passing — guardrail scanner unit tests (including an end-to-end test in which a stub model claims data is "guaranteed to be unrecoverable" and the claim is corrected before it reaches the client), Gemini client tests (model lock, key handling, failure policy), and HTTP behaviour tests (success, AI failure → 502 with no `planText`, bad intake → 400, missing configuration → 500).
- **Verified live:** real Gemini calls were run end-to-end during the build (evidence in `BUILD-LOG.md`, full response saved in the repo at `scripts/live-response.json`). In a live call the model produced a sentence containing the forbidden phrasings ("…can guarantee your information is completely unrecoverable or 100% safe…") and the guardrail layer replaced it before display — the verification stage firing on real model output, not just on test stubs.

## Innovation (rubric: Innovation)

The common pattern for "safe AI" is a longer system prompt: ask the model nicely not to overclaim. SecondLife AI treats that as insufficient. The safety property — *no sentence promising data destruction reaches the user* — is enforced by deterministic code that the model cannot talk its way around, and every enforcement action is disclosed to the user with the original sentence quoted. The pipeline also inverts the usual division of labour: the model does only what it is good at (personalised recommendation narrative), while procedures with safety consequences (wipe steps, device warnings) come from a curated knowledge base the model cannot alter. The guardrail scanner is deliberately conservative — it does not parse negation, so even an honestly-worded sentence like "no process can guarantee…" is replaced with the standard correction, with the original shown. That tradeoff is documented, not hidden.

## Real-world utility (rubric: Real-World Utility)

The reuse / resale / donation moment is a real and common data-leak vector, and the audience is non-expert: people clearing out a drawer before a move, parents handing a phone to a child, donors and small charities receiving devices. The frontend is built for that audience — accessible vanilla HTML/CSS/JS with large text, high contrast, and visible focus. The output is actionable end to end: a recommendation matched to the owner's stated goal, a concrete wipe checklist for their OS family, warnings specific to their device type, stronger warnings when sensitive data is mentioned, and handover guidance for selling, donating, or passing a device to family.

## Execution & demo clarity (rubric: Execution & Demo Clarity)

The walkthrough video (https://www.youtube.com/watch?v=wyGkJANK4bY) follows one device through all four pipeline stages: intake, the Gemini-generated plan, the guardrail disclosure box showing a corrected claim with its original sentence quoted, the injected wipe checklist, and the honesty line. Screenshots in the repository (`screenshots/`) show the real flows captured against the live app with real Gemini responses, including a result page where the guardrail layer corrected a claim from a live model call.

## Disclosure (per Zyrelyx sprint rules)

SecondLife AI was built during the Zyrelyx Dec 1–7, 2026 sprint window. The AI layer is new code written for this sprint: the Gemini plan generation, the guardrail pipeline, the server, the serverless adapter, and this frontend. The local knowledge base (curated wipe steps and plan cautions) was **adapted from the author's own earlier deterministic prototype, SecondLife Tech**, with new goal notes, handover guidance, and device warnings written for this project; this is disclosed here as the rules require for pre-existing material. The app gives guidance only — it never wipes a device.

## Built with

- Node.js (no runtime dependencies)
- Google Gemini API (`gemini-3.8-flash`)
- Vanilla HTML / CSS / JavaScript (accessible: large text, high contrast, visible focus)
- node:test

## Try it locally

```
# .env at the project root: AI_DRAFT_API_KEY=<your Google AI Studio key>
npm start        # http://127.0.0.1:3200/
npm test         # 22 tests
```
