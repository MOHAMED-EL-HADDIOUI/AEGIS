/**
 * Unit tests for src/lib/aegis-v1.ts (REST + SSE surface) with a stubbed SQL
 * facade and a stubbed pipeline runner — no PGLite, no network.
 */
import test from "node:test";
import assert from "node:assert/strict";

const { handleV1Request } = await import("../src/lib/aegis-v1.ts");

/** sql.query stub: first route whose `match` is a substring of the text wins. */
function stubSql(routes) {
  const calls = [];
  return {
    calls,
    async query(text, params = []) {
      calls.push({ text, params });
      for (const r of routes) {
        if (text.includes(r.match)) {
          return typeof r.rows === "function" ? r.rows(params) : structuredClone(r.rows);
        }
      }
      throw new Error(`stub: unexpected query ${text.slice(0, 80)}`);
    },
  };
}

const BASE = "http://localhost:8080";

test("non-/v1 paths fall through (undefined)", async () => {
  const res = await handleV1Request(new Request(`${BASE}/cockpit`), { sql: stubSql([]) });
  assert.equal(res, undefined);
});

test("POST /v1/cases rejects an unknown targetType", async () => {
  const res = await handleV1Request(
    new Request(`${BASE}/v1/cases`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ targetType: "journal", targetId: "x" }),
    }),
    { sql: stubSql([]) },
  );
  assert.equal(res.status, 422);
});

test("POST /v1/cases rejects malformed JSON", async () => {
  const res = await handleV1Request(
    new Request(`${BASE}/v1/cases`, { method: "POST", body: "{nope" }),
    { sql: stubSql([]) },
  );
  assert.equal(res.status, 400);
});

test("POST /v1/cases 404s an unknown target", async () => {
  const sql = stubSql([{ match: "as label", rows: [] }]);
  const res = await handleV1Request(
    new Request(`${BASE}/v1/cases`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ targetType: "paper", targetId: "pap_ghost" }),
    }),
    { sql },
  );
  assert.equal(res.status, 404);
});

test("POST /v1/cases creates a case and detaches the pipeline", async () => {
  const sql = stubSql([
    { match: "select title as label", rows: [{ label: "A Study" }] },
    { match: "corpus_version", rows: [{ value: 3 }] },
    { match: "status='running'", rows: [{ n: "0" }] },
    { match: "insert into aeg_investigations", rows: [] },
  ]);
  const runArgs = [];
  const res = await handleV1Request(
    new Request(`${BASE}/v1/cases`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ targetType: "paper", targetId: "pap_1" }),
    }),
    { sql, run: async (...a) => (runArgs.push(a), "ran") },
  );
  assert.equal(res.status, 201);
  const body = await res.json();
  assert.match(body.id, /^inv_[a-z0-9]+_[a-z0-9]+$/);
  assert.equal(body.status, "running");
  assert.equal(res.headers.get("location"), `/v1/cases/${body.id}`);
  const insert = sql.calls.find((c) => c.text.includes("insert into aeg_investigations"));
  assert.equal(insert.params[0], body.id);
  assert.deepEqual(runArgs, [["paper", "pap_1", { invId: body.id }]]);
});

test("GET /v1/cases/:id returns the dossier snapshot", async () => {
  const sql = stubSql([
    {
      match: "target_type, target_id",
      rows: [{
        id: "inv_a", target_type: "paper", target_id: "pap_1",
        target_label: "A Study", status: "complete", score: 41,
        verdict: "Compromised", summary: "s", started_ms: 1, finished_ms: 2,
      }],
    },
    { match: "agent, kind, severity", rows: [{ agent: "red-team", kind: "cartel", severity: "high", title: "t", detail: "d" }] },
  ]);
  const res = await handleV1Request(new Request(`${BASE}/v1/cases/inv_a`), { sql });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.id, "inv_a");
  assert.equal(body.score, 41);
  assert.equal(body.findings.length, 1);
});

test("GET /v1/cases/:id 404s when unknown", async () => {
  const res = await handleV1Request(new Request(`${BASE}/v1/cases/nope`), {
    sql: stubSql([{ match: "select id, target_type", rows: [] }]),
  });
  assert.equal(res.status, 404);
});

