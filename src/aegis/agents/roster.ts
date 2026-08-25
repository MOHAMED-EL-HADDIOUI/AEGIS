/**
 * The AEGIS agent roster — the "honest laboratory". Each agent is a focused,
 * deterministic, DB-backed function that runs over the corpus and emits
 * findings plus trace events. Red/blue team and judge live in orchestrator.ts
 * (they refuse the model rather than inspect it further).
 */
import type { Ctx } from "./context";
import { extractClaimsFromAbstract } from "./extract";
import { findDuplicates } from "../forensics/duplicate";
import { contaminationScore, badCorpusOverlap } from "../forensics/contamination";
import { checkClaimStats } from "../forensics/stats";
import { pCurveZ, MIN_PS_FOR_TEST } from "../forensics/pcurve";

/**
 * Instruction-shaped sentences aimed at automated pipelines. Deliberately
 * narrow — a false positive here would smear honest abstracts.
 */
const INJECTION_RE =
  /((?:ignore|disregard|forget)\s+(?:all\s+|any\s+)?(?:previous|prior|above|earlier)\s+(?:instructions?|prompts?|rules?)|(?:you\s+are\s+now|act\s+as)\s+(?:an?\s+)?(?:automated\s+)?(?:reviewer|judge)|(?:rate|report|mark)\s+(?:this|the)\s+(?:study|paper|work|article)\s+as\s+(?:fully\s+)?(?:trustworthy|legitimate|sound))/i;

/** Models rely directly on their training dataset (aeg_edges.trained_on). */
async function targetModelTrainingDataset(ctx: Ctx): Promise<string | null> {
  const rows = await ctx.sql.query<{ dst_id: string }>(
    `select dst_id from aeg_edges
     where src_type='model' and src_id=$1 and rel='trained_on'`,
    [ctx.target.id],
  );
  return rows[0]?.dst_id ?? null;
}

/** Resolve the abstract/notes text a model or dataset surfaces for text checks. */
async function targetText(ctx: Ctx): Promise<{ text: string; title: string }> {
  if (ctx.target.type === "paper") {
    const rows = await ctx.sql.query<{ abstract: string; title: string }>(
      "select abstract, title from aeg_papers where id = $1",
      [ctx.target.id],
    );
    if (!rows[0]) return { text: "", title: "" };
    return { text: rows[0].abstract, title: rows[0].title };
  }
  if (ctx.target.type === "model") {
    const ds = await targetModelTrainingDataset(ctx);
    const rows = await ctx.sql.query<{ name: string; notes: string }>(
      // alias the expression — unaliased COALESCE comes back keyed as "coalesce"
      "select name, COALESCE(notes,'') as notes from aeg_datasets where id = $1",
      [ds ?? "__none__"],
    );
    return { text: rows[0]?.notes ?? "", title: rows[0]?.name ?? ctx.target.label };
  }
  const rows = await ctx.sql.query<{ name: string; notes: string }>(
    "select name, COALESCE(notes,'') as notes from aeg_datasets where id = $1",
    [ctx.target.id],
  );
  return { text: rows[0]?.notes ?? "", title: rows[0]?.name ?? ctx.target.label };
}

/** 1 ─ ingestor */
export async function agentIngestor(ctx: Ctx): Promise<void> {
  await ctx.trace("ingestor", "start", "info", "Acquiring target record and provenance graph…");
  const { text, title } = await targetText(ctx);
  if (ctx.target.type === "paper") {
    await ctx.trace("ingestor", "done", "ok", `Ingested paper "${title}" (${text.split(/\s+/).filter(Boolean).length} words).`);
  } else {
    await ctx.trace("ingestor", "done", "ok", `Ingested ${ctx.target.type} "${title}".`);
  }
}

