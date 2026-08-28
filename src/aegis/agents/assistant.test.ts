import test from "node:test";
import assert from "node:assert/strict";
import { askAssistant } from "../../lib/aegis-assistant.ts";

test("askAssistant answers GRIM test queries with technical details", async () => {
  const res = await askAssistant("How does the GRIM test work?");
  assert.ok(res.answer.includes("GRIM"));
  assert.ok(res.answer.includes("Brown & Heathers"));
  assert.ok(res.relatedDocs?.some((d) => d.slug === "11-forensics"));
});

test("askAssistant identifies p-curve clustering queries and links target", async () => {
  const res = await askAssistant("Explain p-curve analysis for p-hacking");
  assert.ok(res.answer.includes("p-Curve"));
  assert.ok(res.suggestedTargets?.some((t) => t.id === "pap_b001"));
});

test("askAssistant provides citation cartel closedness explanations", async () => {
  const res = await askAssistant("How does AEGIS detect citation cartels?");
  assert.ok(res.answer.includes("Citation Cartels"));
  assert.ok(res.suggestedTargets?.some((t) => t.id === "pap_g04"));
});

test("askAssistant returns structured fallback overview for generic query", async () => {
  const res = await askAssistant("What can you do?");
  assert.ok(res.answer.includes("AEGIS Research Integrity Copilot"));
  assert.ok(res.suggestedPrompts && res.suggestedPrompts.length > 0);
});
