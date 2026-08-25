/**
 * Ingest path: flushes the aeg_* tables and loads the deterministic corpus
 * built by `buildCorpus()`.
 *
 * Idempotent and keyed on `meta.corpus_version`: a re-seed at the same
 * version is a no-op unless `force` — and any actual reseed wipes
 * investigations/evals so no dossier ever points at a different world than
 * the one it was computed over.
 */
import { getSql, type Sql } from "../../lib/db";
import { buildCorpus, CORPUS_VERSION, SEED } from "./corpus";
import { extractClaimsFromAbstract } from "../agents/extract";
import { FUNDERS, INSTITUTIONS, SOURCES } from "./vocab";
import { emptyLiveResult, ingestOpenAlexSlice } from "../ingest/openalex";

export interface CorpusSummary {
  corpusVersion: number;
  seed: number;
  papers: number;
  authors: number;
  edges: number;
  datasets: number;
  models: number;
  goldCases: number;
  wiped: boolean;
  /** Real OpenAlex retraction rows merged on top of the synthetic corpus. */
  livePapers: number;
  liveOk: boolean;
}

const META_KEY = "corpus_version";

function emptySummary(wiped: boolean): CorpusSummary {
  return {
    corpusVersion: CORPUS_VERSION,
    seed: SEED,
    papers: 0,
    authors: 0,
    edges: 0,
    datasets: 0,
    models: 0,
    goldCases: 0,
    wiped,
    livePapers: 0,
    liveOk: false,
  };
}

async function readCorpusVersion(sql: Sql): Promise<number | null> {
  const rows = await sql.query<{ value: unknown }>(
    "select value from aeg_meta where key = $1",
    [META_KEY],
  );
  const raw = rows[0]?.value;
  if (raw === null || raw === undefined) return null;
  const n = Number(String(raw));
  return Number.isFinite(n) ? n : null;
}

