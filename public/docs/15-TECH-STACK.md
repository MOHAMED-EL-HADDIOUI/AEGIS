# 15 — Tech stack

Choose boring, explainable pieces. The originality is the **problem and the graph**, not a new framework.

## v0.1 recommended (one laptop)

| Layer | Choice | Alternative | Why this |
|---|---|---|---|
| Language | **Python 3.12** (engine) + **TypeScript** (cockpit) | Go engine later | Agents + data + science live in Python |
| Orchestration | **LangGraph** | custom FSM, Temporal | Standard, visible graph |
| LLM API | **xAI / OpenAI-compatible** + one local model | Anthropic, Groq | Router by agent |
| Embeddings | **bge-m3** or API embeds | E5, GTE | Multilingual, strong retrieval |
| Vectors | **Qdrant** (Docker) or numpy+faiss | pgvector, OpenSearch | Simple payload filters |
| BM25 | **OpenSearch** or `bm25s` | Elasticsearch | Hybrid |
| Graph | **Kuzu** (embedded) or Neo4j | Memgraph, FalkorDB | Cypher, low ops |
| OLTP | **Postgres** or SQLite | — | Cases, dossiers |
| Lake | **Parquet + DuckDB** | Iceberg | v0 reality |
| Jobs | **Make + Python** | Dagster in v0.2 | Less yak |
| PDF | **Docling** or GROBID | pymupdf only | Better structure |
| Image hash | **imagehash + Pillow** | — | Fast dupes |
| Tracing | **Arize Phoenix** or Langfuse | raw OTEL | Fast to value |
| API | **FastAPI** | Hono/Node | Pydantic shared with agents |
| Cockpit | **React + Vite + xyflow** | Next.js | Matches this workspace if you demo here |
| Validation | **Pydantic v2** + **Zod** on TS | — | Shared OpenAPI |
| Tests | **pytest** + **Playwright** | — | Engine + UI |
| Packaging | **uv** + **ruff** + **mypy** | poetry | Speed |

## v1 add-ons

- Kafka (Redpanda) + Spark/Flink
- Iceberg on S3
- Dagster
- GPU worker for CLIP / GNN
- Neo4j cluster
- MCP servers as separate processes

## Models (routing)

Do not fine-tune until gold metrics stall.

1. Strong API model: Judge, debate
2. Mid API or large local: provenance, contradiction
3. Small local: extractor, classifier, rerank

Fine-tune later: claim extractor on your spans (LoRA). High CV value, not week 1.

## Why not CrewAI as the core

Fine for a prototype spike. LangGraph (or a tiny custom FSM) is easier to test, budget, and trace. If you use CrewAI, still keep Pydantic I/O.

## Why not a giant auto-GPT loop

Unbounded agents wander and invent DOIs. AEGIS is a **directed acyclic (mostly) graph with a debate cycle**, not a toy.

## Hardware

v0: 16 GB RAM laptop, CPU. Optional 8 GB GPU for embeddings/rerank.

Demo data should run in 8 GB if vectors are precomputed.

## Secrets

`.env` locally: `XAI_API_KEY` or `OPENAI_API_KEY`. Never commit. Redact in traces.

## License compatibility

Prefer Apache-2.0 / MIT dependencies. GROBID is Apache-2.0. Neo4j GPL considerations: **Kuzu/Memgraph** may be simpler for Apache-2.0 shipping. Check at implementation time.
