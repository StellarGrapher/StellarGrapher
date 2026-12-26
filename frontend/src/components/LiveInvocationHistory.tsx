"use client";

import { useCallback, useState } from "react";
import type { ReactNode } from "react";
import InvocationHistory from "./InvocationHistory";
import RefreshButton from "./RefreshButton";
import SectionHeader from "./SectionHeader";
import { useLiveRefresh } from "@/hooks/useLiveRefresh";
import { INVOCATION_PAGE_SIZE } from "@/lib/contract-lists";
import { apiErrorMessage } from "@/lib/api-error-message";
import type { InvocationHistoryItem } from "@/types";

interface Props {
  contractId: string;
  initialItems: InvocationHistoryItem[];
  initialNextCursor: string | null;
  /** Page size the list is fetched with, used to tell when the RPC fallback is capped. */
  limit: number;
  /** True when no indexer is configured, so the items come from recent RPC events. */
  derivedFromEvents: boolean;
  title: string;
  /** Rendered after the count in the section header. */
  children?: ReactNode;
  intervalMs?: number;
  stickyHeader?: boolean;
  exportCsv?: boolean;
}

export default function LiveInvocationHistory({
  contractId,
  initialItems,
  initialNextCursor,
  limit,
  derivedFromEvents,
  title,
  children,
  intervalMs = 15_000,
  stickyHeader = false,
  exportCsv = false,
}: Props) {
  const [items, setItems] = useState(initialItems);
  const [nextCursor, setNextCursor] = useState(initialNextCursor);
  const [fnQuery, setFnQuery] = useState("");

  const filterQuery = fnQuery.trim();
  const visibleItems =
    filterQuery === ""
      ? items
      : items.filter((item) => (item.functionName ?? "").toLowerCase().includes(filterQuery.toLowerCase()));

  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/contract/${contractId}/invocations`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setItems(data.invocations);
      setNextCursor(data.nextCursor ?? null);
      setFailed(false);
    } catch {
      // The last good data stays on screen.
      setFailed(true);
    }
  }, [contractId]);
  const { refresh, refreshing } = useLiveRefresh(load, intervalMs);

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-x-3">
        <div className={stickyHeader ? "min-w-0 sticky top-0 z-10 bg-prism-bg" : "min-w-0"}>
          <SectionHeader title={title} count={items.length} cap={INVOCATION_PAGE_SIZE} live stale={stale} />
        </div>
        <div className="flex flex-wrap items-center gap-3 mb-3">
          {children}
          <RefreshButton what="invocations" refreshing={refreshing} onRefresh={refresh} />
          {exportCsv && (
            <a
              href={`/api/contract/${encodeURIComponent(contractId)}/invocations?format=csv`}
              className="text-sm text-prism-accent hover:underline print:hidden"
            >
              Export CSV
            </a>
          )}
        </div>
      </div>
      {failed && (
        <p role="status" className="mb-3 text-xs text-prism-muted">
          Refresh failed; showing earlier data.
        </p>
      )}
      {items.length > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-3 print:hidden">
          <input
            type="search"
            value={fnQuery}
            onChange={(e) => setFnQuery(e.target.value)}
            placeholder="Filter by function name"
            aria-label="Filter invocations by function name"
            className="flex-1 min-w-[160px] max-w-md bg-prism-bg border border-prism-border rounded-lg px-3 py-2 text-xs font-mono outline-none focus:border-prism-accent"
          />
          {filterQuery !== "" && (
            <span role="status" className="text-xs text-prism-muted">
              {visibleItems.length} of {items.length} loaded invocations
            </span>
          )}
        </div>
      )}
      <InvocationHistory items={visibleItems} derivedFromEvents={derivedFromEvents} filterQuery={filterQuery} />
    </>
  );
}
