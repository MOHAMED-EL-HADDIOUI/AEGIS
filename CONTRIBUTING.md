# Contributing to AEGIS

AEGIS is only credible if the **method is inspectable**. Contributions that make the method sharper — a better detector, a harder gold case, an honest eval number — are worth more than feature polish. Thank you for keeping it that way.

## Repository orientation

Read [`docs/00-START-HERE.md`](docs/00-START-HERE.md) first; `CLAUDE.md` has the working architecture notes (content pipeline, DB facade rules, platform chrome you must not touch).

```bash
npm install
npm run dev          # dev server on 0.0.0.0:8080 (strictPort — never change host/port)
npm run typecheck    # tsc --noEmit
npm test             # node:test over scripts/**/*.test.mjs + TS test files
node --test scripts/migration-plan.test.mjs   # single .mjs test
node --experimental-strip-types --test src/aegis/forensics/forensics.test.ts   # single TS test
```

**The verification bar for every PR:** `npm run typecheck` passes, `npm test` passes, and the app actually renders (`scripts/page-sweep.mjs` against the dev server). A curl 200 is not verification.

## Contribution on-ramps (easy → hard)

### 1. Add a gold case

Gold cases pin expected pipeline behavior so regressions surface at `/eval`.

- Add the target fixture in `src/aegis/seed/corpus.ts` (synthetic paper/model/dataset with planted patterns and `gtKinds` ground truth).
- Register a case in the `goldCases` array (`id`, `targetId`, `expectKinds`, optionally `forbidCritical`).
- Bump `CORPUS_VERSION` if the generator changed shape — reseeding is gated on it.
- Run `npm run dev`, then `node scripts/aegis-smoke.mjs`: eval must stay at 100% before and after your case is added.

### 2. Add a GRIM / forensic fixture

Pure statistics live in `src/aegis/forensics/` with no DB access — callers pass rows in.

- Add vectors to the relevant describe block in `src/aegis/forensics/forensics.test.ts`.
- GRIM vectors must be *hand-verifiable*: state n, the reported mean, and the legal nearest mean implied by the granularities.
- If you add a new detector module, export pure functions and test them the same way.

### 3. Add a connector

Real-data slices live in `src/aegis/ingest/` (see `openalex.ts`). Connectors must be **best-effort by contract**: any failure degrades to zero rows and offline seeding stays deterministic. Never republish paywalled full texts; metadata + OA subsets only.

### 4. Add a specialist agent (RFC required)

One module per investigator in `src/aegis/agents/`, registered in `roster.ts`. New high-severity finding kinds require an RFC first (see Governance below). `fraud_accusation` as a finding kind is **forbidden** — findings describe evidence patterns, never accuse named living people.

## Ground rules

- **Apache-2.0** for code (see LICENSE). Prefer Apache-2.0/MIT dependencies.
- No API keys, no scraped author emails, no paywalled PDFs in the repo — ever.
- Determinism matters: seeded generators only, no wall-clock-dependent fixtures.
- Tests are plain `node:test`; no vitest/jest.
- Never invoke `vite` directly — npm scripts wrap it (`scripts/with-app-env.mjs` injects app-env).

## Governance (lightweight)

BDFL until there are two regular contributors. RFCs (open an issue titled `RFC: …`) are required for:

- new `integrity_state` enum values
- `scoring_rule` changes
- agent write access to the knowledge graph
- new high-severity finding kinds
