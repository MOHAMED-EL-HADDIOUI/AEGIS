# 23 — Build and launch checklist

Print this. Tick in git as you go (`- [x]`).

## Contract

- [ ] Schemas: Target, Claim, Finding, Verdict, Dossier
- [ ] Integrity state enum frozen for v0
- [ ] Scoring rule documented and versioned
- [ ] Event names listed in Connections
- [ ] Domain slice chosen; `v0_dois.txt` exists

## Data

- [ ] OpenAlex (or equivalent) ingest for slice
- [ ] Retraction table non-empty
- [ ] Parquet gold tables
- [ ] Quality tests (unique DOI, retracted ⇒ date)
- [ ] `make demo-data` on a clean machine
- [ ] No paywalled PDFs in the public artifact

## Memory projections

- [ ] KG loaded; retraction edge present
- [ ] BM25 index
- [ ] Dense index with `embedding_model_id`
- [ ] `hybrid_search` returns the retracted paper for its title/DOI
- [ ] Neighborhood query works

## Forensics

- [ ] GRIM unit tests (published examples)
- [ ] Table parse failure is a finding, not a skip
- [ ] Image phash cluster on planted duplicate
- [ ] Language of findings reviewed (no “fraud” verdict)

## Agents

- [ ] FakeAgent graph test (order, budget, merge)
- [ ] Real: normalizer, retriever, extractor, provenance, contradiction, forensics, red, blue, judge, reporter
- [ ] Judge has **no** tools
- [ ] Agents are KG read-only
- [ ] Prompts in git, versioned via sha
- [ ] MCP or equivalent typed tools

## Product

- [ ] `POST /v1/cases` + SSE
- [ ] Cockpit: timeline, graph, dossier
- [ ] Example gold targets on empty state
- [ ] Download dossier JSON/MD
- [ ] Health endpoint shows index version

## Eval

- [ ] ≥10 gold cases
- [ ] `make eval` writes a report
- [ ] Retraction recall = 1.0 on gold that require it
- [ ] Invention rate measured
- [ ] Prompt-injection gold case
- [ ] Honest numbers in README

## Safety

- [ ] Evidence delimiters in prompts
- [ ] Secrets redacted in traces
- [ ] Tool timeouts
- [ ] Disclaimer in UI and README
- [ ] No author “trust score” product surface

## Open source

- [ ] Apache-2.0
- [ ] CONTRIBUTING, COC, SECURITY, CITATION.cff
- [ ] Architecture diagram
- [ ] Demo gif
- [ ] Limitations section
- [ ] Tag v0.1.0

## CV

- [ ] Bullets match what the repo actually does
- [ ] Demo script rehearsed (5 min)
- [ ] One documented agent failure story

## v0.1 launch gate

You may launch only if **all of**: demo-data works offline, retraction gold passes, cockpit shows a real graph, eval numbers exist, license is present.

If not, you still have a strong WIP — say WIP, not “platform.”
