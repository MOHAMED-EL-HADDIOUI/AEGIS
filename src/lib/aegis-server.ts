/**
 * AEGIS server functions — the entire cockpit API. Every DB touch goes
 * through getSql() inside a createServerFn handler (server-only by contract);
 * the browser only ever sees these typed async calls.
 */
import { createServerFn } from "@tanstack/react-start";
import { getSql } from "@/lib/db";
import { runInvestigation } from "@/aegis/agents/orchestrator";
import { runEval, lastEval, type EvalReport } from "@/aegis/eval/runner";
import { hybridSearch } from "@/aegis/retrieval/hybrid";
import { seedCorpus } from "@/aegis/seed/corpus-db";
import { CORPUS_VERSION } from "@/aegis/seed/corpus";
import type { Sql } from "./db";
import { corpusVersionOf, launchCase } from "./aegis-launch";
import { assertSameSiteRequest } from "./auth/isolation.server";
import { askAssistant, type AiAssistantResponse } from "./aegis-assistant";
import type { TargetType, TraceEvent } from "@/aegis/types";

// ── search ───────────────────────────────────────────────────────────────────

export interface SearchHit {
  type: TargetType;
  id: string;
  label: string;
  sub: string;
  year: number;
}

export const searchCorpus = createServerFn({ method: "GET" })
  .validator((q: string) => q)
  .handler(async ({ data }): Promise<{ hits: SearchHit[] }> => {
    const sql = await getSql();
    const query = (data ?? "").trim();

    if (!query) {
      // Default shelf: recent papers + the demo models/datasets.
      const papers = await sql.query<{ id: string; title: string; year: number; status: string }>(
        "select id, title, year, status from aeg_papers order by year desc, id limit 12",
      );
      const models = await sql.query<{ id: string; name: string; year: number; task: string }>(
        "select id, name, year, task from aeg_models order by id limit 6",
      );
      return {
        hits: [
          ...papers.map((p) => ({
            type: "paper" as const, id: p.id, label: p.title,
            sub: `paper · ${p.status}`, year: p.year,
          })),
          ...models.map((m) => ({
            type: "model" as const, id: m.id, label: m.name,
            sub: `model · ${m.task}`, year: m.year,
          })),
        ],
      };
    }

    const { docs, meta } = await searchIndex(sql);
    const ranked = hybridSearch(docs, query, 10);
    return {
      hits: ranked.map((r) => ({
        type: meta.get(r.id)?.kind ?? "paper",
        id: r.id,
        label: r.title,
        sub: meta.get(r.id)?.sub ?? "",
        year: r.year ?? 0,
      })),
    };
  });

/**
 * The searchable corpus only changes when the corpus is reseeded (live
 * OpenAlex rows land inside seedCorpus, before the version stamp), so the
 * full doc list is cached per corpus_version for the server process lifetime:
 * the first keystroke pays three whole-table reads plus the rebuild, and
 * every keystroke after that reuses the warm index. Reseeding bumps
 * aeg_meta.corpus_version, which invalidates it naturally — no TTL to tune.
 */
type SearchDoc = { id: string; title: string; body: string; year?: number };
let searchIndexCache: {
  version: number;
  docs: SearchDoc[];
  meta: Map<string, { kind: TargetType; sub: string }>;
} | null = null;

async function searchIndex(sql: Sql) {
  const version = await corpusVersionOf(sql);
  if (searchIndexCache && searchIndexCache.version === version) {
    return searchIndexCache;
  }

  const papers = await sql.query<{ id: string; title: string; abstract: string; year: number; status: string }>(
    "select id, title, abstract, year, status from aeg_papers",
  );
  const models = await sql.query<{ id: string; name: string; task: string; year: number }>(
    "select id, name, task, year from aeg_models",
  );
  const datasets = await sql.query<{ id: string; name: string; modality: string; year: number }>(
    "select id, name, modality, year from aeg_datasets",
  );

  const meta = new Map<string, { kind: TargetType; sub: string }>();
  const docs: SearchDoc[] = [
    ...papers.map((p) => {
      meta.set(p.id, { kind: "paper", sub: `paper · ${p.status}` });
      return { id: p.id, title: p.title, body: `${p.title}\n${p.abstract}`, year: p.year };
    }),
    ...models.map((m) => {
      meta.set(m.id, { kind: "model", sub: `model · ${m.task}` });
      return { id: m.id, title: m.name, body: `${m.name} ${m.task}`, year: m.year };
    }),
    ...datasets.map((d) => {
      meta.set(d.id, { kind: "dataset", sub: `dataset · ${d.modality}` });
      return { id: d.id, title: d.name, body: `${d.name} ${d.modality}`, year: d.year };
    }),
  ];
  searchIndexCache = { version, docs, meta };
  return searchIndexCache;
}

// ── investigations ──────────────────────────────────────────────────────────

