# 07 — Big data pipeline

AEGIS is a **data system that happens to use agents**, not an agent that happens to read files.

## Principles

1. Land raw, then refine. Never mutate `raw_*`.
2. Every dataset has a **contract** (schema + tests).
3. Idempotent jobs. Re-running ingest does not duplicate papers (`doi` / hash upsert).
4. License and robots are metadata, not afterthoughts.
5. v0 is a **batch slice**. Streaming is the same schema with a Kafka topic in front.

---

## Medallion layout

```text
s3://aegis-lake/  (or ./data/lake in v0)
  bronze/   raw payloads, JSONL, PDFs
  silver/   parsed, normalized tables (Parquet)
  gold/     serving tables: papers, claims, citations, features
```

v0: `data/lake/{bronze,silver,gold}` on disk, queried with DuckDB.

v1: Iceberg tables, Spark or Polars + `pyiceberg`, object storage.

---

## Sources (connectors)

| Connector | What you get | v0? | Notes |
|---|---|---|---|
| **OpenAlex** | Papers, authors, cites, concepts | Yes | Best open bibliographic graph |
| **Crossref** | DOI metadata, updates | Yes | Retraction-ish updates |
| **PubMed / NCBI** | Biomedical metadata | If domain = biomed | Respect NCBI rate limits |
| **arXiv** | Preprints, categories, TeX | Optional | Good for LLM/CS domain |
| **Retraction Watch / Crossref assertion** | Retractions | **Yes, required** | Do not ship without this |
| **Unpaywall** | OA full text links | Optional | License-aware |
| **Local PDF folder** | Demo corpus | **Yes** | Makes the demo reproducible |
| **Hugging Face Hub** | Datasets, models, cards | v0.2 | Contamination scout |
| **GitHub** | Paper code repos | Later | Reproducibility agent |
| **Common Crawl** | Web | **Not v0** | Cost and poison |

Each connector implements:

```text
discover() → fetch() → land_bronze() → parse_silver()
```

Rate limit, retry, backoff, `User-Agent: AEGIS/0.1 (project url; mailto)`.

---

## v0 domain slice (pick one)

**Option A — Medical imaging (recommended for drama + retractions)**  
Filter OpenAlex/PubMed by concepts: radiography, CT, MRI, pneumonia detection, etc. Include known retracted imaging papers as seeds.

**Option B — LLM evaluation / benchmarks**  
arXiv `cs.CL` + `cs.LG`, papers that introduce or use named datasets (MMLU, GSM8K, …). Good for contamination narrative.

**Option C — Climate attribution**  
High public stakes, heavy citation politics.

Write the filter as code in `connectors/openalex/filters.py`. Commit the **snapshot list of DOIs** (`data/slices/v0_dois.txt`) so others reproduce the lake.

Target size: **2,000–10,000 papers**, all citations among them plus 1-hop important neighbors, plus **all retractions** in the slice.

---

## Streaming (v1)

```text
Connectors  →  Kafka topics
  ingest.raw.documents
  ingest.raw.citations
  ingest.raw.retractions
             →  Flink / Spark Structured Streaming
             →  Iceberg gold
             →  CDC to KG + search
```

Topic contracts = JSON Schema in `packages/schema/events`.

When a retraction lands:

1. gold `retractions` table append
2. KG `:Retraction-[:RETRACTS]->(:Paper)`
3. enqueue `invalidation_walk` job
4. optionally re-open dossiers that depended on that paper (`policy: auto_reopen=false` in v0)

---

## Quality contracts (do this in v0)

Use dbt tests or a tiny Python suite:

- DOI unique
- year in [1800, current+1]
- retracted paper has retraction_date
- citation endpoints exist or are stubbed
- abstract length > 40 chars or flagged `missing_abstract`
- license present or `unknown`

Great Expectations / Soda is optional. **Fail the job** on contract break, do not load gold.

---

## Feature tables (gold)

`gold.paper_features`

- n_authors, n_refs, n_citations_in_slice
- abstract_perplexity (small LM)
- mill_lexicon_hits
- retracted_refs_count
- image_dup_cluster_id

`gold.author_features`

- papers_per_year
- retracted_count
- unique_coauthor_graph_clustering

These feed forensics and GNN — not the Judge directly.

---

## Full text

Pipeline:

1. If OA and license allows: fetch PDF to object store
2. `grobid` or `docling` or `pymupdf` → TEI/markdown + figures
3. Store spans so claims can ground
4. If not OA: metadata-only; agents must not invent quotes

Figure extraction is required for image forensics. Budget time for it.

---

## Embeddings job

Batch encode:

- paper: `title + abstract`
- claim: `normalized_form`
- figure caption (optional)

Model v0: a strong open embedding (e.g. `BAAI/bge-m3` or a current equivalent) **or** an API embedder. Store `embedding_model_id` with every vector. Re-embed is a job, not a surprise.

Chunking: abstracts are one chunk. Full text: 512–800 token chunks with 80-token overlap, **section-aware** if GROBID sections exist.

---

## Orchestration of jobs

v0: `make ingest` + Python scripts + a Makefile.
v0.2: Dagster or Prefect (prefer Dagster for assets: bronze/silver/gold).
Avoid Airflow until you have a team.

---

## Cost and reality

OpenAlex is free. Full-text fetch is the slow part. Embeddings are the $ part if you use an API. For the portfolio, **precompute** the slice and commit a script, not 20 GB of vectors, to git. Ship a `make demo-data` that downloads a release tarball from GitHub Releases or Hugging Face datasets.

---

## `make demo-data` contract

```text
data/demo/
  papers.parquet
  authors.parquet
  citations.parquet
  retractions.parquet
  claims.parquet          # optional pre-extracted
  gold_cases.json
```

A fresh clone + `make demo-data` + `make run` must produce a cockpit that can investigate the gold DOIs **offline**.
