/**
 * Knowledge-base access for SecondLife AI.
 *
 * Loads data/knowledge-base.json (adapted from SecondLife Tech) and exposes
 * the curated, deterministic content the guardrail layer injects into every
 * plan: wipe steps per OS family, safety warnings per device type, a goal
 * note, and handover guidance. Nothing here is model-generated.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const KB_PATH = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../data/knowledge-base.json",
);

let cached = null;

export function loadKnowledgeBase(readFile = (p) => readFileSync(p, "utf8")) {
  if (cached) return cached;
  cached = JSON.parse(readFile(KB_PATH));
  return cached;
}

export const DEVICE_TYPES = ["laptop", "phone", "tablet", "router"];
export const OS_FAMILIES = [
  "android",
  "ios",
  "windows",
  "macos",
  "chromeos",
  "router-firmware",
  "unknown",
];
export const GOALS = ["reuse", "family", "sell", "donate", "recycle"];

/** Ordered curated wipe steps for an OS family (falls back to "unknown"). */
export function getWipeSteps(kb, osFamily) {
  const entry = kb.wipeSteps[osFamily] ?? kb.wipeSteps.unknown;
  return {
    osLabel: entry.label,
    source: entry.source,
    steps: [...entry.steps].sort((a, b) => a.order - b.order),
  };
}

/** Safety warning for a device type, or null when none is curated. */
export function getDeviceWarning(kb, deviceType) {
  return kb.deviceWarnings?.[deviceType] ?? null;
}

/** Short note for the user's goal, or null. */
export function getGoalNote(kb, goal) {
  return kb.goalNotes?.[goal]?.note ?? null;
}

/** Where-to-hand-it-over guidance for the user's goal, or null. */
export function getHandover(kb, goal) {
  return kb.handover?.[goal]?.text ?? null;
}

/** Human label for a device type, or the raw key. */
export function getDeviceLabel(kb, deviceType) {
  return kb.deviceTypes?.[deviceType]?.label ?? deviceType;
}
