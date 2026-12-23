/** Small, dependency-free stats helpers for the Explore page. */

export interface Summary {
  n: number;
  mean: number;
  sd: number;
  min: number;
  q1: number;
  median: number;
  q3: number;
  max: number;
}

function quantileSorted(sorted: number[], p: number): number {
  if (sorted.length === 0) return NaN;
  const idx = (sorted.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
}

export function median(values: number[]): number {
  return quantileSorted([...values].sort((a, b) => a - b), 0.5);
}

/** Several quantiles, sorting only once. */
export function quantiles(values: number[], ps: number[]): number[] {
  const sorted = [...values].sort((a, b) => a - b);
  return ps.map((p) => quantileSorted(sorted, p));
}

export function summarize(values: number[]): Summary | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const n = sorted.length;
  const mean = sorted.reduce((a, b) => a + b, 0) / n;
  const variance = n > 1 ? sorted.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1) : 0;
  return {
    n,
    mean,
    sd: Math.sqrt(variance),
    min: sorted[0],
    q1: quantileSorted(sorted, 0.25),
    median: quantileSorted(sorted, 0.5),
    q3: quantileSorted(sorted, 0.75),
    max: sorted[n - 1],
  };
}

export interface Bin {
  x0: number;
  x1: number;
  label: string;
}

/**
 * Histogram bins (≤ 40). Integers get one bin per value, or per 2, 3, … values
 * for a wide range: with fractional widths, some bars would cover more values
 * than others. Anything else gets ~sqrt(n) equal-width bins.
 */
export function makeBins(values: number[]): Bin[] {
  if (values.length === 0) return [];
  let min = Infinity;
  let max = -Infinity;
  for (const v of values) {
    if (v < min) min = v;
    if (v > max) max = v;
  }
  const allInts = values.every(Number.isInteger);
  if (allInts) {
    const width = max - min <= 40 ? 1 : Math.ceil((max - min + 1) / 40);
    const bins: Bin[] = [];
    for (let v = min; v <= max; v += width)
      bins.push({ x0: v, x1: v + width, label: width === 1 ? String(v) : `${v}–${v + width - 1}` });
    return bins;
  }
  if (min === max) return [{ x0: min, x1: min + 1, label: fmt(min) }];
  const count = Math.min(40, Math.max(5, Math.ceil(Math.sqrt(values.length))));
  const width = (max - min) / count;
  return Array.from({ length: count }, (_, i) => {
    const x0 = min + i * width;
    const x1 = i === count - 1 ? max : x0 + width;
    return { x0, x1, label: `${fmt(x0)}–${fmt(x1)}` };
  });
}

/** Index of the bin a value falls in (last bin is closed on the right). */
export function binIndex(bins: Bin[], v: number): number {
  if (bins.length === 0) return -1;
  const last = bins.length - 1;
  if (v >= bins[last].x0) return last;
  // Bins are sorted and contiguous: binary search.
  let lo = 0;
  let hi = last;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (bins[mid].x0 <= v) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

function fmt(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toPrecision(3);
}

/** Deterministic string hash (for stable subject sampling). */
export function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