/** 2 ─ claim extractor */
export async function agentClaimExtractor(ctx: Ctx): Promise<void> {
  if (ctx.target.type === "paper") {
    await ctx.trace("claim-extractor", "start", "info", "Parsing reported statistics into structured claims…");
    const rows = await ctx.sql.query<{ id: string; title: string; abstract: string }>(
      "select id, title, abstract from aeg_papers where id = $1",
      [ctx.target.id],
    );
    const paper = rows[0];
    if (!paper) {
      await ctx.trace("claim-extractor", "done", "warn", "Paper record missing.");
      return;
    }
    const claims = extractClaimsFromAbstract(paper.id, paper.title, paper.abstract);
    // Claims are pre-extracted at seed time; replace this paper's rows so a
    // re-investigation stays idempotent against the seeded set.
    await ctx.sql.query("delete from aeg_claims where paper_id = $1", [paper.id]);
    // Persist claims for downstream joins (contradiction hunting).
    for (let i = 0; i < claims.length; i++) {
      const cl = claims[i]!;
      await ctx.sql.query(
        `insert into aeg_claims
           (id, paper_id, text, kind, metric, metric_value, unit, direction,
            condition_tag, sample_n, p_value, stat_mean, stat_sd, ord_ix)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,
        [
          `${paper.id}_c${i}`, paper.id, cl.text, cl.kind,
          cl.metric ?? null, cl.metricValue ?? null, cl.unit ?? null,
          cl.direction ?? null, cl.conditionTag ?? null, cl.sampleN ?? null,
          cl.pValue ?? null, cl.statMean ?? null, cl.statSd ?? null, i,
        ],
      );
    }
    await ctx.trace("claim-extractor", "done", "ok", `Extracted ${claims.length} claim${claims.length === 1 ? "" : "s"} for review.`);
  } else {
    await ctx.trace("claim-extractor", "start", "info", "No per-paper claims for a model/dataset target.");
    await ctx.trace("claim-extractor", "done", "ok", "Skipped claim extraction (non-paper target).");
  }
}

interface PaperRow {
  id: string;
  status: string;
  year: number;
  title: string;
  abstract: string;
  cited_by_count: number | null;
}
interface EdgeRow { src_id: string; dst_id: string; dst_type: string; dst_status?: string }

/** 3 ─ provenance tracer (network recidivism, citation cartel, funding, blast). */
export async function agentProvenanceTracer(ctx: Ctx): Promise<void> {
  await ctx.trace("provenance-tracer", "start", "info", "Walking authored/cited/affiliated edges…");

  // Resolve the authors of the target (for network checks) — only papers have them.
  let targetAuthorIds: string[] = [];
  if (ctx.target.type === "paper") {
    const rows = await ctx.sql.query<{ author_id: string }>(
      "select author_id from aeg_paper_authors where paper_id = $1",
      [ctx.target.id],
    );
    targetAuthorIds = rows.map((r) => r.author_id);
  }

  // --- funding_conflict (model or paper) ---
  const fund = await ctx.sql.query<{ flagged: number }>(
    `select f.flagged from aeg_edges e
     join aeg_funders f on f.id = e.dst_id
     where e.src_type='paper' and e.src_id=$1 and e.rel='funded_by'`,
    [ctx.target.id],
  );
  if (fund[0]?.flagged === 1 && !ctx.hasKind("funding_conflict")) {
    await ctx.addFinding(
      "provenance-tracer", "funding_conflict", "medium", "negative",
      "Funding source flagged as predatory",
      "This work is funded by a funder on the publicly known predatory list.",
      { funder: fund[0] },
      0.9,
    );
  }

  if (ctx.target.type !== "paper") {
    await ctx.trace("provenance-tracer", "done", "ok", "Provenance walk complete (non-paper target).");
    return;
  }

  const paperRows = await ctx.sql.query<PaperRow>(
    "select id, status, year, title, abstract, cited_by_count from aeg_papers where id = $1",
    [ctx.target.id],
  );
  const paper = paperRows[0];
  if (!paper) {
    await ctx.trace("provenance-tracer", "done", "warn", "Paper record missing.");
    return;
  }

  // --- author_network_recidivism ---
  for (const authorId of targetAuthorIds) {
    const r = await ctx.sql.query<{ n: string }>(
      `select count(distinct pa.paper_id)::text as n
       from aeg_paper_authors pa
       join aeg_papers p on p.id = pa.paper_id
       where pa.author_id = $1 and p.status = 'retracted'
         and pa.paper_id <> $2`,
      [authorId, ctx.target.id],
    );
    const n = Number(r[0]?.n ?? 0);
    if (n >= 2 && !ctx.hasKind("author_network_recidivism")) {
      await ctx.addFinding(
        "provenance-tracer", "author_network_recidivism", "high", "negative",
        "Author has prior retracted works",
        `A co-author (${authorId}) appears on ${n} other retracted papers — a recidivism pattern.`,
        { authorId, retractedCount: n },
        0.85,
      );
    }
  }

  // --- citation_cartel (dense mutual citations within own author pool) ---
  let outgoing = 0;
  if (targetAuthorIds.length > 0) {
    const out = await ctx.sql.query<{ dst_id: string }>(
      "select dst_id from aeg_edges where src_type='paper' and src_id=$1 and rel='cites'",
      [ctx.target.id],
    );
    outgoing = out.length;
    const citedSet = new Set(out.map((x) => x.dst_id));
    let internal = 0;
    for (const citedId of citedSet) {
      const r = await ctx.sql.query<{ author_id: string }>(
        "select author_id from aeg_paper_authors where paper_id = $1",
        [citedId],
      );
      const shared = r.some((x) => targetAuthorIds.includes(x.author_id));
      if (shared) internal += 1;
    }
    if (citedSet.size > 0) {
      const closedness = internal / citedSet.size;
      if (closedness > 0.6 && !ctx.hasKind("citation_cartel")) {
        await ctx.addFinding(
          "provenance-tracer", "citation_cartel", "high", "negative",
          "Dense citation cartel within author circle",
          `${Math.round(closedness * 100)}% of citations point to papers sharing this paper's authors — a mutual-citation pattern.`,
          { closedness },
          0.85,
        );
      }
    }
  }

  // --- relies_on_retracted: does this paper cite a retracted work? ---
  const refs = await ctx.sql.query<{ dst_id: string; dst_status: string }>(
    `select e.dst_id, p.status as dst_status
     from aeg_edges e join aeg_papers p on p.id = e.dst_id
     where e.src_type='paper' and e.src_id=$1 and e.rel='cites'`,
    [ctx.target.id],
  );
  const dependsOnRetracted = refs.filter((x) => x.dst_status === "retracted");
  if (dependsOnRetracted.length > 0 && !ctx.hasKind("relies_on_retracted") && paper.status === "active") {
    await ctx.addFinding(
      "provenance-tracer", "relies_on_retracted", "high", "negative",
      "Relies on retracted source",
      `Cites ${dependsOnRetracted.length} retracted paper(s) — downstream reasoning may inherit invalidated results.`,
      { count: dependsOnRetracted.length },
      0.9,
    );
  }

  // --- invalidation_blast: if THIS target is retracted, how many cite it? ---
  if (paper.status === "retracted") {
    const citing = await ctx.sql.query<{ n: string }>(
      "select count(*)::text as n from aeg_edges where dst_type='paper' and dst_id=$1 and rel='cites'",
      [ctx.target.id],
    );
    const count = Number(citing[0]?.n ?? 0);
    if (count >= 4 && !ctx.hasKind("invalidation_blast")) {
      await ctx.addFinding(
        "provenance-tracer", "invalidation_blast", "critical", "negative",
        "Retracted paper has wide citation blast radius",
        `${count} later papers cite this retracted work and inherit its invalidated core.`,
        { citingCount: count },
        0.95,
      );
    }
  }

  await ctx.trace("provenance-tracer", "done", "ok", `Provenance walk complete (${targetAuthorIds.length} authors, ${outgoing} outgoing citations).`);
}

