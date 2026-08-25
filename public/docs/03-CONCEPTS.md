# 03 — Concepts and glossary

If you skip this file, you will accidentally build a chatbot.

AEGIS is a **claim-centric, graph-native, temporally versioned, adversarially judged** investigation system. Every term below is a design constraint, not decoration.

---

## Core objects

### Target

Anything an investigation can be about: a claim string, paper (DOI / arXiv id), author (ORCID), institution, dataset, model, figure, or another investigation. Stored as `Target`.

### Claim

An **atomic, checkable proposition** extracted from a document or uttered by a user.

Bad: “This paper shows CNNs work well for pneumonia.”
Good: “On dataset D, architecture A achieved AUROC ≥ 0.92 for label L in setting S.”

Claims have: `text`, `normalized_form`, `polarity`, `grounding_spans`, `variables` (dataset, metric, threshold), `time_scope`.

### Evidence

A **retrieved or computed artifact** that supports, weakens, or is silent on a claim. Types: `span`, `figure`, `table`, `statistic`, `code_result`, `graph_path`, `retraction_notice`, `dataset_card`, `hash_match`.

Evidence is never “the LLM said so.”

### Integrity state

The Judge’s structured verdict on a claim or document at time *t*:

| State | Meaning |
|---|---|
| `supported` | Independent, live evidence aligns; no material integrity flags |
| `weak` | Thin, single-lab, or low-powered support |
| `disputed` | Credible conflicting evidence; not resolved |
| `contradicted` | Strong opposing evidence |
| `retracted_basis` | Relies on retracted or withdrawn work |
| `contaminated` | Synthetic, mill, or poisoned-data residue |
| `insufficient_evidence` | Corpus cannot decide |
| `error` | Investigation failed; do not fake a score |

Never collapse this enum into a single 0–100 number **without** keeping the enum. A scalar `integrity_score` (0–1) is allowed as a derived display field.

### Dossier

The immutable-ish product of an investigation: target, claims, states, scores, graph snapshot ids, agent traces, dissent, recommended actions. Versioned. You can re-run and diff.

### Case / Investigation

A run of the swarm against a target. Has `case_id`, budget (tokens, tools, wall time), policy profile, and status: `queued | running | awaiting_human | completed | failed`.

---

## Graph concepts

### Knowledge graph (KG)

The long-term memory. Nodes: `Paper`, `Author`, `Institution`, `Claim`, `Dataset`, `Model`, `Figure`, `Venue`, `Funder`, `Retraction`, `Investigation`. Edges: `AUTHORED`, `CITES`, `ASSERTS`, `USES_DATASET`, `TRAINED_ON`, `RETRACTS`, `CONTRADICTS`, `SUPPORTS`, `AFFILIATED`, `FUNDED_BY`, `DERIVED_FROM`, `SAME_AS`, `INVALIDATES`.

### Evidence graph (case subgraph)

The slice of the KG plus ephemeral tool receipts used in **this** case. The cockpit draws this, not the whole lake.

### Lineage / provenance path

A directed path from a claim back to data, code, funding, and prior claims. Example:

`Claim → Paper → Dataset → Collection → Source corpus → License`

or

`Model card → Training mix → Dataset → Paper → Retracted paper`

### Invalidation walk

When a paper is retracted, AEGIS walks **outbound** edges: citing papers, derived datasets, models trained on those datasets, claims that rest on them. It does not auto-flip everything to `retracted_basis`; it **flags dependency** and lets agents / humans assess materiality.

### Temporal edge

Edges have `valid_from`, `valid_to`, `observed_at`, `source`. A citation that existed in 2020 and a retraction in 2024 are both true in their intervals.

---

## Agent concepts

### Specialist agent

An LLM (or hybrid program) with a **narrow contract**: input schema, allowed tools, output schema, stop conditions. It cannot “just write a report.”

### Tool

A typed function: retrieval, Cypher, SQL, code exec, vision, stats test, HTTP connector. Tools return **receipts** (JSON + hashes), not vibes.

### Orchestrator

The graph that decides who runs, in what order, with what budget, and when to stop. Implemented as a state machine (LangGraph or equivalent), not a for-loop of prompts.

### Debate protocol

Red team attacks the current integrity state; blue team defends with evidence. A separate Judge reads **both briefs plus receipts**, never only the last speaker.

### Memory

