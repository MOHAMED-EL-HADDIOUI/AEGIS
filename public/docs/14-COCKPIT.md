# 14 — Investigation cockpit (UI spec)

The cockpit is the README gif. If it looks like a chat app, you lost.

## Purpose

Run and **read** an investigation: target → live work → evidence graph → dossier.

## Layout (desktop)

```text
┌─────────────────────────────────────────────────────────────┐
│ AEGIS     search/target bar                    policy · run │
├──────────────┬──────────────────────────────┬───────────────┤
│ Timeline     │  Evidence graph              │ Dossier       │
│ agents       │  nodes + edges               │ state, score  │
│ findings     │  click → inspector           │ claims        │
│              │                              │ actions       │
└──────────────┴──────────────────────────────┴───────────────┘
```

Mobile: stacked. Target bar on top. Tabs: **Run / Graph / Dossier**.

## Visual language

- Dark briefing room (`#090A0C`)
- Paper text (`#E8E6E1`)
- One steel-teal accent (`#7A9E9F`)
- Integrity states as small badges (green/amber/red **only on badges**)
- IBM Plex Sans + Plex Mono
- No chat bubbles as the primary metaphor
- No purple, no neon glow, no emoji

## Target bar

Placeholder: `DOI, arXiv id, claim, or question`.
Submit starts a case. Policy select: demo / standard / offline.
While running: disable double-submit; show `case_id` as mono text.

## Timeline

Vertical log of agent spans:

- agent name, status (running/done/error), duration
- expand → findings (one line each)
- tool receipts as mono `grim_test ok=false`

This is driven by SSE, not a spinner.

## Evidence graph

Force-directed or dagre layout. Node types have distinct shapes:

| Type | Shape |
|---|---|
| Paper | rectangle |
| Claim | ellipse |
| Dataset | hexagon |
| Author | small circle |
| Retraction | diamond, danger badge |

Click node → inspector drawer: title, ids, flags, links to OpenAlex.

Highlight the path the Judge called material.

v0 library: `react-force-graph-2d` or `@xyflow/react`. Prefer **xyflow** for inspectability.

## Dossier panel

1. Integrity state (large) + score (tabular nums)
2. One-paragraph rationale
3. Material findings (list)
4. Dissent (red vs blue, 2 columns)
5. Actions
6. Versions: agent_bundle, index, kg_as_of
7. Download JSON / Markdown

## Empty, loading, error

- Empty: three example gold targets as buttons (not lorem)
- Loading: timeline items appearing, graph growing
- Error: `error.message` visible, retry

## Accessibility

- Keyboard: target bar, run, tab panels
- Contrast AA
- Graph is not the only way to see nodes (list alternative)

## Pages

| Route | Content |
|---|---|
| `/` | New investigation |
| `/cases/:id` | Cockpit for a case |
| `/bench` | Gold cases + last eval scores |
| `/docs` | Link to this bible |

v0 can skip `/bench` as a pretty page but must have `make eval`.

## Motion

150–250ms opacity/transform. Respect `prefers-reduced-motion`. Do not animate every node spawn with bounce.
