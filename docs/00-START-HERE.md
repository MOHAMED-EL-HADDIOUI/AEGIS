# AEGIS Build Bible — Start here

**AEGIS** = **A**utonomous **E**vidence **G**raph for **I**ntegrity & **S**ynthesis.

This folder is the complete specification to build the project from zero. It is not a slide deck. It is the engineering contract: problem, concepts, architecture, data model, agents, pipelines, APIs, UI, eval, open-source launch, and how every piece connects.

Read this file first. Then follow the order below. Do not skip **Concepts** or **Connections** — they are the difference between a chatbot with extra steps and a real forensic system.

---

## What you are building

An open-source **investigation system** that answers:

> Should I trust this claim, paper, author, dataset, or model — and why, with evidence I can audit?

A user (or an API client) submits a **target**. A swarm of specialized agents opens a case. They extract claims, walk citation and data lineage, hunt retractions and contradictions, run statistical and image forensics, score contamination, debate adversarially, and emit an **Integrity Dossier** plus an **evidence graph**.

It is **not**:

- a paper search engine
- a literature-review chatbot
- a generic multi-agent demo
- an “AI scientist” that writes more papers

It **is** the immune layer for the knowledge supply chain.

---

## How to use this bible

| If you want… | Open |
|---|---|
| Why this project exists and how to pitch it | `01-VISION.md`, `02-PROBLEM.md`, `21-CV.md` |
| Vocabulary and mental models | `03-CONCEPTS.md` |
| How the system is shaped | `04-ARCHITECTURE.md`, `18-CONNECTIONS.md` |
| What to store and how it links | `05-DATA-MODEL.md`, `06-KNOWLEDGE-GRAPH.md` |
| How data arrives at scale | `07-BIG-DATA.md` |
| What each agent does | `08-AGENTS.md`, `09-ORCHESTRATION.md` |
| Search, forensics, eval | `10-RETRIEVAL.md`, `11-FORENSICS.md`, `12-EVALUATION.md` |
| Interfaces | `13-API.md`, `14-COCKPIT.md` |
| Concrete build | `15-TECH-STACK.md`, `16-REPO.md`, `17-IMPLEMENTATION.md` |
| Launch, law, ethics | `19-OPEN-SOURCE.md`, `20-ETHICS.md` |
| Copy-paste schemas and prompts | `22-EXAMPLES.md` |
| Definition of done | `23-CHECKLIST.md` |

**Suggested reading order for an engineer starting this week:**

1. This file
2. Vision → Problem → Concepts
3. Architecture → Connections
4. Data model → Knowledge graph → Big data
5. Agents → Orchestration → Retrieval → Forensics
6. Evaluation → API → Cockpit
7. Stack → Repo → Implementation plan
8. Open source → Ethics → CV → Examples → Checklist

---

## Non-negotiable product rules

1. **Every score is explainable.** No opaque “trust: 87%” without a path of evidence.
2. **Claims are first-class objects**, not blobs of paper text.
3. **Time is a dimension.** A claim can be live, corrected, disputed, or retracted.
4. **Agents are specialists with tools**, not one LLM wearing hats.
5. **The graph is the memory.** Chat logs are traces, not the source of truth.
6. **Eval before demo theatre.** Golden cases ship with v0.1.
7. **Open data in, open method out.** Methods, prompts, and scores are inspectable.
8. **Do not ingest the whole of science in v0.** One domain, 2k–10k papers, known fraud seeds.
9. **Human override always wins.** Analysts can lock, dispute, or reverse a dossier.
10. **Never present generated prose as evidence.** Evidence is retrieved or computed; prose is commentary.

---

## v0.1 scope (the demo that gets you hired)

**In**

- One scientific domain (recommended: *medical imaging* or *LLM evaluation* or *climate attribution*)
- 2,000–10,000 papers + metadata
- Seeded retractions and 5–10 planted fraud/contamination cases
- Six agents: Extractor, Provenance, Contradiction, Forensics, Debate, Judge
- Hybrid retrieval + knowledge graph
- Investigation cockpit (search → live agent timeline → graph → dossier)
- `aegis-bench` with ≥10 gold investigations
- Apache-2.0 repo, architecture RFC, contributing guide

**Out (v0.1)**

- Full Common Crawl
- Training every foundation model from scratch
- Real-time global news firehose
- Legal discovery / classified OSINT
- Auto-retraction of papers (AEGIS advises; it does not police journals)

---

## Success criteria for the portfolio

A stranger can:

1. Open the cockpit
2. Paste a paper DOI or a one-sentence claim
3. Watch agents work for 30–90 seconds
4. Read a dossier that cites **graph nodes**, not “the model thinks”
5. Click into a retraction, a contradicting paper, and a lineage path
6. See a failing gold case in the eval report (honesty is the flex)

If those six things work, the project is real. Everything else is scale.

---

## Document map

| # | File | Contents |
|---|---|---|
| 00 | `00-START-HERE.md` | How to use the bible |
| 01 | `01-VISION.md` | Mission, users, north star, non-goals |
| 02 | `02-PROBLEM.md` | Epistemic crisis, data, why now |
| 03 | `03-CONCEPTS.md` | Glossary and core ideas |
| 04 | `04-ARCHITECTURE.md` | Layers, runtimes, C4 |
| 05 | `05-DATA-MODEL.md` | Entities, events, schemas |
| 06 | `06-KNOWLEDGE-GRAPH.md` | Graph, Cypher, GraphRAG |
| 07 | `07-BIG-DATA.md` | Lakehouse, streaming, sources |
| 08 | `08-AGENTS.md` | All agents, tools, I/O |
| 09 | `09-ORCHESTRATION.md` | Graphs, memory, MCP, debate |
| 10 | `10-RETRIEVAL.md` | Hybrid search, embeddings |
| 11 | `11-FORENSICS.md` | Stats, vision, GNN, contamination |
| 12 | `12-EVALUATION.md` | Bench, metrics, traces |
| 13 | `13-API.md` | HTTP, events, webhooks |
| 14 | `14-COCKPIT.md` | Investigation UI spec |
| 15 | `15-TECH-STACK.md` | Choices, versions, alternatives |
| 16 | `16-REPO.md` | Monorepo layout |
| 17 | `17-IMPLEMENTATION.md` | 12-week plan |
| 18 | `18-CONNECTIONS.md` | How every subsystem connects |
| 19 | `19-OPEN-SOURCE.md` | License, community, launch |
| 20 | `20-ETHICS.md` | Dual-use, law, safety |
| 21 | `21-CV.md` | Resume, interviews, README |
| 22 | `22-EXAMPLES.md` | JSON, prompts, sample dossier |
| 23 | `23-CHECKLIST.md` | Build and launch checklist |

---

## One-line thesis

**Search finds documents. AEGIS investigates whether those documents should still be allowed to create beliefs.**
