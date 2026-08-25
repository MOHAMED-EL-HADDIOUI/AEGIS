/**
 * Live-data slice — pulls REAL retracted works from the OpenAlex index into
 * the same aeg_* tables the synthetic generator populates. This is the
 * anti-circularity lever: every other detector proves itself against fraud
 * planted by the very generator that shaped its expectations; these rows
 * were retracted by actual journals.
 *
 * Best-effort BY CONTRACT: any failure (offline sandbox, rate limit, API
 * drift) degrades to "zero live rows" and seeding stays fully deterministic
 * — the synthetic corpus remains the offline ground truth (checklist §Data).
 *
 * Runs inside createServerFn handlers only (needs getSql); plain fetch,
 * no runtime filesystem access, Vercel-safe.
 */
import type { Sql } from "../../lib/db";
import type { SeedAuthor, SeedEdge, SeedPaper } from "../seed/corpus";

/** One polite, capped request — small enough for a serverless budget. */
const SLICE_SIZE = 30;
const OPENALEX_URL =
  "https://api.openalex.org/works" +
  `?filter=is_retracted:true&sort=cited_by_count:desc&per-page=${SLICE_SIZE}` +
  "&mailto=aegis-demo@openreadersguild.org" +
  "&select=id,doi,display_name,publication_year,primary_location," +
  "cited_by_count,authorships,abstract_inverted_index,referenced_works";
const FETCH_TIMEOUT_MS = 9_000;

export const OPENALEX_SOURCE_ID = "src_openalex";

export interface LiveIngestResult {
  ok: boolean;
  papers: number;
  authors: number;
  edges: number;
  /** Gold case pinned to the most-cited real retraction, when any landed. */
  goldCaseId: string | null;
  error?: string;
}

export function emptyLiveResult(): LiveIngestResult {
  return { ok: false, papers: 0, authors: 0, edges: 0, goldCaseId: null };
}

interface OaWork {
  id: string;
  doi: string | null;
  display_name: string | null;
  publication_year: number | null;
  primary_location?: { source?: { display_name?: string | null } | null } | null;
  cited_by_count?: number | null;
  authorships?: Array<{
    author?: { id?: string; display_name?: string | null } | null;
  }> | null;
  abstract_inverted_index?: Record<string, number[]> | null;
  referenced_works?: string[] | null;
}

/** OpenAlex stores abstracts as word → positions maps; rebuild the text. */
function abstractFromInverted(
  ix: Record<string, number[]> | null | undefined,
): string {
  if (!ix) return "";
  const words: Array<{ pos: number; w: string }> = [];
  for (const [w, positions] of Object.entries(ix)) {
    for (const p of positions ?? []) words.push({ pos: p, w });
  }
  words.sort((a, b) => a.pos - b.pos);
  return words.map((x) => x.w).join(" ");
}

