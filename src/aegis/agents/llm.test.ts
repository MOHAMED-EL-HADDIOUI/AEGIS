/**
 * Unit tests for the LLM judge layer — the pure helpers only. Network paths
 * (runJudge against api.x.ai) stay untested here by contract: the pipeline
 * treats the judge as best-effort and never mocks AI responses (platform
 * rule); these cover the deterministic parsing/clamping/provenance surface.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  clampScore,
  inventionRate,
  judgeMetaOf,
  parseJudgeJson,
} from "./llm.ts";

// ── clampScore ──────────────────────────────────────────────────────────────

test("clampScore bounds the model to ±15 of the heuristic baseline", () => {
  // MAX_SCORE_DELTA is 15: a fully-injected judge cannot buy more than that.
  assert.equal(clampScore(500, 50), 65);
  assert.equal(clampScore(-500, 50), 35);
});

test("clampScore additionally clamps to the legal score range [0,100]", () => {
  // Near the edges the ±15 window intersects the absolute range.
  assert.equal(clampScore(100, 10), 25); // 10+15, not 25→100
  assert.equal(clampScore(0, 95), 80); // 95-15, not 80→0
  assert.equal(clampScore(99, 99), 99);
});

test("clampScore rounds fractional scores and falls back to base on garbage", () => {
  assert.equal(clampScore(61.4, 50), 61);
  assert.equal(clampScore(62.5, 50), 63); // Math.round half-up
  assert.equal(clampScore("not a number", 42), 42);
  assert.equal(clampScore(undefined, 42), 42);
  assert.equal(clampScore(Number.POSITIVE_INFINITY, 42), 42);
});

// ── parseJudgeJson ──────────────────────────────────────────────────────────

test("parseJudgeJson accepts a bare JSON object", () => {
  assert.deepEqual(parseJudgeJson('{"adjustedScore":72,"citations":[0]}'), {
    adjustedScore: 72,
    citations: [0],
  });
});

test("parseJudgeJson recovers JSON wrapped in prose and code fences", () => {
  const fenced = '```json\n{"adjustedScore":55}\n```';
  assert.deepEqual(parseJudgeJson(fenced), { adjustedScore: 55 });

  const prosed =
    'Certainly! Here is my verdict:\n\n{"adjustedScore":55,"rationale":"ok"}\n\nHope that helps.';
  assert.deepEqual(parseJudgeJson(prosed), {
    adjustedScore: 55,
    rationale: "ok",
  });
});

test("parseJudgeJson returns null on prose-only output and truncated JSON", () => {
  assert.equal(parseJudgeJson("no structured content at all"), null);
  assert.equal(parseJudgeJson('{"adjustedScore": 72'), null); // cut off mid-object
  assert.equal(parseJudgeJson("}{"), null); // braces exist but end before start
  assert.equal(parseJudgeJson("{broken}"), null); // syntactically invalid
});

// ── inventionRate ───────────────────────────────────────────────────────────

test("inventionRate is null when the judge cites nothing (nothing to measure)", () => {
  assert.deepEqual(inventionRate(3, []), {
    rate: null,
    checked: 0,
    invented: 0,
  });
});

test("inventionRate counts citations pointing outside the evidence bundle", () => {
  const r = inventionRate(3, [0, 1, 2]);
  assert.equal(r.invented, 0);
  assert.equal(r.rate, 0);
  assert.equal(r.checked, 3);

  const hallucinated = inventionRate(3, [0, 7, -1, 2]); // 7 and -1 don't exist
  assert.equal(hallucinated.checked, 4);
  assert.equal(hallucinated.invented, 2);
  assert.equal(hallucinated.rate, 0.5);
});

// ── judgeMetaOf ─────────────────────────────────────────────────────────────

test("judgeMetaOf records provenance only for LLM-mode verdicts", () => {
  const inv = inventionRate(3, [0, 9]); // rate 0.5
  const provenance = { promptVersion: "v1.test", model: "grok-test" };

  const llm = judgeMetaOf("llm", inv, provenance);
  assert.equal(llm.promptVersion, "v1.test");
  assert.equal(llm.model, "grok-test");
  assert.equal(llm.inventionRate, 0.5);
  assert.equal(llm.citationsChecked, 2);

  // Heuristic runs have no prompt/model — the fields must stay null so the
  // dossier never implies a model was involved when it wasn't.
  const heuristic = judgeMetaOf("heuristic", inv, provenance);
  assert.equal(heuristic.promptVersion, null);
  assert.equal(heuristic.model, null);

  // An LLM verdict whose caller lost track of its request still audits.
  const orphan = judgeMetaOf("llm", inv);
  assert.equal(orphan.promptVersion, null);
  assert.equal(orphan.model, null);
});

test("judgeMetaOf rounds the invention rate to 3 decimals for stable traces", () => {
  const third = judgeMetaOf("llm", inventionRate(100, [0, 1, 200]));
  assert.equal(third.inventionRate, 0.333); // 1/3, not 0.3333333333333333
});