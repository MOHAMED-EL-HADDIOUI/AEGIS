/**
 * Unit tests for the OpenAlex live-ingest slice, run against a stubbed fetch
 * and a stubbed SQL facade. The real call stays untested (network is
 * best-effort by contract); what we pin here is the mapping: inverted-index
 * abstract rebuild, oa_ id prefixing, DOI lowercasing, abstract clamping,
 * reference edges kept only within the ingested slice, the pinned gold case,
 * and graceful degradation when the API is unreachable.
 */
import { after, test } from "node:test";
import assert from "node:assert/strict";
import {
  GOLD_OA_RETRACTION,
  OPENALEX_SOURCE_ID,
  ingestOpenAlexSlice,
} from "../src/aegis/ingest/openalex.ts";

/** Records every query; all inserts succeed with zero rows back. */
function stubSql() {
  const calls = [];
  return {
    calls,
    async query(text, params) {
      calls.push({ text, params });
      return { rows: [], rowCount: params?.length ?? 0 };
    },
  };
}

const REAL_FETCH = globalThis.fetch;
after(() => {
  globalThis.fetch = REAL_FETCH;
});

function mockFetchWith(results) {
  globalThis.fetch = async () =>
    new Response(JSON.stringify({ results }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
}

/** Two retracted works; W111 cites W222 (in-slice) and W888 (not in slice). */
const WORKS = [
  {
    id: "https://openalex.org/W111",
    doi: "https://doi.org/10.1234/Fake.DoI",
    display_name: "A Retracted Study",
    publication_year: 2021,
    primary_location: { source: { display_name: "Journal of Tests" } },
    cited_by_count: 100,
    authorships: [
      { author: { id: "https://openalex.org/A1", display_name: "Ada Author" } },
      { author: { id: "https://openalex.org/A2", display_name: null } },
    ],
    // Positions deliberately shuffled to prove order comes from positions.
    abstract_inverted_index: { study: [1], of: [2], Abstract: [0], the: [3] },
    referenced_works: [
      "https://openalex.org/W222",
      "https://openalex.org/W888",
    ],
  },
  {
    id: "https://openalex.org/W222",
    doi: null,
    display_name: "Another Rejected Paper",
    publication_year: null,
    primary_location: null,
    cited_by_count: 5,
    authorships: [],
    abstract_inverted_index: null,
    referenced_works: [],
  },
];

function inserted(calls, table) {
  return calls.filter((c) => c.text.includes(`into ${table}`));
}

test("ingests the slice: oa_ ids, lowercase DOIs, rebuilt abstracts", async () => {
  mockFetchWith(WORKS);
  const sql = stubSql();
  const res = await ingestOpenAlexSlice(sql);

  assert.equal(res.ok, true);
  assert.equal(res.error, undefined);
  assert.equal(res.papers, 2);

  const papers = inserted(sql.calls, "aeg_papers");
  assert.equal(papers.length, 2);
  const [first] = papers[0].params;
  assert.equal(first, `oa_W111`); // id prefix stripped down and re-prefixed

  // DOI lowercased; missing DOI falls back to an openalex: urn, also lowercase.
  assert.equal(papers[0].params[5], "https://doi.org/10.1234/fake.doi");
  assert.equal(papers[1].params[5], "openalex:w222");

  // Inverted index {study:[1],of:[2],Abstract:[0],the:[3]} rebuilds by position.
  assert.equal(papers[0].params[2], "Abstract study of the");
  // Null abstract stays empty rather than "undefined".
  assert.equal(papers[1].params[2], "");
  // Missing venue falls back; null year coerces to 0.
  assert.equal(papers[1].params[3], "Unlisted venue");
  assert.equal(papers[1].params[4], 0);
});

test("authors land with name fallbacks and paper-author links carry position", async () => {
  mockFetchWith(WORKS);
  const sql = stubSql();
  await ingestOpenAlexSlice(sql);

  const authors = inserted(sql.calls, "aeg_authors").map((c) => c.params);
  assert.deepEqual(
    authors.map((p) => p[0]),
    [`oa_A1`, `oa_A2`],
  );
  assert.equal(authors[0][1], "Ada Author");
  // No display_name → falls back to the bare author id, never undefined.
  assert.equal(authors[1][1], `oa_A2`);

  const links = inserted(sql.calls, "aeg_paper_authors").map((c) => c.params);
  assert.equal(links.length, 2); // W111's two authors; W222 has none
  assert.deepEqual(links[0], [`oa_W111`, `oa_A1`, 0]);
  assert.deepEqual(links[1], [`oa_W111`, `oa_A2`, 1]);
});

test("citation edges stay inside the ingested slice; source + gold case pin", async () => {
  mockFetchWith(WORKS);
  const sql = stubSql();
  const res = await ingestOpenAlexSlice(sql);

  const edges = inserted(sql.calls, "aeg_edges").map((c) => c.params);
  // authored_by ×2 + cites W111→W222; the W888 reference is out-of-slice.
  assert.equal(edges.length, 3);
  assert.ok(
    edges.some(
      (p) =>
        p[0] === "paper" && p[1] === `oa_W111` &&
        p[2] === "cites" && p[3] === "paper" && p[4] === `oa_W222`,
    ),
  );
  assert.ok(!edges.some((p) => String(p[4]).includes("W888")));
  assert.equal(res.edges, edges.length);

  const sources = inserted(sql.calls, "aeg_sources").map((c) => c.params[0]);
  assert.deepEqual(sources, [OPENALEX_SOURCE_ID]);

  // Gold case pins the MOST-CITED work of the slice (W111 at 100 vs 5).
  const golds = inserted(sql.calls, "aeg_gold_cases");
  assert.equal(golds.length, 1);
  assert.equal(golds[0].params[0], GOLD_OA_RETRACTION);
  assert.equal(golds[0].params[2], `oa_W111`);
  assert.equal(res.goldCaseId, GOLD_OA_RETRACTION);
});

test("abstracts clamp to 4000 chars so shingle forensics stays cheap", async () => {
  const longWord = { x: Array.from({ length: 5000 }, (_, i) => i) };
  mockFetchWith([
    {
      ...WORKS[0],
      id: "https://openalex.org/WLONG",
      referenced_works: [],
      abstract_inverted_index: longWord, // 5000 words joined → ~10k chars
    },
  ]);
  const sql = stubSql();
  const res = await ingestOpenAlexSlice(sql);

  assert.equal(res.papers, 1);
  const abstract = inserted(sql.calls, "aeg_papers")[0].params[2];
  assert.equal(abstract.length, 4000);
});

test("unreachable API degrades to ok:false and touches no tables", async () => {
  globalThis.fetch = async () => {
    throw new TypeError("fetch failed: sandbox offline");
  };
  const sql = stubSql();
  const res = await ingestOpenAlexSlice(sql);

  assert.equal(res.ok, false);
  assert.equal(res.papers, 0);
  assert.match(res.error, /^fetch failed:/);
  assert.equal(sql.calls.length, 0); // seeding stays deterministic offline
});