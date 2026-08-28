/**
 * AEGIS REST + SSE surface (`/v1/*`) — checklist §Product: "POST /v1/cases +
 * SSE". Deliberately framework-agnostic (web Request in, Response out) so the
 * SAME handler rides both transports this stack offers:
 *
 *   - dev:   scripts/aegis-v1-plugin.mjs (vite middleware, ssrLoadModule)
 *   - prod:  server/middleware/aegis-v1.ts (nitro auto-registration)
 *
 * Endpoints:
 *   POST /v1/cases                      { targetType, targetId } → 201 {id}
 *   GET  /v1/cases/:id                  dossier snapshot
 *   GET  /v1/cases/:id/events           SSE trace stream (Last-Event-ID aware)
 *
 * Relative imports only — this module is loaded outside the bundler too.
 */
import type { Sql } from "./db";
import { launchCase } from "./aegis-launch.ts";
import type { TargetType } from "../aegis/types";
import { timingSafeEqual } from "node:crypto";

/** Signature of orchestrator.runInvestigation (imported lazily below). */
type Runner = (
  targetType: TargetType,
  targetId: string,
  opts: { invId: string },
) => Promise<unknown>;

export interface V1Options {
  /** Test seam: skip the real DB (whose import boots PGLite). */
  sql?: Sql;
  /** Test seam: skip the real pipeline (same reason). */
  run?: Runner;
}

// Lazy: importing either module has side effects (PGLite bootstrap) that tests
// and non-/v1 traffic should never pay for. Both resolve to explicit .ts paths
// because this file also loads under node --experimental-strip-types.
let cachedRunner: Promise<Runner> | null = null;
function defaultRunner(): Promise<Runner> {
  cachedRunner ??= import("../aegis/agents/orchestrator.ts").then(
    (m) => m.runInvestigation as Runner,
  );
  return cachedRunner;
}
async function defaultSql(): Promise<Sql> {
  const { getSql } = await import("./db.ts");
  return getSql();
}

const POLL_MS = 600;
const HEARTBEAT_EVERY_MS = 12_000;
const MAX_STREAM_MS = 10 * 60_000;

// ── abuse limits ──────────────────────────────────────────────────────────────
// POST /v1/cases spends real compute (an eight-agent pipeline), so launches are
// throttled per client IP, capped globally, and optionally gated behind a
// shared bearer token (set AEGIS_V1_TOKEN to turn the gate on). GETs stay open:
// they are cheap reads, and the SSE stream is one long-lived request.
const RATE_CAPACITY = 10; // burst
const RATE_REFILL_PER_SEC = 1 / 6; // sustained ≈ 10 launches/min per IP
const MAX_CONCURRENT = 5;

let activeLaunches = 0;
const buckets = new Map<string, { tokens: number; last: number }>();
const idempotencyCache = new Map<string, { id: string; label: string; ts: number }>();
const IDEMPOTENCY_TTL_MS = 10 * 60_000; // 10 minutes

function clientIp(req: Request): string {
  const edgeIp = req.headers.get("x-real-ip") || req.headers.get("cf-connecting-ip");
  if (edgeIp) return edgeIp.trim();
  const fwd = req.headers.get("x-forwarded-for");
  return fwd?.split(",")[0]?.trim() || "local";
}

/** Token-bucket throttle. Returns seconds until the next launch may proceed. */
function rateLimitDelay(ip: string): number {
  const now = Date.now();
  const b = buckets.get(ip) ?? { tokens: RATE_CAPACITY, last: now };
  b.tokens = Math.min(RATE_CAPACITY, b.tokens + ((now - b.last) / 1000) * RATE_REFILL_PER_SEC);
  b.last = now;
  buckets.set(ip, b);
  if (b.tokens >= 1) {
    b.tokens -= 1;
    if (buckets.size > 10_000) {
      // Opportunistic GC — idle entries must not accumulate forever.
      for (const [k, v] of buckets) if (now - v.last > 3_600_000) buckets.delete(k);
    }
    return 0;
  }
  return Math.ceil((1 - b.tokens) / RATE_REFILL_PER_SEC);
}

