#!/usr/bin/env node
/**
 * AEGIS end-to-end smoke: drives the real cockpit UI against the dev server.
 *
 *   node scripts/aegis-smoke.mjs [baseUrl]
 *
 * Flow: ensure corpus seeded → search for the planted high-profile retraction
 * → launch the swarm → wait for the dossier → assert findings render →
 * run the full bench on /eval → assert the report tiles. Screenshots land in
 * screenshots/, JSON verdict in screenshots/aegis-smoke.json.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const shotsDir = join(root, "screenshots");
mkdirSync(shotsDir, { recursive: true });

const base = process.argv[2] ?? "http://127.0.0.1:8080";
const result = {
  baseUrl: base,
  ok: false,
  steps: [],
  consoleErrors: [],
  verdict: null,
  passRate: null,
};

const step = (name, ok, detail = "") => {
  result.steps.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`);
};

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
  page.on("console", (msg) => {
    if (msg.type() === "error") result.consoleErrors.push(msg.text());
  });
  page.on("pageerror", (err) => result.consoleErrors.push(String(err)));

  // ── cockpit ─────────────────────────────────────────────────────────────
  await page.goto(`${base}/cockpit`, { waitUntil: "networkidle" });

  // Seed gate appears on a fresh DB. Exact name so the always-visible
  // "reseed corpus vN" button in the header never matches.
  const seedButton = page.getByRole("button", { name: "Seed corpus", exact: true });
  if (await seedButton.isVisible({ timeout: 4000 }).catch(() => false)) {
    await seedButton.click();
    step("seed", true, "clicked seed gate");
    await page.getByPlaceholder(/search papers/i).waitFor({ timeout: 120000 });
  }
  const searchBox = page.getByPlaceholder(/search papers/i);
  step("launcher-ready", await searchBox.isVisible(), "search box visible");

  // Deterministic target: the planted high-profile retraction.
  await searchBox.fill("Universal lesion quantification");
  const hit = page.getByRole("button", { name: /Universal lesion quantification/i }).first();
  await hit.waitFor({ timeout: 15000 });
  await hit.click();
  step("launch", true, "investigation launched");

  // Timeline streams, then dossier completes.
  await page.getByText(/Swarm timeline/i).waitFor({ timeout: 30000 });
  await page
    .getByRole("button", { name: /export dossier/i })
    .waitFor({ timeout: 120000 });
  step("dossier-complete", true);

  const verdictText = await page.locator("main").innerText();
  result.verdict = /Trustworthy|Caution|Suspect|Compromised/.exec(verdictText)?.[0] ?? null;
  step(
    "verdict-present",
    result.verdict !== null,
    `verdict=${result.verdict}`,
  );
  step(
    "findings-render",
    /retracted/i.test(verdictText),
    "retraction finding visible",
  );

  await page.screenshot({ path: join(shotsDir, "aegis-cockpit.png"), fullPage: true });

  // ── eval ────────────────────────────────────────────────────────────────
  await page.goto(`${base}/eval`, { waitUntil: "networkidle" });
  const runBtn = page.getByRole("button", { name: /run full eval/i });
  await runBtn.waitFor({ timeout: 10000 });
  await runBtn.click();

  // Either an existing report renders or the fresh one lands after the replay.
  await page.getByText(/^F1$/i).or(page.getByText(/Pass rate/i)).first().waitFor({ timeout: 300000 });
  await page.waitForFunction(
    () => !document.body.innerText.includes("Replaying"),
    { timeout: 300000 },
  );

  // textContent (not innerText): CSS `uppercase` on tile labels would
  // otherwise transform the extracted text and break the match.
  const body = await page.evaluate(() => document.body.textContent ?? "");
  const rate = /pass rate\s*(\d+)%/i.exec(body)?.[1];
  result.passRate = rate ? Number(rate) : null;
  step("eval-report", result.passRate !== null, `pass rate=${result.passRate ?? "?"}%`);
  step("per-agent-table", /forensic statistician/i.test(body));

  await page.screenshot({ path: join(shotsDir, "aegis-eval.png"), fullPage: true });

  result.ok =
    result.steps.every((s) => s.ok) &&
    result.consoleErrors.length === 0 &&
    (result.passRate ?? 0) >= 80;

  step(
    "console-clean",
    result.consoleErrors.length === 0,
    `${result.consoleErrors.length} console errors`,
  );
} catch (err) {
  step("fatal", false, String(err));
} finally {
  await browser.close();
}

writeFileSync(join(shotsDir, "aegis-smoke.json"), JSON.stringify(result, null, 2));
console.log(`\nverdict: ${result.ok ? "OK" : "FAILED"} → screenshots/aegis-smoke.json`);
process.exit(result.ok ? 0 : 1);
