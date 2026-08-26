/**
 * Orchestrator — runs the full AEGIS swarm against one target.
 *
 * The eight investigator agents run in sequence with small pacing sleeps so
 * the cockpit timeline replays live; then red-team/blue-team argue over the
 * evidence and the judge scores the target, writes the dossier fields and
 * closes the investigation. Everything is persisted incrementally, so a poll
 * mid-run shows a consistent partial snapshot.
 */
import type { Sql } from "../../lib/db";
import {
  createCtx,
  sleep,
  type Ctx,
  type TargetMeta,
} from "./context";
import {
  agentClaimExtractor,
  agentContaminationScout,
  agentContradictionHunter,
  agentDuplicationDetector,
  agentForensicStatistician,
  agentIngestor,
  agentProvenanceTracer,
  agentRetractionScanner,
} from "./roster";
import type { AgentName, DebatePoint, Finding, InvestigationPayload, JudgeMeta } from "../types";
import { verdictBand } from "../types";
import { JUDGE_PROMPT_VERSION, inventionRate, judgeMetaOf, judgeModel, llmConfigured, runJudge } from "./llm";
import { corpusVersionOf, markInvestigationFailed, newInvestigationId } from "../../lib/aegis-launch";

const PACE_MS = 140;

/** Severity → score penalty. Positive findings claw a little back. */
const PENALTY: Record<string, number> = {
  critical: 40,
  high: 25,
  medium: 14,
  low: 7,
  info: 0,
};

export function scoreFromFindings(findings: readonly Finding[]): number {
  let score = 100;
  for (const f of findings) {
    if (f.polarity === "positive") score += 3;
    else score -= PENALTY[f.severity] ?? 0;
  }
  return Math.max(8, Math.min(97, Math.round(score)));
}

function strongestNegative(findings: readonly Finding[]): Finding | null {
  const order = ["critical", "high", "medium", "low", "info"];
  return (
    findings
      .filter((f) => f.polarity === "negative")
      .sort((a, b) => order.indexOf(a.severity) - order.indexOf(b.severity))[0] ?? null
  );
}

function redTeamPoint(findings: readonly Finding[], score: number): DebatePoint | null {
  const worst = strongestNegative(findings);
  if (!worst) return null;
  return {
    side: "red",
    line: `${worst.title} — ${worst.detail}`,
    strength: Math.min(1, (100 - score) / 60 + 0.2),
  };
}

function blueTeamPoint(findings: readonly Finding[], score: number): DebatePoint | null {
  const hasCritical = findings.some(
    (f) => f.polarity === "negative" && (f.severity === "critical" || f.severity === "high"),
  );
  if (!hasCritical && findings.length > 0) {
    return {
      side: "blue",
      line:
        "No critical or high-severity signal survived cross-examination; the " +
        "residual flags are consistent with reporting sloppiness rather than " +
        "fabricated science.",
      strength: Math.min(1, score / 100),
    };
  }
  if (hasCritical) {
    return {
      side: "blue",
      line:
        "Severity reflects the strongest single signal; independent replication " +
        "or a publisher correction could still overturn the aggregate verdict.",
      strength: 0.25,
    };
  }
  return {
    side: "blue",
    line: "Provenance, statistics and text forensics all came back clean.",
    strength: Math.min(1, score / 100),
  };
}

function trustList(findings: readonly Finding[]): string[] {
  const out: string[] = [];
  if (!findings.some((f) => f.kind === "status_retracted"))
    out.push("No retraction or expression of concern on file.");
  if (!findings.some((f) => f.kind.startsWith("forensic")))
    out.push("Reported statistics survive GRIM, p-curve and sanity checks.");
  if (!findings.some((f) => f.kind === "duplication"))
    out.push("No near-duplicate content found in the corpus.");
  if (!findings.some((f) => f.kind === "citation_cartel"))
    out.push("Citation network shows no closed-circle pattern.");
  if (!findings.some((f) => f.kind.startsWith("contamination")))
    out.push("Text forensics found no synthetic-style markers.");
  return out.length > 0 ? out : ["No corroborated integrity signals."];
}

function distrustList(findings: readonly Finding[]): string[] {
  return findings
    .filter((f) => f.polarity === "negative")
    .sort((a, b) => {
      const order = ["critical", "high", "medium", "low", "info"];
      return order.indexOf(a.severity) - order.indexOf(b.severity);
    })
    .map((f) => `[${f.severity.toUpperCase()}] ${f.title}: ${f.detail}`);
}

function summaryFor(target: TargetMeta, findings: readonly Finding[], score: number): string {
  const band = verdictBand(score);
  const negatives = findings.filter((f) => f.polarity === "negative");
  const head =
    `${target.label} scores ${score}/100 (${band.label}). ` +
    (negatives.length === 0
      ? "All eight investigators returned clean."
      : `${negatives.length} integrity signal${negatives.length === 1 ? "" : "s"} corroborated.`);
  const top = strongestNegative(findings);
  const tail = top ? ` Deciding evidence — ${top.agent}: ${top.detail}` : "";
  return head + tail;
}

