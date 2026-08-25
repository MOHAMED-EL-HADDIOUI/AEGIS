/**
 * p-curve forensics — detect p-hacking as over-concentration of significant
 * p-values just below the .05 threshold.
 *
 * Under H0, significant p-values are uniform on [0, .05], so ~20% should land
 * in [.04, .05). A cluster there ("p just barely significant") is the
 * signature of optional stopping / outcome switching / analytic flexibility.
 * One-sample z-test against the binomial proportion.
 */

export interface PCurveResult {
  /** Number of significant p-values supplied. */
  count: number;
  /** Count landing in [.04, .05). */
  nearThreshold: number;
  expectedNear: number;
  /** z-score; > 1.96 => p-hacking signature at alpha=.05. */
  z: number;
  hacked: boolean;
}

export const MIN_PS_FOR_TEST = 4;

export function pCurveZ(ps: number[]): PCurveResult {
  const sig = ps.filter((p) => Number.isFinite(p) && p > 0 && p < 0.05);
  const count = sig.length;
  if (count < MIN_PS_FOR_TEST) {
    return {
      count,
      nearThreshold: sig.filter((p) => p >= 0.04).length,
      expectedNear: count * 0.2,
      z: 0,
      hacked: false,
    };
  }
  const near = sig.filter((p) => p >= 0.04).length;
  const p0 = 0.2;
  const expected = count * p0;
  const sd = Math.sqrt(count * p0 * (1 - p0));
  const z = sd > 0 ? (near - expected) / sd : 0;
  return { count, nearThreshold: near, expectedNear: expected, z, hacked: z > 1.96 };
}
