# 10 — Retrieval and GraphRAG

Bad retrieval makes eloquent, wrong dossiers. Invest here before prompt poetry.

## Stack

```text
Query
  → normalize / expand (optional HyDE, careful)
  → dense search (Qdrant / pgvector / OpenSearch kNN)
  → sparse search (BM25)
  → RRF fusion
  → metadata filters (year, retracted, domain)
  → graph expand (1 hop)
  → rerank (cross-encoder or LLM rerank on top 20)
  → pack node cards + chunks
```

---

## Indexes

| Index | Key | Payload |
|---|---|---|
| `papers_dense` | paper_id | title, year, retracted, doi |
| `claims_dense` | claim_id | paper_id, variables |
| `chunks_dense` | chunk_id | paper_id, section, offsets |
| `papers_bm25` | paper_id | title, abstract |
| `chunks_bm25` | chunk_id | text |

Figures: separate `figures_dense` + `phash` LSH table.

---

## Query types

The retriever agent classifies:

1. **Lookup** — DOI / title → exact
2. **Claim check** — proposition → similar claims + opposing metrics
3. **Author** — neighborhood
4. **Dataset** — papers using D
5. **Contamination** — document → nearest neighbors + retraction set

Do not use one generic query for all.

---

## Claim-aware search

From claim variables `{task, dataset, metric, value}`:

```text
BM25:  "{dataset} {metric} {task}"
Dense: normalized_form
Filter: same dataset if identified
```

Then contradiction pass: search for the same triple with **different** values, or queries like “failed to replicate {dataset}”.

---

## Graph expansion rules (v0)

Always expand:

- retractions on hit papers
- datasets used
- top 10 incoming citations if paper target

Expand if budget:

- other papers on the same dataset
- coauthor papers retracted

Stop at 2 hops. Pack at most ~12 node cards + ~8 chunks into extractors; Judge gets **findings**, not raw chunks.

---

## Rerank

v0: a small cross-encoder (`bge-reranker`) on top 30. If no GPU, skip and use RRF only — say so in the dossier (`rerank=off`).

---

## HyDE

Generate a hypothetical abstract **only** for vague user claims. Never for DOI lookup. Mark `query_expansion=hyde` in the receipt so eval can see it.

---

## Grounding

Chunks store `start_char`, `end_char`, `page` if known. Findings that quote must include `evidence_id` pointing at a chunk. The reporter **strips** ungrounded quotes.

---

## Evaluation of retrieval (separate from Judge)

For each gold case, a list `must_retrieve_ids`. Metrics: recall@20, nDCG@10, “retraction recalled if present.”

If retraction recall < 1.0 on gold, **do not** tune the Judge. Fix search.

---

## Serving

v0: Qdrant in Docker **or** in-memory + BM25 via `rank-bm25` / OpenSearch.

For the offline demo: pickle / parquet of vectors loaded at boot is acceptable if `make demo-data` provides them.

---

## Anti-patterns

- Embedding the entire PDF as one vector
- Dumping top-50 full texts into the Judge
- Using citation count as a hard filter (hides contradictions from new papers)
- Dropping retracted papers from the index (you must **find** them to flag them)
