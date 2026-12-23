"use client";

import { useCallback, useEffect, useState } from "react";
import type { ReactNode } from "react";
import InvocationHistory from "./InvocationHistory";
import SectionHeader from "./SectionHeader";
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
  const [error, setError] = useState<string | null>(null);
  const [retrying, setRetrying] = useState(false);

  // Failures keep the last good items on screen and surface a Retry for this panel only.
  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/contract/${contractId}/invocations`);
      const data = await res.json();
      if (!res.ok || data.error) {
        setError(apiErrorMessage(data) ?? "The RPC node rejected the request.");
        return;
      }
      setItems(data.invocations);
      setNextCursor(data.nextCursor ?? null);
      setError(null);
    } catch {
      setError("The invocations API could not be reached.");
    }
  }, [contractId]);

  useEffect(() => {
    const id = setInterval(load, intervalMs);
    return () => clearInterval(id);
  }, [load, intervalMs]);

  async function retry() {
    setRetrying(true);
    await load();
    setRetrying(false);
  }

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-x-3">
        <div className={stickyHeader ? "min-w-0 sticky top-0 z-10 bg-prism-bg" : "min-w-0"}>
          <SectionHeader title={title} count={items.length} cap={INVOCATION_PAGE_SIZE} live />
        </div>
        <div className="flex flex-wrap items-center gap-3 mb-3">
          {children}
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
      <InvocationHistory
        items={items}
        derivedFromEvents={derivedFromEvents}
        error={error}
        onRetry={retry}
        retrying={retrying}
      />
    </>
  );
}