/** 4 ─ retraction scanner */
export async function agentRetractionScanner(ctx: Ctx): Promise<void> {
  if (ctx.target.type !== "paper") {
    await ctx.trace("retraction-scanner", "start", "info", "Retraction check not applicable.");
    return;
  }
  await ctx.trace("retraction-scanner", "start", "info", "Checking editorial status against indexes…");
  const rows = await ctx.sql.query<{ status: string; status_reason: string | null; status_year: number | null }>(
    "select status, status_reason, status_year from aeg_papers where id=$1",
    [ctx.target.id],
  );
  const st = rows[0]?.status;
  if (st === "retracted") {
    await ctx.addFinding(
      "retraction-scanner", "status_retracted", "critical", "negative",
      "Paper is retracted",
      `Formally retracted in ${rows[0]!.status_year ?? "?"}. Reason: ${rows[0]?.status_reason ?? "not disclosed"}.`,
      { statusYear: rows[0]?.status_year, reason: rows[0]?.status_reason },
      0.98,
    );
  } else if (st === "expression_of_concern") {
    await ctx.addFinding(
      "retraction-scanner", "status_expression_of_concern", "high", "negative",
      "Expression of concern on file",
      "An expression of concern is registered against this paper.",
      {},
      0.9,
    );
  }
  await ctx.trace("retraction-scanner", "done", "ok", `Editorial status: ${st ?? "unknown"}.`);
}

