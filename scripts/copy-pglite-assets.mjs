/**
 * Nitro's dependency tracer bundles the @electric-sql/pglite JS into
 * `_libs/electric-sql__pglite.mjs`, but its WASM/FS assets are loaded at
 * runtime via `new URL("./pglite.data", import.meta.url)` buried in
 * minified Emscripten loader code — invisible to static tracing. Without
 * this step the built output (preview + Vercel deploy) crashes on first DB
 * touch with ENOENT. Copy the three artifacts next to the bundled module.
 */
import { copyFileSync, existsSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const srcDir = join(root, "node_modules", "@electric-sql", "pglite", "dist");
const outDir = join(
  root, ".vercel", "output", "functions", "__server.func", "_libs",
);

const ASSETS = ["pglite.data", "pglite.wasm", "initdb.wasm"];

if (!existsSync(outDir)) {
  console.log("[build:assets] no nitro server bundle — skipping pglite assets");
  process.exit(0);
}

if (!existsSync(srcDir)) {
  console.error(`[build:assets] pglite dist missing: ${srcDir}`);
  process.exit(1);
}

for (const name of ASSETS) {
  const src = join(srcDir, name);
  const dst = join(outDir, name);
  if (existsSync(dst) && statSync(dst).size === statSync(src).size) continue;
  copyFileSync(src, dst);
  console.log(`[build:assets] copied ${name} (${statSync(src).size} bytes)`);
}
console.log(`[build:assets] pglite assets OK → ${outDir}`);
