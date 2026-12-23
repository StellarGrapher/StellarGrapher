import { formatNumber } from "@/lib/format";

export const FEE_BUCKET_COUNT = 10;

export interface FeeBucket {
  /** Lowest fee in stroops counted by this bucket. */
  min: number;
  /** Highest fee in stroops counted by this bucket. */
  max: number;
  count: number;
}

/**
 * Group fees (whole stroops) into at most `bucketCount` contiguous buckets.
 *
 * Bucket widths grow geometrically: most transactions pay close to the base fee
 * while Soroban fees run orders of magnitude higher, so equal widths would pile
 * nearly everything into the first bar. A narrow spread of fees yields fewer
 * buckets, since a bucket can't be narrower than one stroop.
 */
export function buildFeeHistogram(fees: number[], bucketCount = FEE_BUCKET_COUNT): FeeBucket[] {
  if (fees.length === 0) return [];
  const sorted = [...fees].sort((a, b) => a - b);
  const low = sorted[0];
  const end = sorted[sorted.length - 1] + 1; // exclusive upper edge
  const base = Math.max(1, low);

  const edges = [low];
  for (let i = 1; i < bucketCount; i++) {
    const edge = Math.round(base * Math.pow(end / base, i / bucketCount));
    if (edge > edges[edges.length - 1] && edge < end) edges.push(edge);
  }
  edges.push(end);

  const buckets = edges.slice(0, -1).map((min, i) => ({ min, max: edges[i + 1] - 1, count: 0 }));
  let index = 0;
  for (const fee of sorted) {
    while (fee > buckets[index].max) index++;
    buckets[index].count++;
  }
  return buckets;
}

/**
 * Plain-text summary of the fee distribution, for screen-reader users who can't
 * read the bars. Null when there are no fees.
 */
export function summarizeFeeHistogram(fees: number[], buckets: FeeBucket[]): string | null {
  if (fees.length === 0 || buckets.length === 0) return null;
  const sorted = [...fees].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const median = sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  const low = sorted[0];
  const high = sorted[sorted.length - 1];
  // First bucket wins ties, so the reported peak is stable across refreshes.
  const peak = buckets.reduce((best, b) => (b.count > best.count ? b : best));

  const transactions = `${formatNumber(sorted.length)} transaction${sorted.length === 1 ? "" : "s"}`;
  const range =
    low === high
      ? `every fee is ${formatNumber(low)} stroops`
      : `fees range from ${formatNumber(low)} to ${formatNumber(high)} stroops`;
  const peakRange =
    peak.min === peak.max
      ? `${formatNumber(peak.min)} stroops`
      : `${formatNumber(peak.min)}–${formatNumber(peak.max)} stroops`;
  const peakCount = `${formatNumber(peak.count)} transaction${peak.count === 1 ? "" : "s"}`;

  return `Across ${transactions}, the median fee is ${formatNumber(median)} stroops and ${range}. The most common bucket is ${peakRange}, with ${peakCount}.`;
}
