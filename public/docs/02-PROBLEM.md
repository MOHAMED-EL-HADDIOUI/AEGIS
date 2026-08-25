# 02 — The problem

## The one-sentence problem

**The knowledge supply chain is contaminated, untraceable, and now used to train machines that speak with unearned confidence.**

## Four stacked failures

### 1. Industrial fake science

Paper mills sell authorship and template manuscripts. Peer review does not scale. Image duplication, recycled histograms, and impossible statistics pass because reviewers are unpaid and overloaded. Retraction is slow, incomplete, and poorly propagated into downstream citations.

### 2. Citation is not validation

A claim can be cited 4,000 times and still be wrong. Citation cartels, coercive citation, and “unholy” author networks inflate impact. Search engines and RAG systems treat citation count as a quality prior. It is not.

### 3. Retracted knowledge does not die

A 2025 audit showed major chatbots answering medical questions using **retracted** papers as if they were live evidence. Indexes update; model weights do not. RAG corpora lag. PDFs persist on mirrors. The half-life of a false medical claim is measured in years.

### 4. Model collapse and training-data opacity

Generative models emit text that re-enters the web and the literature. The next training run eats its own tail. Licenses are mislabeled. Dataset cards lie by omission. Nobody can answer: *was this document synthetic, retracted, or laundered through a mill before it entered the corpus?*

These four failures **compound**. Fake papers become training tokens. Training tokens become chatbot answers. Chatbot answers become new citations. The loop is closed.

## Why existing tools do not solve it

| Tool class | What it does | Gap |
|---|---|---|
| Academic search | Find papers | No integrity state |
| Research agents | Summarize / review | Summaries inherit the poison |
| Retraction databases | List known dead papers | Not claim-level; not lineage; not contamination |
| Plagiarism checkers | String overlap | Miss mills, stats fraud, image reuse, citation rings |
| Dataset license explorers | Legal provenance | Not scientific truth, not temporal validity |
| LLM-as-judge evals | Score answers | Rarely check whether the *source* should exist |

AEGIS sits **under** assistants: it is the integrity substrate they should query before they speak.

## Who is harmed

- Patients, when medical advice rests on retracted imaging or drug papers
- Scientists who waste years replicating noise
- Students who learn false consensus
- Model trainers who cannot audit corpora
- Journals and funders who cannot see rings until a scandal
- The public, when policy is built on a citation that should have died

## Why now (2026)

1. **LLM agents can finally operate tools** (code, vision, graph queries, retrieval) in a loop. Forensic work is a tool loop, not a chat.
2. **Open bibliographic graphs exist** (OpenAlex, Crossref, Semantic Scholar, Retraction Watch data, PubMed).
3. **The contamination problem is no longer theoretical.** Retracted-paper-in-chatbot studies exist. Paper-mill exposés exist. Model-collapse papers exist.
4. **Regulators** (EU AI Act, research-integrity offices) will ask for provenance. An open method will beat a vendor PDF.
5. **Portfolio timing.** Generic agents are a commodity. Epistemic infrastructure is not.

## Problem framing for interviews

Do **not** say “science is messy.” Say:

> Beliefs are produced by a supply chain: papers → citations → datasets → models → products. That supply chain has no immune system. Search is not immunity. Summarization is not immunity. AEGIS is an attempt to build one in the open.

## Quantify what you can (v0)

You will not have global stats on day one. You **will** have:

- N papers in the domain slice
- R known retractions in that slice
- K planted integrity failures in `aegis-bench`
- Precision / recall of the Judge against gold
- Time-to-dossier p50 / p95
- Cost per investigation

Those numbers belong on the README. Unsourced “billions of papers” do not.

## Problem → product mapping

| Failure | AEGIS response |
|---|---|
| Mills and template papers | Stylometry + author-graph GNN + image forensics |
| Citation ≠ truth | Claim graph + contradiction hunter + temporal edges |
| Retractions don’t propagate | Retraction Watch / Crossref ingest + invalidation walk |
| Training contamination | Contamination scout on datasets and document hashes |
| LLM sycophancy | Mandatory red/blue debate before Judge |
| Unexplainable scores | Dossier = graph paths + tool receipts |

## The job of v0 is not to save science

The job of v0 is to **prove the loop**:

ingest → graph → retrieve → investigate → dossier → eval → improve agents

If that loop is real, the rest is connectors and scale.
