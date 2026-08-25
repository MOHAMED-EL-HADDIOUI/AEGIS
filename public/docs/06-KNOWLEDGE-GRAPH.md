# 06 — Knowledge graph

The KG is the **serving brain**. If a relation matters to an investigation, it is an edge.

## Engine choice

| Phase | Engine | Why |
|---|---|---|
| v0 | **Kuzu** or **Memgraph** or Neo4j Community | Embedded or single process; Cypher |
| v1 | Neo4j / Memgraph cluster | Concurrent investigations |
| Alternative | FalkorDB (Redis-like), TypeDB | Only if you have a reason |

Pick **Cypher** as the query lingua franca so agents can be taught one language.

---

## Node types

```cypher
(:Paper {
  paper_id, doi, title, year, is_retracted, integrity_hint
})
(:Author { author_id, orcid, name, cluster_id })
(:Institution { institution_id, ror, name, country })
(:Venue { name, issn, type })          // journal, conf, preprint
(:Funder { name, doi })
(:Claim { claim_id, text, normalized_form, hash })
(:Dataset { dataset_id, name, doi, hf_id })
(:Model { model_id, name, hf_id })
(:Figure { figure_id, phash })
(:Retraction { retraction_id, date, reason })
(:Case { case_id, status })
(:Dossier { dossier_id, integrity_state, score })
(:Concept { cui_or_label })            // optional domain ontology
```

## Edge types

```cypher
(a:Author)-[:AUTHORED {position, corresponding}]->(p:Paper)
(p:Paper)-[:CITES {intent, year}]->(q:Paper)
(p:Paper)-[:ASSERTS {span}]->(c:Claim)
(c:Claim)-[:ABOUT]->(concept)
(p:Paper)-[:USES_DATASET {role}]->(d:Dataset)
(m:Model)-[:TRAINED_ON]->(d:Dataset)
(m:Model)-[:EVALUATED_ON]->(d:Dataset)
(r:Retraction)-[:RETRACTS]->(p:Paper)
(c1:Claim)-[:CONTRADICTS {method, confidence}]->(c2:Claim)
(c1:Claim)-[:SUPPORTS {confidence}]->(c2:Claim)
(p:Paper)-[:HAS_FIGURE]->(f:Figure)
(f:Figure)-[:SIMILAR_TO {phash_dist, cosine}]->(g:Figure)
(x)-[:SAME_AS {confidence, method}]->(y)
(p:Paper)-[:AFFILIATED]->(i:Institution)
(p:Paper)-[:FUNDED_BY]->(f:Funder)
(d:Dataset)-[:DERIVED_FROM]->(d2:Dataset)
(case:Case)-[:INVESTIGATED]->(target)
(dossier:Dossier)-[:ABOUT]->(target)
(p:Paper)-[:INVALIDATED_BY]->(r:Retraction)
(q:Paper)-[:DEPENDS_ON {via:'cites'}]->(p:Paper)
```

All edges: `valid_from`, `valid_to?`, `observed_at`, `source`, `receipt_id?`.

---

## Constraints and indexes

```cypher
CREATE CONSTRAINT paper_id IF NOT EXISTS FOR (p:Paper) REQUIRE p.paper_id IS UNIQUE;
CREATE CONSTRAINT doi IF NOT EXISTS FOR (p:Paper) REQUIRE p.doi IS UNIQUE;
CREATE INDEX paper_year FOR (p:Paper) ON (p.year);
CREATE INDEX claim_hash FOR (c:Claim) ON (c.hash);
```

Vector indexes: **not** inside the KG in v0. Keep Qdrant/OpenSearch as the vector system; store `paper_id` / `claim_id` as the join key.

---

## Queries agents actually need

### Seed neighborhood

```cypher
MATCH (p:Paper {doi: $doi})
OPTIONAL MATCH (p)<-[:AUTHORED]-(a:Author)
OPTIONAL MATCH (p)-[:CITES]->(c:Paper)
OPTIONAL MATCH (p)<-[:CITES]-(inc:Paper)
OPTIONAL MATCH (p)-[:USES_DATASET]->(d:Dataset)
OPTIONAL MATCH (r:Retraction)-[:RETRACTS]->(p)
RETURN p, collect(DISTINCT a) AS authors,
       collect(DISTINCT c) AS outgoing,
       collect(DISTINCT inc) AS incoming,
       collect(DISTINCT d) AS datasets,
       collect(DISTINCT r) AS retractions
LIMIT 1
```

### Invalidation walk (1–2 hops)

```cypher
MATCH (r:Retraction)-[:RETRACTS]->(p:Paper)
MATCH (down:Paper)-[:CITES|DEPENDS_ON*1..2]->(p)
RETURN down.paper_id, down.doi, down.title
LIMIT 200
```

### Contradiction candidates

```cypher
MATCH (c:Claim {claim_id: $id})-[:ABOUT]->(k:Concept)<-[:ABOUT]-(o:Claim)
WHERE o.claim_id <> c.claim_id
MATCH (o)<-[:ASSERTS]-(p:Paper)
RETURN o, p
LIMIT 50
```

### Author mill motif (simple)

```cypher
MATCH (a:Author)-[:AUTHORED]->(p:Paper)
WITH a, count(p) AS n, min(p.year) AS y0, max(p.year) AS y1
WHERE n > 40 AND (y1 - y0) <= 2
RETURN a, n
```

Real mill detection is a GNN / feature job (`11-FORENSICS.md`); this is a cheap prefilter.

---

## GraphRAG pattern

1. Vector search → top k claim/paper ids
2. `MATCH` expand 1 hop (datasets, retractions, authors)
3. Optional 2nd hop if budget allows (papers sharing dataset)
4. Pack **node cards** (title, year, retraction flag, 1 claim) into the agent context
5. Never dump 80 full abstracts into the Judge

Node card example:

```text
[Paper paper_id=… doi=10.… year=2021 RETRACTED 2024-03]
Title: …
Why included: cites target; shares dataset D
```

---

## Materialized views

Refresh jobs:

- `paper.integrity_hint` from latest dossier (cache only)
- `author.n_retracted`
- `dataset.n_retracted_papers`

Hints are **not** verdicts. Agents must still fetch the retraction node.

---

## Snapshotting for a case

When a dossier is written, store:

- list of node ids + edge ids used
- `kg_snapshot_id` (or a time cursor `as_of`)

v0: `as_of` timestamp is enough if the KG is append-only.

---

## What does **not** belong in the KG

- Raw PDF bytes
- 1024-d embeddings (store ids only)
- Full agent traces
- Secrets

Those live in object store / trace DB / vector DB.
