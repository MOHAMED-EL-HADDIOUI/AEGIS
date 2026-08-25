# 08 — Agents

Agents are **typed workers**. If it does not have a schema, it is not an agent.

## Roster

| ID | Name | v0 | Job |
|---|---|---|---|
| `normalizer` | Target Normalizer | yes | Canonicalize user input to a Target |
| `extractor` | Claim Extractor | yes | Atomic claims + spans + variables |
| `retriever` | Context Retriever | yes | Hybrid + GraphRAG seed pack |
| `provenance` | Provenance Tracer | yes | Lineage paths, funding, datasets, models |
| `contradiction` | Contradiction Hunter | yes | Opposing claims / papers |
| `forensics` | Forensic Statistician | yes | GRIM, impossible stats, table checks |
| `vision` | Image Forensics | v0.1 if figures exist | Duplicate / cloned figures |
| `mill` | Paper-Mill Detector | v0.2 | Stylometry + author graph features |
| `contamination` | Contamination Scout | v0.2 | Synthetic / retracted-in-corpus |
| `repro` | Reproducibility Runner | later | Clone repo, run tests (sandboxed) |
| `red` | Red Team | yes | Attack the current belief |
| `blue` | Blue Team | yes | Defend with receipts |
| `judge` | Judge | yes | Integrity state + score + actions |
| `reporter` | Reporter | yes | Render dossier markdown / JSON |
| `alert` | Alert | later | Notify on invalidation |
| `memory` | Memory Curator | later | Compact traces into KG facts |

v0.1 **required six-plus**: normalizer, retriever, extractor, provenance, contradiction, forensics, red, blue, judge, reporter. Vision if you have figures.

---

## Universal agent contract

```text
input:  pydantic model
tools:  allowlist
output: Finding[] + optional artifacts
limits: max_steps, max_tool_calls, timeout_s, max_tokens
on_fail: Finding(kind="error")
```

System prompt structure (every agent):

1. Role (one paragraph)
2. What you are **not** allowed to do
3. Tool list and when to use each
4. Output schema reminder
5. “If evidence is missing, say so. Never invent a DOI.”

See `22-EXAMPLES.md` for full prompts.

---

## Agent specs

### `normalizer`

**In:** raw string or `{doi|arxiv|orcid|hf_id|claim}`.
**Out:** `Target`.
**Tools:** OpenAlex lookup, DOI resolver, local paper search.
**Rules:** Do not expand a claim into new facts. Map “the 2021 Stanford pneumonia CNN paper” → DOI if unique; else return `ambiguous_target` with candidates.

### `retriever`

**In:** Target.
**Out:** `ContextPack` (node cards, top chunks, retraction flags).
**Tools:** `hybrid_search`, `kg_query`, `get_paper`, `get_retraction`.
**Rules:** Always check retraction index. Always include 1-hop neighborhood. Cap pack tokens.

### `extractor`

**In:** paper full text or abstract + sections.
**Out:** `Claim[]` (3–15 per paper in v0).
**Tools:** `span_locator`, `section_split`.
**Rules:** Claims must be grounded. Prefer results/tables over marketing in the abstract. Dedup by `claim_hash`.

### `provenance`

**In:** Target + ContextPack.
**Out:** lineage paths, `Finding(kind=lineage|retracted_dependency|funding_note)`.
**Tools:** `kg_query`, `get_dataset`, `get_model_card`.
**Always run** the invalidation neighborhood.

### `contradiction`

**In:** claims.
**Out:** pairs `(c1, c2, relation, evidence)`.
**Tools:** `hybrid_search` with negated/metric-aware queries, `kg_query` ABOUT concept, `get_paper`.
**Method:** retrieve papers sharing dataset+task+metric; compare reported numbers; flag deltas beyond stated CI if present.

### `forensics`

**In:** paper tables / numeric claims.
**Out:** test results as receipts.
**Tools:** `grim_test`, `parse_tables`, `stat_sanity`.
**Rules:** The LLM does not “do GRIM in its head.” It calls the tool.

### `vision`

**In:** figure URIs.
**Out:** duplicate clusters, copy-move scores.
**Tools:** `phash_match`, `figure_embed_search`, `copy_move`.
**Rules:** Human-viewable side-by-side links in the finding.

### `mill`

**In:** paper + author neighborhood + stylometry features.
**Out:** risk score with features (not a moral verdict).
**Tools:** `author_features`, `lexicon_hits`, `gnn_score`.

### `contamination`

**In:** document or dataset id.
**Out:** overlap with retracted set, synthetic-detector score, n-gram overlap with known AI-text corpora if available.
**Tools:** `hash_lookup`, `retraction_membership`, `dataset_card_parse`, `ngram_overlap`.

### `red` / `blue`

**In:** merged findings + context pack (read-only).
**Out:** brief with **citations to finding_ids and evidence_ids only**.
**Tools:** limited extra `hybrid_search` (budget 3). Cannot run Judge tools.
**Red** must argue for the *worst plausible* integrity state supported by receipts.
**Blue** must argue for the *best plausible* state, also only with receipts.
Neither may ignore a retraction receipt.

### `judge`

**In:** findings + red brief + blue brief + scoring_rule_id.
**Out:** `Verdict { integrity_state, score, rationale, dissent, actions[] }`.
**Tools:** **none** in v0 (prevents shopping for evidence after seeing the debate). Optional later: `get_evidence` by id only.
**Rules:** Must list which findings were material. Must set `insufficient_evidence` rather than guess.

### `reporter`

**In:** Verdict + graph snapshot.
**Out:** dossier JSON + markdown.
**Tools:** none. Pure render.

---

## Tool catalog (MCP)

| Tool | Server | Returns |
|---|---|---|
| `hybrid_search` | search | hits with ids, scores, snippets |
| `kg_query` | graph | parameterized Cypher templates only (no raw Cypher from the LLM in v0) |
| `get_paper` | graph | paper card |
| `get_retraction` | graph | retraction or null |
| `get_dataset` | graph | dataset card |
| `span_locator` | docs | offsets |
| `parse_tables` | docs | dataframes |
| `grim_test` | forensics | pass/fail + explanation |
| `stat_sanity` | forensics | flags |
| `phash_match` | vision | neighbors |
| `figure_embed_search` | vision | neighbors |
| `author_features` | features | vector of stats |
| `hash_lookup` | contamination | matches |
| `openalex_lookup` | connectors | metadata |

**v0 safety:** `kg_query` is **named templates** (`seed_neighborhood`, `invalidation_walk`, …) with parameters. Freeform Cypher comes in v1 with a read-only user and timeout.

---

## Model routing

| Agent | Model class | Why |
|---|---|---|
| extractor, normalizer | cheap/fast | volume |
| retriever planner | cheap | mostly tools |
| provenance, contradiction | mid | reasoning + tools |
| forensics | cheap + **code** | tools do the work |
| red / blue | strong | adversarial quality |
| judge | strongest available | verdict |

Local open models are fine for extractors. Do not burn GPT-class tokens on GRIM.

---

## What agents must never do

- Invent a DOI, PMID, or statistic
- Quote paywalled text not in the context pack
- Accuse a named person of fraud as a fact (use “integrity risk signals”)
- Modify the KG except via curator tools (v0: agents are read-only on KG)
- Bypass the Judge
