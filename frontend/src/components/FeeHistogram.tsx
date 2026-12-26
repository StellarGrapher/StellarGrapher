"use client";

import { memo, useCallback, useEffect, useState } from "react";
import { buildFeeHistogram, describeFeeHistogram, type FeeBucket } from "@/lib/fee-histogram";
import { formatNumber } from "@/lib/format";
import { startLedgerPolling } from "@/lib/ledger-polling";
import type { RecentFees } from "@/lib/horizon";
import { useLiveRefresh } from "@/hooks/useLiveRefresh";
import RefreshButton from "./RefreshButton";

const REFRESH_MS = 6000;

function rangeLabel({ min, max }: FeeBucket): string {
  return min === max ? `${formatNumber(min)} stroops` : `${formatNumber(min)}–${formatNumber(max)} stroops`;
}

function countLabel(count: number): string {
  return `${formatNumber(count)} transaction${count === 1 ? "" : "s"}`;
}

/** Short axis label: 1500 → "1.5K". */
function compact(n: number): string {
  return new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(n);
}

/** Distribution of the fees charged to recent transactions, refreshed with each ledger. */
function FeeHistogram() {
  const [data, setData] = useState<RecentFees | null>(null);
  const [failed, setFailed] = useState(false);
  const [active, setActive] = useState<number | null>(null);
  const summaryId = useId();

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/fees", { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setData(await res.json());
      setFailed(false);
    } catch {
      // Any earlier data stays on screen.
      setFailed(true);
    }
    load();
    const stopPolling = startLedgerPolling(load, REFRESH_MS);
    return () => {
      cancelled = true;
      stopPolling();
    };
  }, []);
  const { poll, refresh, refreshing } = useLiveRefresh(load, REFRESH_MS);

  useEffect(() => {
    poll();
  }, [poll]);

  const refreshButton = (
    <RefreshButton what="transaction fees" refreshing={refreshing} onRefresh={refresh} />
  );

  if (!data) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p role="status" className="text-sm text-prism-muted">
          {failed ? "Couldn't load recent fees. Retrying…" : "Loading recent fees…"}
        </p>
        {refreshButton}
      </div>
    );
  }

  const buckets = buildFeeHistogram(data.fees);
  if (buckets.length === 0) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-prism-muted">
          No recent transactions to chart.{failed && " Refresh failed; showing earlier data."}
        </p>
        {refreshButton}
      </div>
    );
  }
  const peak = Math.max(...buckets.map((b) => b.count));
  const description = describeFeeHistogram(data.fees, buckets, data.firstLedger, data.latestLedger);

  return (
    <figure
      className="rounded-xl border border-prism-border bg-prism-surface p-4"
      aria-describedby="fee-histogram-description"
    >
      <figcaption id="fee-histogram-description" className="mb-4 flex items-start justify-between gap-3 text-xs text-prism-muted">
        <span>
          Fee charged per transaction, last {countLabel(data.fees.length)} (ledgers {data.firstLedger}–
          {data.latestLedger}). Bucket widths grow with the fee.
          {failed && " Refresh failed; showing earlier data."}
        </span>
        {refreshButton}
      </figcaption>
      <p className="sr-only">{description}</p>

      {summary && (
        <p id={summaryId} className="mb-1 text-xs text-prism-muted">
          {summary}
        </p>
      )}
      <div
        role="group"
        aria-label="Fee buckets"
        aria-describedby={summary ? summaryId : undefined}
        className="flex h-48 items-stretch gap-0.5 border-b border-prism-border"
      >
        {buckets.map((b, i) => (
          <button
            key={b.min}
            type="button"
            aria-label={`${rangeLabel(b)}: ${countLabel(b.count)}`}
            onMouseEnter={() => setActive(i)}
            onMouseLeave={() => setActive(null)}
            onFocus={() => setActive(i)}
            onBlur={() => setActive(null)}
            className="group relative flex min-w-0 flex-1 items-end justify-center"
          >
            <span
              className="w-full max-w-16 rounded-t bg-prism-accent group-hover:opacity-80 group-focus-visible:opacity-80"
              style={{ height: b.count === 0 ? 0 : `max(2px, ${(b.count / peak) * 100}%)` }}
            />
            {active === i && (
              <span
                role="tooltip"
                className={`pointer-events-none absolute top-0 z-10 whitespace-nowrap rounded border border-prism-border bg-prism-bg px-2 py-1 text-left text-xs text-prism-strong shadow ${
                  i < buckets.length / 2 ? "left-0" : "right-0"
                }`}
              >
                <span className="block font-mono">{rangeLabel(b)}</span>
                <span className="block text-prism-muted">{countLabel(b.count)}</span>
              </span>
            )}
          </button>
        ))}
      </div>
      <div aria-hidden="true" className="mt-1 flex gap-0.5 text-[10px] text-prism-muted">
        {buckets.map((b) => (
          <span key={b.min} className="min-w-0 flex-1 truncate text-center">
            {compact(b.min)}
          </span>
        ))}
      </div>
      <p className="mt-1 text-center text-xs text-prism-muted">Lowest fee in bucket (stroops)</p>
    </figure>
  );
}

// No props: memo stops AutoRefresh's router.refresh() on the stats page from re-rendering
// this chart. It already polls on its own timer.
export default memo(FeeHistogram);
