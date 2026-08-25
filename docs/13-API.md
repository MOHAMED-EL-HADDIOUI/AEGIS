# 13 — API and events

Base URL: `/v1`. JSON in/out. Errors: `{ "error": { "code", "message", "details?" } }`.

## Resources

### `POST /v1/cases`

Start an investigation.

```json
{
  "target": { "type": "doi|claim|paper_id|author|dataset|model|free_text", "value": "..." },
  "policy": "demo",
  "metadata": { "client": "cockpit" }
}
```

**201**

```json
{ "case_id": "01J...", "status": "queued", "stream_url": "/v1/cases/01J.../events" }
```

### `GET /v1/cases/{id}`

Case header + status + budget remaining.

### `GET /v1/cases/{id}/events`

SSE stream:

```text
event: agent.started
data: {"agent":"provenance","ts":"..."}

event: finding
data: {Finding}

event: debate.brief
data: {"side":"red","summary":"..."}

event: verdict
data: {Verdict}

event: done
data: {"dossier_id":"..."}
```

### `GET /v1/dossiers/{id}`

Full dossier JSON.

### `GET /v1/dossiers/{id}.md`

Markdown rendering.

### `GET /v1/search?q=&type=paper|claim|author`

Hybrid search, not an investigation.

### `GET /v1/graph/neighborhood?paper_id=&hops=1`

Node/edge list for the cockpit canvas.

### `POST /v1/cases/{id}/override`

```json
{ "integrity_state": "disputed", "note": "Analyst disagrees with mill hint." }
```

### `GET /v1/health`

`{ "ok": true, "index_version": "...", "kg_as_of": "..." }`

---

## Error codes

`invalid_target`, `ambiguous_target`, `budget_exceeded`, `not_found`, `conflict_running`, `unsupported_policy`.

---

## Webhooks (v0.2)

`POST` user URL on `case.completed` with dossier summary. HMAC secret.

---

## CLI

```bash
aegis investigate --doi 10.1234/foo --policy demo
aegis show CASE_ID
aegis eval
aegis ingest --slice v0
```

CLI talks to the same API.

---

## Auth

v0: none, localhost bind.
v1: API keys. Do not add OAuth until there are users.

---

## Idempotency

Header `Idempotency-Key` on `POST /cases`. Same key + same body = same `case_id`.

---

## Pagination

Search: `cursor` + `limit` (max 50).

---

## OpenAPI

Generate from FastAPI. Commit `docs/openapi.yaml` in the code repo (not this bible) once the API exists.
