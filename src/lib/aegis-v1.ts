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
import type { TargetType } from "../aegis/types";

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

function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", ...headers },
  });
}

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

  const id = `inv_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  const verRows = await sql.query<{ value: unknown }>(
    "select value from aeg_meta where key='corpus_version'",
  );
  const corpusVersion = Number(verRows[0]?.value ?? 0);
  await sql.query(
    `insert into aeg_investigations
       (id, target_type, target_id, target_label, corpus_version, status, started_ms)
     values ($1,$2,$3,$4,$5,'running',$6)`,
    [id, targetType, targetId, meta.label, corpusVersion, Date.now()],
  );

  void (opts.run ?? (await defaultRunner()))(targetType as TargetType, targetId, {
    invId: id,
  }).catch(() => undefined);

  return json({ id, status: "running", targetLabel: meta.label }, 201, {
    location: `/v1/cases/${encodeURIComponent(id)}`,
  });
}

interface DossierRow {
  id: string;
  target_type: TargetType;
  target_id: string;
  target_label: string;
  status: "running" | "complete";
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
  let cursor = Number(lastEventHeader ?? url.searchParams.get("lastEventId") ?? 0);
  if (!Number.isFinite(cursor) || cursor < 0) cursor = 0;

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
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
          if (status[0]?.status === "complete") {
            // Flush any tail written between our last query and the status
            // read, then tell the client the dossier is sealed.
            const tail = await sql.query<{ seq: number }>(
              "select seq from aeg_events where investigation_id = $1 and seq > $2 order by seq desc limit 1",
              [id, cursor],
            );
            if (tail[0]) continue; // more rows landed — one more pass
            send(`event: complete\ndata: {"id":${JSON.stringify(id)}}\n\n`);
            break;
          }
          if (Date.now() - lastEmit > HEARTBEAT_EVERY_MS) {
            send(`: heartbeat\n\n`);
            lastEmit = Date.now();
          }
          if (Date.now() - startedAt > MAX_STREAM_MS) break;
          await new Promise((r) => setTimeout(r, POLL_MS));
        }
      } catch {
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

/**
 * Router. Returns undefined for anything outside /v1/* so callers fall
 * through to the rest of the app untouched.
 */
export async function handleV1Request(
  req: Request,
  opts: V1Options = {},
): Promise<Response | undefined> {
  const url = new URL(req.url);
  const path = url.pathname.replace(/\/{2,}/g, "/");
  if (!path.startsWith("/v1/") && path !== "/v1") return undefined;

  const parts = path.split("/").filter(Boolean); // ['v1', 'cases', id?, 'events'?]
  if (parts[1] !== "cases") return json({ error: "not found" }, 404);

  if (parts.length === 2 && req.method === "POST") return createCase(req, opts);
  if (parts.length >= 3 && req.method === "GET") {
    const id = decodeURIComponent(parts[2]!);
    const sql = opts.sql ?? (await defaultSql());
    if (parts.length === 4 && parts[3] === "events") return getCaseEvents(req, id, sql);
    if (parts.length === 3) return getCase(id, sql);
  }
  return json({ error: "method or path not supported" }, 405);
}
