<p align="center">
  <a href="https://github.com/MOHAMED-EL-HADDIOUI/AEGIS">
    <img src="public/favicon.svg" width="96" height="96" alt="AEGIS Logo" />
  </a>
</p>

<h1 align="center">AEGIS</h1>

<p align="center">
  <strong>The immune system for human knowledge.</strong><br/>
  <em>An open-source agentic integrity engine that audits scientific claims — before they become truth.</em>
</p>

<p align="center">
  <a href="https://github.com/MOHAMED-EL-HADDIOUI/AEGIS"><img src="https://img.shields.io/github/stars/MOHAMED-EL-HADDIOUI/AEGIS?style=flat-square&logo=github&label=Stars&color=7A9E9F" alt="GitHub Stars" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-Apache--2.0-090A0C?style=flat-square" alt="License" /></a>
  <a href="https://github.com/MOHAMED-EL-HADDIOUI/AEGIS/actions"><img src="https://img.shields.io/github/actions/workflow/status/MOHAMED-EL-HADDIOUI/AEGIS/CI?style=flat-square&label=CI&color=090A0C" alt="CI" /></a>
  <img src="https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=white" alt="React 19" />
  <img src="https://img.shields.io/badge/TanStack-Start-FF4154?style=flat-square" alt="TanStack Start" />
  <img src="https://img.shields.io/badge/Tailwind-v4-38BDF8?style=flat-square&logo=tailwindcss&logoColor=white" alt="Tailwind" />
  <img src="https://img.shields.io/badge/TypeScript-5.7-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
</p>

<p align="center">
  <a href="https://github.com/MOHAMED-EL-HADDIOUI/AEGIS"><img src="https://img.shields.io/badge/GitHub-MOHAMED--EL--HADDIOUI-181717?style=for-the-badge&logo=github&logoColor=white" alt="GitHub" /></a>
  <a href="https://www.linkedin.com/in/mohamed-el-haddioui-ba8ba8170/"><img src="https://img.shields.io/badge/LinkedIn-Mohamed_El_Haddioui-0A66C2?style=for-the-badge&logo=linkedin&logoColor=white" alt="LinkedIn" /></a>
  <a href="mailto:mohamedelhaddioui99@gmail.com"><img src="https://img.shields.io/badge/Email-mohamedelhaddioui99@gmail.com-EA4335?style=for-the-badge&logo=gmail&logoColor=white" alt="Email" /></a>
  <a href="https://mohamedelhaddioui.netlify.app/"><img src="https://img.shields.io/badge/Portfolio-mohamedelhaddioui.netlify.app-00C7B7?style=for-the-badge&logo=netlify&logoColor=white" alt="Portfolio" /></a>
</p>

<p align="center">
  <img src="public/og.jpg" alt="AEGIS Build Bible — The immune system for human knowledge" width="100%" style="max-width: 860px; border-radius: 12px;" />
</p>

---

> **A swarm of deterministic forensic agents investigates papers, models and datasets** — irreproducible statistics, citation cartels, duplicated figures, contaminated training data, prompt-injection — and emits an **inspectable verdict dossier** with per-agent precision / recall / F1 against gold cases.

This repo is **two products in one**: the 📖 **Build Bible** (complete spec in `docs/` → browsable at `/docs`) and the ⚙️ **working engine** (in `src/aegis/` → live at `/cockpit` & `/eval`).

---

## ✨ Why AEGIS ?

| Problem today | What AEGIS does |
|---|---|
| Paper mills & citation cartels pollute the record | `citation_cartel` / `funding_conflict` / `duplication` agents + knowledge-graph invalidation walks |
| Irreproducible p-values & means slip through peer review | Pure-stat `grim` and `p-curve` forensics (no DB, fully testable vectors) |
| Models collapse on contaminated benchmarks | `contamination` scout with shingle overlap + bad-corpus lineage |
| LLM judges hallucinate and shift scores | Bounded judge (`±15` from heuristic) + `inventionRate` hallucination metric, every failure falls back to deterministic |
| Trust scores are black boxes | Every finding is evidence + every investigation is an event stream — audit it at `/eval` |

## 🧬 Key Features

- **8 deterministic investigators** — `orchestrator.ts` runs the pipeline detached from HTTP (cockpit polls `aeg_events`/`aeg_findings`):
  `grim` → `pcurve` → `cartel` → `duplicate` → `contamination` → `retraction` → `redTeam` → `judge`

- **Forensic purity** — `src/aegis/forensics/` is pure functions (no DB). Callers pass rows; vectors live in `forensics.test.ts` and must be hand-verifiable.

- **Synthetic + real corpus** — `seed/corpus.ts` (`SEED=20260214`, `CORPUS_VERSION=3`) deterministically generates ~450 papers (mills, cartel clique, retractions, contradiction pair, injection fixture) + a best-effort live slice from **OpenAlex** (metadata-only, offline degrades to 0 rows).

- **Gold-case eval harness** — 12 pinned cases in `seed/corpus.ts:593` (`gold_01`…`gold_12`) re-played at `/eval` → per-agent **precision / recall / F1 / fpRate** + overall micro-F1. Circular by design today — third-party gold is the most valuable contribution.