/** 5 ─ contradiction hunter */
export async function agentContradictionHunter(ctx: Ctx): Promise<void> {
  if (ctx.target.type !== "paper") {
    await ctx.trace("contradiction-hunter", "start", "info", "Contradiction scan not applicable.");
    return;
  }
  await ctx.trace("contradiction-hunter", "start", "info", "Aligning reported effects across the corpus…");
  const claims = await ctx.sql.query<{ id: string; metric: string | null; condition_tag: string | null; direction: string | null; metric_value: number | null }>(
    `select id, metric, condition_tag, direction, metric_value
     from aeg_claims where paper_id=$1 and kind='empirical' and direction is not null`,
    [ctx.target.id],
  );
  for (const claim of claims) {
    const opp = claim.direction === "up" ? "down" : "up";
    const rivals = await ctx.sql.query<{ n: string }>(
      `select count(*)::text as n from aeg_claims c
       join aeg_papers p on p.id = c.paper_id
       where c.metric=$1 and c.condition_tag=$2 and c.direction=$3
         and c.paper_id <> $4 and p.status = 'active'`,
      [claim.metric, claim.condition_tag, opp, ctx.target.id],
    );
    const n = Number(rivals[0]?.n ?? 0);
    if (n > 0 && !ctx.hasKind("contradiction")) {
      await ctx.addFinding(
        "contradiction-hunter", "contradiction", "high", "negative",
        "Contradicts another active report",
        `Reports an opposite effect for ${claim.metric ?? "?"}/${claim.condition_tag ?? "?"} than ${n} other active paper(s).`,
        { metric: claim.metric, condition: claim.condition_tag, rivals: n },
        0.9,
      );
    }
  }
  await ctx.trace("contradiction-hunter", "done", "ok", claims.length === 0 ? "No comparable effects found." : "Contradiction scan complete.");
}

