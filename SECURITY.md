# Security Policy

AEGIS is a trust tool: it audits scientific claims and resists manipulation of its own pipeline. Reports about the second half are especially welcome — they protect the first.

## Supported versions

| Version | Supported |
| ------- | --------- |
| 0.1.x   | ✅        |

## Reporting a vulnerability

**Please do not open a public issue for a security report.**

Use GitHub's *Report a vulnerability* button (Security → Advisories) on this repository. If you cannot use it, contact a maintainer directly through their GitHub profile and mark the message "AEGIS security".

Include: affected component (`src/aegis/*`, `src/lib/*`, `/v1` API, cockpit UI), reproduction steps or a failing gold case, and impact assessment. You will get an acknowledgment within **5 business days**, and we aim to publish a fix or a mitigation plan within 30 days.

## What is in scope

- **Prompt-injection resistance**: evidence text that manipulates agents/judge into changing verdicts or scores (this includes bypassing the ±15 score clamp or the evidence-as-data fencing in `src/aegis/agents/llm.ts`).
- **Ground-truth contamination**: ways to poison `aeg_gold_cases`, `gt_*` columns, or eval scoring so eval numbers lie.
- **The `/v1` API surface**: injection into investigation targets, SSE replay/cursor abuse, dossier data leaks across investigations.
- **Invention-rate evasion**: judge citation patterns that hide hallucinated evidence references.
- SQL/path traversal through user-supplied ids; secrets exposure in client bundles (`VITE_*` leakage).

## What is out of scope

- Denial of service against the demo deployment.
- Reports about *detected* papers' content ("this paper is fraudulent") — that is a research question, not a security hole. File a regular issue with a proposed gold case instead.
- The Grok App Builder platform chrome (`public/__grok/`, `server/middleware/grok-pwa.ts`) — report those upstream.

## Disclosure policy

We coordinate disclosure: you get credit in the fix release (unless you prefer otherwise), and we publish an advisory once a patched version ships. For prompt-injection escapes specifically, please also propose a gold case capturing the attack so it becomes a permanent eval regression test — that contribution is often worth more than the patch itself.

## Data-handling commitments

The demo slice respects upstream licenses: OpenAlex metadata (CC0) plus synthetic planted papers only. No paywalled full texts, no scraped author emails. If you find either leaking anywhere in the repo or its releases, treat that as a security report.
