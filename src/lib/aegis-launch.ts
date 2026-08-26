/**
 * Investigation lifecycle primitives shared by every launcher (server fn,
 * REST /v1/cases) and by the orchestrator's failure path.
 *
 * Deliberately dependency-free apart from types: no createServerFn, no DB
 * import — the Sql handle is always handed in. That keeps this module safe to
 * load under node --experimental-strip-types and inside hermetic unit tests.
 */
import type { TargetType } from "../aegis/types";
import type { Sql } from "./db";

/** Collision-resistant-enough public id for one investigation row. */
export function newInvestigationId(): string {
  return `inv_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

/** The generator version the stored corpus was built with, 0 when unseeded. */
export async function corpusVersionOf(sql: Sql): Promise<number> {
  const rows = await sql.query<{ value: unknown }>(
    "select value from aeg_meta where key='corpus_version'",
  );
  const n = Number(rows[0]?.value);
  return Number.isFinite(n) ? n : 0;
}

/**
 * Insert the `running` row every investigation starts from. Callers resolve
 * the target first (they owe their caller a 404 otherwise); this only
 * persists the launch. Returns the new id.
 */
export async function launchCase(
  sql: Sql,
  targetType: TargetType,
  targetId: string,
  label: string,
): Promise<string> {
  const id = newInvestigationId();
  await sql.query(
    `insert into aeg_investigations
       (id, target_type, target_id, target_label, corpus_version, status, started_ms)
     values ($1,$2,$3,$4,$5,'running',$6)`,
    [id, targetType, targetId, label, await corpusVersionOf(sql), Date.now()],
  );
  return id;
}

/**
 * Terminal failure marker — the anti-zombie guarantee: an investigation whose
 * pipeline dies ends `failed`, never stuck `running`. Best-effort by contract
 * and never throws, because a failure handler that throws leaves exactly the
 * stuck row it exists to prevent. Writes an alert event first so live SSE and
 * poll consumers see WHY it died, then flips the row itself.
 */
export async function markInvestigationFailed(
  sql: Sql,
  invId: string,
  err: unknown,
): Promise<void> {
  const message = `Investigation failed: ${
    String(err instanceof Error ? err.message : err).slice(0, 300)
  }`;
  try {
    await sql.query(
      `insert into aeg_events (investigation_id, ms, agent, phase, level, message)
       values ($1, $2, 'system', 'done', 'alert', $3)`,
      [invId, Date.now(), message],
    );
  } catch {
    /* events are advisory */
  }
  try {
    await sql.query(
      `update aeg_investigations
         set status='failed', verdict='Failed', summary=$2, finished_ms=$3
       where id=$1`,
      [invId, message, Date.now()],
    );
  } catch {
    /* row may not exist yet — nothing left to mark */
  }
}
