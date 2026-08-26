# AGENTS.md - AEGIS

AEGIS = docs site (spec in `docs/` → `/docs/$slug`) + working agentic integrity engine (`src/aegis/` → `/cockpit`, `/eval`, `/v1/*`). Stack: TanStack Start (React 19, file-based routing), Tailwind v4, Vite 8, Nitro/Vercel, PGLite (preview) / Neon (prod). See `CLAUDE.md` for deep architecture, `CONTRIBUTING.md` for contribution on-ramps, `docs/00-START-HERE.md` for spec.

## Commands

```bash
npm install
npm run dev          # 0.0.0.0:8080 strictPort — never change host/port (vite.config.ts:150)
npm run build        # vite build && db:migrate && build:assets — all three must pass
npm run preview      # 127.0.0.1:8081 strictPort — serves built output; restart if source changed after build
npm run typecheck    # tsc --noEmit
npm run lint         # eslint . (ignores dist/.output/.vercel/.nitro/src/routeTree.gen.ts)
npm run format       # prettier --write . (semi:true, singleQuote:false, printWidth:100)
npm run check:auth   # detects dev vs next-build VITE_AUTH_ENABLED divergence
npm test             # node:test over scripts/**/*.test.mjs + 4 TS files (see package.json:18)
```

Single-test / focused verification — tests are `node:test`, no vitest/jest:
```bash
node --test scripts/migration-plan.test.mjs
node --experimental-strip-types --test src/aegis/forensics/forensics.test.ts
node --test scripts/aegis-v1.test.mjs scripts/openalex.test.mjs scripts/gt-guardrail.test.mjs
node scripts/corpus-check.mjs          # generator invariants (edge dedupe, cartel out-degree, shingle overlap)
node scripts/aegis-smoke.mjs           # E2E: seed → investigate → eval must hit 100%
node scripts/page-sweep.mjs            # local render QA (desktop+mobile); use instead of browser-smoke.mjs outside sandbox
node scripts/aegis-smoke.mjs http://127.0.0.1:8081  # same E2E against preview build (CI does this)
```

CI order (`.github/workflows/ci.yml:16` with `VITE_AUTH_ENABLED=true`): `typecheck` → `corpus-check` → unit tests (6 files only, platform suites excluded) → `build` → `npx playwright install --with-deps chromium` → `preview` + `aegis-smoke` + `page-sweep`. Verification bar for every PR: `typecheck` + `npm test` pass + app actually renders via `page-sweep` (curl 200 is not verification; screenshots go to `screenshots/`).

## Architecture — where things live

