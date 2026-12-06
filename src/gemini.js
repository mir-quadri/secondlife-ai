/**
 * Gemini client for SecondLife AI.
 *
 * MODEL LOCK: gemini-3.8-flash ONLY. gemini-2.0-flash is retired (verified
 * 404 model-not-found on 2026-10-30) and must never be used. Any caller
 * that tries to override the model fails loudly at client construction,
 * before any network call.
 *
 * The API key is sent only in the x-goog-api-key header of the outbound
 * request — never in a URL, log line, or response. Call pattern follows
 * paypal-invoicepilot/src/gemini-adapter.ts.
 *
 * FAILURE POLICY: every failure throws. There is no fallback text, no
 * canned plan, and no truncation — the server turns a throw into an
 * HTTP 502 and the UI shows an error instead of a plan.
 */
export const GEMINI_MODEL = "gemini-3.8-flash";
export const GEMINI_API_BASE = "https://generativelanguage.googleapis.com";
export const MAX_PLAN_CHARS = 6000;
export const CALL_TIMEOUT_MS = 180000; // local default: free-tier Gemini can take ~40-60s
export const VERCEL_CALL_TIMEOUT_MS = 120000; // inside the 300s function limit; measured free-tier outliers reach ~51s

/** Effective per-call timeout, computed at call time: on Vercel the
 * function has a hard duration cap, so abort earlier (50s) and fail
 * loudly rather than be killed mid-request; locally keep 180s. */
export function effectiveTimeoutMs() {
  return process.env.VERCEL ? VERCEL_CALL_TIMEOUT_MS : CALL_TIMEOUT_MS;
}

/**
 * Build the plan prompt from a validated device intake.
 * The model is asked ONLY for the personalised recommendation narrative.
 * Wipe steps are deliberately NOT requested: the app supplies curated
 * steps from its local knowledge base, so the model can never invent a
 * wipe procedure. The model is also told never to promise data
 * destruction — and the guardrail layer scans for such promises anyway.
 */
export function buildPlanPrompt(intake) {
  const lines = [
    `Device type: ${intake.deviceLabel}`,
    `Operating system family: ${intake.osFamily}`,
  ];
  if (intake.ageYears != null) lines.push(`Approximate age: ${intake.ageYears} years`);
  lines.push(`Condition: ${intake.condition}`);
  lines.push(`What data is on it: ${intake.dataDescription}`);
  lines.push(`Owner's goal: ${intake.goal}`);
  return [
    "You are advising the owner of an old device who wants to give it a safe second life.",
    "Write a short, practical plan using exactly these three section headings, each on its own line:",
    "BEST NEXT LIFE",
    "WHY THIS FITS",
    "LIMITS TO KNOW",
    "",
    "Rules:",
    "- Keep the whole reply under 250 words, in plain language.",
    "- Recommend ONE best next life under BEST NEXT LIFE, matched to the owner's goal.",
    "- Do NOT give data-wiping or factory-reset steps. A separate verified checklist is supplied by the app; you may refer to 'the wipe checklist below' but never write wipe steps yourself.",
    "- NEVER claim or imply that data can be guaranteed destroyed, 100% safe, completely erased, or unrecoverable. No method can promise that.",
    "- Do not name specific shops, recyclers, prices, or resale values — you do not know the owner's area or market.",
    "- Be honest about limits: an old device that no longer receives software or firmware updates must not be suggested for sensitive accounts or as a security device.",
    "",
    "Device details:",
    ...lines,
  ].join("\n");
}

/** Join Gemini's candidate parts into plain text. Returns "" when absent. */
export function extractGeminiText(data) {
  if (!data || typeof data !== "object") return "";
  const candidates = data.candidates;
  if (!Array.isArray(candidates) || candidates.length === 0) return "";
  const parts = candidates[0]?.content?.parts;
  if (!Array.isArray(parts)) return "";
  return parts
    .map((p) =>
      p && typeof p === "object" && typeof p.text === "string" ? p.text : "",
    )
    .join("");
}

/**
 * Validate the raw model reply. REJECTS (throws) on empty or oversized
 * output — never truncates, never substitutes invented text.
 */
export function validatePlanText(raw) {
  const text = typeof raw === "string" ? raw.trim() : "";
  if (!text) {
    throw new Error("Gemini returned an empty plan. No plan was generated.");
  }
  if (text.length > MAX_PLAN_CHARS) {
    throw new Error(
      `Gemini returned an oversized plan (${text.length} chars). No plan was generated.`,
    );
  }
  return text;
}

/**
 * Create a Gemini caller. options: { apiKey, fetchFn?, model? }.
 * A model override other than GEMINI_MODEL throws immediately.
 */
export function createGeminiClient(options) {
  if (!options || typeof options.apiKey !== "string" || !options.apiKey) {
    throw new Error("Gemini client requires a non-empty apiKey.");
  }
  if (options.model !== undefined && options.model !== GEMINI_MODEL) {
    throw new Error(
      `Gemini model is locked to ${GEMINI_MODEL}; refusing override "${options.model}".`,
    );
  }
  const fetchFn = options.fetchFn ?? fetch;
  const apiKey = options.apiKey;

  /** Ask Gemini for a plan narrative for a validated intake. Throws on any failure. */
  return async function generatePlan(intake) {
    const prompt = buildPlanPrompt(intake);
    let res;
    try {
      res = await fetchFn(
        `${GEMINI_API_BASE}/v1beta/models/${GEMINI_MODEL}:generateContent`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": apiKey,
          },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: {
              temperature: 0.4,
              maxOutputTokens: 2048,
              // Gemini 3.x Flash thinks by default; thinking tokens burn
              // wall-clock time and output budget even though the prompt
              // caps the visible reply at 250 words. The lowest thinking
              // level keeps the call fast enough for serverless limits.
              // ("minimal" is rejected by the API for this model —
              // verified live 2026-12-06; "low" is the floor.)
              thinkingConfig: { thinkingLevel: "low" },
            },
          }),
          signal: AbortSignal.timeout(effectiveTimeoutMs()),
        },
      );
    } catch (err) {
      throw new Error(
        `Gemini request failed: ${err instanceof Error ? err.message : "network error"}`,
      );
    }
    if (!res.ok) {
      // Sanitized: forward only the status + a short, key-free API message.
      let detail = "";
      try {
        const parsed = JSON.parse(await res.text());
        if (typeof parsed?.error?.message === "string") {
          detail = parsed.error.message.slice(0, 200);
        }
      } catch {
        // Non-JSON error body: report the status only.
      }
      throw new Error(
        detail
          ? `Gemini API failed (HTTP ${res.status}): ${detail}`
          : `Gemini API failed (HTTP ${res.status}).`,
      );
    }
    let data;
    try {
      data = await res.json();
    } catch {
      throw new Error("Gemini returned an unreadable response.");
    }
    return validatePlanText(extractGeminiText(data));
  };
}
