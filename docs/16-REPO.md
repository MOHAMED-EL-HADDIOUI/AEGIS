# 16 — Repository structure

Monorepo. One git history. Engine is the product; cockpit is the face.

```text
aegis/
  README.md
  LICENSE                     Apache-2.0
  CODE_OF_CONDUCT.md
  CONTRIBUTING.md
  SECURITY.md
  CITATION.cff
  Makefile
  pyproject.toml
  uv.lock
  docker-compose.yml          qdrant, optional neo4j, phoenix
  .github/workflows/
    ci.yml                    ruff, mypy, pytest, fake-orchestrator
    eval.yml                  manual/nightly

  docs/                       architecture RFCs (this bible can live here)
    rfc/
    openapi.yaml

  packages/
    schema/                   JSON Schema + pydantic models shared
    forensics/                grim, image hash, motifs
    mcp_servers/

  services/
    api/                      FastAPI
    orchestrator/             LangGraph app
    ingest/                   connectors + jobs
    eval/                     aegis-bench runner

  cockpit/                    React app
    src/

  data/
    slices/v0_dois.txt
    demo/                     git-lfs or download script
    gold/gold_cases.json

  eval/
    latest.json               gitignored
    reports/

  tests/
    forensics/
    orchestrator/
    retrieval/
    api/
    gold_offline/

  prompts/
    extractor.md
    provenance.md
    contradiction.md
    forensics.md
    red.md
    blue.md
    judge.md
    normalizer.md
```

## Python package layout (engine)

```text
src/aegis/
  __init__.py
  config.py
  types.py
  graph/          cypher templates, client
  search/         hybrid
  agents/         one module per agent
  orchestrator/   graph definition
  tools/          mcp client wrappers
  ingest/
  eval/
  render/         dossier markdown
```

## Makefile targets

```text
make install
make demo-data
make index          # vectors + bm25 + kg load
make api            # uvicorn
make cockpit
make investigate DOI=...
make eval
make test
make lint
```

## docker-compose (v0)

Qdrant + Phoenix. Graph as Kuzu file. Postgres optional (SQLite default).

## Git LFS

Do not put 10k PDFs in git. `scripts/download_demo.py` pulls a release asset.

## Branching

`main` protected by CI. `feat/*`. RFCs in `docs/rfc/NNNN.md` for agent contract changes.

## Versioning

Semver. `agent_bundle_version` = git sha. Dossier records it.