async function resolveTarget(sql: Sql, type: string, id: string): Promise<TargetMeta | null> {
  if (type === "paper") {
    const r = await sql.query<{ title: string; year: number; status: string }>(
      "select title, year, status from aeg_papers where id=$1", [id],
    );
    if (!r[0]) return null;
    return { type: "paper", id, label: r[0].title, year: r[0].year, status: r[0].status };
  }
  if (type === "model") {
    const r = await sql.query<{ name: string; year: number }>(
      "select name, year from aeg_models where id=$1", [id],
    );
    if (!r[0]) return null;
    return { type: "model", id, label: r[0].name, year: r[0].year };
  }
  const r = await sql.query<{ name: string; year: number }>(
    "select name, year from aeg_datasets where id=$1", [id],
  );
  if (!r[0]) return null;
  return { type: "dataset", id, label: r[0].name, year: r[0].year };
}

export interface RunOptions {
  /** pacing sleep between agents — 0 for the eval harness */
  paceMs?: number;
  /** reuse a pre-created investigation row instead of inserting our own */
  invId?: string;
}

/**
 * Runs the whole investigation synchronously and returns the final payload.
 * Throws only on infrastructure failure; agent errors are traced, not fatal.
 *
 * From the moment an investigation row exists, such a failure can never leave
 * a zombie `running` row behind: the pipeline marks it `failed` (best-effort)
 * before rethrowing, so pollers, SSE consumers and the cockpit all see a real
 * ending instead of a spinner that never stops.
 */
export async function runInvestigation(
  targetType: "paper" | "model" | "dataset",
  targetId: string,
  opts: RunOptions = {},
): Promise<InvestigationPayload> {
  const paceMs = opts.paceMs ?? PACE_MS;
  const ctx0 = await createCtx("__bootstrap__", { type: targetType, id: targetId, label: "" });
  const meta = await resolveTarget(ctx0.sql, targetType, targetId);
  if (!meta) throw new Error(`Unknown ${targetType} '${targetId}'`);

  // Reuse a pre-created row (cockpit/API launch) or insert our own (eval).
  const invId = opts.invId ?? newInvestigationId();
  try {
    return await pipeline(ctx0.sql, {
      targetType,
      targetId,
      meta,
      invId,
      paceMs,
      ownsRow: !opts.invId,
    });
  } catch (err) {
    await markInvestigationFailed(ctx0.sql, invId, err);
    throw err;
  }
}

interface PipelineArgs {
  targetType: "paper" | "model" | "dataset";
  targetId: string;
  meta: TargetMeta;
  invId: string;
  paceMs: number;
  /** true when WE insert the row (eval harness); launchers pre-create it */
  ownsRow: boolean;
}

/** Everything after target resolution — the part that owns the row's fate. */
async function pipeline(sql: Sql, args: PipelineArgs): Promise<InvestigationPayload> {
  const { targetType, targetId, meta, invId, paceMs } = args;
  const startedMs = Date.now();

  if (args.ownsRow) {
    await sql.query(
      `insert into aeg_investigations
         (id, target_type, target_id, target_label, corpus_version, status, started_ms)
       values ($1,$2,$3,$4,$5,'running',$6)`,
      [invId, targetType, targetId, meta.label, await corpusVersionOf(sql), startedMs],
    );
  }

  const ctx: Ctx = await createCtx(invId, meta);

  const investigators: Array<[string, (c: Ctx) => Promise<void>]> = [
    ["ingestor", agentIngestor],
    ["claim-extractor", agentClaimExtractor],
    ["provenance-tracer", agentProvenanceTracer],
    ["retraction-scanner", agentRetractionScanner],
    ["contradiction-hunter", agentContradictionHunter],
    ["forensic-statistician", agentForensicStatistician],
    ["duplication-detector", agentDuplicationDetector],
    ["contamination-scout", agentContaminationScout],
  ];

  for (const [name, run] of investigators) {
    try {
      await run(ctx);
    } catch (err) {
      // Attribute the failure to the agent that actually failed.
      await ctx.trace(name as AgentName, "done", "warn", `Agent failed: ${String(err)}`);
    }
    if (paceMs > 0) await sleep(paceMs);
  }

  // ── adversarial review ────────────────────────────────────────────────────
  const review = await reviewPhase(ctx, paceMs);

  const band = verdictBand(review.score);
  const dissent = {
    ...(review.red ? { red: review.red } : {}),
    ...(review.blue ? { blue: review.blue } : {}),
    ...(review.judgeMeta.mode === "llm" ? { judge: review.judgeMeta } : {}),
  };
  await ctx.trace("judge", "done", band.label === "Trustworthy" ? "ok" : "warn", `Verdict: ${review.score}/100 — ${band.label} (${review.judgeMeta.mode}).`);
  if (paceMs > 0) await sleep(paceMs);

  await ctx.trace("report", "start", "info", "Compiling dossier…");
  const summary = summaryFor(meta, ctx.findings, review.score);
  const finishedMs = Date.now();
  await ctx.sql.query(
    `update aeg_investigations set
       status='complete', score=$2, verdict=$3, summary=$4,
       trust=$5::jsonb, distrust=$6::jsonb, dissent=$7::jsonb, finished_ms=$8
     where id=$1`,
    [
      invId, review.score, band.label, summary,
      JSON.stringify(trustList(ctx.findings)),
      JSON.stringify(distrustList(ctx.findings)),
      JSON.stringify(dissent),
      finishedMs,
    ],
  );
  await ctx.trace("report", "done", "ok", `Dossier sealed (${ctx.findings.length} findings).`);

  return {
    id: invId,
    targetType,
    targetId,
    targetLabel: meta.label,
    status: "complete",
    score: review.score,
    verdict: band.label,
    summary,
    trust: trustList(ctx.findings),
    distrust: distrustList(ctx.findings),
    dissent,
    judge: review.judgeMeta,
    startedMs,
    finishedMs,
    findings: ctx.findings,
    events: [],
  };
}

