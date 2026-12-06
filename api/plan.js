/**
 * Vercel serverless entry for POST /api/plan.
 *
 * This is a thin adapter only: it reuses the exact same modules as the
 * local server (local-server.js) — validateIntake + MAX_BODY_CHARS from
 * local-server.js, the Gemini client from src/gemini.js, the guardrail layer
 * from src/guardrails.js, and the curated knowledge base from
 * src/knowledge.js. No app logic lives here, and the local `npm start`
 * path is unchanged.
 *
 * FAILURE POLICY (same as local-server.js): if Gemini fails, return HTTP 502
 * with an error and NO plan. If no API key is configured, return 500.
 */
import { MAX_BODY_CHARS, validateIntake } from "../local-server.js";
import { resolveApiKey } from "../src/env.js";
import { createGeminiClient, GEMINI_MODEL } from "../src/gemini.js";
import { applyGuardrails } from "../src/guardrails.js";
import { loadKnowledgeBase } from "../src/knowledge.js";

function sendJson(res, status, payload) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(payload));
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    sendJson(res, 405, { error: "This endpoint accepts POST only." });
    return;
  }
  const apiKey = resolveApiKey();
  if (!apiKey) {
    sendJson(res, 500, {
      error:
        "The server is not configured with a Gemini API key (AI_DRAFT_API_KEY). No plan can be generated.",
    });
    return;
  }
  let raw = "";
  try {
    for await (const chunk of req) {
      raw += chunk;
      if (raw.length > MAX_BODY_CHARS) {
        sendJson(res, 413, { error: "Request body too large." });
        return;
      }
    }
  } catch {
    sendJson(res, 400, { error: "Could not read the request body." });
    return;
  }
  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    sendJson(res, 400, { error: "Request body was not valid JSON." });
    return;
  }
  const kb = loadKnowledgeBase();
  const { intake, error } = validateIntake(body, kb);
  if (error) {
    sendJson(res, 400, { error });
    return;
  }
  let modelText;
  try {
    modelText = await createGeminiClient({ apiKey })(intake);
  } catch (err) {
    // Fail loudly: an error, never an invented plan.
    sendJson(res, 502, {
      error: `The AI plan could not be generated. ${err instanceof Error ? err.message : ""}`.trim(),
    });
    return;
  }
  const result = applyGuardrails(kb, intake, modelText);
  sendJson(res, 200, { ok: true, model: GEMINI_MODEL, intake, ...result });
}