async function fetchRetractedSlice(): Promise<OaWork[]> {
  const res = await fetch(OPENALEX_URL, {
    headers: { accept: "application/json" },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`OpenAlex responded ${res.status}`);
  const body = (await res.json()) as { results?: OaWork[] };
  return body.results ?? [];
}

function toSeedPaper(w: OaWork): SeedPaper | null {
  const oaId = w.id?.split("/").pop();
  const title = w.display_name?.trim();
  if (!oaId || !title) return null;
  const abstract = abstractFromInverted(w.abstract_inverted_index);
  return {
    id: `oa_${oaId}`,
    title,
    // Real abstracts can be long or empty; clamp so downstream shingle work
    // stays cheap and non-empty text is available to text forensics.
    abstract: abstract.slice(0, 4000),
    venue: w.primary_location?.source?.display_name?.trim() || "Unlisted venue",
    year: w.publication_year ?? 0,
    doi: (w.doi ?? `openalex:${oaId}`).toLowerCase(),
    sourceId: OPENALEX_SOURCE_ID,
    status: "retracted",
    statusReason: "Flagged as retracted by the OpenAlex index",
    statusYear: null,
    authorIds: [],
    millId: null,
    gtKinds: [],
    citedByCount: Number(w.cited_by_count ?? 0),
  };
}

export const GOLD_OA_RETRACTION = "gold_oa_retraction";

/**
 * Fetches the slice and writes it alongside the synthetic corpus. Throws only
 * on infrastructure errors the caller cannot tolerate — network/API failures
 * are returned as `{ ok: false, error }` instead.
 */
export async function ingestOpenAlexSlice(sql: Sql): Promise<LiveIngestResult> {
  let works: OaWork[];
  try {
    works = await fetchRetractedSlice();
  } catch (err) {
    return { ...emptyLiveResult(), error: `fetch failed: ${String(err)}` };
  }

  try {
    await sql.query(
      `insert into aeg_sources (id, name, kind, reliability)
       values ($1, 'OpenAlex', 'index', 85)
       on conflict (id) do nothing`,
      [OPENALEX_SOURCE_ID],
    );

    const papers = works
      .map(toSeedPaper)
      .filter((p): p is SeedPaper => p !== null);

    const authors = new Map<string, SeedAuthor>();
    for (const p of papers) {
      const w = works.find((x) => `oa_${x.id!.split("/").pop()}` === p.id)!;
      p.authorIds = (w.authorships ?? [])
        .map((a) => a.author?.id?.split("/").pop())
        .filter((x): x is string => Boolean(x))
        .slice(0, 12)
        .map((x) => `oa_${x}`);
      for (const authorId of p.authorIds) {
        if (!authors.has(authorId)) {
          const name =
            (w.authorships ?? []).find(
              (a) => `oa_${a.author?.id?.split("/").pop()}` === authorId,
            )?.author?.display_name?.trim() || authorId;
          authors.set(authorId, {
            id: authorId, name, institutionId: null, millId: null,
          });
        }
      }
    }

    for (const a of authors.values()) {
      await sql.query(
        `insert into aeg_authors (id, name, institution_id, mill_id)
         values ($1,$2,null,null) on conflict (id) do nothing`,
        [a.id, a.name],
      );
    }

    const edges: SeedEdge[] = [];
    const ingested = new Set(papers.map((p) => p.id));
    for (const p of papers) {
      for (const authorId of p.authorIds) {
        edges.push({
          srcType: "paper", srcId: p.id, rel: "authored_by",
          dstType: "author", dstId: authorId,
        });
      }
      for (const ref of (works.find((x) => `oa_${x.id!.split("/").pop()}` === p.id)?.referenced_works ?? [])) {
        const dstId = `oa_${ref.split("/").pop()}`;
        if (ingested.has(dstId)) {
          edges.push({
            srcType: "paper", srcId: p.id, rel: "cites",
            dstType: "paper", dstId,
          });
        }
      }
    }

    for (const p of papers) {
      await sql.query(
        `insert into aeg_papers
           (id, title, abstract, venue, year, doi, source_id, status,
            status_reason, status_year, cited_by_count, mill_id, gt_kinds)
         values ($1,$2,$3,$4,$5,$6,$7,'retracted',$8,$9,$10,null,'')
         on conflict (id) do nothing`,
        [
          p.id, p.title, p.abstract, p.venue, p.year, p.doi, p.sourceId,
          p.statusReason, p.statusYear, p.citedByCount ?? 0,
        ],
      );
      for (let ix = 0; ix < p.authorIds.length; ix++) {
        await sql.query(
          `insert into aeg_paper_authors (paper_id, author_id, pos)
           values ($1,$2,$3) on conflict do nothing`,
          [p.id, p.authorIds[ix], ix],
        );
      }
    }

    const seenEdges = new Set<string>();
    for (const e of edges) {
      const key = `${e.srcType}|${e.srcId}|${e.rel}|${e.dstType}|${e.dstId}`;
      if (seenEdges.has(key)) continue;
      seenEdges.add(key);
      await sql.query(
        `insert into aeg_edges (src_type, src_id, rel, dst_type, dst_id, meta)
         values ($1,$2,$3,$4,$5,null) on conflict do nothing`,
        [e.srcType, e.srcId, e.rel, e.dstType, e.dstId],
      );
    }

    // Pin one gold case to the most-cited REAL retraction: the retraction
    // scanner must fire on journal reality, not just planted patterns.
    const goldTarget = [...papers].sort(
      (a, b) => (b.citedByCount ?? 0) - (a.citedByCount ?? 0),
    )[0];
    let goldCaseId: string | null = null;
    if (goldTarget) {
      await sql.query(
        `insert into aeg_gold_cases (id, label, target_type, target_id, expect_kinds)
         values ($1,$2,'paper',$3,$4::jsonb)
         on conflict (id) do nothing`,
        [
          GOLD_OA_RETRACTION,
          `Live OpenAlex retraction (${goldTarget.title.slice(0, 60)})`,
          goldTarget.id,
          JSON.stringify(["status_retracted"]),
        ],
      );
      goldCaseId = GOLD_OA_RETRACTION;
    }

    return {
      ok: true,
      papers: papers.length,
      authors: authors.size,
      edges: seenEdges.size,
      goldCaseId,
    };
  } catch (err) {
    return {
      ...emptyLiveResult(),
      error: `ingest failed: ${String(err)}`,
    };
  }
}
