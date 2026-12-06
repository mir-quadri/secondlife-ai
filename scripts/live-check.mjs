// Live end-to-end check: starts the REAL server with the REAL Gemini key
// (read from .env / environment, never printed) and POSTs a realistic
// intake to /api/plan. Prints a summary + response excerpt and saves the
// full JSON response next to this script as live-response.json.
// This is evidence tooling: if the live call fails, this script fails.
import { writeFileSync } from "node:fs";

import { createAppServer } from "../local-server.js";
import { resolveApiKey } from "../src/env.js";

const apiKey = resolveApiKey();
if (!apiKey) {
  console.error("LIVE CHECK FAILED: no AI_DRAFT_API_KEY available.");
  process.exit(1);
}

const intake = {
  deviceType: "phone",
  osFamily: "android",
  goal: "donate",
  condition: "works with issues",
  dataDescription:
    "family photos, my email account, and a banking app with tax documents",
  ageYears: 6,
};

const server = createAppServer({ apiKey });
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const base = `http://127.0.0.1:${server.address().port}`;
console.log(`Live check against ${base}/api/plan`);
console.log("Request:", JSON.stringify(intake));

const started = Date.now();
try {
  const res = await fetch(`${base}/api/plan`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(intake),
  });
  const elapsed = ((Date.now() - started) / 1000).toFixed(1);
  const data = await res.json();
  console.log(`HTTP ${res.status} in ${elapsed}s`);
  if (!res.ok) {
    console.error("LIVE CHECK FAILED:", JSON.stringify(data));
    process.exitCode = 1;
  } else {
    writeFileSync(
      new URL("./live-response.json", import.meta.url),
      JSON.stringify(data, null, 2) + "\n",
    );
    console.log("model:", data.model);
    console.log("guardrail flags:", data.flags.length);
    console.log("sensitive matches:", data.sensitiveMatches.join(", ") || "(none)");
    console.log("wipe steps injected:", data.wipe.steps.length, `(${data.wipe.osLabel})`);
    console.log("--- plan excerpt (first 900 chars) ---");
    console.log(data.planText.slice(0, 900));
    console.log("--- honesty line ---");
    console.log(data.honestyLine);
  }
} finally {
  await new Promise((resolve) => server.close(resolve));
}
