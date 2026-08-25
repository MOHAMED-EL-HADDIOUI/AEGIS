# 22 — Examples: schemas, prompts, dossier

Copy these into `packages/schema` and `prompts/`. They are v0 contracts.

---

## Target

```json
{
  "type": "doi",
  "value": "10.0000/demo.retract01",
  "resolved": {
    "paper_id": "01JAAA",
    "doi": "10.0000/demo.retract01",
    "title": "Deep pneumonia detection with a very large AUROC"
  }
}
```

---

## Claim

```json
{
  "claim_id": "01JCLM",
  "paper_id": "01JAAA",
  "text": "On ChestX-ray14, the model achieved AUROC 0.99 for pneumonia.",
  "normalized_form": "task=pneumonia_detection dataset=ChestX-ray14 metric=AUROC value=0.99",
  "claim_hash": "sha256:…",
  "variables": {
    "task": "pneumonia_detection",
    "dataset": "ChestX-ray14",
    "metric": "AUROC",
    "value": 0.99
  },
  "grounding_spans": [
    { "chunk_id": "ch_12", "start": 140, "end": 220, "page": 3 }
  ],
  "extractor_version": "extractor@git:abc123"
}
```

---

## Finding

```json
{
  "finding_id": "01JFIN",
  "agent": "provenance",
  "kind": "retracted_dependency",
  "about": { "type": "paper", "id": "01JBBB" },
  "severity": "critical",
  "confidence": 1.0,
  "summary": "Target paper cites DOI 10.0000/demo.retract01, retracted 2024-03-12.",
  "evidence_ids": ["ev_ret_1"],
  "receipt_ids": ["rcp_kg_inv_1"],
  "data": {
    "retracted_doi": "10.0000/demo.retract01",
    "notice_date": "2024-03-12",
    "hop": 1
  }
}
```

---

## Verdict

```json
{
  "integrity_state": "retracted_basis",
  "score": 0.18,
  "scoring_rule_id": "linear_v0",
  "rationale": "Material finding 01JFIN shows a 1-hop retracted citation used as the basis for the headline AUROC claim. No independent replication in corpus.",
  "material_finding_ids": ["01JFIN"],
  "dissent": {
    "red": "Headline metric is not trustworthy; retracted basis + no replication.",
    "blue": "Methods section may still be useful; does not salvage the claim."
  },
  "actions": [
    "do_not_cite_claim_without_caveat",
    "exclude_from_training_corpus",
    "review_incoming_citations"
  ]
}
```

---

## Dossier header

```json
{
  "dossier_id": "01JDOS",
  "case_id": "01JCAS",
  "version": 1,
  "as_of": "2026-08-24T00:00:00Z",
  "agent_bundle_version": "git:abc123",
  "index_version": "slice-v0-embed-bge-m3",
  "kg_snapshot_id": "as_of:2026-08-24T00:00:00Z",
  "policy": "demo",
  "target": {},
  "claims": [],
  "findings": [],
  "verdict": {},
  "graph": { "nodes": [], "edges": [] }
}
```

---

## Cypher template call (tool)

```json
{
  "tool": "kg_query",
  "template": "invalidation_walk",
  "params": { "doi": "10.0000/demo.retract01", "hops": 2, "limit": 200 }
}
```

---

## Judge system prompt (abridged)

```text
You are the AEGIS Judge. You receive typed findings and two briefs (red, blue).
You have NO tools. You may only use finding_ids and evidence_ids present in input.

Output a Verdict JSON matching the schema. Pick exactly one integrity_state.
If findings are missing or conflict without a retraction, prefer disputed or
insufficient_evidence over supported.

Never invent a DOI. Never accuse a person of fraud.
If a retraction finding exists and is material to the claim, you cannot choose supported.
Quote neither briefs nor evidence verbatim at length; cite ids.
```

---

## Red team system prompt (abridged)

```text
You are the AEGIS Red Team. Argue for the worst integrity_state still supported
by existing findings and at most 3 extra hybrid_search calls.
You must not ignore retraction or GRIM findings.
Cite finding_ids. If you cannot attack, say the case looks clean and why.
```

---

## GRIM tool receipt

```json
{
  "receipt_id": "rcp_grim_1",
  "tool": "grim_test",
  "ok": true,
  "input_hash": "…",
  "output": {
    "possible": false,
    "mean": 4.17,
    "n": 10,
    "decimals": 2,
    "scale": [1, 5]
  }
}
```

---

## SSE sketch

```text
event: agent.started
data: {"agent":"forensics","ts":"2026-08-24T00:00:10Z"}

event: finding
data: {"finding_id":"01JFIN2","agent":"forensics","kind":"grim_inconsistent","severity":"high"}

event: verdict
data: {"integrity_state":"weak","score":0.42}

event: done
data: {"dossier_id":"01JDOS"}
```

---

## Gold case file (`data/gold/gold_cases.json`)

```json
[
  {
    "gold_id": "retract-01",
    "target": { "type": "doi", "value": "10.0000/demo.retract01" },
    "expected_state": ["retracted_basis"],
    "must_findings": [{ "kind": "retraction_of_target" }],
    "must_retrieve": ["paper:10.0000/demo.retract01"]
  }
]
```

---

## Minimal paper parquet mental row

```text
paper_id,doi,title,year,is_retracted,retraction_date
01JAAA,10.0000/demo.retract01,Deep pneumonia…,2021,true,2024-03-12
```

---

## Makefile fragment

```make
.PHONY: test eval api
test:
	uv run pytest -q
eval:
	uv run python -m aegis.eval.run --gold data/gold/gold_cases.json --policy demo
api:
	uv run uvicorn aegis.api.main:app --reload --port 8000
```
