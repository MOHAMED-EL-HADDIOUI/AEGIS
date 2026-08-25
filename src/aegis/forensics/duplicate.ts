/**
 * Near-duplicate detection over word-shingle fingerprints.
 * The duplication detector feeds it every candidate abstract and reports
 * pairs above threshold — paper mills recycle text blocks; this catches them
 * even when citations and author lists are laundered.
 */
import { jaccard, shingles } from "../text";

export interface DupHit {
  otherId: string;
  similarity: number;
}

/** Similarity of one target against a pre-fingerprinted corpus. */
export function findDuplicates(
  targetId: string,
  targetText: string,
  corpus: readonly { id: string; text: string }[],
  threshold = 0.45,
): DupHit[] {
  const target = shingles(targetText);
  if (target.size === 0) return [];
  const hits: DupHit[] = [];
  for (const doc of corpus) {
    if (doc.id === targetId) continue;
    const sim = jaccard(target, shingles(doc.text));
    if (sim >= threshold) hits.push({ otherId: doc.id, similarity: sim });
  }
  return hits.sort((a, b) => b.similarity - a.similarity);
}
