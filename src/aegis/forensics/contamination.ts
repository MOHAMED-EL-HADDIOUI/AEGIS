/**
 * Contamination scout heuristics — how machine-made does this text look?
 *
 * Composite of: repeated-phrase rate (LLMs recycle constructions), sentence
 * burstiness collapse, type-token ratio depression, and boilerplate marker
 * phrases. Deliberately interpretable: each signal is reported, not just the
 * blend. Pure functions — works on any text without model access.
 */
import { burstiness, jaccard, repeatedPhraseRate, shingles, typeTokenRatio } from "../text";

const MARKERS = [
  "in the present study, we systematically",
  "it is worth noting that",
  "plays a crucial role in",
  "delve into",
  "a comprehensive overview of",
  "in conclusion, this study highlights",
  "further research is warranted to",
  "underscores the importance of",
];

export interface ContaminationSignal {
  name: string;
  value: number;
  /** 0..1 contribution toward suspicion. */
  suspicion: number;
}

export interface ContaminationResult {
  /** 0..100 blended synthetic-likeness score. */
  score: number;
  signals: ContaminationSignal[];
}

export function contaminationScore(text: string): ContaminationResult {
  const lower = text.toLowerCase();
  const repeatRate = repeatedPhraseRate(text);
  const burst = burstiness(text);
  const ttr = typeTokenRatio(text);
  const markers = MARKERS.filter((m) => lower.includes(m)).length;

  const signals: ContaminationSignal[] = [
    { name: "repeated_phrases", value: round(repeatRate), suspicion: clamp(repeatRate / 0.08) },
    // Human academic prose swings between long and short sentences.
    { name: "burstiness_collapse", value: round(burst), suspicion: clamp(1 - burst / 0.55) },
    { name: "lexical_diversity_low", value: round(ttr), suspicion: clamp((0.62 - ttr) / 0.22) },
    { name: "boilerplate_markers", value: markers, suspicion: clamp(markers / 2) },
  ];

  const w = [0.3, 0.25, 0.25, 0.2];
  const score = Math.round(
    signals.reduce((acc, s, i) => acc + s.suspicion * (w[i] ?? 0), 0) * 100,
  );
  return { score, signals };
}

/**
 * Best single-linkage shingle overlap between an entity's texts and a corpus
 * of known-bad documents (retracted + mill output). Returns the max Jaccard —
 * one recycled block is enough to implicate a dataset card or model writeup.
 */
export function badCorpusOverlap(
  texts: readonly string[],
  badCorpus: readonly string[],
): number {
  if (texts.length === 0 || badCorpus.length === 0) return 0;
  const badPrints = badCorpus.map((t) => shingles(t));
  let best = 0;
  for (const text of texts) {
    const print = shingles(text);
    if (print.size === 0) continue;
    for (const bp of badPrints) {
      best = Math.max(best, jaccard(print, bp));
      if (best > 0.9) return round4(best);
    }
  }
  return round4(best);
}

// local helpers -----------------------------------------------------------

function round(v: number): number {
  return Math.round(v * 1000) / 1000;
}
function round4(v: number): number {
  return Math.round(v * 10000) / 10000;
}
function clamp(v: number): number {
  return Math.max(0, Math.min(1, v));
}

