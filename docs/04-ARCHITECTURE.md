# 04 — System architecture

AEGIS is four planes sharing one graph.

```text
┌─────────────────────────────────────────────────────────────┐
│  EXPERIENCE PLANE                                           │
│  Cockpit UI  ·  Public API  ·  CLI  ·  Webhooks             │
└───────────────────────────┬─────────────────────────────────┘
                            │ case_id, target, policy
┌───────────────────────────▼─────────────────────────────────┐
│  INVESTIGATION PLANE                                        │
│  Orchestrator (state machine)                               │
│  Agents + MCP tools + Debate + Judge                        │
│  Trace / cost / budget                                      │
└─────────────┬───────────────────────────────┬───────────────┘
              │ reads                         │ writes cases
┌─────────────▼─────────────┐   ┌─────────────▼───────────────┐
│  MEMORY PLANE             │   │  INTELLIGENCE PLANE         │
│  Lakehouse (Iceberg)      │   │  Forensics workers          │
│  Knowledge graph          │   │  GNN / vision / stats       │
│  Vector + BM25 indexes    │   │  Eval harness               │
│  Object store (PDFs, figs)│   │                             │
└─────────────┬─────────────┘   └─────────────────────────────┘
              │
┌─────────────▼───────────────────────────────────────────────┐
│  INGEST PLANE                                               │
│  Connectors → Kafka → Flink/Spark jobs → quality contracts  │
└─────────────────────────────────────────────────────────────┘
```

---

## Design constraints

1. **Write-once facts, append-only events.** Corrections are new events, not silent UPDATEs of history.
2. **Investigations are ephemeral compute over durable memory.** Killing a case does not delete the KG.
3. **Tools are the only way agents touch the world.** No naked HTTP inside prompts.
4. **Every plane is independently deployable.** v0 can run all-in-one. v1 splits workers.
5. **Offline-first for the demo.** A laptop + local corpus must produce a dossier.

---

## C4 — container view (v0.1 laptop / single VM)

| Container | Role | v0 tech |
|---|---|---|
| `cockpit` | React investigation UI | Vite / Next / this stack |
| `api` | Cases, search, dossiers | FastAPI or Node Hono |
| `orchestrator` | Agent graph runtime | Python, LangGraph |
| `mcp-gateway` | Tool facade | MCP servers |
| `kg` | Graph store | Neo4j community / Memgraph / Kuzu |
| `search` | Hybrid index | OpenSearch or Qdrant + BM25 |
| `lake` | Tables | Local Parquet + DuckDB (v0) → Iceberg (v1) |
| `objects` | PDFs, figures, traces | MinIO or filesystem |
| `workers` | Ingest + forensics | Python processes / RQ / Celery |
| `otel` | Traces | Langfuse or Phoenix + OTEL |

v0 may fuse `api` + `orchestrator` + `workers` into one Python process. Keep **module** boundaries even if processes are merged.

---

## Runtime view of a case

```text
POST /v1/cases
   → validate target, policy, budget
   → persist Case(queued)
   → enqueue run

Worker:
   1. Normalize target
   2. Retrieve seed context (hybrid + graph)
   3. Claim extraction
   4. Fan-out specialists (provenance, contradiction, forensics, contamination)
   5. Merge findings (typed objects, not prose)
   6. Debate (red / blue)
   7. Judge → Integrity state + score + actions
   8. Snapshot evidence graph
   9. Persist Dossier + traces
   10. Index dossier for search
```

Failure policy: a specialist timeout becomes a `Finding(kind=error, recoverable=true)`. Judge may still complete with `insufficient_evidence`. The case does not crash because vision timed out.

---

## Control vs data plane

**Control:** case state machine, budgets, auth (later), policy profiles.

**Data:** lakehouse tables, KG, vectors, objects.

Agents never write raw SQL against the lake. They call tools that hit **serving** indexes (KG + search). Ingest jobs are the only heavy writers to the lake.

---

## Synchronous vs asynchronous

| Path | Mode | SLA (v0) |
|---|---|---|
| Search papers / claims | Sync | < 400 ms p95 |
| Start case | Sync accept, async run | 201 + `case_id` |
| Stream agent events | SSE / websocket | first event < 2 s |
| Dossier fetch | Sync | < 200 ms |
| Ingest connector | Async batch | hours |
| Invalidation walk | Async | minutes after retraction ingest |

---

## Multi-tenancy (later)

v0 is single-tenant / local. Design the schema with `workspace_id` nullable so you do not paint yourself into a corner. Do **not** build auth until you have a second user.

---

## Security architecture (minimum)

- Tool sandbox: code exec is subprocess with timeout, no network, resource limits
- SSRF: connectors allowlist hosts
- Prompt injection: retrieved text is **data**, never instructions; delimit + tool-only side effects
- Secrets: env, never in traces (redact)
- PDF/image parsers: treat files as hostile

See `20-ETHICS.md` for dual-use.

---

## Scaling story (do not build yet, design for it)

| Load | Move |
|---|---|
| 10k papers | DuckDB + Kuzu + Qdrant on one box |
| 1M papers | Iceberg on S3, Spark jobs, Neo4j cluster or Memgraph, Kafka |
| 10M+ | Partition KG by domain, shard vectors, dedicated forensics GPUs |

The **contracts** (events, node types, tool schemas) stay stable. Engines change.

---

## What must be versioned together

A dossier stores:

- `agent_bundle_version` (git sha of prompts + graphs)
- `index_version`
- `kg_snapshot_id`
- `policy_profile`

Reproducing a case requires those four. Put them in the dossier header.

---

## Anti-architecture (do not do this)

- One mega-prompt “you are 12 agents”
- Storing the KG only as embeddings
- Letting the Judge call web search after seeing the red team (contamination of the bench)
- Microservices on day one
- Fine-tuning a 70B model before the loop works with a frontier API + small local models for extractors
