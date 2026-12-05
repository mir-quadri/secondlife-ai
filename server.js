/**
 * SecondLife AI server.
 *
 * A small Node.js HTTP server (no dependencies) that:
 *  - serves the static frontend from public/,
 *  - exposes POST /api/plan: validates the device intake, asks Gemini
 *    (server-side only — the API key never reaches the browser) for a
 *    personalised plan, runs the deterministic guardrail layer over the
 *    model output, and returns the checked plan as JSON.
 *
 * FAILURE POLICY: if Gemini fails, the API returns HTTP 502 with an
 * error message and NO plan. The app never fabricates a plan and never
 * falls back to canned output presented as AI.
 */
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { resolveApiKey } from "./src/env.js";
import { createGeminiClient, GEMINI_MODEL } from "./src/gemini.js";
import { applyGuardrails } from "./src/guardrails.js";
import {
  DEVICE_TYPES,
  GOALS,
  OS_FAMILIES,
  getDeviceLabel,
  loadKnowledgeBase,
} from "./src/knowledge.js";

const PUBLIC_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "public",
);
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
};
const CONDITIONS = ["works well", "works with issues", "broken"];
export const MAX_BODY_CHARS = 20000;

function sendJson(res, status, payload) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(payload));
}

/**
 * Validate a raw request body into an intake object.
 * Returns { intake } or { error } — never throws.
 */
export function validateIntake(body, kb) {
  if (!body || typeof body !== "object") return { error: "Request body must be a JSON object." };
  const { deviceType, osFamily, goal, condition, dataDescription, ageYears } = body;
  if (!DEVICE_TYPES.includes(deviceType)) {
    return { error: `deviceType must be one of: ${DEVICE_TYPES.join(", ")}.` };
  }
  if (!OS_FAMILIES.includes(osFamily)) {
    return { error: `osFamily must be one of: ${OS_FAMILIES.join(", ")}.` };
  }
  if (!GOALS.includes(goal)) {
    return { error: `goal must be one of: ${GOALS.join(", ")}.` };
  }
  if (!CONDITIONS.includes(condition)) {
    return { error: `condition must be one of: ${CONDITIONS.join(", ")}.` };
  }
  if (typeof dataDescription !== "string" || dataDescription.trim().length === 0) {
    return { error: "Please describe what data is on the device." };
  }
  if (dataDescription.length > 1000) {
    return { error: "dataDescription is too long (max 1000 characters)." };
  }
  let age = null;
  if (ageYears !== undefined && ageYears !== null && ageYears !== "") {
    age = Number(ageYears);
    if (!Number.isFinite(age) || age < 0 || age > 50) {
      return { error: "ageYears must be a number between 0 and 50." };
    }
  }
  return {
    intake: {
      deviceType,
      deviceLabel: getDeviceLabel(kb, deviceType),
      osFamily,
      goal,
      condition,
      dataDescription: dataDescription.trim(),
      ageYears: age,
    },
  };
}

/**
 * Build the HTTP server. Options:
 *  - apiKey:  Gemini key (null → /api/plan reports a config error).
 *  - fetchFn: fetch implementation (tests inject a stub; production
 *             uses the global fetch). The model stays locked.
 *  - kb:      knowledge base (defaults to the loaded JSON).
 */
export function createAppServer(options = {}) {
  const kb = options.kb ?? loadKnowledgeBase();
  const generatePlan =
    options.apiKey != null
      ? createGeminiClient({ apiKey: options.apiKey, fetchFn: options.fetchFn })
      : null;

  return createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", "http://127.0.0.1");

    if (url.pathname === "/api/plan") {
      if (req.method !== "POST") {
        sendJson(res, 405, { error: "This endpoint accepts POST only." });
        return;
      }
      if (!generatePlan) {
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
      const { intake, error } = validateIntake(body, kb);
      if (error) {
        sendJson(res, 400, { error });
        return;
      }
      let modelText;
      try {
        modelText = await generatePlan(intake);
      } catch (err) {
        // Fail loudly: an error, never an invented plan.
        sendJson(res, 502, {
          error: `The AI plan could not be generated. ${err instanceof Error ? err.message : ""}`.trim(),
        });
        return;
      }
      const result = applyGuardrails(kb, intake, modelText);
      sendJson(res, 200, { ok: true, model: GEMINI_MODEL, intake, ...result });
      return;
    }

    if (req.method !== "GET") {
      sendJson(res, 405, { error: "Method not allowed." });
      return;
    }
    // Static files from public/, with a traversal guard.
    const rel = url.pathname === "/" ? "index.html" : url.pathname.slice(1);
    const filePath = path.resolve(PUBLIC_DIR, rel);
    if (!filePath.startsWith(PUBLIC_DIR + path.sep)) {
      sendJson(res, 403, { error: "Forbidden." });
      return;
    }
    try {
      const data = await readFile(filePath);
      res.writeHead(200, {
        "Content-Type": MIME[path.extname(filePath)] ?? "application/octet-stream",
      });
      res.end(data);
    } catch {
      sendJson(res, 404, { error: "Not found." });
    }
  });
}

const isMain =
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const apiKey = resolveApiKey();
  if (!apiKey) {
    console.error(
      "[secondlife-ai] WARNING — no AI_DRAFT_API_KEY in the environment or project-root .env. The page will load, but /api/plan will return a configuration error until a key is provided.",
    );
  }
  const port = Number(process.env.PORT ?? 3200);
  const server = createAppServer({ apiKey });
  server.listen(port, "127.0.0.1", () => {
    console.log(
      `SecondLife AI listening on http://127.0.0.1:${port}/ (model ${GEMINI_MODEL})`,
    );
  });
}
