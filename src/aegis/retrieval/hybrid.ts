/**
 * Hybrid retrieval over the corpus: BM25 lexical scoring blended with a
 * TF-IDF cosine channel, plus light recency boosting. Pure functions over an
 * in-memory doc array — at v0.1 corpus scale (~500 docs) computing per query
 * is faster than maintaining a vector store, and it keeps the whole engine
 * dependency-free and testable.
 */
import { contentTokens } from "../text";

export interface SearchDoc {
  id: string;
  title: string;
  body: string;
  year?: number;
}

export interface SearchHit extends SearchDoc {
  score: number;
  snippet: string;
}

const K1 = 1.4;
const B = 0.75;

export function hybridSearch(
  docs: readonly SearchDoc[],
  query: string,
  limit = 8,
): SearchHit[] {
  const q = contentTokens(query);
  if (q.length === 0) return [];

  // ── document stats ──────────────────────────────────────────────────────
  const tokenized = docs.map((d) => ({
    doc: d,
    toks: [...contentTokens(`${d.title} ${d.title} ${d.body}`)], // title weight ×2
  }));
  const N = tokenized.length || 1;
  const avgLen =
    tokenized.reduce((acc, t) => acc + t.toks.length, 0) / N || 1;

  const df = new Map<string, number>();
  for (const t of tokenized) {
    for (const term of new Set(t.toks)) df.set(term, (df.get(term) ?? 0) + 1);
  }
  const idf = (term: string): number =>
    Math.log(1 + (N - (df.get(term) ?? 0) + 0.5) / ((df.get(term) ?? 0) + 0.5));

  // ── query vectors for the cosine channel ────────────────────────────────
  const qTf = new Map<string, number>();
  for (const t of q) qTf.set(t, (qTf.get(t) ?? 0) + 1);

  let bestBm25 = 0;
  const scored = tokenized.map(({ doc, toks }) => {
    const tf = new Map<string, number>();
    for (const t of toks) tf.set(t, (tf.get(t) ?? 0) + 1);

    let bm25 = 0;
    let dot = 0;
    for (const [term, qCount] of qTf) {
      const f = tf.get(term);
      if (!f) continue;
      const w = idf(term);
      bm25 +=
        w * ((f * (K1 + 1)) / (f + K1 * (1 - B + B * (toks.length / avgLen))));
      dot += (qCount ? Math.log(1 + qCount) : 0) * w * Math.log(1 + f);
    }
    bestBm25 = Math.max(bestBm25, bm25);
    return { doc, bm25, dot };
  });

  // Second pass needs bestBm25 for normalization.
  const hits = scored
    .map(({ doc, bm25, dot }) => {
      const lex = bestBm25 > 0 ? bm25 / bestBm25 : 0;
      const sem = dot > 0 ? dot : 0;
      const recencyBoost = doc.year ? Math.max(0, (doc.year - 2015) / 10) * 0.04 : 0;
      return {
        ...doc,
        score: round4(0.62 * lex + 0.34 * sem + recencyBoost),
        snippet: makeSnippet(doc.body, q),
      };
    })
    .filter((h) => h.score > 0.01)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);

  return hits;
}

function makeSnippet(body: string, terms: string[]): string {
  const words = body.split(/\s+/);
  for (let i = 0; i < words.length; i++) {
    const w = (words[i] ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
    if (terms.includes(w)) {
      const start = Math.max(0, i - 12);
      return (
        (start > 0 ? "…" : "") +
        words.slice(start, i + 16).join(" ") +
        (i + 16 < words.length ? "…" : "")
      );
    }
  }
  return words.slice(0, 28).join(" ");
}

function round4(v: number): number {
  return Math.round(v * 10000) / 10000;
}
