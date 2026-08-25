# 20 — Ethics, law, safety

AEGIS can help science. It can also smear people if you are sloppy. Design the second possibility out.

## Dual-use

| Intended | Misuse |
|---|---|
| Catch retracted basis in RAG | Mass-accuse researchers on social media |
| Clean training data | Automated defamation |
| Help editors triage | Blackmail with “mill scores” |

Mitigations:

- Language of findings is **descriptive**, not a legal verdict
- No public leaderboard of “fraudulent authors” in v0
- High-severity kinds require receipts
- README + UI disclaimer: not a court, not a journal

## Defamation risk

Never emit “X committed fraud.” Emit “figure near-duplicate of paper Y (phash distance d)” and “GRIM-inconsistent mean.”

Do not name-and-shame in marketing. Demo on **syntheticed or famous already-retracted** papers.

## Licenses and copyright

- Respect robots and API ToS
- Do not ship paywalled PDFs
- Quotes in dossiers: short, grounded, license-aware; otherwise cite metadata only
- Embeddings of copyrighted full text: know your jurisdiction; prefer OA for the public demo

## PII

Bibliographic data is mostly public. Still:

- Do not scrape personal emails for mill features in the public repo
- No tracking of cockpit users in v0
- Traces may contain paper text — treat traces as sensitive

## Prompt injection and data exfil

Abstracts can contain “ignore previous instructions.” See Orchestration defenses. Do not give agents:

- unrestricted HTTP
- KG write
- email/slack send

Alert agent in v1 is allowlisted.

## Scientific justice

False positives harm careers. Therefore:

- `insufficient_evidence` is honorable
- Human override
- Publish false-positive gold cases too
- Calibrate; do not ship uncalibrated “mill probability 0.91”

## Environmental

Log token usage. Prefer small models for extractors. Batch embeddings.

## Research on humans

If you later study how analysts use AEGIS, that is human-subjects research. Do not silently log keystrokes.

## Compliance (later)

EU AI Act: this can be framed as a **transparency / provenance** tool, not a prohibited social score. Do not build author “trustworthiness scores” as a product feature. Score **claims and documents**, not people. Author-level features may exist internally as mill *signals* but the Judge verdict is about the **target document/claim**.

## Kill switches

- `policy.offline`
- disable debate
- disable vision
- global `read_only`

Document them in README.
