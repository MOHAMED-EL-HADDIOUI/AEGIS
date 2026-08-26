/**
 * AEGIS-Bench v0.1 — the eval harness.
 *
 * Replays every gold case (planted-fraud targets + clean controls) through
 * the real pipeline at zero pacing, then scores detection quality:
 *   recall    — of the ground-truth kinds planted on a case, how many fired
 *   precision — of the negative findings raised, how many were expected
 *   F1        — harmonic mean, micro-averaged overall and per agent
 * Clean controls additionally enforce `forbidCritical` (no critical/high).
 * Ground truth lives ONLY in aeg_gold_cases / gt_* columns — never returned
 * by cockpit-facing queries.
 */
import { getSql } from "../../lib/db";
import { runInvestigation } from "../agents/orchestrator";
import type { AgentName, Finding } from "../types";

export interface CaseResult {
  caseId: string;
  label: string;
  targetType: "paper" | "model" | "dataset";
  targetId: string;
  expected: string[];
  found: string[];
  missed: string[];
  unexpected: string[];
  forbidCritical: boolean;
  criticalBreach: boolean;
  score: number;
  verdict: string;
  passed: boolean;
}

export interface AgentMetric {
  agent: AgentName;
  tp: number;
  fp: number;
  fn: number;
  /** Share of this agent's negative findings that were NOT expected — on
   *  clean controls every finding is an FP, so this is the over-flagging
   *  dial the precision column can hide. */
  fpRate: number;
  precision: number;
  recall: number;
  f1: number;
}

export interface EvalReport {
  id: string;
  createdMs: number;
  corpusVersion: number;
  casesRun: number;
  casesPassed: number;
  passRate: number;
  precision: number;
  recall: number;
  f1: number;
  /** Mean share of unresolvable judge citations (null = no LLM judge ran). */
  inventionRate: number | null;
  perAgent: AgentMetric[];
  cases: CaseResult[];
}

interface GoldRow {
  id: string;
  label: string;
  target_type: "paper" | "model" | "dataset";
  target_id: string;
  expect_kinds: unknown; // jsonb → string[]
  forbid_critical: number;
}

