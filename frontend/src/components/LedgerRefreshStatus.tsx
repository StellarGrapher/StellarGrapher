"use client";

import { useEffect, useState } from "react";
import type { LedgerRecord } from "@/types";
import RelativeTime from "@/components/RelativeTime";

interface Props { ledger: LedgerRecord | null }

/**
 * Shows when the ledger was last fetched successfully. AutoRefresh re-runs the
 * server component, so each poll hands this component either a fresh ledger or
 * null. The timestamp is kept in client state, so a failed poll keeps showing
 * the last successful time instead of dropping it.
 */
export default function LedgerRefreshStatus({ ledger }: Props) {
  const [refreshedAt, setRefreshedAt] = useState<string | null>(null);

  useEffect(() => {
    if (ledger) setRefreshedAt(new Date().toISOString());
  }, [ledger]);

  if (!refreshedAt) return null;

  return (
    <p className="text-xs text-prism-muted">
      Last successful refresh: <RelativeTime iso={refreshedAt} />
    </p>
  );
}
