/**
 * Text utilities shared by claim extraction, duplication forensics and the
 * contamination scout. Pure functions — no DB, no DOM.
 */

const TOKEN_RE = /[a-z0-9]+/g;

const STOP = new Set([
  "the", "a", "an", "and", "or", "of", "in", "on", "for", "to", "with", "we",
  "is", "are", "was", "were", "be", "been", "that", "this", "these", "those",
  "by", "at", "as", "it", "its", "from", "our", "their", "than", "then",
  "which", "into", "over", "under", "between", "across", "both", "all",
]);

export function tokenize(text: string): string[] {
  return text.toLowerCase().match(TOKEN_RE) ?? [];
}

export function contentTokens(text: string): string[] {
  return tokenize(text).filter((t) => t.length > 2 && !STOP.has(t));
}

export function sentences(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+(?=[A-Z(])/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Word 5-grams (lowercased) — near-duplicate fingerprint units. */
export function shingles(text: string, k = 5): Set<string> {
  const words = tokenize(text);
  const out = new Set<string>();
  if (words.length < k) {
    if (words.length > 0) out.add(words.join(" "));
    return out;
  }
  for (let i = 0; i <= words.length - k; i++) {
    out.add(words.slice(i, i + k).join(" "));
  }
  return out;
}

export function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let inter = 0;
  const [small, large] = a.size <= b.size ? [a, b] : [b, a];
  for (const x of small) if (large.has(x)) inter += 1;
  return inter / (a.size + b.size - inter);
}

/** Repeated 4-gram rate — synthetic text tends to recycle phrasings. */
export function repeatedPhraseRate(text: string): number {
  const words = tokenize(text);
  if (words.length < 8) return 0;
  const grams = new Map<string, number>();
  for (let i = 0; i <= words.length - 4; i++) {
    const g = words.slice(i, i + 4).join(" ");
    grams.set(g, (grams.get(g) ?? 0) + 1);
  }
  let repeats = 0;
  for (const c of grams.values()) if (c > 1) repeats += c - 1;
  return repeats / (words.length - 3);
}

/** Coefficient of variation of sentence lengths ("burstiness"). */
export function burstiness(text: string): number {
  const lens = sentences(text).map((s) => tokenize(s).length);
  if (lens.length < 2) return 0;
  const mean = lens.reduce((a, b) => a + b, 0) / lens.length;
  if (mean === 0) return 0;
  const varr =
    lens.reduce((acc, l) => acc + (l - mean) ** 2, 0) / (lens.length - 1);
  return Math.sqrt(varr) / mean;
}

export function typeTokenRatio(text: string): number {
  const toks = contentTokens(text);
  if (toks.length === 0) return 1;
  return new Set(toks).size / toks.length;
}
