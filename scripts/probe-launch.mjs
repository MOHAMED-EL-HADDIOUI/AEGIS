#!/usr/bin/env node
/**
 * Focused probe: /cockpit → search → click hit → capture console, page
 * errors, and RPC responses for 30s. Diagnostic tool, not part of CI.
 *
 *   node scripts/probe-launch.mjs http://127.0.0.1:8080
 */
import { chromium } from "playwright";

const base = process.argv[2] ?? "http://127.0.0.1:8080";
const browser = await chromium.launch();
const page = await browser.newPage();

page.on("console", (m) => {
  if (m.type() === "error" || m.type() === "warning") console.log(`[console.${m.type()}]`, m.text().slice(0, 400));
});
page.on("pageerror", (e) => console.log("[pageerror]", String(e).slice(0, 500)));
page.on("response", (r) => {
  const u = r.url();
  if (u.includes("_server") || u.includes("serverFn") || u.includes("/api/")) {
    console.log(`[rpc ${r.status()}]`, u.replace(base, "").slice(0, 160));
  }
});

await page.goto(`${base}/cockpit`, { waitUntil: "networkidle" });

// Force a fresh reseed so we always probe against current generator code.
const reseed = page.getByRole("button", { name: /reseed corpus/i });
if (await reseed.isVisible({ timeout: 4000 }).catch(() => false)) {
  console.log("-- clicking reseed --");
  await reseed.click();
  // The button only signals progress via `disabled` (label is static).
  await page.waitForFunction(
    () => ![...document.querySelectorAll("button")].some(
      (b) => /reseed corpus/i.test(b.innerText) && b.disabled,
    ),
    { timeout: 180000 },
  );
  await page.waitForTimeout(1500);
  console.log("-- reseed done --");
}
console.log("body head:", (await page.evaluate(() => document.body.innerText)).slice(0, 300).replace(/\n+/g, " | "));

// If the gate is showing, skip seeding (assume seeded); just observe.
const box = page.getByPlaceholder(/search papers/i);
try {
  await box.waitFor({ timeout: 8000 });
} catch {
  console.log("LAUNCHER NOT VISIBLE — gate still showing:");
  console.log((await page.evaluate(() => document.body.innerText)).slice(0, 600));
  await browser.close();
  process.exit(0);
}

await box.fill(process.argv[3] ?? "Universal lesion quantification");
const hit = page.getByRole("button", { name: new RegExp(process.argv[3] ?? "Universal lesion quantification", "i") }).first();
await hit.waitFor({ timeout: 15000 });
console.log("-- clicking hit --");
await hit.click();

for (let i = 0; i < 30; i++) {
  await page.waitForTimeout(2000);
  const text = await page.evaluate(() => document.body.innerText);
  const has = {
    complete: /export dossier/i.test(text),
    verdict: /Trustworthy|Caution|Suspect|Compromised/.test(text),
    empty: /No investigation selected/i.test(text),
  };
  console.log(`t+${(i + 1) * 2}s`, JSON.stringify(has));
  if (has.complete) break;
}

console.log("final body tail:", (await page.evaluate(() => document.body.innerText)).slice(-1800).replace(/\n+/g, " | "));
await browser.close();