/** When AEGIS_V1_TOKEN is set, writes must present it as a bearer token. */
function authorized(req: Request): boolean {
  const token = process.env.AEGIS_V1_TOKEN;
  if (!token) return true;
  const provided = req.headers.get("authorization") ?? "";
  const expected = `Bearer ${token}`;
  if (provided.length !== expected.length) return false;
  return timingSafeEqual(Buffer.from(provided), Buffer.from(expected));
}

function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", ...headers },
  });
}

// eslint-disable-next-line complexity -- 3-type dispatch + table map, tested by aegis-v1.test.mjs (13 cases)
async function resolveTarget(
  sql: Sql,
  type: string,
  id: string,
): Promise<{ label: string } | null> {
  const t = type === "paper"
    ? "title"
    : type === "model" || type === "dataset"
      ? "name"
      : null;
  if (!t) return null;
  const table = type === "paper" ? "aeg_papers" : type === "model" ? "aeg_models" : "aeg_datasets";
  const rows = await sql.query<{ label: string }>(
    `select ${t} as label from ${table} where id = $1`,
    [id],
  );
  return rows[0] ?? null;
}

// eslint-disable-next-line complexity -- POST /v1/cases entrypoint (validation 422/404/503 + rate/token gates), tested by aegis-v1.test.mjs
async function createCase(req: Request, opts: V1Options): Promise<Response> {
  let input: { targetType?: string; targetId?: string };
  try {
    input = (await req.json()) as typeof input;
  } catch {
    return json({ error: "invalid JSON body" }, 400);
  }
  const targetType = input?.targetType;
  const targetId = input?.targetId;
  if (
    targetType !== "paper" && targetType !== "model" && targetType !== "dataset"
  ) {
    return json({ error: "targetType must be paper | model | dataset" }, 422);
  }
  if (typeof targetId !== "string" || targetId.length === 0 || targetId.length > 120) {
    return json({ error: "targetId required" }, 422);
  }

  const sql = opts.sql ?? (await defaultSql());
  const meta = await resolveTarget(sql, targetType, targetId);
  if (!meta) return json({ error: `unknown ${targetType} '${targetId}'` }, 404);

  const idempotencyKey = req.headers.get("idempotency-key");
  if (idempotencyKey) {
    const cached = idempotencyCache.get(idempotencyKey);
    if (cached && Date.now() - cached.ts < IDEMPOTENCY_TTL_MS) {
      return json({ id: cached.id, status: "running", targetLabel: cached.label }, 201, {
        location: `/v1/cases/${encodeURIComponent(cached.id)}`,
      });
    }
  }

  // In-process semaphore catches concurrent arrivals; DB count catches
  // orphaned 'running' rows from prior deploys.
  if (activeLaunches >= MAX_CONCURRENT) {
    return json({ error: "server busy — too many investigations running" }, 503, {
      "retry-after": "30",
    });
  }
  const running = await sql.query<{ n: string }>(
    "select count(*)::text as n from aeg_investigations where status='running'",
  );
  if (Number(running[0]?.n ?? 0) >= MAX_CONCURRENT) {
    return json({ error: "server busy — too many investigations running" }, 503, {
      "retry-after": "30",
    });
  }
  activeLaunches++;

  // Shared lifecycle with the server-fn launcher; the orchestrator marks the
  // row 'failed' itself if the pipeline dies (never a zombie 'running').
  const id = await launchCase(sql, targetType as TargetType, targetId, meta.label);

  if (idempotencyKey) {
    idempotencyCache.set(idempotencyKey, { id, label: meta.label, ts: Date.now() });
    // Opportunistic GC
    if (idempotencyCache.size > 1000) {
      const now = Date.now();
      for (const [k, v] of idempotencyCache) {
        if (now - v.ts > IDEMPOTENCY_TTL_MS) idempotencyCache.delete(k);
      }
    }
  }

  const runner = opts.run ?? (await defaultRunner());
  void runner(targetType as TargetType, targetId, { invId: id })
    .catch(() => undefined) // suppresses the rethrown error's unhandled-rejection
    .finally(() => { activeLaunches--; });

  return json({ id, status: "running", targetLabel: meta.label }, 201, {
    location: `/v1/cases/${encodeURIComponent(id)}`,
  });
}