test("GET /v1/cases/:id/events streams trace frames then complete", async () => {
  const sql = stubSql([
    { match: "select id from aeg_investigations where id = $1", rows: [{ id: "inv_a" }] },
    {
      match: "order by seq limit 200",
      rows: [{ seq: 7, ms: 123, agent: "ingestor", phase: "start", level: "info", message: "loading" }],
    },
    { match: "select status from aeg_investigations", rows: [{ status: "complete" }] },
    { match: "order by seq desc limit 1", rows: [] },
  ]);
  const res = await handleV1Request(new Request(`${BASE}/v1/cases/inv_a/events`), { sql });
  assert.match(res.headers.get("content-type") ?? "", /text\/event-stream/);
  const text = await res.text(); // drains the stream
  assert.match(text, /retry: 3000/);
  assert.match(text, /event: trace\nid: 7\ndata: \{"ms":123,"agent":"ingestor"/);
  assert.match(text, /event: complete\ndata: \{"id":"inv_a"\}/);
});

test("Last-Event-ID header resumes the cursor past replayed frames", async () => {
  let seqQueryParams = null;
  const sql = stubSql([
    { match: "select id from aeg_investigations where id = $1", rows: [{ id: "inv_a" }] },
    {
      match: "order by seq limit 200",
      rows: (params) => ((seqQueryParams = params), []),
    },
    { match: "select status from aeg_investigations", rows: [{ status: "complete" }] },
    { match: "order by seq desc limit 1", rows: [] },
  ]);
  const res = await handleV1Request(
    new Request(`${BASE}/v1/cases/inv_a/events`, { headers: { "last-event-id": "42" } }),
    { sql },
  );
  await res.text();
  assert.equal(seqQueryParams[1], 42);
});

// ── abuse limits (kept last: the bearer test mutates process.env) ──────────

test("POST /v1/cases honors an optional bearer token", async () => {
  process.env.AEGIS_V1_TOKEN = "s3cret";
  try {
    const opts = { sql: stubSql([{ match: "select title as label", rows: [] }]) };
    const denied = await handleV1Request(
      new Request(`${BASE}/v1/cases`, { method: "POST", body: "{}" }),
      opts,
    );
    assert.equal(denied.status, 401);
    const wrong = await handleV1Request(
      new Request(`${BASE}/v1/cases`, {
        method: "POST",
        headers: { authorization: "Bearer nope" },
        body: "{}",
      }),
      opts,
    );
    assert.equal(wrong.status, 401);
    // Correct token passes the gate (then 404s on the unknown target).
    const ok = await handleV1Request(
      new Request(`${BASE}/v1/cases`, {
        method: "POST",
        headers: { authorization: "Bearer s3cret" },
        body: JSON.stringify({ targetType: "paper", targetId: "pap_ghost" }),
      }),
      opts,
    );
    assert.equal(ok.status, 404);
  } finally {
    delete process.env.AEGIS_V1_TOKEN;
  }
});

test("POST /v1/cases refuses when the concurrency ceiling is reached", async () => {
  const res = await handleV1Request(
    new Request(`${BASE}/v1/cases`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ targetType: "paper", targetId: "pap_1" }),
    }),
    {
      sql: stubSql([
        { match: "select title as label", rows: [{ label: "A Study" }] },
        { match: "status='running'", rows: [{ n: "5" }] },
      ]),
    },
  );
  assert.equal(res.status, 503);
  assert.ok(Number(res.headers.get("retry-after")) > 0);
});

test("POST /v1/cases returns cached response for matching Idempotency-Key", async () => {
  const sql = stubSql([
    { match: "select title as label", rows: [{ label: "A Study" }] },
    { match: "corpus_version", rows: [{ value: 3 }] },
    { match: "status='running'", rows: [{ n: "0" }] },
    { match: "insert into aeg_investigations", rows: [] },
  ]);
  const req1 = new Request(`${BASE}/v1/cases`, {
    method: "POST",
    headers: { "content-type": "application/json", "idempotency-key": "idem-12345" },
    body: JSON.stringify({ targetType: "paper", targetId: "pap_1" }),
  });
  const res1 = await handleV1Request(req1, { sql, run: async () => "ran" });
  assert.equal(res1.status, 201);
  const body1 = await res1.json();

  const req2 = new Request(`${BASE}/v1/cases`, {
    method: "POST",
    headers: { "content-type": "application/json", "idempotency-key": "idem-12345" },
    body: JSON.stringify({ targetType: "paper", targetId: "pap_1" }),
  });
  const res2 = await handleV1Request(req2, { sql, run: async () => "ran" });
  assert.equal(res2.status, 201);
  const body2 = await res2.json();
  assert.equal(body1.id, body2.id);
});

test("CORS headers and OPTIONS preflight when AEGIS_CORS_ORIGIN is set", async () => {
  process.env.AEGIS_CORS_ORIGIN = "https://example.com";
  try {
    const preflight = await handleV1Request(new Request(`${BASE}/v1/cases`, { method: "OPTIONS" }));
    assert.equal(preflight.status, 204);
    assert.equal(preflight.headers.get("access-control-allow-origin"), "https://example.com");

    const sql = stubSql([{ match: "select id, target_type", rows: [] }]);
    const res = await handleV1Request(new Request(`${BASE}/v1/cases/nope`), { sql });
    assert.equal(res.headers.get("access-control-allow-origin"), "https://example.com");
  } finally {
    delete process.env.AEGIS_CORS_ORIGIN;
  }
});

test("Last-Event-ID cursor is floored and clamped", async () => {
  let seqQueryParams = null;
  const sql = stubSql([
    { match: "select id from aeg_investigations where id = $1", rows: [{ id: "inv_a" }] },
    {
      match: "order by seq limit 200",
      rows: (params) => ((seqQueryParams = params), []),
    },
    { match: "select status from aeg_investigations", rows: [{ status: "complete" }] },
    { match: "order by seq desc limit 1", rows: [] },
  ]);
  const resFloat = await handleV1Request(
    new Request(`${BASE}/v1/cases/inv_a/events`, { headers: { "last-event-id": "42.7" } }),
    { sql },
  );
  await resFloat.text();
  assert.equal(seqQueryParams[1], 42);

  const resHuge = await handleV1Request(
    new Request(`${BASE}/v1/cases/inv_a/events`, { headers: { "last-event-id": "999999999999" } }),
    { sql },
  );
  await resHuge.text();
  assert.equal(seqQueryParams[1], 0);
});

test("POST /v1/cases is rate limited per client IP after the burst", async () => {
  const sql = stubSql([{ match: "select title as label", rows: [] }]);
  let sawLimited = false;
  for (let i = 0; i < 16 && !sawLimited; i += 1) {
    const res = await handleV1Request(
      new Request(`${BASE}/v1/cases`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.9" },
        body: JSON.stringify({ targetType: "paper", targetId: "pap_ghost" }),
      }),
      { sql },
    );
    if (res.status === 429) {
      sawLimited = true;
      assert.ok(Number(res.headers.get("retry-after")) >= 1);
    }
  }
  assert.ok(sawLimited, "expected at least one 429 within the burst");
});
