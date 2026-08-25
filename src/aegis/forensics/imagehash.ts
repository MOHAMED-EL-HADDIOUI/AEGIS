/**
 * Image forensics — perceptual duplication detection with no decode
 * dependency: callers hand us grayscale pixel matrices (whatever produced
 * them — canvas, PDF rasterizer, test fixture) and we fingerprint them.
 *
 * Difference hash (dHash): downsample to a 9×8 grid and record, per row,
 * whether each pixel is brighter than its right neighbour — 64 bits that
 * survive rescaling and light recompression. Near-duplicate figures land
 * within a few bits of each other; unrelated images do not. Monotone ramps
 * hash to zero by construction, which is why fixtures use textured images.
 *
 * Pure statistics: no DB, no Node APIs, no image codecs (build-bible
 * checklist §Forensics: "image phash cluster on planted duplicate").
 */

export interface GrayImage {
  width: number;
  height: number;
  /** Row-major grayscale, 0–255. Length must be width * height. */
  pixels: number[];
}

/** The sampling grid: 9 columns ⇒ 8 horizontal comparisons × 8 rows = 64 bits. */
const GRID_W = 9;
const GRID_H = 8;

export const DHASH_BITS = (GRID_W - 1) * GRID_H;

function sampleAt(img: GrayImage, gx: number, gy: number): number {
  const px = Math.min(img.width - 1, Math.floor((gx * img.width) / GRID_W));
  const py = Math.min(img.height - 1, Math.floor((gy * img.height) / GRID_H));
  return img.pixels[py * img.width + px] ?? 0;
}

/** 64-bit difference hash of a grayscale matrix. */
export function dHash(img: GrayImage): bigint {
  let hash = 0n;
  for (let y = 0; y < GRID_H; y++) {
    let prev = sampleAt(img, 0, y);
    for (let x = 1; x < GRID_W; x++) {
      const cur = sampleAt(img, x, y);
      hash = (hash << 1n) | (prev > cur ? 1n : 0n);
      prev = cur;
    }
  }
  return hash;
}

/** Hamming distance between two hashes (0 = identical, 64 = complementary). */
export function hamming(a: bigint, b: bigint): number {
  let x = a ^ b;
  let d = 0;
  while (x) {
    d += Number(x & 1n);
    x >>= 1n;
  }
  return d;
}

/** Similarity in [0,1] — 1 minus normalized Hamming distance. */
export function similarity(a: bigint, b: bigint): number {
  return 1 - hamming(a, b) / DHASH_BITS;
}

export interface HashedFigure {
  id: string;
  hash: bigint;
}

/**
 * Union-find clustering of figure hashes: pairwise similarity ≥ `threshold`
 * merges clusters. Returns every cluster (singletons included), largest
 * first — callers usually investigate only clusters of size ≥ 2.
 */
export function clusterFigures(
  figs: readonly HashedFigure[],
  threshold = 0.92,
): string[][] {
  const parent = figs.map((_, i) => i);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i]!)));
  const union = (a: number, b: number) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[Math.max(ra!, rb!)] = Math.min(ra!, rb!)!;
  };
  for (let i = 0; i < figs.length; i++) {
    for (let j = i + 1; j < figs.length; j++) {
      if (similarity(figs[i]!.hash, figs[j]!.hash) >= threshold) union(i, j);
    }
  }
  const groups = new Map<number, string[]>();
  for (let i = 0; i < figs.length; i++) {
    const root = find(i);
    const bucket = groups.get(root) ?? [];
    bucket.push(figs[i]!.id);
    groups.set(root, bucket);
  }
  return [...groups.values()].sort((a, b) => b.length - a.length);
}
