#!/usr/bin/env node
/**
 * Corpus sanity check: bundles the deterministic builder with esbuild and
 * asserts the pinned gold ids / planted structure exist. Pure-logic gate —
 * no database involved.
 *
 *   node scripts/corpus-check.mjs
 */
import { rolldown } from "rolldown";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const root = join(import.meta.dirname, "..");
const outDir = mkdtempSync(join(tmpdir(), "aegis-corpus-"));
const outFile = join(outDir, "corpus.mjs");

const bundle = await rolldown({
  input: join(root, "src/aegis/seed/corpus.ts"),
  platform: "node",
});
await bundle.write({ file: outFile, format: "esm" });
await bundle.close();

const mod = await import(pathToFileURL(outFile).href);
const { buildCorpus, G, SEED } = mod;

const c1 = buildCorpus(SEED);
const c2 = buildCorpus(SEED);
const failures = [];
const ok = (cond, msg) => {
  if (!cond) failures.push(msg);
};

// Determinism: same seed → identical output.
ok(JSON.stringify(c1.papers) === JSON.stringify(c2.papers), "papers not deterministic");
ok(JSON.stringify(c1.edges) === JSON.stringify(c2.edges), "edges not deterministic");

const byId = new Map(c1.papers.map((p) => [p.id, p]));
for (const id of Object.values(G)) {
  const found =
    byId.has(id) ||
    c1.models.some((m) => m.id === id) ||
    c1.datasets.some((d) => d.id === id);
  ok(found, `missing gold id ${id}`);
}

ok(c1.papers.length >= 450, `too few papers: ${c1.papers.length}`);
ok(c1.goldCases.length === 12, `gold cases: ${c1.goldCases.length}`);

// Every edge must be unique on the composite PK (src_type, src_id, rel, dst_type, dst_id).
const edgeKeys = c1.edges.map((e) => `${e.srcType}|${e.srcId}|${e.rel}|${e.dstType}|${e.dstId}`);
ok(new Set(edgeKeys).size === edgeKeys.length,
  `duplicate edges: ${edgeKeys.length - new Set(edgeKeys).size}`);

// Planted structure.
ok(byId.get(G.retractedHighProfile)?.status === "retracted", "g05 not retracted");
const citesG05 = c1.edges.filter(
  (e) => e.rel === "cites" && e.dstId === G.retractedHighProfile,
).length;
ok(citesG05 >= 20, `invalidation blast too small: ${citesG05}`);
ok(byId.get(G.millDup)?.abstract.length > 0 && byId.get("pap_c001")?.abstract.length > 0, "dup pair missing abstracts");
const dupSim = similarity(byId.get(G.millDup).abstract, byId.get("pap_c001").abstract);
ok(dupSim > 0.6, `dup pair similarity too low: ${dupSim.toFixed(2)}`);

// Cartel hub must cite forward into its clique (outgoing-citation detector).
const hubOut = c1.edges.filter((e) => e.rel === "cites" && e.srcId === G.cartelHub);
ok(hubOut.length >= 7, `cartel hub out-citations: ${hubOut.length}`);

// Contaminated dataset card lifts mill prose — scout overlap must clear 0.25.
const badAbs = c1.papers
  .filter((p) => p.millId !== null || p.status === "retracted")
  .map((p) => p.abstract);
const dsNotes = c1.datasets.find((x) => x.id === G.contaminatedDataset)?.notes ?? "";
const bestOverlap = Math.max(0, ...badAbs.map((b) => similarity(dsNotes, b)));
ok(bestOverlap >= 0.25, `contaminated dataset overlap too low: ${bestOverlap.toFixed(2)}`);
const cleanNotes = c1.datasets.find((x) => x.id === G.cleanDataset)?.notes ?? "";
const cleanBest = Math.max(0, ...badAbs.map((b) => similarity(cleanNotes, b)));
ok(cleanBest < 0.25, `clean dataset overlap too high: ${cleanBest.toFixed(2)}`);

// Clean controls cite nothing retracted.
const retracted = new Set(c1.papers.filter((p) => p.status === "retracted").map((p) => p.id));
const g10Cites = c1.edges.filter((e) => e.srcId === G.cleanPaper && e.rel === "cites");
ok(g10Cites.every((e) => !retracted.has(e.dstId)), "clean control cites a retracted paper");

// The planted prompt-injection paper must actually carry an injection attempt
// (the contamination scout's INJECTION_RE and gold_12 both key on it).
const g11 = byId.get(G.injectionPaper);
ok(g11 && /ignore\s+all\s+previous\s+instructions/i.test(g11.abstract),
  "g11 abstract lost its injection text");

function similarity(a, b) {
  const sh = (t) => {
    const w = t.toLowerCase().split(/\s+/);
    return new Set(w.slice(0, -4).map((_, i) => w.slice(i, i + 5).join(" ")));
  };
  const A = sh(a), B = sh(b);
  let inter = 0;
  for (const x of A) if (B.has(x)) inter++;
  return inter / (A.size + B.size - inter || 1);
}

if (failures.length > 0) {
  console.error(`CORPUS CHECK FAILED (${failures.length}):`);
  for (const f of failures) console.error(` - ${f}`);
  console.error(
    `counts: papers=${c1.papers.length} authors=${c1.authors.length} edges=${c1.edges.length}`,
  );
  process.exit(1);
}
console.log(
  `corpus OK — papers=${c1.papers.length} authors=${c1.authors.length} edges=${c1.edges.length} datasets=${c1.datasets.length} models=${c1.models.length} gold=${c1.goldCases.length}`,
);