- **Docs pipeline:** `src/lib/docs-catalog.ts` is the hand-maintained slug→file registry (24 chapters + bible). `src/lib/docs-content.ts` bundles `docs/*.md` at build via `import.meta.glob(..., eager:true)` — no runtime fs, non-recursive glob on `../../docs/*.md` only; subfolders invisible. `public/docs/` is a stale mirror — edit `docs/` only. Routes: `/`, `/docs`, `/docs/$slug`; `src/routeTree.gen.ts` is generated.
- **DB facade (`src/lib/db.ts`):** server-only; `DATABASE_URL` set → Neon (`pg` pool), otherwise embedded PGLite WASM. `getSql()` throws in browser — call only inside `createServerFn`. Schema lives exclusively in `migrations/*.sql` (non-recursive glob; `migrations/auth/` stays out until copied up). Auto-applied before first query on both backends, tracked in `_migrations`, deduped by basename (`scripts/migration-plan.mjs:20`). Never inline DDL. Type quirks: int8→number, date→`YYYY-MM-DD` string normalized (db.ts:58).
- **Auth:** Better Auth in `src/lib/auth/`, Better Auth + JWT gate. `VITE_AUTH_ENABLED=false` is shipped default — don't import `authMiddleware`/`@/lib/db` when off. When on, every server function touching per-user data adds `.middleware([authMiddleware])` and scopes by `context.userId` (never client-sent id). Never create `src/routes/auth/popup.tsx` — `vite.config.ts:66` serves `/auth/popup` before TanStack Start.
- **Env wrapper:** Never invoke `vite` directly. Every Vite run goes through `scripts/with-app-env.mjs` (npm scripts already wrap it) which merges `.grok/app-env.json` `VITE_`-only strings under real `process.env` (real env wins). `npm run check:auth` fails if dev and build disagree.
- **Vite plugins order** (`vite.config.ts:162`): `pgliteBootstrap` (dev-only, awaits `ensureDbReady`) → `authPopup` → `aegisV1` (`/v1/*` + SSE before SPA fallback) → `appEnv` → `grokPwa` → `tailwindcss` → `tanstackStart` → `nitro({preset:"vercel", serverDir:"./server"})` build-only → `viteReact`. `serverDir:"./server"` is required — removing it silently unwires `/?install=1` deploys.
- **AEGIS engine (`src/aegis/`):**
  - `seed/corpus.ts` deterministic generator (`SEED=20260214`, `CORPUS_VERSION=3`) — ~450 papers incl. mills/cartel/retractions + gold fixtures; bump `CORPUS_VERSION` when shape changes or cockpit gates on reseed. `seed/corpus-db.ts` ingests to `aeg_*` tables; `aeg_meta.corpus_version` controls staleness.
  - `forensics/` pure functions (grim, p-curve, cartel closedness, shingle/duplication, contamination) — no DB, callers pass rows; fixtures in `forensics/forensics.test.ts`.
  - `agents/` one module per investigator + `orchestrator.ts` (writes `aeg_findings`/`aeg_events`, detached from HTTP — cockpit polls). `retrieval/hybrid.ts` BM25-ish in-memory blend (cached per `corpus_version`). `eval/runner.ts` replays gold cases → precision/recall/F1 (gold expectations in `gt_kinds` + `aeg_gold_cases`).
  - Server surface `src/lib/aegis-server.ts`: `searchCorpus`, `launchInvestigation` (detached), `getInvestigation`/`listInvestigations`, `getEvidenceGraph` (1-hop, caps: 26 nodes/40 links), `corpusStats`/`seedDatabase`, `runEvalNow`/`getLatestEval`. Optional LLM judge fires only with `XAI_API_KEY`, bounded ±15 from heuristic, failure falls back to deterministic.
  - QA: `scripts/aegis-smoke.mjs` (seed→investigate→eval), `scripts/corpus-check.mjs`, `scripts/page-sweep.mjs`.

## Conventions & Gotchas

- **Paths:** `@/*` → `./src/*` (`tsconfig.json:25`). `src/styles.css` must keep `@import "tailwindcss"` + `cursor:pointer` for buttons.
- **Platform chrome — do not delete:** `public/__grok/`, `server/middleware/grok-pwa.ts`, `scripts/grok-pwa-*`, `src/lib/app-data|multiplayer|og`. `grokPwaPlugin()` overwrites `og:*`/`twitter:card` — never put them in `__root.tsx`. Keep `<PreviewHostBridge />` near top of `<body>`. Deploys target Vercel: no runtime fs writes, no server-only Node APIs at import time, no `.env` file (platform injects `DATABASE_URL`; only `VITE_` reaches browser).
- **Content:** adding a chapter = drop `docs/##-NAME.md` + catalog entry; routes/nav/search derive the rest. `docs/AEGIS-COMPLETE-BUILD-BIBLE.md` is the stitched single-file bible.
- **DB/migrations:** file name = `_migrations` key; non-`.sql` (like `migrations/auth/` dir listing) is filtered. Pending sorted by `localeCompare`. Both `scripts/migrate.mjs` (deploy, `readdir`) and `src/lib/db.ts` (preview, `import.meta.glob` + `_migrations`) share `pendingMigrations` — keep them in sync.
- **Startup:** `startup.sh` probes `127.0.0.1:8080` then `npm run dev` (sandbox contract; update if start command/port changes). Local dev just runs `npm run dev` directly.
- **Gold/forensics contributions:** seed fixtures → `src/aegis/seed/corpus.ts` + `goldCases` array; forensic vectors → `forensics.test.ts` (grim vectors must be hand-verifiable). `fraud_accusation` finding kind is forbidden (findings describe patterns, never accuse living people). RFC required for new `integrity_state` values, scoring-rule changes, graph write access, high-severity kinds. Determinism: seeded `Rng` only, no wall-clock fixtures; no paywalled PDFs or scraped emails in repo.
- **Eval circularity:** gold cases were authored alongside detectors, so ~100% F1 is expected, not independent validation — breaking that circle needs third-party gold.
- **Node:** CI uses `node 24` + `npm ci`; local needs Node 22+ (`--experimental-strip-types`). `package-lock.json` is source of truth; `vite` `strictPort` — port collisions fail fast, don't change.
