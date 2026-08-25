/**
 * GRIM test — Granularity-Related Inconsistency of Means.
 *
 * A reported mean/percentage of integer-valued data with sample size n can
 * only take values on a lattice: k/n scaled to the reported precision. If the
 * reported figure is unreachable for ANY k, the statistic cannot have come
 * from n integer observations — a classic paper-mill tell (Brown & Heathers,
 * 2017). Pure math; deterministic; cheap.
 */

export interface GrimInput {
  /** Reported mean or percentage (e.g. 78.63 for a %). */
  value: number;
  /** Sample size the statistic is computed over. */
  n: number;
  /**
   * Decimals the source reports to (2 => percentages like 78.63).
   * For Likert-style means set `scaleMax` instead.
   */
  decimals?: number;
  /** Item scale maximum (e.g. 5 for Likert) — enables integer-scale check. */
  scaleMax?: number;
}

export interface GrimResult {
  violated: boolean;
  /** Nearest mean actually achievable from n integer items at this precision. */
  nearest: number;
  reported: number;
  n: number;
}

export function grim({ value, n, decimals = 2, scaleMax }: GrimInput): GrimResult {
  if (!Number.isFinite(value) || !Number.isFinite(n) || n < 2) {
    return { violated: false, nearest: value, reported: value, n };
  }
  const quantum = scaleMax !== undefined ? scaleMax : 100;
  const raw = (value / quantum) * n; // implied item-sum k
  const k = Math.round(raw);
  const nearestRaw = (k / n) * quantum;
  const factor = 10 ** decimals;
  const nearest = Math.round(nearestRaw * factor) / factor;
  // Half-a-last-digit tolerance plus float slack.
  const tol = 0.5 / factor + 1e-9;
  return { violated: Math.abs(nearest - value) > tol, nearest, reported: value, n };
}