- **Cockpit & evidence graph** — `/cockpit` = hybrid `BM25` search → launch → live swarm timeline (SSE at `GET /v1/cases/:id/events`) → verdict gauge + 1-hop evidence graph (SVG, 26 nodes / 40 links) + dossier export.

- **Production-grade `/v1` API** — `POST /v1/cases` → `GET /v1/cases/:id` → `GET /v1/cases/:id/events` (SSE), with rate-limit, concurrency ceiling (`429`/`503` + `Retry-After`) and optional `AEGIS_V1_TOKEN` bearer gate.

- **Serverless-ready DB** — same code runs on **Neon** (`pg`, when `DATABASE_URL` is set) or **PGLite** (WASM, preview). Schema is `migrations/*.sql` only, applied via `pendingMigrations` and tracked in `_migrations` (deduped by basename). Type parity: `int8 → number`, `date → YYYY-MM-DD`.

## 🚀 Quick Start

```bash
npm install
npm run dev                        # http://0.0.0.0:8080  (strictPort)
node scripts/aegis-smoke.mjs       # E2E: seed → investigate → 100% eval
npm test                           # unit + forensics + /v1 API
```

Then open:

- **`/cockpit`** — seed the corpus and launch an investigation
- **`/eval`** — replay every gold case and see per-agent metrics
- **`/docs`** — read the 24-chapter Build Bible (start at `docs/00-START-HERE.md`)

Optional LLM judge (server-only, no tools, evidence fenced as untrusted):

```bash
XAI_API_KEY=... npm run dev   # grok-3-mini, bounded ±15, inventionRate surfaced in /eval
```

## 🏗️ Architecture at a Glance

```
docs/ (24 chapters + bible) ──► src/lib/docs-catalog.ts ──► /docs/$slug
                                      │
src/aegis/seed/corpus.ts (deterministic) ──► PGLite / Neon (aeg_*)
        │ corpus-db.ts ──► aeg_papers / aeg_claims / aeg_edges / aeg_gold_cases
        │
src/aegis/forensics/*  ◄── pure, no DB
src/aegis/agents/*     ◄── one module / investigator + orchestrator.ts
src/aegis/retrieval/hybrid.ts  (BM25-ish, cached per corpus_version)
src/aegis/eval/runner.ts       (gold replay → P/R/F1)
        │
src/lib/aegis-server.ts  (createServerFn — search, launch, graph, seed, eval)
src/lib/aegis-v1.ts      (REST + SSE, rate-limit, auth, heartbeat)
        │
src/routes/cockpit.tsx   src/routes/eval.tsx   vite.config.ts (strictPort, plugin order matters)
```

> Deep dive: `CLAUDE.md` · Contribute: `CONTRIBUTING.md` · Spec: `docs/00-START-HERE.md`

## 🛠️ Tech Stack

<p>
  <img src="https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black" />
  <img src="https://img.shields.io/badge/TanStack_Start-1.168-FF4154?style=flat-square" />
  <img src="https://img.shields.io/badge/React_Router-1.170-CA4245?style=flat-square" />
  <img src="https://img.shields.io/badge/Vite-8-646CFF?style=flat-square&logo=vite&logoColor=white" />
  <img src="https://img.shields.io/badge/Nitro-Vercel-090A0C?style=flat-square" />
  <img src="https://img.shields.io/badge/Tailwind-4-38BDF8?style=flat-square&logo=tailwindcss&logoColor=white" />
  <img src="https://img.shields.io/badge/PGLite-WASM-4A90E2?style=flat-square" />
  <img src="https://img.shields.io/badge/Neon-Postgres-00E599?style=flat-square" />
  <img src="https://img.shields.io/badge/Better_Auth-JWT-000?style=flat-square" />
  <img src="https://img.shields.io/badge/Playwright-QA-45BA4B?style=flat-square&logo=playwright&logoColor=white" />
</p>

## 📖 Read the Specification

| Entry | Path |
|---|---|
| Browse live | `/docs` in the running app |
| Markdown source | [`docs/`](./docs/) — 24 chapters (`00`–`23`) |
| Single file | [`docs/AEGIS-COMPLETE-BUILD-BIBLE.md`](./docs/AEGIS-COMPLETE-BUILD-BIBLE.md) → start at [`00-START-HERE.md`](./docs/00-START-HERE.md) |
| Hand registry | [`src/lib/docs-catalog.ts`](./src/lib/docs-catalog.ts) (add chapter = drop `.md` + catalog entry) |

## 🔬 Verification & Commands

```bash
npm run typecheck   # tsc --noEmit
npm run lint        # eslint . (ignores dist/.output/.vercel/.nitro/src/routeTree.gen.ts)
npm run format      # prettier --write . (100 cols, semi:true)

# focused — node:test, no vitest/jest
node --test scripts/migration-plan.test.mjs
node --experimental-strip-types --test src/aegis/forensics/forensics.test.ts
node --test scripts/aegis-v1.test.mjs scripts/openalex.test.mjs scripts/gt-guardrail.test.mjs

# project QA
node scripts/corpus-check.mjs                    # invariants: edge dedupe, cartel out-degree
node scripts/aegis-smoke.mjs                     # seed → investigate → eval (must be 100%)
node scripts/page-sweep.mjs                      # every route, desktop+mobile
node scripts/aegis-smoke.mjs http://127.0.0.1:8081  # against preview build
```