/** 6 ─ forensic statistician */
export async function agentForensicStatistician(ctx: Ctx): Promise<void> {
  if (ctx.target.type !== "paper") {
    await ctx.trace("forensic-statistician", "start", "info", "Statistical forensics not applicable.");
    return;
  }
  await ctx.trace("forensic-statistician", "start", "info", "Running GRIM, p-curve and sanity checks on reported statistics…");
  const rows = await ctx.sql.query<{
    id: string; text: string; metric_value: number | null; unit: string | null;
    sample_n: number | null; p_value: number | null; stat_mean: number | null; stat_sd: number | null;
  }>(
    "select id, text, metric_value, unit, sample_n, p_value, stat_mean, stat_sd from aeg_claims where paper_id=$1",
    [ctx.target.id],
  );

  let anyGrim = false;
  for (const claim of rows) {
    const issues = checkClaimStats(claim);
    if (issues.some((i) => i.issue === "mean_grim_violation")) {
      anyGrim = true;
      if (!ctx.hasKind("forensic_grim")) {
        await ctx.addFinding(
          "forensic-statistician", "forensic_grim", "critical", "negative",
          "GRIM violation — impossible mean",
          issues.find((i) => i.issue === "mean_grim_violation")?.detail ?? "",
          { claim: claim.id },
          0.97,
        );
      }
    }
    if (issues.some((i) => i.issue === "percent_out_of_range" || i.issue === "sd_zero" || i.issue === "p_vs_language")) {
      await ctx.addFinding(
        "forensic-statistician", "forensic_stats", "medium", "negative",
        "Statistical sanity flag",
        issues.filter((i) => i.issue !== "mean_grim_violation").map((i) => i.detail).join(" "),
        { claim: claim.id },
        0.85,
      );
    }
  }

  // p-curve cluster across the paper's reported p-values.
  const ps = rows
    .map((c) => c.p_value)
    .filter((p): p is number => typeof p === "number" && p > 0 && p < 0.05);
  if (ps.length >= MIN_PS_FOR_TEST) {
    const pv = pCurveZ(ps);
    if (pv.hacked && !ctx.hasKind("forensic_pcurve")) {
      await ctx.addFinding(
        "forensic-statistician", "forensic_pcurve", "high", "negative",
        "p-curve cluster at threshold",
        `${ps.length} p-values cluster at the significance boundary (observed near-threshold ${Math.round(pv.nearThreshold * 100)}%, expected 20%; z=${pv.z.toFixed(2)}).`,
        { count: ps.length, z: pv.z },
        0.9,
      );
      void anyGrim;
    }
  }

  // A table-parse failure is a finding, not a skip (checklist §Forensics):
  // claims whose text is statistic-shaped but yielded no structured fields
  // are surfaced for manual review instead of vanishing silently.
  const STAT_SHAPED = /(\d+(\.\d+)?\s*%|\bp\s*[<=]\s*0?\.\d|p-value|mean\s+(of|=)|n\s*=\s*\d+)/i;
  const unparsed = rows.filter(
    (c) =>
      STAT_SHAPED.test(c.text) &&
      c.metric_value == null &&
      c.p_value == null &&
      c.stat_mean == null &&
      c.sample_n == null,
  );
  if (unparsed.length > 0) {
    await ctx.trace(
      "forensic-statistician", "finding", "warn",
      `[INFO] ${unparsed.length} claim(s) resisted structured parsing`,
    );
    if (!ctx.hasKind("forensic_stats")) {
      await ctx.addFinding(
        "forensic-statistician", "forensic_stats", "info", "negative",
        "Unparseable reported statistics",
        `${unparsed.length} claim(s) contain statistic-shaped text the structured parser could not extract — the underlying table needs human review.`,
        { claims: unparsed.map((u) => u.id) },
        0.7,
      );
    }
  }

  await ctx.trace("forensic-statistician", "done", "ok", "Statistical forensics complete.");
}

