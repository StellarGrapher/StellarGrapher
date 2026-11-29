"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import CopyButton from "@/components/CopyButton";
import { shortHash } from "@/lib/format";
import { isNearBottom } from "@/lib/infinite-scroll";
import {
  SOROBAN_OPERATION_TYPES,
  filterByOperationType,
  type SorobanOperationType,
} from "@/lib/operation-types";

interface TransactionRow {
  hash: string;
  status: string;
  ledger: number;
  operationTypes: SorobanOperationType[];
}

interface Props {
  /** Narrows the loaded rows to hashes containing this text. */
  query: string;
}

function Chip({ label, pressed, onClick }: { label: string; pressed: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={`rounded-full border px-3 py-1 text-xs font-mono transition ${
        pressed
          ? "border-prism-accent bg-prism-accent/20 text-prism-strong"
          : "border-prism-border text-prism-muted hover:text-prism-strong hover:border-prism-accent"
      }`}
    >
      {label}
    </button>
  );
}

/**
 * The transaction history, newest first. Older pages load as the list is
 * scrolled; the operation type and hash filters apply to the rows loaded so far.
 */
export default function TransactionList({ query }: Props) {
  const [rows, setRows] = useState<TransactionRow[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  // The first page is requested on mount, so don't flash the empty state before it.
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [selected, setSelected] = useState<ReadonlySet<SorobanOperationType>>(new Set());
  const scroller = useRef<HTMLDivElement>(null);
  // State updates lag behind scroll events, so a ref guards against double loads.
  const inFlight = useRef(false);

  const loadPage = useCallback(async (after: string | null) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setLoading(true);
    setFailed(false);
    try {
      const res = await fetch(`/api/transactions${after ? `?cursor=${after}` : ""}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const page: { items: TransactionRow[]; nextCursor: string | null } = await res.json();
      setRows((current) => {
        const seen = new Set(current.map((r) => r.hash));
        return [...current, ...page.items.filter((r) => !seen.has(r.hash))];
      });
      setCursor(page.nextCursor);
      setDone(page.nextCursor === null);
    } catch {
      setFailed(true);
    } finally {
      inFlight.current = false;
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPage(null);
  }, [loadPage]);

  const visible = useMemo(
    () =>
      filterByOperationType(rows, selected).filter((r) =>
        r.hash.toLowerCase().includes(query.toLowerCase())
      ),
    [rows, selected, query]
  );

  const filtering = selected.size > 0 || query !== "";
  // A failed page waits for the Retry button instead of retrying on every scroll.
  const canLoad = cursor !== null && !loading && !failed;

  function handleScroll() {
    const el = scroller.current;
    if (el && canLoad && isNearBottom(el)) loadPage(cursor);
  }

  // A list too short to scroll never fires a scroll event, so fill it here. Not
  // while filtering: a rare match would walk back through the whole history.
  useEffect(() => {
    const el = scroller.current;
    if (el && canLoad && !filtering && isNearBottom(el)) loadPage(cursor);
  }, [rows, canLoad, cursor, filtering, loadPage]);

  function toggle(type: SorobanOperationType) {
    setSelected((current) => {
      const next = new Set(current);
      if (!next.delete(type)) next.add(type);
      return next;
    });
  }

  return (
    <div className="space-y-3">
      <div role="group" aria-label="Filter by operation type" className="flex flex-wrap gap-2">
        <Chip label="All" pressed={selected.size === 0} onClick={() => setSelected(new Set())} />
        {SOROBAN_OPERATION_TYPES.map((type) => (
          <Chip key={type} label={type} pressed={selected.has(type)} onClick={() => toggle(type)} />
        ))}
      </div>

      <div
        ref={scroller}
        onScroll={handleScroll}
        tabIndex={0}
        aria-label="Transaction list"
        aria-busy={loading}
        className="max-h-[28rem] overflow-auto rounded border border-prism-border"
      >
        {visible.length > 0 && (
          <table className="w-full border-collapse text-left">
            <thead className="sticky top-0 z-10 bg-prism-surface shadow-sm">
              <tr className="border-b border-prism-border">
                <th scope="col" className="px-4 py-3 text-sm font-medium">
                  Status
                </th>
                <th scope="col" className="px-4 py-3 text-right text-sm font-medium">
                  Transaction hash
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-prism-border">
              {visible.map((t) => (
                <tr key={t.hash}>
                  <td className="px-4 py-3 text-sm text-prism-muted">
                    {t.status} · ledger {t.ledger}
                    {t.operationTypes.length > 0 && (
                      <span className="ml-2 font-mono text-xs">{t.operationTypes.join(", ")}</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <span className="inline-flex items-center gap-1 font-mono text-sm">
                      <Link href={`/tx/${t.hash}`} title={t.hash} className="text-prism-accent hover:underline">
                        {shortHash(t.hash)}
                      </Link>
                      <CopyButton value={t.hash} what="transaction hash" />
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {visible.length === 0 && !loading && !failed && (
          <p className="px-4 py-3 text-sm text-prism-muted">
            {rows.length > 0 ? "No loaded transactions match the filter." : "No transactions found."}
          </p>
        )}

        {loading && (
          <p role="status" className="flex items-center justify-center gap-2 px-4 py-3 text-sm text-prism-muted">
            <span
              aria-hidden="true"
              className="h-4 w-4 animate-spin rounded-full border-2 border-prism-border border-t-prism-accent"
            />
            Loading transactions…
          </p>
        )}

        {failed && (
          <p role="alert" className="px-4 py-3 text-center text-sm text-prism-red">
            Couldn&apos;t load transactions.{" "}
            <button type="button" onClick={() => loadPage(cursor)} className="underline">
              Retry
            </button>
          </p>
        )}

        {done && rows.length > 0 && (
          <p className="px-4 py-3 text-center text-sm text-prism-muted">End of transaction history.</p>
        )}
      </div>

      {filtering && canLoad && (
        <p className="text-xs text-prism-muted">
          Filtering {rows.length} loaded transactions.{" "}
          <button type="button" onClick={() => loadPage(cursor)} className="text-prism-accent hover:underline">
            Search older ones
          </button>
        </p>
      )}
    </div>
  );
}
