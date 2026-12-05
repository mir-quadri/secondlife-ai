// One-off adaptation script: reshapes the SecondLife Tech knowledge base
// for SecondLife AI. Run once at build time; the output JSON is committed,
// this script is kept for provenance.
import { readFileSync, writeFileSync } from "node:fs";

const path = new URL("../data/knowledge-base.json", import.meta.url);
const kb = JSON.parse(readFileSync(path, "utf8"));

// Goals for SecondLife AI: reuse / family / sell / donate / recycle.
// Notes for donate + family are carried over from the original KB;
// sell + recycle are adapted from the original donate/reduce-waste notes.
kb.goalNotes = {
  reuse: {
    last_checked: "2026-12-04",
    note: "Reusing it yourself: if anyone else used the device before you, the wipe checklist still comes first; then set it up fresh for its new job.",
    source: "Adapted for SecondLife AI from SecondLife Tech goal templates",
  },
  family: {
    last_checked: "2026-10-30",
    note: "Kept in the family: set it up with a fresh account for the new user before handing it over.",
    source: "Generic plan template prepared for SecondLife Tech",
  },
  sell: {
    last_checked: "2026-12-04",
    note: "Selling: the wipe checklist must be complete before the device leaves your hands, and keep a note of the device serial number and the sale date for your own records.",
    source: "Adapted for SecondLife AI from the SecondLife Tech donate template",
  },
  donate: {
    last_checked: "2026-10-30",
    note: "Donating: the wipe checklist must be complete before the device leaves your hands.",
    source: "Generic plan template prepared for SecondLife Tech",
  },
  recycle: {
    last_checked: "2026-10-30",
    note: "Reducing waste: reuse comes first; recycling is the last resort, only after the wipe-first steps.",
    source: "Generic plan template prepared for SecondLife Tech",
  },
};

// Where to hand the device over, per goal. Generic on purpose: no specific
// recycler or marketplace is named, because none has been verified.
kb.handover = {
  reuse: {
    last_checked: "2026-12-04",
    source: "Generic handover guidance prepared for SecondLife AI",
    text: "No handover needed — the device stays with you. Set it up for its new role and keep its charger with it.",
  },
  family: {
    last_checked: "2026-12-04",
    source: "Generic handover guidance prepared for SecondLife AI",
    text: "Hand it over in person if you can, with its charger, and help the new user sign in with their own account — never your account.",
  },
  sell: {
    last_checked: "2026-12-04",
    source: "Generic handover guidance prepared for SecondLife AI",
    text: "Use the manufacturer's trade-in programme or a reputable resale channel. Never hand over a device before the wipe checklist is complete, and for in-person sales meet in a public place.",
  },
  donate: {
    last_checked: "2026-12-04",
    source: "Generic handover guidance prepared for SecondLife AI",
    text: "Local charities, schools, and community refurbishment programmes often accept working devices. Call ahead to confirm what they accept, and complete the wipe checklist first.",
  },
  recycle: {
    last_checked: "2026-10-30",
    source: "Generic route guidance prepared for SecondLife Tech; no recycler verified at build time",
    text: "Check your manufacturer's take-back programme or your local community electronics recycling programme for a drop-off point. No specific recycler is named here, because none has been verified for your area.",
  },
};

// Safety warnings per device type, injected by the guardrail layer.
// The router warning reflects the fail-safe stance in the original KB plans.
kb.deviceWarnings = {
  laptop:
    "Never hand over a device before the wipe checklist is complete — an account left signed in stays accessible to the next owner.",
  phone:
    "Never hand over a device before the wipe checklist is complete — an account left signed in stays accessible to the next owner. Remove the SIM card: it can hold contacts and is tied to your phone number.",
  tablet:
    "Never hand over a device before the wipe checklist is complete — an account left signed in stays accessible to the next owner.",
  router:
    "A router whose firmware no longer receives updates must not be used in any network role: an unpatched router is a security risk to every device behind it. If you are not sure support continues, keep it powered off and off your network.",
};

kb.version = "1.1.0-slay";
kb.note =
  "Generic guidance only, originally prepared 2026-10-30 for SecondLife Tech and adapted 2026-12-04 for SecondLife AI. No entry asserts a specification for a specific model. Follow your manufacturer's steps for your exact model.";

writeFileSync(path, JSON.stringify(kb, null, 2) + "\n");
console.log("knowledge-base.json adapted: goals =", Object.keys(kb.goalNotes).join(", "));