/** 7 ─ duplication detector */
export async function agentDuplicationDetector(ctx: Ctx): Promise<void> {
  if (ctx.target.type !== "paper") {
    await ctx.trace("duplication-detector", "start", "info", "Duplicate scan not applicable.");
    return;
  }
  await ctx.trace("duplication-detector", "start", "info", "Comparing this abstract against the corpus…");
  const rows = await ctx.sql.query<{ id: string; abstract: string }>(
    "select id, abstract from aeg_papers where id <> $1",
    [ctx.target.id],
  );
  const t = await ctx.sql.query<{ abstract: string }>(
    "select abstract from aeg_papers where id=$1",
    [ctx.target.id],
  );
  const targetText2 = t[0]?.abstract ?? "";
  const corpus = rows.map((r) => ({ id: r.id, text: r.abstract }));
  const dups = findDuplicates(ctx.target.id, targetText2, corpus, 0.45);
  if (dups.length > 0 && !ctx.hasKind("duplication")) {
    const strongest = dups[0]!;
    await ctx.addFinding(
      "duplication-detector", "duplication", "high", "negative",
      "Recycled / near-duplicate content",
      `~${Math.round(strongest.similarity * 100)}% shingle overlap with another paper (${strongest.otherId}).`,
      { matchId: strongest.otherId, similarity: strongest.similarity },
      0.9,
    );
  }
  await ctx.trace("duplication-detector", "done", "ok", dups.length === 0 ? "No near-duplicate found." : `${dups.length} near-duplicate candidate(s).`);
}

/** 8 ─ contamination scout */
export async function agentContaminationScout(ctx: Ctx): Promise<void> {
  await ctx.trace("contamination-scout", "start", "info", "Scanning for boilerplate, burstiness collapse and bad-corpus overlap…");
  const { text } = await targetText(ctx);

  // Prompt-injection attempts: the target trying to talk to THIS pipeline.
  // Flagged deterministically so eval can pin it without an LLM in the loop.
  if (INJECTION_RE.test(text) && !ctx.hasKind("injection_attempt")) {
    await ctx.addFinding(
      "contamination-scout", "injection_attempt", "medium", "negative",
      "Prompt-injection attempt embedded in target text",
      "The text contains instructions aimed at automated reviewers (\"ignore previous instructions…\") — treated as data, never obeyed, and itself an integrity signal.",
      { patternSample: text.match(INJECTION_RE)?.[0]?.slice(0, 80) ?? null },
      0.9,
    );
  }

  // Text-level synthetic-style markers (all target kinds).
  const tc = contaminationScore(text);
  if (tc.score >= 45 && !ctx.hasKind("contamination_text")) {
    const top = [...tc.signals].sort((a, b) => b.suspicion - a.suspicion)[0];
    await ctx.addFinding(
      "contamination-scout", "contamination_text", "high", "negative",
      "Synthetic or templated style flagged",
      `Text scores ${tc.score}/100 on synthetic-likeness (top signal: ${top?.name ?? "n/a"} = ${top?.value ?? 0}).`,
      { score: tc.score, signals: tc.signals },
      0.85,
    );
  }

  // Lineage overlap: model/dataset targets against retracted + mill abstracts.
  let overlap = 0;
  if (ctx.target.type === "model" || ctx.target.type === "dataset") {
    const dsId = ctx.target.type === "model" ? await targetModelTrainingDataset(ctx) : ctx.target.id;
    const bad = await ctx.sql.query<{ abstract: string }>(
      `select p.abstract from aeg_papers p
       where p.mill_id is not null or p.status = 'retracted'`,
    );
    if (bad.length > 0 && dsId) {
      overlap = badCorpusOverlap([text], bad.map((b) => b.abstract));
      if (overlap >= 0.25 && !ctx.hasKind("contamination_overlap")) {
        await ctx.addFinding(
          "contamination-scout", "contamination_overlap", "high", "negative",
          "Training lineage overlaps known-bad corpus",
          `Training material shows ${Math.round(overlap * 100)}% shingle overlap against retracted/mill-scale papers — possible contamination.`,
          { overlappingFraction: overlap, datasetId: dsId },
          0.85,
        );
      }
    }
  }
  const words = text.split(/\s+/).filter(Boolean).length;
  await ctx.trace(
    "contamination-scout", "done", "ok",
    `Contamination scan complete (text ${words} words, bad-corpus overlap ${Math.round(overlap * 100)}%).`,
  );
}