| Layer | What | Where |
|---|---|---|
| Working | Current case scratch | Orchestrator state |
| Episodic | Traces of past cases | Object store + trace DB |
| Semantic | Embeddings of claims/docs | Vector index |
| Graph | Facts and relations | KG |
| Procedural | Prompts, tools, policies | Git |

Chat history is **not** memory. It is a log.

### MCP (Model Context Protocol)

How tools are exposed to agents in a standard way. Each connector (OpenAlex, Cypher, forensics) can be an MCP server. Agents should not hardcode vendor SDKs in prompts.

### Policy profile

Named budget + permission set: `demo`, `standard`, `deep`, `offline`. Controls which tools, max steps, max cost, whether code exec is on.

---

## Retrieval concepts

### Hybrid search

Dense vector + sparse (BM25 / SPLADE) + metadata filters, fused (RRF or learned fusion), then reranked.

### GraphRAG

Retrieval that can expand along KG edges (1–2 hops) before or after vector search. Used for “papers that share a dataset and contradict this metric.”

### Grounding span

Character or page offsets into a source document. If you cannot point at a span or a tool receipt, you cannot cite it in a dossier.

### HyDE / claim normalization

User claims are messy. A normalizer rewrites them into canonical form **without adding facts**. Normalization is a transform, not research.

---

## Forensics concepts

### Statistical forensics

GRIM, SPRITE, p-curve hints, digit tests, impossible means/SDs given N. These are **programs**, not LLM opinions.

### Image forensics

Copy-move, cloning, duplicated panels across papers, EXIF/hash, figure-to-figure similarity. Vision model + classical CV, not vision-only.

### Stylometry / mill signals

Template phrases, shared latex skeletons, abnormal author productivity, email domain clusters.

### Graph ML anomalies

GNNs or motif counts on citation/author graphs: bidirected citation cliques, reviewer-author rings (if data exists), sudden component growth.

### Contamination

Signals that a document or dataset is synthetic, duplicated, or includes retracted/poisoned items. Includes hash overlap with known synthetic corpora, detector scores (calibrated, never trusted alone), and retraction membership.

### Calibration

A detector score of 0.73 means nothing without a reliability diagram on `aegis-bench`. All model scores must be calibratable.

---

## Evaluation concepts

### Gold investigation

A human-authored case: target, expected findings, expected integrity state, required evidence ids. The bench.

### Process vs outcome metrics

Outcome: did the Judge match gold state?
Process: did the swarm retrieve the retraction, run the GRIM test, cite the contradicting DOI?

AEGIS cares about **both**. A correct guess with wrong evidence is a fail.

### Trace

OpenTelemetry-style spans for every LLM call and tool call. Required for eval, cost, and debugging.

---

## Product concepts

### Cockpit

The investigation UI: target bar, agent timeline, evidence graph, dossier, human override.

### Receipt

`{ tool, input_hash, output_hash, ts, ok, summary }` stored with the case. Dossiers cite receipts.

### Human override

Analyst can set `integrity_state`, add notes, pin evidence, or reject a finding. Overrides are first-class edges, not deleted history.

### Connector

An ingest adapter: OpenAlex, Crossref, PubMed, Retraction Watch, arXiv, Hugging Face, GitHub, local PDF folder.

---

## Glossary (short)

| Term | Meaning |
|---|---|
| AUROC etc. | Domain metrics that appear *inside* claims, not AEGIS scores |
| Case budget | Max steps / tokens / $ / seconds |
| CDC | Change data capture from sources |
| Claim atom | Smallest checkable proposition |
| Dossier | Final packaged verdict |
| Evidence | Retrieved or computed artifact |
| GraphRAG | Retrieval + multi-hop graph expansion |
| Integrity state | Structured verdict enum |
| Invalidation walk | Downstream flagging after retraction |
| Lakehouse | Tables (Iceberg/Delta) on object storage |
| Lineage | Provenance path |
| MCP | Tool protocol for agents |
| Mill | Paper mill |
| Orchestrator | Agent state machine |
| Policy profile | Permission + budget pack |
| Receipt | Hashed tool I/O record |
| RRF | Reciprocal rank fusion |
| Target | Investigation subject |
| Trace | Execution spans |

---

## Mental model (memorize this)

```text
World  →  Lakehouse  →  KG + Vectors
                              ↓
User target  →  Orchestrator  →  Specialist agents + tools
                              ↓
                    Evidence graph + receipts
                              ↓
                    Debate  →  Judge  →  Dossier
                              ↓
                    Eval against gold  →  improve
```

If a feature does not live on this diagram, it is probably out of scope.
