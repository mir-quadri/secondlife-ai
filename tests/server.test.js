import assert from "node:assert/strict";
import { test } from "node:test";

import { createAppServer, validateIntake } from "../local-server.js";
import { CORRECTION_SENTENCE, HONESTY_LINE } from "../src/guardrails.js";
import { loadKnowledgeBase } from "../src/knowledge.js";

const kb = loadKnowledgeBase();
const goodBody = {
  deviceType: "phone",
  osFamily: "android",
  goal: "donate",
  condition: "works well",
  dataDescription: "family photos and email",
  ageYears: 6,
};

function geminiFetchReturning(text) {
  return async () => ({
    ok: true,
    status: 200,
    async json() {
      return { candidates: [{ content: { parts: [{ text }] } }] };
    },
    async text() {
      return "";
    },
  });
}

async function withServer(options, fn) {
  const server = createAppServer(options);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    await fn(base);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

async function postPlan(base, body) {
  const res = await fetch(`${base}/api/plan`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return { status: res.status, data: await res.json() };
}

test("validateIntake accepts a good body and rejects bad ones", () => {
  const ok = validateIntake(goodBody, kb);
  assert.ok(ok.intake);
  assert.equal(ok.intake.deviceLabel, "Phone");
  assert.equal(validateIntake({ ...goodBody, deviceType: "toaster" }, kb).error.length > 0, true);
  assert.equal(validateIntake({ ...goodBody, goal: "keep" }, kb).error.length > 0, true);
  assert.equal(validateIntake({ ...goodBody, dataDescription: "  " }, kb).error.length > 0, true);
  assert.equal(validateIntake({ ...goodBody, ageYears: 900 }, kb).error.length > 0, true);
});

test("end-to-end: a forbidden claim from the model is corrected before it reaches the client", async () => {
  const modelText =
    "BEST NEXT LIFE. Donate it to a school. After the reset your data is guaranteed unrecoverable, so there is nothing to worry about.";
  await withServer({ apiKey: "TEST-KEY", fetchFn: geminiFetchReturning(modelText) }, async (base) => {
    const { status, data } = await postPlan(base, goodBody);
    assert.equal(status, 200);
    assert.equal(data.ok, true);
    assert.equal(data.model, "gemini-3.8-flash");
    assert.ok(data.flags.length >= 1, "guardrail must flag the claim");
    assert.ok(data.planText.includes(CORRECTION_SENTENCE));
    assert.ok(!/guaranteed/i.test(data.planText));
    assert.equal(data.honestyLine, HONESTY_LINE);
    assert.equal(data.wipe.steps.length, 5);
  });
});

test("end-to-end: Gemini failure returns 502 with an error and NO plan", async () => {
  const failingFetch = async () => ({
    ok: false,
    status: 503,
    async json() {
      return {};
    },
    async text() {
      return JSON.stringify({ error: { message: "high demand" } });
    },
  });
  await withServer({ apiKey: "TEST-KEY", fetchFn: failingFetch }, async (base) => {
    const { status, data } = await postPlan(base, goodBody);
    assert.equal(status, 502);
    assert.ok(data.error.includes("could not be generated"));
    assert.equal(data.planText, undefined, "no plan may be returned on failure");
  });
});

test("end-to-end: invalid intake returns 400", async () => {
  await withServer({ apiKey: "TEST-KEY", fetchFn: geminiFetchReturning("x") }, async (base) => {
    const { status, data } = await postPlan(base, { deviceType: "toaster" });
    assert.equal(status, 400);
    assert.ok(data.error);
  });
});

test("end-to-end: missing API key returns a 500 configuration error, not a plan", async () => {
  await withServer({ apiKey: null }, async (base) => {
    const { status, data } = await postPlan(base, goodBody);
    assert.equal(status, 500);
    assert.ok(data.error.includes("AI_DRAFT_API_KEY"));
    assert.equal(data.planText, undefined);
  });
});

test("static frontend is served", async () => {
  await withServer({ apiKey: null }, async (base) => {
    const res = await fetch(`${base}/`);
    assert.equal(res.status, 200);
    const html = await res.text();
    assert.ok(html.includes("SecondLife AI"));
  });
});