interface ReviewOutcome {
  score: number;
  red: DebatePoint | null;
  blue: DebatePoint | null;
  judgeMeta: JudgeMeta;
}

/**
 * Adversarial review: red/blue cross-examine the evidence, then the judge
 * (deterministic floor, LLM-refined when a key is configured) settles the
 * score. The trace order here is part of the product contract — the cockpit
 * replays it live.
 */
async function reviewPhase(ctx: Ctx, paceMs: number): Promise<ReviewOutcome> {
  await ctx.trace("red-team", "start", "info", "Cross-examining the strongest evidence…");
  let score = scoreFromFindings(ctx.findings);
  const red = redTeamPoint(ctx.findings, score);
  if (red) {
    await ctx.trace("red-team", "done", "alert", red.line);
  } else {
    await ctx.trace("red-team", "done", "ok", "Nothing to cross-examine — no adverse evidence.");
  }
  if (paceMs > 0) await sleep(paceMs);

  await ctx.trace("blue-team", "start", "info", "Stress-testing mitigations…");
  const blue = blueTeamPoint(ctx.findings, score);
  await ctx.trace("blue-team", "done", "info", blue?.line ?? "—");
  if (paceMs > 0) await sleep(paceMs);

  // Deterministic result is the floor AND the ceiling: the LLM judge (when a
  // key exists) may shift the score ±15 at most, and its failure paths all
  // fall back to exactly what's computed above.
  let redFinal = red;
  let blueFinal = blue;
  let judgeMeta: JudgeMeta = {
    mode: "heuristic",
    inventionRate: null,
    citationsChecked: 0,
    promptVersion: null,
    model: null,
  };

  await ctx.trace("judge", "start", "info", "Weighing evidence into an integrity score…");
  if (llmConfigured()) {
    await ctx.trace("judge", "start", "info", `LLM judge deliberating (${JUDGE_PROMPT_VERSION}) — bounded to ±15 of the heuristic score.`);
    const verdict = await runJudge({
      targetLabel: ctx.target.label,
      targetType: ctx.target.type,
      heuristicScore: score,
      redLine: red?.line ?? null,
      blueLine: blue?.line ?? null,
      evidence: ctx.findings.map((f) => ({
        id: f.id, agent: f.agent, title: f.title, detail: f.detail,
      })),
    });
    if (verdict) {
      score = verdict.adjustedScore;
      redFinal = verdict.redLine
        ? ({ side: "red", line: verdict.redLine, strength: red?.strength ?? 0.6 })
        : red;
      blueFinal = verdict.blueLine
        ? ({ side: "blue", line: verdict.blueLine, strength: blue?.strength ?? 0.4 })
        : blue;
      const inv = inventionRate(ctx.findings.length, verdict.citations);
      judgeMeta = judgeMetaOf("llm", inv, { promptVersion: JUDGE_PROMPT_VERSION, model: judgeModel() });
      await ctx.trace(
        "judge", "finding",
        inv.invented > 0 ? "warn" : "info",
        inv.rate === null
          ? "LLM judge returned no citations — invention rate not measurable this run."
          : `LLM judge cited ${inv.checked} evidence item(s), ${inv.invented} unresolvable (invention rate ${Math.round((inv.rate ?? 0) * 100)}%).`,
      );
      if (verdict.rationale) {
        await ctx.trace("judge", "finding", "info", `Judge rationale: ${verdict.rationale}`);
      }
    } else {
      await ctx.trace("judge", "done", "warn", "LLM judge unavailable or unparseable — deterministic scoring retained.");
    }
  }

  return { score, red: redFinal, blue: blueFinal, judgeMeta };
}