CI (`.github/workflows/ci.yml`, `VITE_AUTH_ENABLED=true`): `typecheck` → `corpus-check` → unit tests (6 files) → `build` (`vite build && db:migrate && build:assets`) → `preview` on `127.0.0.1:8081` → `aegis-smoke` → `page-sweep`. Screenshots land in `screenshots/`.

## ⚠️ Honest Limitations

- **Synthetic corpus** — planted fraud is a caricature; OpenAlex slice is ~30 papers, metadata-only.
- **Narrow detectors** — GRIM = mean/n only, p-curve = threshold clustering only, duplication = dHash over descriptors, contamination = lexical overlap. Each alone proves little — strength is corroboration.
- **Heuristic score** — weighted aggregate, not a probability. A dossier is *a list to investigate*, not an accusation.
- **Eval is circular** — gold was co-authored with detectors → ~100% F1 expected. Breaking this circle (blind third-party gold) is the top contribution need.
- **No PDF ingestion yet** — GROBID/full-text is future work; today abstracts + metadata + table-text.
- **Single-process** — no queue / multi-tenant isolation. Do not expose `/v1` publicly without `AEGIS_V1_TOKEN`.

## 🛡️ Dual-Use Note

AEGIS flags **patterns worth a human look**, not people. Findings describe evidence and **never** accuse named living researchers. Using outputs to harass authors violates [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md) and [`docs/20-ETHICS.md`](docs/20-ETHICS.md). `fraud_accusation` as a finding kind is **forbidden**.

## 🤝 Contributing

See [`CONTRIBUTING.md`](CONTRIBUTING.md) — on-ramps easy → hard:

1. **Gold case** → `seed/corpus.ts` + `goldCases[]` (bump `CORPUS_VERSION` if shape changes)
2. **Forensic fixture** → `forensics/forensics.test.ts` (GRIM vectors must be hand-verifiable)
3. **Connector** → `src/aegis/ingest/` (best-effort, never republish paywalled full text)
4. **Specialist agent** → `src/aegis/agents/` + `roster.ts` (RFC required for new `integrity_state` / high-severity kinds)

No API keys, no scraped emails, no paywalled PDFs in the repo. Deterministic (`seeded Rng` only). Tests are `node:test`.

---

## 👤 Author

<p align="center">
  <strong>Mohamed El Haddioui</strong> — Builder of AEGIS · Open-source agentic integrity
</p>

<p align="center">
  <a href="https://github.com/MOHAMED-EL-HADDIOUI/AEGIS"><img src="https://img.shields.io/badge/GitHub-AEGIS-181717?style=flat-square&logo=github&logoColor=white" alt="GitHub" /></a>
  <a href="https://www.linkedin.com/in/mohamed-el-haddioui-ba8ba8170/"><img src="https://img.shields.io/badge/LinkedIn-Connect-0A66C2?style=flat-square&logo=linkedin&logoColor=white" alt="LinkedIn" /></a>
  <a href="mailto:mohamedelhaddioui99@gmail.com"><img src="https://img.shields.io/badge/Email-Contact-EA4335?style=flat-square&logo=gmail&logoColor=white" alt="Email" /></a>
  <a href="https://mohamedelhaddioui.netlify.app/"><img src="https://img.shields.io/badge/Portfolio-Visit-00C7B7?style=flat-square&logo=safari&logoColor=white" alt="Portfolio" /></a>
</p>

<p align="center">

| Channel | Link |
|---|---|
| **GitHub** | [`github.com/MOHAMED-EL-HADDIOUI/AEGIS`](https://github.com/MOHAMED-EL-HADDIOUI/AEGIS) |
| **LinkedIn** | [`linkedin.com/in/mohamed-el-haddioui-ba8ba8170`](https://www.linkedin.com/in/mohamed-el-haddioui-ba8ba8170/) |
| **Email** | [`mohamedelhaddioui99@gmail.com`](mailto:mohamedelhaddioui99@gmail.com) |
| **Portfolio** | [`mohamedelhaddioui.netlify.app`](https://mohamedelhaddioui.netlify.app/) |

</p>

<p align="center">
  <em>Found a prompt-injection escape past the judge? → <a href="SECURITY.md">SECURITY.md</a> · Want your name on the gold-case leaderboard? → <a href="CONTRIBUTING.md">CONTRIBUTING.md</a></em>
</p>

---

## 📄 License & Citation

Licensed under [Apache-2.0](LICENSE). If you use AEGIS in research, please cite via [`CITATION.cff`](CITATION.cff).

<p align="center">
  <sub>Built with ❤️ for the scientific record. If AEGIS helped you, a ⭐ on <a href="https://github.com/MOHAMED-EL-HADDIOUI/AEGIS">GitHub</a> keeps the immune system awake.</sub>
</p>
