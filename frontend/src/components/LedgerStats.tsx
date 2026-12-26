import Link from "./NetworkLink";
import type { LedgerRecord } from "@/types";
import { formatNumber, timeAgo } from "@/lib/format";

interface Props { ledger: LedgerRecord }

export const LEDGER_STALE_AFTER_MS = 5 * 60 * 1000;

export function isLedgerStale(closedAt: string, now = Date.now()): boolean {
  const closedTime = Date.parse(closedAt);
  return Number.isFinite(closedTime) && now - closedTime > LEDGER_STALE_AFTER_MS;
}

export default function LedgerStats({ ledger, stale = isLedgerStale(ledger.closedAt) }: Props & { stale?: boolean }) {
  const stats = [
    { label: "Latest Ledger",  value: <Link href={`/ledger/${ledger.sequence}`} className="text-prism-accent hover:underline">#{formatNumber(ledger.sequence)}</Link> },
    { label: "Closed",         value: timeAgo(ledger.closedAt) },
    { label: "Transactions",   value: formatNumber(ledger.transactionCount) },
    { label: "Base Fee",       value: `${ledger.baseFee} stroops` },
  ];

  return (
    <div className="space-y-3">
      {stale && (
        <p
          role="status"
          aria-label="Stale data"
          className="inline-flex items-center rounded-full border border-amber-500/40 bg-amber-500/10 px-2 py-1 text-xs font-semibold text-amber-300"
        >
          Stale data
        </p>
      )}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {stats.map((s) => (
          <div key={s.label} className="rounded-xl border border-prism-border bg-prism-surface p-4">
            <p className="text-prism-muted text-xs mb-1">{s.label}</p>
            <div className="text-lg font-semibold">{s.value}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
