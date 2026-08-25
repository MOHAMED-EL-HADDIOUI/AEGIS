/**
 * Forensic detector unit tests — the checklist demands published-example
 * coverage before v0.1 ("GRIM unit tests"). Every expectation below is
 * hand-computable from the published definitions:
 *
 *   GRIM   — Brown & Heathers (2017), A mean over n integer observations can
 *            only take values on the lattice k/n at the reported precision.
 *   p-curve — Simonsohn, Simmons & Nelson (2014): significant p-values under
 *            H0 are uniform on [0,.05], so ~20% fall in [.04,.05).
 *   dHash  — Bit-vector difference hash; distances asserted against the
 *            binomial expectation (~32 differing bits between independent
 *            textures, σ = 4).
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { grim } from "./grim.ts";
import { pCurveZ, MIN_PS_FOR_TEST } from "./pcurve.ts";
import { checkClaimStats } from "./stats.ts";
import { clusterFigures, dHash, hamming, similarity, type GrayImage } from "./imagehash.ts";

// ── GRIM ────────────────────────────────────────────────────────────────────

describe("grim — lattice vectors (Brown & Heathers 2017)", () => {
  it("accepts a mean reachable on the k/n lattice", () => {
    // 9/28 = 32.142857… → reports as 32.14 at 2dp. Legal.
    const g = grim({ value: 32.14, n: 28 });
    assert.equal(g.violated, false);
    assert.equal(g.nearest, 32.14);
  });

  it("rejects a percentage no integer outcome can produce", () => {
    // With n=43 the lattice neighbours are 13/43=30.23% and 14/43=32.56%;
    // 32.14 sits between rungs — impossible.
    const g = grim({ value: 32.14, n: 43 });
    assert.equal(g.violated, true);
    assert.equal(g.nearest, 32.56);
  });

  it("honours scaleMax for Likert-style means", () => {
    // 2.47 on 1–5 with n=43 ⇒ item-sum 21.242 — off the integer lattice
    // (nearest rung 21/43×5 = 2.44).
    const g = grim({ value: 2.47, n: 43, scaleMax: 5 });
    assert.equal(g.violated, true);
    assert.equal(g.nearest, 2.44);
  });

  it("passes the nearest legal Likert mean", () => {
    const g = grim({ value: 2.44, n: 43, scaleMax: 5 });
    assert.equal(g.violated, false);
  });

  it("tolerates half-a-last-digit float slack", () => {
    // 1/3 = 33.333… reported at 2dp is 33.33 — inside the 0.005 tolerance.
    const g = grim({ value: 33.3333, n: 3 });
    assert.equal(g.violated, false);
  });

  it("never flags degenerate n < 2", () => {
    assert.equal(grim({ value: 99.99, n: 1 }).violated, false);
    assert.equal(grim({ value: Number.NaN, n: 50 }).violated, false);
  });
});

// ── p-curve ────────────────────────────────────────────────────────────────

describe("pCurveZ — threshold clustering (Simonsohn et al. 2014)", () => {
  it("reads a uniform spread of significant p-values as clean", () => {
    // 20 significant ps, exactly the H0 share (20%) in [.04,.05): z = 0.
    const ps = [
      0.001, 0.002, 0.003, 0.005, 0.007, 0.009, 0.011, 0.013, 0.015, 0.017,
      0.019, 0.021, 0.023, 0.025, 0.027, 0.029, 0.031, 0.033, 0.035, 0.037,
      0.041, 0.043, 0.045, 0.047,
    ].filter((p) => p < 0.05);
    // (That list is 20 sub-.04 values plus 4 near-threshold.)
    const r = pCurveZ(ps);
    assert.equal(r.count, 24);
    assert.equal(r.nearThreshold, 4);
    assert.ok(Math.abs(r.z) < 1.96, `z=${r.z} should be inside ±1.96`);
    assert.equal(r.hacked, false);
  });

  it("flags a pile-up just below .05", () => {
    const r = pCurveZ([0.04, 0.041, 0.042, 0.043, 0.044, 0.045, 0.046, 0.047, 0.048, 0.049]);
    assert.equal(r.count, 10);
    assert.equal(r.nearThreshold, 10);
    assert.ok(r.z > 1.96, `z=${r.z} should breach 1.96`);
    assert.equal(r.hacked, true);
  });

  it(`refuses to judge fewer than ${MIN_PS_FOR_TEST} significant ps`, () => {
    const r = pCurveZ([0.041, 0.042, 0.043]);
    assert.equal(r.hacked, false);
    assert.equal(r.z, 0);
  });

  it("ignores non-significant p-values entirely", () => {
    const r = pCurveZ([0.5, 0.2, 0.06, 0.041, 0.042, 0.043, 0.044]);
    assert.equal(r.count, 4);
    assert.equal(r.nearThreshold, 4);
    assert.equal(r.hacked, true);
  });
});

// ── sanity layer ───────────────────────────────────────────────────────────

describe("checkClaimStats — composite sanity checks", () => {
  it("keeps the GRIM violation routed through the composite checker", () => {
    const issues = checkClaimStats({
      id: "c1",
      text: "success rose to 32.14%",
      metric_value: 32.14,
      unit: "%",
      sample_n: 43,
    });
    assert.ok(issues.some((i) => i.issue === "mean_grim_violation"));
  });

  it("flags significance language contradicted by the reported p", () => {
    const issues = checkClaimStats({
      id: "c2",
      text: "treatment significantly improved outcomes",
      p_value: 0.34,
    });
    assert.ok(issues.some((i) => i.issue === "p_vs_language"));
  });

  it("stays silent on a fully legal claim", () => {
    const issues = checkClaimStats({
      id: "c3",
      text: "accuracy was 75.00%",
      metric_value: 75,
      unit: "%",
      sample_n: 40,
      p_value: 0.01,
    });
    assert.deepEqual(issues, []);
  });
});

// ── dHash ──────────────────────────────────────────────────────────────────

function makeImg(w: number, h: number, f: (x: number, y: number) => number): GrayImage {
  const pixels = new Array<number>(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) pixels[y * w + x] = f(x, y);
  return { width: w, height: h, pixels };
}

/** Horizontal luminance ramp — textured enough to exercise every grid cell. */
function rampImage(): GrayImage {
  return makeImg(96, 72, (x, y) => Math.floor((x * 200) / 95) + ((x + y) % 7) * 4);
}

