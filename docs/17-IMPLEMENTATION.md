# 17 — Implementation plan (12 weeks)

Assume 10–15 focused hours/week if this is a portfolio project, or 4 full-time weeks compressed. Dates are relative.

**Rule:** each week ends with something runnable, not a slide.

---

## Week 0 — Contract freeze (2–3 days)

- Copy this bible into `aegis/docs/`
- Write `packages/schema` pydantic models: Target, Claim, Finding, Verdict, Dossier
- Choose domain slice; collect 30 DOIs by hand including 2 retractions
- Draft 10 gold cases on paper
- Empty repo, CI that runs `pytest -q` on a hello test

**Exit:** schemas import; README thesis paragraph exists.

---

## Week 1 — Lake slice

- OpenAlex connector for the 30–500 papers
- Retraction table
- Parquet gold tables
- DuckDB queries in tests
- `v0_dois.txt` committed

**Exit:** `make demo-data` equivalent works on a tiny set.

---

## Week 2 — KG + search

- Load papers/authors/cites/retractions into Kuzu
- BM25 + dense on abstracts
- `hybrid_search` + `seed_neighborhood` tools
- CLI: `aegis search "..." `

**Exit:** retraction of a known DOI is retrieved at k=5.

---

## Week 3 — Forensics library (no LLM)

- GRIM + sanity + image hash
- Unit tests with published GRIM examples
- Plant `grim-01` and `dupfig-01` in demo data

**Exit:** `pytest tests/forensics` green.

---

## Week 4 — Orchestrator skeleton

- LangGraph with FakeAgents
- Budget + merge + SSE events to API
- FastAPI `POST /cases` + in-memory run
- Cockpit: timeline of fake events

**Exit:** clicking Run shows a fake investigation end-to-end.

---

## Week 5 — Real agents I

- normalizer, retriever, extractor, reporter
- Prompts in `prompts/`
- Phoenix tracing
- Judge still rule-based: if retraction in pack → `retracted_basis`

**Exit:** real DOI in slice produces claims + retraction flag without debate.

---

## Week 6 — Real agents II

- provenance, contradiction, forensics dispatcher
- Debate + LLM Judge
- Dossier JSON + markdown
- Policy profiles

**Exit:** `retract-01` and `clean-01` pass structurally.

---

## Week 7 — Cockpit that sells

- xyflow graph from neighborhood + findings
- Dossier panel
- Example gold buttons
- README gif / take screenshots

**Exit:** a stranger understands a case without you talking.

---

## Week 8 — Bench

- All 10 gold cases encoded
- `make eval` report
- Fix retrieval until retraction recall = 1.0 on gold
- Prompt injection gold case

**Exit:** numbers on README (even if modest).

---

## Week 9 — Scale the slice

- 2k–10k papers
- Feature tables
- Optional mill motifs
- Hugging Face dataset card connector (light)

**Exit:** still offline-reproducible via download script.

---

## Week 10 — Hardening

- Redact secrets in traces
- Sandbox tool timeouts
- OpenAPI
- CONTRIBUTING, architecture diagram in README
- License headers

**Exit:** `make test` and `make eval` documented.

---

## Week 11 — Narrative

- Blog post: method + failures
- CV bullets (`21-CV.md`)
- 5-minute demo script
- Record investigation of `retract-cite-01`

**Exit:** you can demo cold.

---

## Week 12 — Open-source launch

- Public GitHub
- Discussions / issues templates
- Hugging Face dataset for demo slice if license allows
- Show HN / relevant Discord / Open Source for Science
- Tag `v0.1.0`

**Exit:** strangers can run the demo.

---

## Compression path (7 days, hackathon)

Day 1: schema + 20 papers + retractions  
Day 2: search + KG  
Day 3: forensics + fake graph UI  
Day 4: 4 real agents + rule judge  
Day 5: debate + LLM judge  
Day 6: cockpit polish + 5 gold  
Day 7: README + eval numbers  

Skip mill GNN, Kafka, Iceberg. Do not skip gold cases.

---

## Definition of done (v0.1)

See `23-CHECKLIST.md`. If the checklist is red, you are not launching, you are still building.