export async function runEval(): Promise<EvalReport> {
  const sql = await getSql();
  const gold = await sql.query<GoldRow>(
    "select id, label, target_type, target_id, expect_kinds, forbid_critical from aeg_gold_cases order by id",
  );
  if (gold.length === 0) {
    throw new Error("No gold cases — seed the corpus first.");
  }

  const verRows = await sql.query<{ value: unknown }>(
    "select value from aeg_meta where key='corpus_version'",
  );
  const corpusVersion = Number(verRows[0]?.value ?? 0);

  const cases: CaseResult[] = [];
  let tp = 0, fp = 0, fn = 0;
  const perAgent = new Map<string, { tp: number; fp: number; fn: number }>();
  const inventionRates: number[] = [];

  for (const g of gold) {
    const expected = Array.isArray(g.expect_kinds)
      ? (g.expect_kinds as string[])
      : JSON.parse(String(g.expect_kinds ?? "[]")) as string[];

    const payload = await runInvestigation(g.target_type, g.target_id, { paceMs: 0 });
    if (payload.judge?.inventionRate != null) {
      inventionRates.push(payload.judge.inventionRate);
    }
    const negatives = payload.findings.filter((f) => f.polarity === "negative");
    const foundSet = new Set<string>(negatives.map((f) => f.kind));

    const found = expected.filter((k) => foundSet.has(k));
    const missed = expected.filter((k) => !foundSet.has(k));
    const unexpected = negatives
      .filter((f) => !expected.includes(f.kind))
      .map((f) => f.kind);

    // Global counts.
    tp += found.length;
    fn += missed.length;
    fp += unexpected.length;

    // Per-agent counts (agent that emitted each finding).
    for (const f of negatives) {
      const bucket = perAgent.get(f.agent) ?? { tp: 0, fp: 0, fn: 0 };
      if (expected.includes(f.kind)) bucket.tp += 1;
      else bucket.fp += 1;
      perAgent.set(f.agent, bucket);
    }
    for (const kind of missed) {
      // Charge the miss to the agent that owns this kind canonically.
      const owner = OWNER_OF[kind] ?? ("ingestor" as AgentName);
      const bucket = perAgent.get(owner) ?? { tp: 0, fp: 0, fn: 0 };
      bucket.fn += 1;
      perAgent.set(owner, bucket);
    }

    const forbidCritical = g.forbid_critical === 1;
    const criticalBreach =
      forbidCritical &&
      payload.findings.some(
        (f) => f.polarity === "negative" && (f.severity === "critical" || f.severity === "high"),
      );

    cases.push({
      caseId: g.id,
      label: g.label,
      targetType: g.target_type,
      targetId: g.target_id,
      expected,
      found,
      missed,
      unexpected: [...new Set(unexpected)],
      forbidCritical,
      criticalBreach,
      score: payload.score,
      verdict: payload.verdict,
      passed: missed.length === 0 && !criticalBreach,
    });
  }

  const pr = (tp2: number, fp2: number, fn2: number) => ({
    precision: tp2 + fp2 > 0 ? tp2 / (tp2 + fp2) : 0,
    recall: tp2 + fn2 > 0 ? tp2 / (tp2 + fn2) : 0,
  });
  const { precision, recall } = pr(tp, fp, fn);
  const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;

  const agents = [
    "retraction-scanner", "provenance-tracer", "contradiction-hunter",
    "forensic-statistician", "duplication-detector", "contamination-scout",
  ] as AgentName[];
  const perAgentOut: AgentMetric[] = agents.map((agent) => {
    const b = perAgent.get(agent) ?? { tp: 0, fp: 0, fn: 0 };
    const p = pr(b.tp, b.fp, b.fn);
    return {
      agent,
      tp: b.tp, fp: b.fp, fn: b.fn,
      fpRate: round3(b.tp + b.fp > 0 ? b.fp / (b.tp + b.fp) : 0),
      precision: round3(p.precision),
      recall: round3(p.recall),
      f1: round3(p.precision + p.recall > 0 ? (2 * p.precision * p.recall) / (p.precision + p.recall) : 0),
    };
  });

  const passed = cases.filter((c) => c.passed).length;
  const inventionRate =
    inventionRates.length > 0
      ? round3(inventionRates.reduce((a, b) => a + b, 0) / inventionRates.length)
      : null;
  const report: EvalReport = {
    id: `evl_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
    createdMs: Date.now(),
    corpusVersion,
    casesRun: cases.length,
    casesPassed: passed,
    passRate: round3(cases.length > 0 ? passed / cases.length : 0),
    precision: round3(precision),
    recall: round3(recall),
    f1: round3(f1),
    inventionRate,
    perAgent: perAgentOut,
    cases,
  };

  await sql.query(
    `insert into aeg_eval_reports (id, created_ms, metrics, per_agent, cases)
     values ($1,$2,$3::jsonb,$4::jsonb,$5::jsonb)`,
    [
      report.id, report.createdMs,
      JSON.stringify({
        corpusVersion, casesRun: report.casesRun, casesPassed: report.casesPassed,
        passRate: report.passRate, precision: report.precision,
        recall: report.recall, f1: report.f1, inventionRate,
      }),
      JSON.stringify(report.perAgent),
      JSON.stringify(report.cases),
    ],
  );

  return report;
}

export async function lastEval(): Promise<EvalReport | null> {
  const sql = await getSql();
  const rows = await sql.query<{ id: string; created_ms: number; metrics: unknown; per_agent: unknown; cases: unknown }>(
    "select id, created_ms, metrics, per_agent, cases from aeg_eval_reports order by created_ms desc limit 1",
  );
  const r = rows[0];
  if (!r) return null;
  const m = (r.metrics ?? {}) as Record<string, unknown>;
  return {
    id: r.id,
    createdMs: Number(r.created_ms),
    corpusVersion: Number(m.corpusVersion ?? 0),
    casesRun: Number(m.casesRun ?? 0),
    casesPassed: Number(m.casesPassed ?? 0),
    passRate: Number(m.passRate ?? 0),
    precision: Number(m.precision ?? 0),
    recall: Number(m.recall ?? 0),
    f1: Number(m.f1 ?? 0),
    inventionRate: m.inventionRate == null ? null : Number(m.inventionRate),
    perAgent: (r.per_agent as AgentMetric[]) ?? [],
    cases: (r.cases as CaseResult[]) ?? [],
  };
}

/** Canonical owner agent per finding kind — used to charge misses. */
const OWNER_OF: Record<string, AgentName> = {
  status_retracted: "retraction-scanner",
  status_expression_of_concern: "retraction-scanner",
  author_network_recidivism: "provenance-tracer",
  relies_on_retracted: "provenance-tracer",
  citation_cartel: "provenance-tracer",
  funding_conflict: "provenance-tracer",
  invalidation_blast: "provenance-tracer",
  forensic_grim: "forensic-statistician",
  forensic_pcurve: "forensic-statistician",
  forensic_stats: "forensic-statistician",
  duplication: "duplication-detector",
  contradiction: "contradiction-hunter",
  contamination_text: "contamination-scout",
  contamination_overlap: "contamination-scout",
  injection_attempt: "contamination-scout",
};

function round3(v: number): number {
  return Math.round(v * 1000) / 1000;
}

export type { Finding };
