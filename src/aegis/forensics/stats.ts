/**
 * Sanity forensics on extracted statistics — impossible numbers that survive
 * sloppy review: out-of-range percentages, zero SD with real spread claims,
 * significance language contradicting the reported p, and means inconsistent
 * with their own sample size under GRIM.
 */

export type StatsIssue =
  | "percent_out_of_range"
  | "sd_zero"
  | "p_vs_language"
  | "mean_grim_violation";

import { grim } from "./grim.ts";

export interface StatCheck {
  issue: StatsIssue;
  detail: string;
  claimId?: string;
}

const SIGNIFICANT_WORDS = /(significant|effect|improv|outperform|reduc|increas)/i;

export function checkClaimStats(claim: {
  id: string;
  text: string;
  metric_value?: number | null;
  unit?: string | null;
  sample_n?: number | null;
  p_value?: number | null;
  stat_mean?: number | null;
  stat_sd?: number | null;
}): StatCheck[] {
  const issues: StatCheck[] = [];
  const v = claim.metric_value ?? null;

  if (v !== null && claim.unit === "%" && (v < 0 || v > 100)) {
    issues.push({
      issue: "percent_out_of_range",
      detail: `Reports ${claim.text.match(/[\d.]+/)?.[0] ?? v}% — outside 0–100.`,
      claimId: claim.id,
    });
  }

  if (
    claim.stat_sd !== null &&
    claim.stat_sd !== undefined &&
    claim.stat_sd <= 0 &&
    (claim.sample_n ?? 0) > 1
  ) {
    issues.push({
      issue: "sd_zero",
      detail: `SD=0 across n=${claim.sample_n} human measurements — no variance at all.`,
      claimId: claim.id,
    });
  }

  const p = claim.p_value;
  if (p !== null && p !== undefined && p >= 0.05 && SIGNIFICANT_WORDS.test(claim.text)) {
    issues.push({
      issue: "p_vs_language",
      detail: `Claims an effect but reports p=${p.toFixed(3)} (n.s.).`,
      claimId: claim.id,
    });
  }

  // Percentage means get the GRIM lattice check (integer counts underneath).
  if (claim.unit === "%") {
    const m = claim.stat_mean ?? v;
    const n = claim.sample_n ?? 0;
    if (m !== null && n >= 2 && Number.isInteger(n)) {
      const g = grim({ value: m, n });
      if (g.violated) {
        issues.push({
          issue: "mean_grim_violation",
          detail:
            `${m.toFixed(2)}% is not reachable from any integer outcome with ` +
            `n=${n} (nearest ${g.nearest.toFixed(2)}%).`,
          claimId: claim.id,
        });
      }
    }
  }

  return issues;
}
