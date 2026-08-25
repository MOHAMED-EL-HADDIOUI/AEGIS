# 01 — Vision and mission

## Mission

Build an open, auditable, agentic system that **traces the provenance of claims** across scientific literature, datasets, and AI models — and **surfaces integrity failures** before they harden into “common knowledge.”

## North-star question

> Given a claim *C* at time *t*, what is the best-supported integrity state of *C*, according to evidence we can show, and what would change that state?

Integrity state is not a vibe. It is a structured enum (see Concepts): `supported`, `disputed`, `weak`, `retracted_basis`, `contaminated`, `insufficient_evidence`, `contradicted`.

## Product promise

AEGIS will never say “trust me.” It will say:

- here is the claim, atomically
- here is the lineage
- here is the conflicting record
- here is the forensic residue
- here is the residual uncertainty
- here is what an analyst should do next

## Who it is for

| Persona | Job to be done | What “good” looks like |
|---|---|---|
| Research scientist | Decide whether to cite or replicate | Dossier in < 2 min, claim-level, not paper-level only |
| Journal editor / reviewer | Catch mills, image reuse, citation rings | Ranked risk + evidence pack |
| AI data engineer | Keep training / RAG corpora clean | Contamination and retraction flags on documents and datasets |
| Investigative journalist | Follow a scientific or corporate claim | Exportable evidence graph |
| Policy / medical analyst | Avoid acting on dead evidence | Temporal validity: “true in 2019, retracted 2024” |
| Open-source contributor | Extend agents, benches, connectors | Clear contracts, gold cases, RFC process |

Primary v0 user: **you, demoing to a hiring manager**, then **researchers in one domain**. Do not boil the ocean.

## Positioning

| Crowded category | AEGIS |
|---|---|
| Semantic Scholar / OpenAlex | Catalog and search |
| Elicit / Undermind / Paper Circle | Research *assistance* |
| Data Provenance Initiative | Dataset *license* lineage |
| Retraction Watch | Human-curated retraction news |
| The AI Scientist | Generates more papers |
| **AEGIS** | **Forensic investigation of claims, lineage, and contamination** |

Tagline options (pick one, use everywhere):

1. *The immune system for human knowledge.*
2. *Investigate the claim, not the PDF.*
3. *Provenance as a public good.*

Recommended: **The immune system for human knowledge.**

## Design principles

1. **Claim-centric.** Papers are containers. Claims are the unit of belief.
2. **Graph-native.** If it cannot be a node or an edge, it is commentary.
3. **Adversarial by default.** Red team exists because confirmation bias is the default LLM mode.
4. **Temporal.** Knowledge decays. Scores are versioned.
5. **Tool-over-prose.** Prefer a GRIM test, a hash, a Cypher path, a vision duplicate score — then write.
6. **Uncertainty is a feature.** Calibrated “we don’t know” beats a confident hallucination.
7. **Reproducible investigations.** Same target + same corpus + same agent version ⇒ comparable dossier (not bit-identical LLM text, but same structured findings).
8. **Small domain, deep graph** beats shallow global scrape.

## Non-goals (explicit)

- Replacing peer review
- Auto-punishing authors
- A general web agent / personal assistant
- Closed “trust API” sold as a black box
- Scraping paywalled full text in violation of licenses
- Surveillance of individuals outside bibliographic / public scientific record

## 10-year bet

If AEGIS (or something like it) does not exist, two things happen in parallel:

1. The scientific record continues to fill with mills, silent retractions, and AI-written sludge.
2. Foundation models train on that record and **re-emit it as authority**.

The project is therefore both **science integrity** and **AI safety**. That dual identity is the career wedge.

## Brand

- Name: **AEGIS**
- Mark: shield built from a small evidence graph (nodes + edges), not a cartoon crest
- Voice: precise, calm, slightly severe. No hype, no sparkles, no “magic.”
- Visual: dark briefing room, paper-colored type, one steel-teal accent

## What “done” means for the vision

AEGIS is succeeding when an independent researcher can:

- reproduce a published investigation from the trace
- disagree with the Judge using the same evidence graph
- add a new forensic tool without rewriting the swarm
- trust that a retracted paper cannot silently score as `supported`
