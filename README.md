# AEGIS

**The immune system for human knowledge.**

AEGIS is an open-source **agentic integrity system** for scientific claims: a swarm of deterministic forensic agents investigates papers, models, and datasets — statistics that can't reproduce, citation cartels, duplicated figures, contaminated evaluation data, prompt-injection attempts — and emits an inspectable verdict dossier with per-agent precision/recall/F1 against gold cases.

This repository holds both the **build bible** (the full specification, in `docs/`) and a **working implementation** of that spec (the engine in `src/aegis/`, served through the docs site's `/cockpit` and `/eval`).

## Read the specification

- Browse the chapters in the live app
- Markdown source: [`docs/`](./docs/)
- Single file: [`docs/AEGIS-COMPLETE-BUILD-BIBLE.md`](./docs/AEGIS-COMPLETE-BUILD-BIBLE.md)

Start at [`docs/00-START-HERE.md`](./docs/00-START-HERE.md).

## Quick start

```bash
npm install
npm run dev                        # http://localhost:8080
node scripts/aegis-smoke.mjs       # E2E: seed → investigate → 100% eval
npm test                           # unit tests (forensics vectors, /v1 API, …)
```

Open **`/cockpit`**, seed the corpus (~450 synthetic papers with planted fraud patterns plus a best-effort slice of real retracted papers from OpenAlex), and launch an investigation. **`/eval`** replays every gold case through the pipeline and reports per-agent precision/recall/F1. The REST surface is `POST /v1/cases` → `GET /v1/cases/:id` → `GET /v1/cases/:id/events` (SSE).

The optional LLM judge activates only when `XAI_API_KEY` is set on the server; without it the deterministic heuristic scoring runs unchanged. The judge is deliberately hobbled: no tools, evidence fenced as untrusted data, score bounded to ±15 of the heuristic, and every failure path falls back to the deterministic result. Its hallucination rate is itself a metric (`inventionRate`, surfaced in `/eval`).

## Limitations

Honest ones, per the spec's own rule that closed trust scores are the opposite of the product:

- **Synthetic corpus by default.** The seed corpus is generated (seeded) to make demos reproducible; planted fraud patterns are caricatures of real ones. The OpenAlex slice adds real retracted papers but only ~30 at a time, metadata-level.
- **Detectors are narrow and known-bypassable.** GRIM checks mean/n consistency only; p-curve detects threshold clustering only; duplication hashing uses dHash over rendered figures we don't actually render here (hashing of provided image descriptors); contamination scoring is lexical overlap, not semantic. Each detector alone proves little — findings are meant to be *corroborated* across agents.
- **Scores are heuristics, not truth.** The verdict score is an explainable weighted aggregate, not a probability. Do not treat any single dossier as an accusation; treat it as a list of things a human should look at.
- **Eval is circular today.** Gold cases were authored alongside the detectors that catch them, so near-100% F1 is expected and not independent validation. Breaking out of that circle — third-party gold cases, blind slices — is the most valuable contribution this project needs.
- **No PDF ingestion yet.** The spec's GROBID/full-text pipeline is future work; investigations run on abstracts, metadata, tables-as-text, and figure descriptors.
- **Single-process engine.** Investigations poll a shared DB; there is no queue or multi-tenant isolation. The `/v1` API is unauthenticated by design for local use — do not expose it publicly.

## Dual-use note

AEGIS flags **integrity risks in the public scientific record** — patterns worth a human's attention. It is not a weapon for harassing authors: findings describe evidence patterns and never accuse named living people, and using outputs to target researchers violates both the [Code of Conduct](CODE_OF_CONDUCT.md) and [`docs/20-ETHICS.md`](docs/20-ETHICS.md).

## Contributing & citation

See [CONTRIBUTING.md](CONTRIBUTING.md) (on-ramps: gold case → forensic fixture → connector → agent) and [CITATION.cff](CITATION.cff). Security-relevant findings — especially prompt-injection escapes past the judge — go to [SECURITY.md](SECURITY.md).

Licensed under [Apache-2.0](LICENSE).