export async function seedCorpus(force = false): Promise<CorpusSummary> {
  const sql = await getSql();
  if (!force && (await readCorpusVersion(sql)) === CORPUS_VERSION) {
    return emptySummary(false);
  }

  // Wipe every AEGIS table (CASCADE clears rows that reference each other,
  // including findings/events that FK to investigations).
  await sql.query(
    "truncate aeg_events, aeg_findings, aeg_investigations, aeg_eval_reports, " +
      "aeg_edges, aeg_paper_authors, aeg_claims, aeg_models, aeg_datasets, " +
      "aeg_papers, aeg_authors, aeg_gold_cases, aeg_funders, aeg_institutions, " +
      "aeg_sources, aeg_meta cascade",
  );

  const corpus = buildCorpus(SEED);

  await ins(sql, "aeg_sources", ["id", "name", "kind", "reliability"],
    SOURCES.map((s) => [s.id, s.name, s.kind, s.reliability]));
  await ins(sql, "aeg_institutions", ["id", "name", "country"],
    [
      ...INSTITUTIONS.map((i) => [i.id, i.name, i.country]),
      ["ins_mill_1", "Fictional Mills & Co (unverified)", "XX"],
      ["ins_mill_2", "Fictional Mills & Co (unverified)", "XX"],
      ["ins_mill_3", "Fictional Mills & Co (unverified)", "XX"],
    ]);
  await ins(sql, "aeg_funders", ["id", "name", "flagged"],
    FUNDERS.map((f) => [f.id, f.name, f.flagged]));

  await ins(sql, "aeg_authors", ["id", "name", "institution_id", "mill_id"],
    corpus.authors.map((a) => [a.id, a.name, a.institutionId, a.millId]));
  await ins(sql, "aeg_papers",
    ["id", "title", "abstract", "venue", "year", "doi", "source_id", "status",
     "status_reason", "status_year", "cited_by_count", "mill_id", "gt_kinds"],
    corpus.papers.map((p) => [
      p.id, p.title, p.abstract, p.venue, p.year, p.doi, p.sourceId,
      p.status, p.statusReason, p.statusYear, p.citedByCount ?? 0,
      p.millId, p.gtKinds.join(","),
    ]));
  await ins(sql, "aeg_paper_authors", ["paper_id", "author_id", "pos"],
    corpus.papers.flatMap((p) => p.authorIds.map((a, ix) => [p.id, a, ix])));

  // Pre-extract claims corpus-wide: the contradiction hunter aligns a target's
  // claims against RIVAL papers, which may never have been investigated
  // themselves. Derived data belongs at ingest time, not per-investigation.
  await ins(sql, "aeg_claims",
    ["id", "paper_id", "text", "kind", "metric", "metric_value", "unit",
     "direction", "condition_tag", "sample_n", "p_value", "stat_mean", "stat_sd", "ord_ix"],
    corpus.papers.flatMap((p) =>
      extractClaimsFromAbstract(p.id, p.title, p.abstract).map((cl, ix) => [
        `${p.id}_c${ix}`, p.id, cl.text, cl.kind,
        cl.metric ?? null, cl.metricValue ?? null, cl.unit ?? null,
        cl.direction ?? null, cl.conditionTag ?? null, cl.sampleN ?? null,
        cl.pValue ?? null, cl.statMean ?? null, cl.statSd ?? null, ix,
      ])));

  await ins(sql, "aeg_datasets",
    ["id", "name", "modality", "license", "source_url", "size_rows", "year", "notes", "gt_contaminated_pct"],
    corpus.datasets.map((d) => [
      d.id, d.name, d.modality, d.license, d.sourceUrl, d.sizeRows,
      d.year, d.notes, d.gtContaminatedPct,
    ]));
  await ins(sql, "aeg_models",
    ["id", "name", "task", "base_model", "dataset_id", "params_m", "year"],
    corpus.models.map((m2) => [
      m2.id, m2.name, m2.task, m2.baseModel, m2.datasetId, m2.paramsM, m2.year,
    ]));
  await ins(sql, "aeg_edges",
    ["src_type", "src_id", "rel", "dst_type", "dst_id", "meta"],
    corpus.edges.map((e) => [e.srcType, e.srcId, e.rel, e.dstType, e.dstId, null]));
  await ins(sql, "aeg_gold_cases",
    ["id", "label", "target_type", "target_id", "expect_kinds"],
    corpus.goldCases.map((c) => [
      c.id, c.label, c.targetType, c.targetId, JSON.stringify(c.expectKinds),
    ]));

  // Best-effort LIVE slice: real retracted works from OpenAlex, merged on top.
  // Failure degrades to zero live rows — offline seeding stays deterministic.
  const live = await ingestOpenAlexSlice(sql).catch((err) => ({
    ...emptyLiveResult(),
    error: `unexpected: ${String(err)}`,
  }));

  await sql.query("insert into aeg_meta (key, value) values ($1, $2::jsonb)", [
    META_KEY,
    CORPUS_VERSION,
  ]);
  await sql.query("insert into aeg_meta (key, value) values ($1, $2::jsonb)", [
    "seed",
    SEED,
  ]);
  await sql.query("insert into aeg_meta (key, value) values ($1, $2::jsonb)", [
    "build_time",
    Date.now(),
  ]);
  await sql.query("insert into aeg_meta (key, value) values ($1, $2::jsonb)", [
    "openalex_ingest",
    live,
  ]);

  return {
    corpusVersion: CORPUS_VERSION,
    seed: SEED,
    papers: corpus.papers.length,
    authors: corpus.authors.length,
    edges: corpus.edges.length,
    datasets: corpus.datasets.length,
    models: corpus.models.length,
    goldCases: corpus.goldCases.length,
    wiped: true,
    livePapers: live.papers,
    liveOk: live.ok,
  };
}

/** Multi-row parameterized insert, chunked to stay inside protocol limits. */
async function ins(
  sql: Sql,
  table: string,
  columns: readonly string[],
  rows: readonly (readonly unknown[])[],
): Promise<void> {
  const CHUNK = 400;
  for (let start = 0; start < rows.length; start += CHUNK) {
    const params: unknown[] = [];
    const tuples: string[] = [];
    for (const row of rows.slice(start, start + CHUNK)) {
      const slots: string[] = [];
      for (const value of row) {
        params.push(value);
        slots.push(`$${params.length}`);
      }
      tuples.push(`(${slots.join(", ")})`);
    }
    const q = `insert into ${table} (${columns.join(", ")}) values ${tuples.join(", ")}`;
    await sql.query(q, params);
  }
}