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

/** A plain-text description of the chart for assistive technology. */
export function describeFeeHistogram(
  fees: number[],
  buckets: FeeBucket[],
  firstLedger: number,
  latestLedger: number
): string {
  if (fees.length === 0) return "No recent transactions to chart.";
  const peak = buckets.reduce((best, bucket) => (bucket.count > best.count ? bucket : best), buckets[0]);
  const parts = buckets.map((bucket) => {
    const range =
      bucket.min === bucket.max
        ? `${bucket.min} stroops`
        : `${bucket.min} through ${bucket.max} stroops`;
    return `${range}: ${bucket.count} transaction${bucket.count === 1 ? "" : "s"}`;
  });
  return `Fee histogram for ${fees.length} transactions across ledgers ${firstLedger} through ${latestLedger}. ${parts.join("; ")}. Peak bucket: ${peak.min === peak.max ? peak.min : `${peak.min} through ${peak.max}`} stroops, ${peak.count} transactions.`;
}