/** Launch an investigation; returns immediately, pipeline runs in background. */
export const launchInvestigation = createServerFn({ method: "POST" })
  .validator((input: { targetType: TargetType; targetId: string }) => input)
  .handler(async ({ data }): Promise<{ id: string }> => {
    assertSameSiteRequest();
    const sql = await getSql();
    const meta = await resolveTargetMeta(sql, data.targetType, data.targetId);
    if (!meta) throw new Error(`Unknown ${data.targetType} '${data.targetId}'`);

    const id = await launchCase(sql, data.targetType, data.targetId, meta.label);
    // Detached run: the orchestrator marks the row 'failed' itself when the
    // pipeline dies (never a zombie 'running'); this catch only suppresses
    // that rethrown error's unhandled-rejection.
    void runInvestigation(data.targetType, data.targetId, { invId: id }).catch(
      () => undefined,
    );
    return { id };
  });

/** Wire-safe finding: evidence crosses as a JSON string (serializable by contract). */
export interface WireFinding {
  id: string;
  agent: string;
  kind: string;
  severity: string;
  polarity: string;
  targetType: TargetType;
  targetId: string;
  title: string;
  detail: string;
  confidence: number;
  evidenceJson: string;
}

/** Wire-safe investigation payload (client-facing mirror of InvestigationPayload). */
export interface WirePayload {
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
  dissent: { red?: { side: "red"; line: string; strength: number }; blue?: { side: "blue"; line: string; strength: number } };
  startedMs: number;
  finishedMs: number | null;
  findings: WireFinding[];
  events: TraceEvent[];
}

export const getInvestigation = createServerFn({ method: "GET" })
  .validator((id: string) => id)
  .handler(async ({ data }): Promise<WirePayload | null> => {
    const sql = await getSql();
    const inv = await sql.query<{
      id: string; target_type: TargetType; target_id: string; target_label: string;
      status: "running" | "complete" | "failed"; score: number; verdict: string; summary: string;
      trust: unknown; distrust: unknown; dissent: unknown;
      started_ms: number | string; finished_ms: number | null;
    }>(
      "select * from aeg_investigations where id = $1",
      [data],
    );
    const row = inv[0];
    if (!row) return null;

    const findings = await sql.query<{
      id: string; agent: string; kind: string; severity: string;
      polarity: string; target_type: TargetType; target_id: string;
      title: string; detail: string; evidence: unknown; confidence: number;
    }>(
      `select * from aeg_findings where investigation_id = $1
       order by case severity when 'critical' then 0 when 'high' then 1
         when 'medium' then 2 when 'low' then 3 else 4 end`,
      [data],
    );
    const events = await sql.query<{
      ms: number; agent: TraceEvent["agent"]; phase: TraceEvent["phase"];
      level: TraceEvent["level"]; message: string;
    }>(
      "select ms, agent, phase, level, message from aeg_events where investigation_id = $1 order by seq",
      [data],
    );

    return {
      id: row.id,
      targetType: row.target_type,
      targetId: row.target_id,
      targetLabel: row.target_label,
      status: row.status,
      score: row.score,
      verdict: row.verdict,
      summary: row.summary,
      trust: (row.trust as string[]) ?? [],
      distrust: (row.distrust as string[]) ?? [],
      dissent: (row.dissent as WirePayload["dissent"]) ?? {},
      startedMs: Number(row.started_ms),
      finishedMs: row.finished_ms === null ? null : Number(row.finished_ms),
      findings: findings.map((f) => ({
        id: f.id, agent: f.agent, kind: f.kind, severity: f.severity,
        polarity: f.polarity, targetType: f.target_type,
        targetId: f.target_id, title: f.title, detail: f.detail,
        confidence: f.confidence,
        evidenceJson: JSON.stringify(f.evidence ?? {}),
      })),
      events,
    };
  });

export interface RecentInvestigation {
  id: string;
  targetType: TargetType;
  targetId: string;
  targetLabel: string;
  status: "running" | "complete" | "failed";
  score: number;
  verdict: string;
  startedMs: number;
}

export const listInvestigations = createServerFn({ method: "GET" })
  .handler(async (): Promise<{ recent: RecentInvestigation[] }> => {
    const sql = await getSql();
    const rows = await sql.query<{
      id: string; target_type: TargetType; target_id: string; target_label: string;
      status: "running" | "complete" | "failed"; score: number; verdict: string; started_ms: number | string;
    }>(
      "select id, target_type, target_id, target_label, status, score, verdict, started_ms from aeg_investigations order by started_ms desc limit 12",
    );
    return {
      recent: rows.map((r) => ({
        id: r.id,
        targetType: r.target_type,
        targetId: r.target_id,
        targetLabel: r.target_label,
        status: r.status,
        score: r.score,
        verdict: r.verdict,
        startedMs: Number(r.started_ms),
      })),
    };
  });

