// SecondLife AI frontend: submits the intake to /api/plan and renders the
// guardrail-checked plan. On any API error it shows the error and NO plan —
// there is no client-side fallback content, by design.
"use strict";

const form = document.getElementById("intake-form");
const statusEl = document.getElementById("status");
const submitBtn = document.getElementById("submit-btn");
const resultSection = document.getElementById("result");
const errorSection = document.getElementById("error-section");
const errorText = document.getElementById("error-text");

const HEADINGS = ["BEST NEXT LIFE", "WHY THIS FITS", "LIMITS TO KNOW"];

function el(tag, text) {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  return node;
}

function renderPlanText(container, text) {
  container.replaceChildren();
  for (const rawLine of String(text).split("\n")) {
    const line = rawLine.trim();
    if (!line) continue;
    if (HEADINGS.includes(line.toUpperCase())) {
      container.appendChild(el("h4", line.charAt(0) + line.slice(1).toLowerCase()));
    } else {
      container.appendChild(el("p", line));
    }
  }
}

function renderResult(data) {
  document.getElementById("model-name").textContent = data.model;

  // Guardrail disclosure: exactly what was caught and changed.
  const flagsBox = document.getElementById("guardrail-flags");
  flagsBox.replaceChildren();
  if (data.flags && data.flags.length > 0) {
    const box = el("div");
    box.className = "flag-list";
    box.appendChild(
      el("p", `Guardrails corrected ${data.flags.length} claim(s) the AI made:`),
    );
    const list = el("ul");
    for (const flag of data.flags) {
      list.appendChild(
        el("li", `Removed (${flag.patternId}): "${flag.sentence}" — replaced with a safe, honest statement.`),
      );
    }
    box.appendChild(list);
    flagsBox.appendChild(box);
  } else {
    flagsBox.appendChild(
      el("p", "Guardrails found no forbidden claims in the AI's draft."),
    );
  }

  const sensitiveBox = document.getElementById("sensitive-warning");
  sensitiveBox.replaceChildren();
  if (data.sensitiveMatches && data.sensitiveMatches.length > 0) {
    const box = el("div");
    box.className = "warning";
    box.appendChild(
      el(
        "p",
        `You mentioned sensitive data (${data.sensitiveMatches.join(", ")}). Be extra careful: complete every wipe step, and for highly sensitive data consider physical destruction of the storage — see the note at the end of this plan.`,
      ),
    );
    sensitiveBox.appendChild(box);
  }

  renderPlanText(document.getElementById("plan-text"), data.planText);

  const warnBox = document.getElementById("device-warning");
  warnBox.replaceChildren();
  if (data.deviceWarning) {
    const box = el("div");
    box.className = "warning";
    box.appendChild(el("p", data.deviceWarning));
    warnBox.appendChild(box);
  }

  document.getElementById("wipe-basis").textContent =
    `Curated steps for ${data.wipe.osLabel}. Source: ${data.wipe.source}.`;
  const stepsList = document.getElementById("wipe-steps");
  stepsList.replaceChildren();
  for (const step of data.wipe.steps) {
    const li = el("li");
    li.appendChild(el("strong", step.title + ". "));
    li.appendChild(document.createTextNode(step.detail));
    if (step.appliesNote) {
      const note = el("span", ` (${step.appliesNote})`);
      note.className = "step-note";
      li.appendChild(note);
    }
    stepsList.appendChild(li);
  }

  document.getElementById("goal-note").textContent = data.goalNote ?? "";
  document.getElementById("handover").textContent = data.handover ?? "";
  document.getElementById("honesty-line").textContent = data.honestyLine;

  errorSection.hidden = true;
  resultSection.hidden = false;
  resultSection.scrollIntoView({ behavior: "smooth", block: "start" });
}

function renderError(message) {
  resultSection.hidden = true;
  errorText.textContent = message;
  errorSection.hidden = false;
  errorSection.scrollIntoView({ behavior: "smooth", block: "start" });
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const payload = {
    deviceType: document.getElementById("deviceType").value,
    osFamily: document.getElementById("osFamily").value,
    ageYears: document.getElementById("ageYears").value || null,
    condition: document.getElementById("condition").value,
    dataDescription: document.getElementById("dataDescription").value,
    goal: document.getElementById("goal").value,
  };
  submitBtn.disabled = true;
  statusEl.textContent = "Asking the AI advisor and running the guardrail checks… this can take up to a minute.";
  try {
    const res = await fetch("/api/plan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data || data.ok !== true) {
      renderError(
        (data && data.error) ||
          `The plan service returned an error (HTTP ${res.status}).`,
      );
      return;
    }
    renderResult(data);
  } catch {
    renderError("Could not reach the plan service. Is the server running?");
  } finally {
    submitBtn.disabled = false;
    statusEl.textContent = "";
  }
});
