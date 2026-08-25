# 18 — How everything connects

This is the map of **all connections** in AEGIS: data, control, people, and product. If two boxes do not have a named interface, they are not connected — do not pretend they are.

---

## 1. End-to-end data flow

```text
[OpenAlex, Crossref, Retraction Watch, PDFs, HF Hub]
        │  connector.fetch
        ▼
[bronze raw objects] ── quality contract ──► [silver parsed]
        │                                         │
        │                                         ▼
        │                                  [gold tables: papers, cites,
        │                                   claims, features, retractions]
        │                                         │
        ├──────────── load_kg() ──────────────────► [Knowledge graph]
        ├──────────── embed() ────────────────────► [Vector index]
        └──────────── bm25_index() ───────────────► [Sparse index]
```

**Connection rule:** gold tables are the parent. KG and indexes are **projections**. If they disagree, rebuild projections from gold. Never “fix” a node by hand without an event.

---

## 2. Investigation control flow

```text
Cockpit  --POST /cases-->  API  --enqueue-->  Orchestrator
   ▲                         │                      │
   │ SSE /events             │                      │ MCP tools
   └─────────────────────────┴──────────────────────┤
                                                    ▼
                              Retriever ──► Search + KG
                              Extractor ──► Docs store (spans)
                              Provenance ─► KG templates
                              Contradiction ► Search + KG
                              Forensics ──► forensics lib
                              Vision ─────► object store figures
                              Red/Blue ───► findings only
                              Judge ──────► scoring_rule + findings
                              Reporter ───► Dossier ──► API ──► Cockpit
                                                    │
                                                    ▼
                                              Trace store (Phoenix)
                                                    │
                                              Eval harness
```

---

## 3. Interface matrix (what talks to what)

| From | To | Interface | Payload |
|---|---|---|---|
| Connector | Lake bronze | files + `events` | raw JSON/PDF |
| Ingest job | Lake gold | Parquet upsert | typed tables |
| Ingest job | KG | loader script | nodes/edges |
| Ingest job | Search | embed + index API | vectors + text |
| API | Orchestrator | in-proc or queue | `CaseState` seed |
| Orchestrator | MCP tools | MCP | JSON args |
| Tools | KG | Cypher templates | params |
| Tools | Search | hybrid API | query |
| Tools | Forensics | Python functions | numbers |
| Agents | Orchestrator | `Finding[]` | pydantic |
| Orchestrator | API | SSE events | JSON |
| API | Cockpit | HTTP + SSE | JSON |
| Judge | Dossier | render | JSON+MD |
| Dossier | Eval | gold matcher | ids + enums |
| Retraction ingest | Invalidation job | queue | paper_id |
| Invalidation job | Cases | optional reopen | case_id |
| Human | API | override | state + note |
| Override | Dossier | new version | version++ |

---

## 4. Id joins (the actual keys)

```text
doi ─────────────── paper_id ──┬── vector payload
                               ├── KG :Paper
                               ├── chunk.paper_id
                               ├── claim.paper_id
                               └── retraction.paper_id

claim_hash ── claim_id ── KG :Claim ── vector claims_dense

case_id ── traces, SSE, dossier.case_id, eval join

receipt_id ── finding.receipt_ids ── object store tool I/O

figure.phash ── cluster_id ── SIMILAR_TO edges
```

If a subsystem cannot join on these ids, it is a silo. Fix it.

---

## 5. Event bus (logical)

Even in v0 without Kafka, emit events in-process:

| Event | Consumers |
|---|---|
| `paper.ingested` | embed job, kg loader |
| `retraction.observed` | kg, invalidation, alert |
| `case.queued` | worker |
| `finding.emitted` | SSE |
| `case.completed` | eval optional, webhook |
| `override.applied` | dossier version |

v1: these names become Kafka topics. **Keep the names stable now.**

---

## 6. Agent ↔ tool ↔ store coupling

```text
Agent        Allowed stores           Forbidden
extractor    docs spans               web, KG writes
provenance   KG read, dataset cards   vision
contradiction search + KG read        judge scoring
forensics    tables + grim lib        search shopping
red/blue     findings + 3 searches    KG writes, judge
judge        findings + briefs        all tools in v0
```

This coupling is a **security and eval feature**.

---

## 7. Scoring chain

```text
Tool receipts
   → Findings (kind, severity, evidence_ids)
      → Debate briefs (cite finding_ids)
         → Judge enum + score (scoring_rule_id)
            → Dossier
               → Cockpit badge
               → Eval matcher
```

Nothing jumps arrows. The UI does not compute a second score.

---

## 8. Temporal connections

```text
t0  paper published
t1  ingested (observed_at)
t2  claims extracted (extractor_version)
t3  investigation A: state=supported
t4  retraction notice ingested
t5  invalidation walk flags dependents
t6  investigation B: state=retracted_basis
```

Dossier A remains true **as of t3**. Do not rewrite history. Show `as_of`.

---

## 9. Human connections

```text
Analyst  → cockpit → override → dossier vN
Contributor → RFC → schema change → agents + eval
Domain expert → gold cases → eval → prompt/tool patches
Maintainer → traces → cost/error dashboards
```

Gold cases are how experts program the system without writing Python.

---

## 10. Product connections (why the CV holds together)

| Skill you claim | Where it lives in the system |
|---|---|
| Agentic AI | Orchestrator + MCP + debate |
| Big data | Lakehouse + connectors + contracts |
| Knowledge graphs | Kuzu/Neo4j + GraphRAG |
| Hybrid search | dense + BM25 + rerank |
| ML | motifs / optional GNN / calibration |
| Multimodal | figure hashes + vision tools |
| LLMOps | traces, eval, routing, budgets |
| Backend | FastAPI, events, SSE |
| Frontend | cockpit graph + dossier |
| Open source | license, bench, RFCs |
| Safety | injection gold, read-only KG, language of findings |

---

## 11. Failure connections (what breaks what)

| Failure | Blast radius | Mitigation |
|---|---|---|
| OpenAlex down | ingest only | local demo slice |
| Embedding drift | retrieval | `embedding_model_id` + reindex |
| LLM outage | investigations | `offline` profile / fail case |
| GRIM lib bug | forensic findings | unit tests, not prompts |
| KG stale vs lake | wrong lineage | rebuild from gold |
| Cockpit SSE drop | UX | reconnect + GET case |
| Prompt injection | tool abuse | no write tools; judge tool-less |
| Gold edited to fit | fake metrics | RFC + diff in git |

---

## 12. The one diagram to memorize

```text
         CONNECTORS
             │
           LAKE ───────────────┐
             │                 │
        KG ◄─┴─► INDEXES       │
             │                 │
        TOOLS (MCP)            │
             │                 │
        AGENTS ◄── POLICY/BUDGET
             │
        DEBATE → JUDGE → DOSSIER → UI
             │              │
           TRACES          EVAL
             │              │
             └──────┬───────┘
                  YOU
            (improve tools, not vibes)
```

Build along the arrows. Do not add a box that has no arrow.
