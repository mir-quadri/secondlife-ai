# SecondLife AI — Devpost submission text (SLAY HACKS 2026)

## Project name

SecondLife AI

## Elevator pitch

An AI advisor that gives old devices a safe second life: Gemini drafts a personalised reuse / donate / sell / recycle plan for your old phone, laptop, tablet, or router — and a deterministic guardrail layer checks every sentence before you see it, so the AI can never promise your data is "gone for good".

## The problem

Millions of usable devices sit in drawers or go to landfill because their owners don't know what to do with them — and the moment a device changes hands is exactly when personal data leaks. Generic AI advice makes this worse: chatbots confidently give wipe advice and sometimes imply a factory reset guarantees your data is destroyed. It doesn't. A reset can leave data recoverable, accounts can stay signed in, and an unsupported router reused as a "security device" endangers a whole home network. People need advice that is personalised *and* honest about its limits.

## The solution

SecondLife AI combines a generative model with a deterministic safety layer:

1. **Intake.** The user describes the device: type, operating system, age, condition, what data is on it, and their goal (reuse, give to family, sell, donate, recycle).
2. **AI plan.** Google Gemini drafts a short, personalised plan: the best next life for that device, why it fits the owner's goal, and the limits to know.
3. **Guardrails check the draft before display:**
   - Every sentence is scanned for forbidden claims ("guaranteed", "100% safe", "unrecoverable", "permanently erased", …). An offending sentence is replaced with a fixed honest correction, and the UI **discloses the correction and quotes the original sentence**.
   - The wipe checklist is injected from a curated local knowledge base (per OS family: back up → sign out → remove SIM/card → encrypt where offered → factory reset). The model is never allowed to write wipe steps.
   - A per-device safety warning is injected (e.g. an unsupported router must not be used in any network role).
   - If the user mentions sensitive data (banking, tax, medical, passwords), a stronger warning is added.
   - Every plan ends with the honesty line: a factory reset alone may not erase all data; for highly sensitive data, physical destruction of the storage is the only certainty.
4. **Fail loudly, never fabricate.** If the AI call fails, the user sees a clear error and no plan. There is no canned fallback dressed up as AI.

## AI implementation

- **Model:** Google Gemini (`gemini-3.8-flash`, locked in code — an attempted override throws), called server-side from a small Node.js server. The API key is sent only in the `x-goog-api-key` header and never reaches the browser.
- **Prompt design:** the model is asked only for the recommendation narrative (best next life / why it fits / limits to know). It is explicitly instructed not to write wipe steps and never to claim data can be guaranteed destroyed — and the guardrail layer enforces that instruction deterministically, because a prompt is a request, not a guarantee.
- **Guardrail layer:** pure, deterministic Node.js — sentence-level forbidden-claim scanning with replacement + disclosure, knowledge-base injection, sensitive-data detection, and the unconditional honesty line. It is covered by unit tests and an end-to-end test in which a stub model claims data is "guaranteed unrecoverable" and the claim is corrected before it reaches the client.
- **Verified live:** real Gemini calls were run end-to-end during the build (evidence in `BUILD-LOG.md`, full response saved in the repo). In one live call the model itself produced a sentence containing the forbidden phrasings and the guardrail caught and corrected it before display.

## Disclosure

SecondLife AI extends the author's earlier deterministic prototype, **SecondLife Tech**, with a new AI layer built during this event: the Gemini plan generation, the guardrail pipeline, the server, and this frontend are new. The curated knowledge base (wipe steps, plan cautions) was adapted from SecondLife Tech's, with new goal notes, handover guidance, and device warnings written for this project. The app gives guidance only — it never wipes a device.

## Built with

- Node.js (no runtime dependencies)
- Google Gemini API (`gemini-3.8-flash`)
- Vanilla HTML / CSS / JavaScript (accessible: large text, high contrast, visible focus)
- node:test

## Try it

```
# .env at the project root: AI_DRAFT_API_KEY=<your Google AI Studio key>
npm start        # http://127.0.0.1:3200/
npm test         # 22 tests
```