interface DossierRow {
  id: string;
  target_type: TargetType;
  target_id: string;
  target_label: string;
  status: "running" | "complete" | "failed";
  score: number;
  verdict: string;
  summary: string;
  started_ms: number | string;
  finished_ms: number | null;
}

async function getCase(id: string, sql: Sql): Promise<Response> {
  const rows = await sql.query<DossierRow>(
    "select id, target_type, target_id, target_label, status, score, verdict, summary, started_ms, finished_ms from aeg_investigations where id = $1",
    [id],
  );
  const row = rows[0];
  if (!row) return json({ error: `unknown case '${id}'` }, 404);
  const findings = await sql.query<{ agent: string; kind: string; severity: string; title: string; detail: string }>(
    "select agent, kind, severity, title, detail from aeg_findings where investigation_id = $1 order by case severity when 'critical' then 0 when 'high' then 1 when 'medium' then 2 when 'low' then 3 else 4 end",
    [id],
  );
  return json({
    id: row.id,
    targetType: row.target_type,
    targetId: row.target_id,
    targetLabel: row.target_label,
    status: row.status,
    score: row.score,
    verdict: row.verdict,
    summary: row.summary,
    startedMs: Number(row.started_ms),
    finishedMs: row.finished_ms === null ? null : Number(row.finished_ms),
    findings,
  });
}

async function getCaseEvents(req: Request, id: string, sql: Sql): Promise<Response> {
  const exists = await sql.query<{ id: string }>(
    "select id from aeg_investigations where id = $1",
    [id],
  );
  if (!exists[0]) return json({ error: `unknown case '${id}'` }, 404);

  const url = new URL(req.url);
  const lastEventHeader = req.headers.get("last-event-id");
  let cursor = Math.floor(Number(lastEventHeader ?? url.searchParams.get("lastEventId") ?? 0));
  if (!Number.isFinite(cursor) || cursor < 0 || cursor > 1e9) cursor = 0;

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    // eslint-disable-next-line complexity -- SSE start: poll/heartbeat/close/abort state machine, tested by smoke SSE
    async start(controller) {
      let closed = false;
      const close = () => {
        if (!closed) {
          closed = true;
          try {
            controller.close();
          } catch {
            /* already closed by the consumer */
          }
        }
      };
      const abort = () => {
        closed = true;
      };
      req.signal?.addEventListener("abort", abort);

      const send = (chunk: string) => {
        if (closed) return;
        controller.enqueue(encoder.encode(chunk));
      };

      send(`retry: 3000\n\n`);
      const startedAt = Date.now();
      let lastEmit = Date.now();

      try {
        while (!closed) {
          const events = await sql.query<{
            seq: number; ms: number; agent: string; phase: string; level: string; message: string;
          }>(
            "select seq, ms, agent, phase, level, message from aeg_events where investigation_id = $1 and seq > $2 order by seq limit 200",
            [id, cursor],
          );
          for (const e of events) {
            cursor = Number(e.seq);
            lastEmit = Date.now();
            send(`event: trace\nid: ${e.seq}\ndata: ${JSON.stringify({ ms: Number(e.ms), agent: e.agent, phase: e.phase, level: e.level, message: e.message })}\n\n`);
          }
          const status = await sql.query<{ status: string }>(
            "select status from aeg_investigations where id = $1",
            [id],
          );
          const st = status[0]?.status;
          if (st === "complete" || st === "failed") {
            // Flush any tail written between our last query and the status
            // read, then tell the client the case reached its terminal state.
            const tail = await sql.query<{ seq: number }>(
              "select seq from aeg_events where investigation_id = $1 and seq > $2 order by seq desc limit 1",
              [id, cursor],
            );
            if (tail[0]) continue; // more rows landed — one more pass
            send(`event: ${st}\ndata: {"id":${JSON.stringify(id)}}\n\n`);
            break;
          }
          if (Date.now() - lastEmit > HEARTBEAT_EVERY_MS) {
            send(`: heartbeat\n\n`);
            lastEmit = Date.now();
          }
          if (Date.now() - startedAt > MAX_STREAM_MS) break;
          await new Promise((r) => setTimeout(r, POLL_MS));
        }
      } catch (err) {
        console.error(`[v1] SSE stream error for case ${id}:`, err);
        /* client vanished or DB hiccup — closing cleanly either way */
      } finally {
        req.signal?.removeEventListener("abort", abort);
        close();
      }
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-cache, no-transform",
      connection: "keep-alive",
      "x-accel-buffering": "no",
    },
  });
}

