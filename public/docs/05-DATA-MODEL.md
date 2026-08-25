# 05 — Data model

Two stores, one mental model:

1. **Lakehouse tables** — columnar, append-heavy, source of reconstructable truth
2. **Knowledge graph** — serving layer for relations and investigation

Vectors are a **projection** of lake + KG, not a third source of truth.

All timestamps are UTC ISO-8601. All ids are ULID (sortable) unless the object has a public identifier (DOI, ORCID, ROR, arXiv).

---

## Identity

| Object | Primary key | Alternate keys |
|---|---|---|
| Paper | `paper_id` ULID | `doi`, `openalex_id`, `pmid`, `arxiv_id`, `sha256_pdf` |
| Author | `author_id` | `orcid`, `openalex_id` |
| Institution | `institution_id` | `ror` |
| Dataset | `dataset_id` | `doi`, `hf_id`, `url` |
| Model | `model_id` | `hf_id`, `doi` |
| Claim | `claim_id` | `(paper_id, claim_hash)` |
| Case | `case_id` | — |
| Dossier | `dossier_id` | `(case_id, version)` |
| Evidence | `evidence_id` | `receipt_id` |
| Figure | `figure_id` | `(paper_id, fig_index)`, `phash` |

**Entity resolution** is a first-class job: OpenAlex IDs help, but authors still collide. Store `SAME_AS` edges with confidence; never silently merge without a provenance note.

---

## Lakehouse tables (logical)

### `raw_documents`

Raw payloads as landed.

| column | type | notes |
|---|---|---|
| `doc_uid` | string | content hash + source |
| `source` | string | `openalex`, `arxiv`, `pdf_local`, … |
| `landed_at` | ts | |
| `uri` | string | object store path |
| `content_type` | string | |
| `license` | string | as declared |
| `bytes_sha256` | string | |

### `papers`

| column | type |
|---|---|
| `paper_id` | ulid |
| `doi` | string? |
| `title` | string |
| `abstract` | string? |
| `year` | int? |
| `venue` | string? |
| `is_retracted` | bool |
| `retraction_date` | date? |
| `language` | string? |
| `fulltext_uri` | string? |
| `license` | string? |
| `source_ids` | json |

### `authors`, `authorships`, `institutions`

Standard bibliographic many-to-many with position and corresponding-author flag.

### `citations`

| column | type |
|---|---|
| `from_paper_id` | ulid |
| `to_paper_id` | ulid |
| `context_span` | string? |
| `intent` | enum? `uses, compares, disputes, background, unknown` |

Intent is filled later by an extractor; default `unknown`.

### `claims`

| column | type |
|---|---|
| `claim_id` | ulid |
| `paper_id` | ulid? |
| `text` | string |
| `normalized_form` | string |
| `claim_hash` | string |
| `variables` | json |
| `grounding_spans` | json |
| `extractor_version` | string |
| `confidence` | float |

### `datasets`, `models`, `paper_dataset_links`, `model_dataset_links`

Training and evaluation links. `role`: `trains_on | evaluates_on | derived_from`.

### `retractions`

| column | type |
|---|---|
| `retraction_id` | ulid |
| `paper_id` | ulid |
| `notice_doi` | string? |
| `date` | date |
| `reason` | string? |
| `source` | string |

### `figures`

`paper_id`, `index`, `uri`, `caption`, `phash`, `dhash`, `embedding_id`.

### `events` (append-only)

The log that makes the system reconstructable.

```json
{
  "event_id": "01J...",
  "ts": "2026-08-24T01:00:00Z",
  "type": "paper.ingested | claim.extracted | retraction.observed | case.completed | override.applied | ...",
  "actor": "connector:openalex | agent:forensics | human:analyst",
  "payload": {}
}
```

### `cases`, `dossiers`, `findings`, `receipts`, `traces`

Serving copies also live in Postgres (v0: SQLite/DuckDB). Lake is the warehouse; Postgres is the app DB.

---

## Application DB (OLTP)

Use Postgres (or SQLite in v0) for:

- `cases`, `case_events` (SSE payload history)
- `dossiers`
- `human_overrides`
- `eval_runs`, `gold_cases`
- API keys (later)

Do not put 10k paper abstracts only in Postgres. That is the lake.

---

## Typed findings (agent output)

All specialists emit `Finding` objects:

```json
{
  "finding_id": "01J...",
  "agent": "contradiction",
  "kind": "contradicts_claim",
  "about": { "type": "claim", "id": "..." },
  "severity": "low | medium | high | critical",
  "confidence": 0.0,
  "summary": "Short human sentence",
  "evidence_ids": ["..."],
  "receipt_ids": ["..."],
  "data": {}
}
```

`data` is kind-specific and schema-validated (Pydantic / Zod). Unknown kinds are rejected.

---

## Integrity score (derived)

```text
integrity_score ∈ [0, 1]
integrity_state = enum
```

Suggested v0 scoring (transparent, replaceable):

```text
start 0.70
- 0.50 if any retracted_basis material
- 0.35 if contamination high
- 0.25 if contradicted
- 0.15 if disputed
- 0.10 per critical forensic finding (cap 0.40)
+ 0.10 if ≥2 independent supporting papers
clamp [0, 1]
```

Publish the function in the dossier (`scoring_rule_id`). Never hide it.

---

## Soft delete and corrections

Papers are not deleted. `is_withdrawn`, `is_retracted`, `tombstone_reason`. Claims get a new version; old claim_id remains for lineage.

---

## PII and license fields

Store `license`, `allowed_use`, `pii_class` on documents. Full text may be **index-only** (embeddings + spans) if redistribution is forbidden. The dossier must not paste paywalled paragraphs.

---

## Schema evolution

- Lake: additive columns, Iceberg schema evolution
- Findings: versioned JSON schema in `packages/schema`
- Graph: additive node/edge types; never reuse a type name for a new meaning

See `22-EXAMPLES.md` for full JSON examples.
