/**
 * Investigation context: the shared state an agent runs against, plus the
 * DB-backed emit helpers (events + findings) that drive the cockpit timeline.
 *
 * Findings/events are written incrementally — the live UI polls a snapshot and
 * replays events in (mostly) real time as the pipeline churns.
 */
import { getSql, type Sql } from "../../lib/db";
import type { AgentName, Finding, FindingKind, Severity, TargetType, TraceEvent } from "../types";

export interface TargetMeta {
  type: TargetType;
  id: string;
  label: string;
  year?: number;
  status?: string;
}

const AGENT_ORDER: AgentName[] = [
  "ingestor",
  "claim-extractor",
  "provenance-tracer",
  "retraction-scanner",
  "contradiction-hunter",
  "forensic-statistician",
  "duplication-detector",
  "contamination-scout",
  "red-team",
  "blue-team",
  "judge",
];

export interface Ctx {
  invId: string;
  target: TargetMeta;
  startedMs: number;
  sql: Sql;
  /** findings accumulated in-process this run (also persisted). */
  findings: Finding[];
  findingSeq: number;
  /** short label-to-id of a metric or condition — used to align solos. */
  trace(agent: AgentName, phase: TraceEvent["phase"], level: TraceEvent["level"], message: string): Promise<void>;
  addFinding(
    agent: AgentName,
    kind: FindingKind,
    severity: Severity,
    polarity: "negative" | "positive",
    title: string,
    detail: string,
    evidence?: Record<string, unknown>,
    confidence?: number,
  ): Promise<Finding>;
  /** Idempotency guard: skip a cheap duplicate when the canonical one exists. */
  hasKind(kind: FindingKind): boolean;
}

let findingCounter = 0;

export function newFindingId(): string {
  findingCounter += 1;
  return `f_${Date.now().toString(36)}_${findingCounter.toString(36)}_${Math.random()
    .toString(36)
    .slice(2, 7)}`;
}

export async function createCtx(invId: string, target: TargetMeta): Promise<Ctx> {
  const sql = await getSql();

  const ctx: Ctx = {
    invId,
    target,
    startedMs: Date.now(),
    sql,
    findings: [],
    findingSeq: 0,
    async trace(agent, phase, level, message) {
      const ms = Date.now() - ctx.startedMs;
      await ctx.sql.query(
        `insert into aeg_events (investigation_id, ms, agent, phase, level, message)
         values ($1, $2, $3, $4, $5, $6)`,
        [invId, ms, agent, phase, level, message],
      );
    },
    async addFinding(agent, kind, severity, polarity, title, detail, evidence = {}, confidence = 0.8) {
      const id = newFindingId();
      const finding: Finding = {
        id,
        agent,
        kind,
        severity,
        polarity,
        targetType: target.type,
        targetId: target.id,
        title,
        detail,
        evidence,
        confidence,
      };
      ctx.findings.push(finding);
      await ctx.sql.query(
        `insert into aeg_findings
           (id, investigation_id, agent, kind, severity, polarity,
            target_type, target_id, title, detail, evidence, confidence)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb,$12)`,
        [id, invId, agent, kind, severity, polarity, target.type, target.id, title, detail, JSON.stringify(evidence), confidence],
      );
      await ctx.trace(agent, "finding", severity === "critical" || severity === "high" ? "alert" : "warn", `[${severity.toUpperCase()}] ${title}`);
      return finding;
    },
    hasKind(kind) {
      return ctx.findings.some((f) => f.kind === kind);
    },
  };

  return ctx;
}

/** sleep helper for pacing the timeline. */
export function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

export { AGENT_ORDER };
export type { AgentName as AgentRosterName };
