/**
 * Claim extraction for the AEGIS pipeline — regex-level, deterministic, and
 * unit-testable without a database. The agent layer feeds each extracted
 * claim to the forensic statistician (GRIM/p-curve/sanity checks) and to the
 * contradiction hunter; claims are persisted to `aeg_claims`.
 */
import { CONDITIONS, METRICS } from "../seed/vocab";

export interface ExtractedClaim {
  text: string;
  kind: "empirical" | "methodological";
  metric?: string | null;
  metricValue?: number | null; // percentage point value or delta
  unit?: string | null;
  direction?: "up" | "down" | "flat" | null;
  conditionTag?: string | null;
  sampleN?: number | null;
  pValue?: number | null;
  statMean?: number | null;
  statSd?: number | null;
}

const pctRe = /([\d.]+)\s*%/;
const nRe = /(?:across|n\s*=\s*)\s*(\d+)/i;
const pRe = /p\s*=\s*([\d.]+)/;
const sdRe = /±\s*([\d.]+)/;
const deltaRe = /(increased|decreased)\s+([a-z\s-]+?)\s+by\s+([\d.]+)\s*points/i;

export function extractClaimsFromAbstract(
  paperId: string,
  title: string,
  abstract: string,
): ExtractedClaim[] {
  const sentences = abstract
    .split(/(?<=\.)\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const conditionTag =
    CONDITIONS.find((c) => new RegExp(c, "i").test(title + " " + abstract)) ?? null;

  const claims: ExtractedClaim[] = [];
  for (const sentence of sentences) {
    const c: ExtractedClaim = {
      text: sentence,
      kind: "empirical",
      conditionTag,
    };

    // Reader-agreement line: methodological, no hypothesis to guard.
    if (/\baveraged\b/.test(sentence) && /±/.test(sentence)) {
      const n = nRe.exec(sentence)?.[1];
      claims.push({
        ...c,
        kind: "methodological",
        statSd: toF(sdRe.exec(sentence)?.[1] ?? ""),
        sampleN: toN(n ?? ""),
      });
      continue;
    }

    // Percentage claim(s).
    const pct = pctRe.exec(sentence);
    if (pct) {
      const metric =
        METRICS.find((m) => new RegExp(`\\b${m}\\b`, "i").test(sentence)) ?? null;
      claims.push({
        ...c,
        metric,
        metricValue: toF(pct[1]),
        unit: "%",
        sampleN: toN(nRe.exec(sentence)?.[1] ?? ""),
        pValue: toF(pRe.exec(sentence)?.[1] ?? ""),
      });
      continue;
    }

    // Opposite-direction delta (contradiction pair).
    const d = deltaRe.exec(sentence);
    if (d) {
      const metric =
        METRICS.find((m) => new RegExp(`\\b${m}\\b`, "i").test(sentence)) ?? null;
      claims.push({
        ...c,
        metric: metric ?? "dice",
        metricValue: toF(d[3]),
        unit: "points",
        direction: d[1].toLowerCase().includes("increas") ? "up" : "down",
        pValue: toF(pRe.exec(sentence)?.[1] ?? ""),
      });
      continue;
    }

    // Sentence with a p-value but no % / delta: an empirical claim to keep.
    if (pRe.test(sentence)) {
      claims.push({ ...c, pValue: toF(pRe.exec(sentence)?.[1] ?? "") });
    }
  }

  return claims;
}

function toN(s: string): number | null {
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}
function toF(s: string): number | null {
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}