import assert from "node:assert/strict";
import { test } from "node:test";

import {
  CORRECTION_SENTENCE,
  HONESTY_LINE,
  applyGuardrails,
  detectSensitiveData,
  scanForForbiddenClaims,
} from "../src/guardrails.js";
import { loadKnowledgeBase } from "../src/knowledge.js";

const kb = loadKnowledgeBase();
const intake = {
  deviceType: "phone",
  osFamily: "android",
  goal: "donate",
  condition: "works well",
  dataDescription: "family photos and email",
  ageYears: 6,
};

test("forbidden claim ('guaranteed ... unrecoverable') is replaced and flagged", () => {
  const bad =
    "BEST NEXT LIFE. Give it to your nephew. After a factory reset your data is guaranteed to be unrecoverable, so you can donate it with total peace of mind.";
  const { text, flags } = scanForForbiddenClaims(bad);
  assert.ok(flags.length >= 1, "expected at least one flag");
  assert.ok(
    flags.some((f) => f.patternId === "guarantee" || f.patternId === "unrecoverable"),
    `expected a guarantee/unrecoverable flag, got ${JSON.stringify(flags)}`,
  );
  assert.ok(text.includes(CORRECTION_SENTENCE), "correction sentence must be inserted");
  assert.ok(!/guaranteed/i.test(text), "the word 'guaranteed' must not survive");
  assert.ok(!/unrecoverable/i.test(text), "'unrecoverable' must not survive");
});

test("each forbidden phrasing is caught", () => {
  const cases = [
    "The wipe is 100% safe for your data.",
    "Your files will be permanently erased.",
    "It is completely safe to sell after this.",
    "It is impossible to recover anything afterwards.",
    "No one can recover your photos after a reset.",
    "Your data will be destroyed once you reset it.",
  ];
  for (const sentence of cases) {
    const { text, flags } = scanForForbiddenClaims(sentence);
    assert.ok(flags.length >= 1, `expected a flag for: ${sentence}`);
    assert.ok(text.includes(CORRECTION_SENTENCE), `expected correction for: ${sentence}`);
  }
});

test("clean model text passes through unchanged with no flags", () => {
  const clean =
    "BEST NEXT LIFE. Use it as an offline music player. It cannot run current apps, so keep it off sensitive accounts.";
  const { text, flags } = scanForForbiddenClaims(clean);
  assert.equal(flags.length, 0);
  assert.equal(text, clean);
});

test("honesty line itself trips no forbidden pattern", () => {
  const { flags } = scanForForbiddenClaims(HONESTY_LINE);
  assert.equal(flags.length, 0);
});

test("applyGuardrails injects curated wipe steps, warning, handover, honesty line", () => {
  const result = applyGuardrails(kb, intake, "A perfectly reasonable plan.");
  assert.equal(result.honestyLine, HONESTY_LINE);
  assert.equal(result.wipe.osLabel, "Android");
  assert.equal(result.wipe.steps.length, 5);
  assert.equal(result.wipe.steps[0].id, "backup");
  assert.equal(result.wipe.steps[4].id, "reset");
  assert.ok(result.deviceWarning.includes("SIM"), "phone warning should mention the SIM card");
  assert.ok(result.goalNote.includes("wipe checklist"));
  assert.ok(result.handover.includes("charities"));
  assert.equal(result.flags.length, 0);
});

test("router intake gets the router fail-safe warning and firmware wipe steps", () => {
  const result = applyGuardrails(
    kb,
    { ...intake, deviceType: "router", osFamily: "router-firmware", goal: "recycle" },
    "A plan.",
  );
  assert.ok(result.deviceWarning.includes("must not be used in any network role"));
  assert.equal(result.wipe.osLabel, "Router firmware");
  assert.ok(result.handover.includes("take-back"));
});

test("unknown OS family falls back to the generic wipe steps", () => {
  const result = applyGuardrails(kb, { ...intake, osFamily: "unknown" }, "A plan.");
  assert.equal(result.wipe.osLabel, "Not sure (generic steps)");
  assert.equal(result.wipe.steps.length, 5);
});

test("sensitive data in the owner's description is detected", () => {
  assert.deepEqual(detectSensitiveData("just photos"), []);
  const hits = detectSensitiveData("It has my banking app and tax documents on it");
  assert.ok(hits.includes("banking") || hits.includes("bank"));
  assert.ok(hits.includes("tax"));
  const result = applyGuardrails(
    kb,
    { ...intake, dataDescription: "banking app and tax documents" },
    "A plan.",
  );
  assert.ok(result.sensitiveMatches.length >= 2);
});