// ── evidence graph (1 hop around the target) ────────────────────────────────

export interface GraphNode { id: string; label: string; kind: string; flag?: string }
export interface GraphLink { source: string; target: string; rel: string }
export interface GraphPayload { nodes: GraphNode[]; links: GraphLink[] }

const GRAPH_NODE_CAP = 26;

export const getEvidenceGraph = createServerFn({ method: "GET" })
  .validator((input: { targetType: TargetType; targetId: string }) => input)
  // eslint-disable-next-line complexity -- 1-hop graph with 4 type branches and capped 26/40, tested by page-sweep + smoke
  .handler(async ({ data }): Promise<GraphPayload> => {
    const sql = await getSql();
    const t = data.targetType;
    const id = data.targetId;

    const nodes: GraphNode[] = [];
    const links: GraphLink[] = [];
    const seen = new Set<string>([id]);

    const pushNode = (nodeId: string, label: string, kind: string, flag?: string) => {
      if (seen.has(nodeId)) return;
      seen.add(nodeId);
      if (nodes.length < GRAPH_NODE_CAP) nodes.push({ id: nodeId, label, kind, flag });
    };

    const centerLabel =
      t === "paper"
        ? (await sql.query<{ title: string }>("select title from aeg_papers where id=$1", [id]))[0]?.title ?? id
        : t === "model"
          ? (await sql.query<{ name: string }>("select name from aeg_models where id=$1", [id]))[0]?.name ?? id
          : (await sql.query<{ name: string }>("select name from aeg_datasets where id=$1", [id]))[0]?.name ?? id;
    nodes.push({
      id, label: centerLabel.length > 42 ? `${centerLabel.slice(0, 40)}…` : centerLabel,
      kind: t, flag: "target",
    });

    const edges = await sql.query<{ src_type: string; src_id: string; rel: string; dst_type: string; dst_id: string }>(
      `select src_type, src_id, rel, dst_type, dst_id from aeg_edges
       where (src_type = $1 and src_id = $2) or (dst_type = $1 and dst_id = $2)
       limit 80`,
      [t, id],
    );

    // ── collect IDs by type ──────────────────────────────────────────────────
    const idsByType: Record<string, Set<string>> = { paper: new Set(), author: new Set(), dataset: new Set(), funder: new Set() };
    const edgeMeta: { outDir: boolean; otherType: string; otherId: string; rel: string }[] = [];

    for (const e of edges) {
      const outDir = e.src_id === id && e.src_type === t;
      const otherType = outDir ? e.dst_type : e.src_type;
      const otherId = outDir ? e.dst_id : e.src_id;
      if (otherType !== "paper" && otherType !== "author" && otherType !== "dataset" && otherType !== "funder") continue;
      links.push(outDir
        ? { source: id, target: otherId, rel: e.rel }
        : { source: otherId, target: id, rel: e.rel });
      edgeMeta.push({ outDir, otherType, otherId, rel: e.rel });
      if (!seen.has(otherId)) idsByType[otherType]?.add(otherId);
    }

    // ── batch fetch labels ───────────────────────────────────────────────────
    const labelMap = new Map<string, { label: string; flag?: string }>();

    const paperIds = [...(idsByType.paper ?? [])];
    if (paperIds.length > 0) {
      const rows = await sql.query<{ id: string; title: string; status: string }>(
        "select id, title, status from aeg_papers where id = any($1)", [paperIds],
      );
      for (const r of rows) labelMap.set(r.id, { label: r.title, flag: r.status !== "active" ? r.status : undefined });
    }

    const authorIds = [...(idsByType.author ?? [])];
    if (authorIds.length > 0) {
      const rows = await sql.query<{ id: string; name: string }>(
        "select id, name from aeg_authors where id = any($1)", [authorIds],
      );
      for (const r of rows) labelMap.set(r.id, { label: r.name });
    }

    const datasetIds = [...(idsByType.dataset ?? [])];
    if (datasetIds.length > 0) {
      const rows = await sql.query<{ id: string; name: string }>(
        "select id, name from aeg_datasets where id = any($1)", [datasetIds],
      );
      for (const r of rows) labelMap.set(r.id, { label: r.name });
    }

    const funderIds = [...(idsByType.funder ?? [])];
    if (funderIds.length > 0) {
      const rows = await sql.query<{ id: string; name: string; flagged: number }>(
        "select id, name, flagged from aeg_funders where id = any($1)", [funderIds],
      );
      for (const r of rows) labelMap.set(r.id, { label: r.name, flag: r.flagged === 1 ? "flagged funder" : undefined });
    }

    // ── populate graph nodes from batch results ──────────────────────────────
    for (const em of edgeMeta) {
      if (!seen.has(em.otherId)) {
        const info = labelMap.get(em.otherId);
        const label = info?.label ?? em.otherId;
        pushNode(em.otherId, label.length > 34 ? `${label.slice(0, 32)}…` : label, em.otherType, info?.flag);
      }
    }

    return { nodes, links: links.filter((l) => seen.has(l.target) || l.target === id).slice(0, 40) };
  });