/** Same ramp with a small bright patch — a recompressed near-duplicate. */
function patchedVariant(): GrayImage {
  const img = rampImage();
  for (let y = 10; y < 18; y++)
    for (let x = 10; x < 18; x++) img.pixels[y * img.width + x] = 255;
  return img;
}

/** Deterministic pseudo-noise texture (LCG — reproducible across runs). */
function noiseImage(seed: number): GrayImage {
  let s = seed >>> 0;
  return makeImg(96, 72, () => {
    s = (1103515245 * s + 12345) >>> 0;
    return (s >>> 16) & 0xff;
  });
}

describe("dHash — perceptual figure fingerprints", () => {
  it("is deterministic and full-width", () => {
    const a = dHash(rampImage());
    assert.equal(a, dHash(rampImage()));
    assert.ok(a >= 0n && a < 1n << 64n);
  });

  it("scores a recompressed near-duplicate within a few bits", () => {
    const d = hamming(dHash(rampImage()), dHash(patchedVariant()));
    assert.ok(d <= 10, `near-duplicate distance ${d} should be ≤ 10`);
    assert.ok(similarity(dHash(rampImage()), dHash(patchedVariant())) >= 0.84);
  });

  it("separates independent textures near the binomial expectation", () => {
    // Independent bit streams disagree ~50% of the time: E[d]=32, σ=4.
    const d = hamming(dHash(noiseImage(42)), dHash(rampImage()));
    assert.ok(d >= 18, `independent-texture distance ${d} should be ≥ 18`);
  });

  it("clusters planted duplicates and leaves strangers alone", () => {
    const figs = [
      { id: "fig_a", hash: dHash(rampImage()) },
      { id: "fig_a_copy", hash: dHash(patchedVariant()) },
      { id: "fig_stranger", hash: dHash(noiseImage(1337)) },
      { id: "fig_other", hash: dHash(noiseImage(9001)) },
    ];
    const clusters = clusterFigures(figs, 0.84);
    assert.equal(clusters[0]!.length, 2);
    assert.ok(clusters[0]!.includes("fig_a"));
    assert.ok(clusters[0]!.includes("fig_a_copy"));
    // Both noise textures stay singletons despite being "same generator".
    assert.ok(clusters.slice(1).every((c) => c.length === 1));
  });
});
