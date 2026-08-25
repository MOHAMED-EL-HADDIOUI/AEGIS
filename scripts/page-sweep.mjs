#!/usr/bin/env node
/**
 * Route sweep QA: renders every app route at desktop+mobile, capturing HTTP
 * status, console/page errors and horizontal overflow — the same checks
 * scripts/browser-smoke.mjs applies to the landing page (that script's guard
 * is sandbox-bound to /workspace, so it cannot run off the Grok sandbox).
 *
 *   node scripts/page-sweep.mjs http://127.0.0.1:8080 [http://127.0.0.1:8081]
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";

const bases = process.argv.slice(2);
if (bases.length === 0) bases.push("http://127.0.0.1:8080");
const routes = ["/", "/docs", "/docs/architecture", "/cockpit", "/eval"];
const VIEWPORTS = [
  { name: "desktop", width: 1280, height: 800 },
  { name: "mobile", width: 390, height: 844 },
];

const shotsDir = join(import.meta.dirname, "..", "screenshots");
mkdirSync(shotsDir, { recursive: true });

const browser = await chromium.launch({ headless: true });
const report = { bases: {}, ok: true };

for (const base of bases) {
  const pages = [];
  for (const route of routes) {
    for (const vp of VIEWPORTS) {
      const errors = [];
      const page = await browser.newPage({ viewport: { width: vp.width, height: vp.height } });
      page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
      page.on("pageerror", (e) => errors.push(String(e)));
      let status = 0;
      try {
        const resp = await page.goto(base + route, { waitUntil: "domcontentloaded", timeout: 45000 });
        status = resp?.status() ?? 0;
        await page.waitForTimeout(1200);
      } catch (err) {
        errors.push(`goto failed: ${err}`);
      }
      const overflow = await page
        .evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1)
        .catch(() => null);
      if (vp.name === "desktop") {
        await page.screenshot({ path: join(shotsDir, `sweep${route === "/" ? "-home" : route.replaceAll("/", "-")}.png`) });
      }
      const entry = { route, viewport: vp.name, status, overflow, consoleErrors: errors };
      pages.push(entry);
      const bad = status !== 200 || errors.length > 0 || overflow === true;
      if (bad) report.ok = false;
      console.log(`${bad ? "FAIL" : "PASS"} ${base}${route} [${vp.name}] status=${status} overflow=${overflow} errors=${errors.length}`);
      await page.close();
    }
  }
  report.bases[base] = pages;
}

await browser.close();
writeFileSync(join(shotsDir, "page-sweep.json"), JSON.stringify(report, null, 2));
console.log(`verdict: ${report.ok ? "OK" : "FAILED"} → screenshots/page-sweep.json`);
process.exitCode = report.ok ? 0 : 1;