// ── seed & corpus stats ─────────────────────────────────────────────────────

export interface CorpusStats {
  seeded: boolean;
  corpusVersion: number;
  /** Generator version compiled into this deploy; stale DBs gate on reseed. */
  currentVersion: number;
  papers: number;
  retracted: number;
  authors: number;
  edges: number;
  datasets: number;
  models: number;
  goldCases: number;
  /** Real rows merged from the OpenAlex live slice (0 when offline). */
  livePapers: number;
}

export const corpusStats = createServerFn({ method: "GET" })
  .handler(async (): Promise<CorpusStats> => {
    const sql = await getSql();
    try {
      const verRows = await sql.query<{ value: unknown }>("select value from aeg_meta where key='corpus_version'");
      const count = async (query: string): Promise<number> =>
        Number((await sql.query<{ n: string }>(query))[0]?.n ?? 0);
      const [papers, retracted, authors, edges, datasets, models, goldCases, livePapers] = await Promise.all([
        count("select count(*)::text as n from aeg_papers"),
        count("select count(*)::text as n from aeg_papers where status='retracted'"),
        count("select count(*)::text as n from aeg_authors"),
        count("select count(*)::text as n from aeg_edges"),
        count("select count(*)::text as n from aeg_datasets"),
        count("select count(*)::text as n from aeg_models"),
        count("select count(*)::text as n from aeg_gold_cases"),
        count("select count(*)::text as n from aeg_papers where left(id,3) = 'oa_'"),
      ]);
      return {
        seeded: goldCases > 0,
        corpusVersion: Number(verRows[0]?.value ?? 0),
        currentVersion: CORPUS_VERSION,
        papers, retracted, authors, edges, datasets, models, goldCases, livePapers,
      };
    } catch (err) {
      console.error('[aegis] corpusStats failed:', err);
      return {
        seeded: false, corpusVersion: 0, currentVersion: CORPUS_VERSION, papers: 0, retracted: 0,
        authors: 0, edges: 0, datasets: 0, models: 0, goldCases: 0, livePapers: 0,
      };
    }
  });

export const seedDatabase = createServerFn({ method: "POST" })
  .validator((input: { force?: boolean } | undefined) => input ?? {})
  .handler(async ({ data }): Promise<{ ok: boolean; wiped: boolean; error?: string }> => {
    assertSameSiteRequest();
    try {
      const summary = await seedCorpus(data?.force ?? false);
      return { ok: true, wiped: summary.wiped };
    } catch (err) {
      console.error("[aegis] seed failed:", err);
      return { ok: false, wiped: false, error: "Database seeding failed" };
    }
  });

// ── eval ────────────────────────────────────────────────────────────────────

export const runEvalNow = createServerFn({ method: "POST" })
  .handler(async (): Promise<{ ok: boolean; report?: EvalReport; error?: string }> => {
    assertSameSiteRequest();
    try {
      const report = await runEval();
      return { ok: true, report };
    } catch (err) {
      console.error("[aegis] eval run failed:", err);
      return { ok: false, error: "Evaluation run failed" };
    }
  });

export const getLatestEval = createServerFn({ method: "GET" })
  .handler(async (): Promise<{ report: EvalReport | null }> => {
    try {
      return { report: await lastEval() };
    } catch (err) {
      console.error('[aegis] getLatestEval failed:', err);
      return { report: null };
    }
  });

// ── ai assistant ────────────────────────────────────────────────────────────

export const askAiAssistant = createServerFn({ method: "POST" })
  .validator((input: { prompt: string; targetType?: string; targetId?: string }) => input)
  .handler(async ({ data }): Promise<AiAssistantResponse> => {
    assertSameSiteRequest();
    return askAssistant(data.prompt, { targetType: data.targetType, targetId: data.targetId });
  });

// ── shared helpers ──────────────────────────────────────────────────────────

async function resolveTargetMeta(
  sql: Awaited<ReturnType<typeof getSql>>,
  type: TargetType,
  id: string,
): Promise<{ label: string } | null> {
  if (type === "paper") {
    const r = await sql.query<{ title: string }>("select title from aeg_papers where id=$1", [id]);
    return r[0] ? { label: r[0].title } : null;
  }
  if (type === "model") {
    const r = await sql.query<{ name: string }>("select name from aeg_models where id=$1", [id]);
    return r[0] ? { label: r[0].name } : null;
  }
  const r = await sql.query<{ name: string }>("select name from aeg_datasets where id=$1", [id]);
  return r[0] ? { label: r[0].name } : null;
}