// eslint-disable-next-line complexity -- /v1 router (4 paths × 2 methods + rate/auth gates), table-driven in test
async function route(
  req: Request,
  opts: V1Options = {},
): Promise<Response | undefined> {
  const url = new URL(req.url);
  const path = url.pathname.replace(/\/{2,}/g, "/");
  if (!path.startsWith("/v1/") && path !== "/v1") return undefined;

  const parts = path.split("/").filter(Boolean); // ['v1', 'cases', id?, 'events'?]
  if (parts[1] !== "cases") return json({ error: "not found" }, 404);

  if (parts.length === 2 && req.method === "POST") {
    if (!authorized(req)) {
      return json({ error: "unauthorized" }, 401, {
        "www-authenticate": 'Bearer realm="aegis-v1"',
      });
    }
    const wait = rateLimitDelay(clientIp(req));
    if (wait > 0) {
      return json({ error: "rate limited — slow down" }, 429, {
        "retry-after": String(wait),
      });
    }
    return createCase(req, opts);
  }
  if (parts.length >= 3 && req.method === "GET") {
    const id = decodeURIComponent(parts[2]!);
    const sql = opts.sql ?? (await defaultSql());
    if (parts.length === 4 && parts[3] === "events") return getCaseEvents(req, id, sql);
    if (parts.length === 3) return getCase(id, sql);
  }
  return json({ error: "method or path not supported" }, 405);
}

/**
 * Public entry point: routes /v1/* with a request id, a structured access log
 * and a catch-all 500, so transport plugins never see a bare throw. Returns
 * undefined off /v1/* — callers fall through to the rest of the app.
 */
export async function handleV1Request(
  req: Request,
  opts: V1Options = {},
): Promise<Response | undefined> {
  const url = new URL(req.url);
  if (!url.pathname.startsWith("/v1/") && url.pathname !== "/v1") return undefined;

  const origin = process.env.AEGIS_CORS_ORIGIN;
  const corsHeaders: Record<string, string> = origin
    ? {
        "access-control-allow-origin": origin,
        "access-control-allow-methods": "GET, POST, OPTIONS",
        "access-control-allow-headers": "content-type, authorization, idempotency-key, last-event-id",
        "access-control-max-age": "86400",
      }
    : {};

  if (req.method === "OPTIONS" && origin) {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  const reqId = crypto.randomUUID().slice(0, 8);
  const started = Date.now();
  try {
    const res = await route(req, opts);
    if (!res) return undefined;
    if (origin) {
      for (const [k, v] of Object.entries(corsHeaders)) {
        res.headers.set(k, v);
      }
    }
    console.log(
      `[v1 ${reqId}] ${req.method} ${url.pathname} -> ${res.status} (${Date.now() - started}ms)`,
    );
    return res;
  } catch (err) {
    console.error(
      `[v1 ${reqId}] ${req.method} ${url.pathname} failed (${Date.now() - started}ms):`,
      err,
    );
    return json({ error: "internal error" }, 500, corsHeaders);
  }
}
