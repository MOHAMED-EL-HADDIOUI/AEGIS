/**
 * Ground-truth guardrail — the gt_* columns (mill_id, gt_kinds,
 * gt_contaminated_pct) are how the synthetic generator PLANTS fraud, and the
 * eval harness reads them to score detectors. If app-layer code (src/lib,
 * src/routes) ever references them directly, a future "helpful" query could
 * accidentally let detector logic peek at the answer key — every eval number
 * would silently become circular. The boundary is: engine internals
 * (seed/, agents/, eval/) may see them; everything behind aegis-server's
 * abstractions must not.
 *
 * Kept as a test (not lint rule) so it runs in the same batch as the suites
 * it protects and fails with this explanation attached.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const ROOTS = ["src/lib", "src/routes"];
const GT_COLUMNS = /\b(mill_id|gt_kinds|gt_contaminated_pct)\b/;

function walkTsFiles(dir) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkTsFiles(p));
    else if (/\.(ts|tsx)$/.test(entry.name)) out.push(p);
  }
  return out;
}

test("ground-truth columns never leak past the engine boundary", () => {
  const offenders = [];
  for (const root of ROOTS) {
    for (const file of walkTsFiles(root)) {
      if (GT_COLUMNS.test(readFileSync(file, "utf8"))) offenders.push(file);
    }
  }
  assert.deepEqual(
    offenders,
    [],
    "gt_* columns are the answer key; query through the aegis-server/agents " +
      "abstractions instead of touching them from the app layer",
  );
});