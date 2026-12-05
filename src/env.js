/**
 * Environment / API-key handling for SecondLife AI.
 *
 * The Gemini API key is read at runtime from the AI_DRAFT_API_KEY
 * environment variable, or — if unset — from the project-root .env file
 * (gitignored, mode 0600). The key is NEVER hardcoded, logged, printed,
 * or included in any HTTP response. Pattern follows
 * paypal-invoicepilot/src/gemini-adapter.ts.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

/** Parse a simple KEY=VALUE .env file. Values are returned, never logged. */
export function parseEnvFile(text) {
  const out = {};
  for (const rawLine of text.split("\n")) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    out[key] = value;
  }
  return out;
}

/** Resolve the Gemini API key: environment first, then project-root .env. */
export function resolveApiKey(
  env = process.env,
  readFile = (p) => readFileSync(p, "utf8"),
) {
  if (env.AI_DRAFT_API_KEY) return env.AI_DRAFT_API_KEY;
  try {
    const here = path.dirname(fileURLToPath(import.meta.url));
    // src/ sits one level below the project root, where .env lives.
    const envPath = path.resolve(here, "../.env");
    const parsed = parseEnvFile(readFile(envPath));
    return parsed.AI_DRAFT_API_KEY || null;
  } catch {
    return null;
  }
}
