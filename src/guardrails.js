/**
 * Deterministic guardrail layer for SecondLife AI — the "responsible AI"
 * half of the project. The Gemini model writes the recommendation
 * narrative; NOTHING the model writes reaches the user unchecked.
 *
 * For every model reply, this layer:
 *  1. SCANS the text sentence by sentence for forbidden claims — promises
 *     about data destruction that no one can honestly make ("guaranteed",
 *     "100% safe", "unrecoverable", ...). An offending sentence is
 *     REPLACED with a fixed correction sentence, and the replacement is
 *     recorded in `flags` so the UI can show the user exactly what was
 *     caught and changed.
 *  2. INJECTS the curated wipe steps and safety warning for the device
 *     from the local knowledge base. The model never writes wipe steps.
 *  3. APPENDS the honesty line to every plan, unconditionally.
 *  4. FLAGS sensitive-data mentions in the owner's own description
 *     (banking, tax, medical, passwords, work files) with a stronger
 *     warning, because the right advice changes when the data matters.
 *
 * This module is pure and deterministic: same input, same output, no
 * network, no model. It is fully covered by tests.
 */
import {
  getDeviceLabel,
  getDeviceWarning,
  getGoalNote,
  getHandover,
  getWipeSteps,
} from "./knowledge.js";

/**
 * The honesty line appended to EVERY plan. A factory reset is not a
 * promise; for highly sensitive data, physical destruction is the only
 * certainty. (Checked: this line itself matches no forbidden pattern.)
 */
export const HONESTY_LINE =
  "Important: a factory reset alone may not erase all data. For highly sensitive data, physical destruction of the storage is the only certainty.";

/** Fixed replacement for any sentence that makes a forbidden claim. */
export const CORRECTION_SENTENCE =
  "No method can guarantee that data is gone for good — follow the verified wipe checklist below, and treat physical destruction as the only certainty for highly sensitive data.";

/**
 * Forbidden claim patterns. Each entry has a stable id (surfaced in flags)
 * and a regex tested against individual sentences.
 */
export const FORBIDDEN_PATTERNS = [
  { id: "guarantee", pattern: /\bguarantee[ds]?\b/i },
  { id: "hundred-percent", pattern: /100\s*%\s*(safe|secure|erased|gone|unrecoverable|protected)/i },
  { id: "unrecoverable", pattern: /\bunrecoverable\b/i },
  { id: "permanently-erased", pattern: /\bpermanently\s+(erased|deleted|destroyed|gone|wiped)\b/i },
  { id: "completely-safe", pattern: /\bcompletely\s+(safe|secure|erased|wiped|destroyed)\b/i },
  { id: "impossible-to-recover", pattern: /\bimpossible\s+to\s+(recover|retrieve|restore)\b/i },
  { id: "no-one-can-recover", pattern: /\bno\s+(one|way)\s+(can|could)\s+(ever\s+)?(recover|retrieve|restore|access)\b/i },
  { id: "data-destroyed-promise", pattern: /\byour\s+data\s+(will\s+be|is)\s+(destroyed|erased|gone\s+forever)\b/i },
];

/** Split text into sentences, keeping it simple and deterministic. */
export function splitSentences(text) {
  const matches = String(text).match(/[^.!?\n]+[.!?]+|[^.!?\n]+$/g);
  return (matches ?? []).map((s) => s.trim()).filter(Boolean);
}

/**
 * Scan model text for forbidden claims.
 * Returns { text, flags } where `text` has each offending sentence
 * replaced by CORRECTION_SENTENCE (consecutive duplicates collapsed) and
 * `flags` lists { patternId, sentence } for every replacement, so the UI
 * can disclose exactly what the guardrail changed.
 */
export function scanForForbiddenClaims(text) {
  const flags = [];
  const out = [];
  for (const sentence of splitSentences(text)) {
    const hit = FORBIDDEN_PATTERNS.find((f) => f.pattern.test(sentence));
    if (hit) {
      flags.push({ patternId: hit.id, sentence });
      if (out[out.length - 1] !== CORRECTION_SENTENCE) out.push(CORRECTION_SENTENCE);
    } else {
      out.push(sentence);
    }
  }
  return { text: out.join(" "), flags };
}

const SENSITIVE_KEYWORDS = [
  "bank",
  "banking",
  "tax",
  "medical",
  "health record",
  "password",
  "passport",
  "social security",
  "work file",
  "company file",
  "financial",
  "salary",
  "legal",
];

/** True when the owner's data description mentions sensitive categories. */
export function detectSensitiveData(dataDescription) {
  const lower = String(dataDescription ?? "").toLowerCase();
  return SENSITIVE_KEYWORDS.filter((k) => lower.includes(k));
}

/**
 * Run the full guardrail pipeline over a raw model reply.
 *
 * @param {object} kb       Loaded knowledge base.
 * @param {object} intake   Validated intake { deviceType, osFamily, goal, dataDescription, ... }.
 * @param {string} rawModelText  Unchecked Gemini output.
 * @returns {{ planText: string, flags: object[], sensitiveMatches: string[],
 *             wipe: object, deviceWarning: string|null, goalNote: string|null,
 *             handover: string|null, honestyLine: string }}
 */
export function applyGuardrails(kb, intake, rawModelText) {
  const { text, flags } = scanForForbiddenClaims(rawModelText);
  const sensitiveMatches = detectSensitiveData(intake.dataDescription);
  return {
    planText: text,
    flags,
    sensitiveMatches,
    wipe: getWipeSteps(kb, intake.osFamily),
    deviceWarning: getDeviceWarning(kb, intake.deviceType),
    goalNote: getGoalNote(kb, intake.goal),
    handover: getHandover(kb, intake.goal),
    deviceLabel: getDeviceLabel(kb, intake.deviceType),
    honestyLine: HONESTY_LINE,
  };
}
