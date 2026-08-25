# AEGIS — Complete build bible

**AEGIS** (Autonomous Evidence Graph for Integrity & Synthesis) is an open-source, agentic, big-data system that investigates whether a scientific claim, paper, dataset, or model should be trusted — with an auditable evidence graph, not a chatbot shrug.

This directory is the **full specification** to build it: vision, concepts, architecture, data, agents, pipelines, APIs, UI, eval, ethics, CV, and how every piece connects.

Start at **[00-START-HERE.md](./00-START-HERE.md)**.

## Chapters

| # | File | Topic |
|---|---|---|
| 00 | [00-START-HERE.md](./00-START-HERE.md) | How to use this bible |
| 01 | [01-VISION.md](./01-VISION.md) | Mission, users, non-goals |
| 02 | [02-PROBLEM.md](./02-PROBLEM.md) | Epistemic crisis |
| 03 | [03-CONCEPTS.md](./03-CONCEPTS.md) | Glossary and mental models |
| 04 | [04-ARCHITECTURE.md](./04-ARCHITECTURE.md) | Planes, runtimes, C4 |
| 05 | [05-DATA-MODEL.md](./05-DATA-MODEL.md) | Entities, events, scores |
| 06 | [06-KNOWLEDGE-GRAPH.md](./06-KNOWLEDGE-GRAPH.md) | Cypher, GraphRAG |
| 07 | [07-BIG-DATA.md](./07-BIG-DATA.md) | Lakehouse, connectors |
| 08 | [08-AGENTS.md](./08-AGENTS.md) | Roster, tools, contracts |
| 09 | [09-ORCHESTRATION.md](./09-ORCHESTRATION.md) | LangGraph, MCP, memory |
| 10 | [10-RETRIEVAL.md](./10-RETRIEVAL.md) | Hybrid search |
| 11 | [11-FORENSICS.md](./11-FORENSICS.md) | Stats, vision, GNN |
| 12 | [12-EVALUATION.md](./12-EVALUATION.md) | aegis-bench |
| 13 | [13-API.md](./13-API.md) | HTTP, SSE, CLI |
| 14 | [14-COCKPIT.md](./14-COCKPIT.md) | Investigation UI |
| 15 | [15-TECH-STACK.md](./15-TECH-STACK.md) | Choices and versions |
| 16 | [16-REPO.md](./16-REPO.md) | Monorepo layout |
| 17 | [17-IMPLEMENTATION.md](./17-IMPLEMENTATION.md) | 12-week plan |
| 18 | [18-CONNECTIONS.md](./18-CONNECTIONS.md) | How everything connects |
| 19 | [19-OPEN-SOURCE.md](./19-OPEN-SOURCE.md) | License and launch |
| 20 | [20-ETHICS.md](./20-ETHICS.md) | Dual-use, law, safety |
| 21 | [21-CV.md](./21-CV.md) | Resume and interviews |
| 22 | [22-EXAMPLES.md](./22-EXAMPLES.md) | JSON, prompts, receipts |
| 23 | [23-CHECKLIST.md](./23-CHECKLIST.md) | Definition of done |

## Thesis

Search finds documents. AEGIS investigates whether those documents should still be allowed to create beliefs.

Apache-2.0 when you implement the code. This bible is part of the project specification.
