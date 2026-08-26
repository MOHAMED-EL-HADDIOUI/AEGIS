/**
 * Contracts shared across the AEGIS runtime: the agent swarm's finding shape,
 * trace events for the cockpit timeline, and investigation payloads.
 * Imported by both server-only modules and client UI — keep it free of DB
 * and Node imports.
 */

export type TargetType = "paper" | "model" | "dataset";
export type Severity = "critical" | "high" | "medium" | "low" | "info";
export type AgentName =
  | "ingestor"
  | "claim-extractor"
  | "provenance-tracer"
  | "retraction-scanner"
  | "contradiction-hunter"
  | "forensic-statistician"
  | "duplication-detector"
  | "contamination-scout"
  | "red-team"
  | "blue-team"
  | "judge"
  | "report";

/** Canonical finding kinds — gold cases key their expectations off these. */
export const FINDING_KINDS = [
  "status_retracted",
  "status_expression_of_concern",
  "author_network_recidivism",
  "relies_on_retracted",
  "citation_cartel",
  "funding_conflict",
  "invalidation_blast",
  "forensic_grim",
  "forensic_pcurve",
  "forensic_stats",
  "duplication",
  "contradiction",
  "contamination_text",
  "contamination_overlap",
  "injection_attempt",
] as const;
export type FindingKind = (typeof FINDING_KINDS)[number];

export interface Finding {
  id: string;
  agent: AgentName;
  kind: FindingKind;
  severity: Severity;
  /** negative findings drag the score; positive ones feed blue team. */
  polarity: "negative" | "positive";
  targetType: TargetType;
  targetId: string;
  title: string;
  detail: string;
  evidence: Record<string, unknown>;
  confidence: number;
}

export interface TraceEvent {
  ms: number;
  agent: AgentName;
  phase: "start" | "finding" | "done";
  level: "info" | "warn" | "alert" | "ok";
  message: string;
}

export interface DebatePoint {
  side: "red" | "blue";
  line: string;
  strength: number;
}

/** How the verdict was reached — surfaced in dossiers and the eval report. */
export interface JudgeMeta {
  mode: "llm" | "heuristic";
  /** Share of judge citations pointing at nonexistent evidence (hallucination). */
  inventionRate: number | null;
  citationsChecked: number;
  /** Prompt contract behind an LLM verdict (heuristic runs: null). */
  promptVersion: string | null;
  /** Model that produced an LLM verdict (heuristic runs: null). */
  model: string | null;
}

export interface InvestigationPayload {
  id: string;
  targetType: TargetType;
  targetId: string;
  targetLabel: string;
  status: "running" | "complete" | "failed";
  score: number;
  verdict: string;
  summary: string;
  trust: string[];
  distrust: string[];
  dissent: { red?: DebatePoint; blue?: DebatePoint };
  judge?: JudgeMeta;
  startedMs: number;
  finishedMs: number | null;
  findings: Finding[];
  events: TraceEvent[];
}

export const VERDICT_BANDS = [
  { min: 85, label: "Trustworthy", color: "var(--color-ok)" },
  { min: 70, label: "Caution", color: "var(--color-warn)" },
  { min: 50, label: "Suspect", color: "#d97b3f" },
  { min: 0, label: "Compromised", color: "var(--color-danger)" },
] as const;

export function verdictBand(score: number): (typeof VERDICT_BANDS)[number] {
  return VERDICT_BANDS.find((b) => score >= b.min) ?? VERDICT_BANDS[VERDICT_BANDS.length - 1]!;
}
