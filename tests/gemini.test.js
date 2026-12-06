import assert from "node:assert/strict";
import { test } from "node:test";

import {
  GEMINI_MODEL,
  buildPlanPrompt,
  createGeminiClient,
  extractGeminiText,
  validatePlanText,
} from "../src/gemini.js";

const intake = {
  deviceType: "phone",
  deviceLabel: "Phone",
  osFamily: "android",
  goal: "donate",
  condition: "works well",
  dataDescription: "family photos and email",
  ageYears: 6,
};

function fakeGeminiResponse(text, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    async json() {
      return { candidates: [{ content: { parts: [{ text }] } }] };
    },
    async text() {
      return JSON.stringify({ error: { message: "fake failure" } });
    },
  };
}

test("model is locked to gemini-3.8-flash; overrides throw before any call", () => {
  assert.equal(GEMINI_MODEL, "gemini-3.8-flash");
  assert.throws(
    () => createGeminiClient({ apiKey: "k", model: "gemini-2.0-flash" }),
    /locked to gemini-3\.8-flash/,
  );
  assert.throws(() => createGeminiClient({ apiKey: "" }), /non-empty apiKey/);
});

test("prompt carries the intake and forbids wipe steps and destruction promises", () => {
  const prompt = buildPlanPrompt(intake);
  assert.ok(prompt.includes("Phone"));
  assert.ok(prompt.includes("donate"));
  assert.ok(prompt.includes("family photos and email"));
  assert.ok(/Do NOT give data-wiping/.test(prompt));
  assert.ok(/NEVER claim/.test(prompt));
});

test("client sends the key only in the x-goog-api-key header, to the locked model URL", async () => {
  let seen = null;
  const fetchFn = async (url, opts) => {
    seen = { url, opts };
    return fakeGeminiResponse("A fine plan.");
  };
  const generate = createGeminiClient({ apiKey: "TEST-KEY-NOT-REAL", fetchFn });
  const text = await generate(intake);
  assert.equal(text, "A fine plan.");
  assert.ok(seen.url.includes("/models/gemini-3.8-flash:generateContent"));
  assert.equal(seen.opts.headers["x-goog-api-key"], "TEST-KEY-NOT-REAL");
  assert.ok(!seen.url.includes("TEST-KEY-NOT-REAL"), "key must never appear in the URL");
  const body = JSON.parse(seen.opts.body);
  assert.deepEqual(body.generationConfig, {
    temperature: 0.4,
    maxOutputTokens: 2048,
    thinkingConfig: { thinkingLevel: "low" },
  });
});

test("non-2xx Gemini response throws (no fallback text)", async () => {
  const fetchFn = async () => fakeGeminiResponse("", 503);
  const generate = createGeminiClient({ apiKey: "k", fetchFn });
  await assert.rejects(() => generate(intake), /Gemini API failed \(HTTP 503\)/);
});

test("network failure throws", async () => {
  const fetchFn = async () => {
    throw new Error("socket hang up");
  };
  const generate = createGeminiClient({ apiKey: "k", fetchFn });
  await assert.rejects(() => generate(intake), /Gemini request failed/);
});

test("empty model reply is rejected, never replaced", async () => {
  const fetchFn = async () => fakeGeminiResponse("   ");
  const generate = createGeminiClient({ apiKey: "k", fetchFn });
  await assert.rejects(() => generate(intake), /empty plan/);
});

test("extractGeminiText joins parts and tolerates malformed payloads", () => {
  assert.equal(
    extractGeminiText({ candidates: [{ content: { parts: [{ text: "a" }, { text: "b" }] } }] }),
    "ab",
  );
  assert.equal(extractGeminiText(null), "");
  assert.equal(extractGeminiText({}), "");
  assert.equal(extractGeminiText({ candidates: [] }), "");
});

test("validatePlanText rejects empty and oversized output", () => {
  assert.throws(() => validatePlanText(""), /empty plan/);
  assert.throws(() => validatePlanText("x".repeat(6001)), /oversized plan/);
  assert.equal(validatePlanText("  ok  "), "ok");
});
