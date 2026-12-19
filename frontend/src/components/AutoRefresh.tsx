"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { startLedgerPolling } from "@/lib/ledger-polling";

interface Props { intervalMs?: number }

/**
 * Periodically re-runs the server components on this route so data stays
 * fresh without a manual reload. There's no push/websocket feed from
 * Horizon or Soroban RPC to subscribe to — this is polling, not a live
 * stream, bounded by the same revalidate window as the underlying fetches.
 * Polling backs off while the tab is hidden.
 */
export default function AutoRefresh({ intervalMs = 6000 }: Props) {
  const router = useRouter();

  useEffect(
    () => startLedgerPolling(() => router.refresh(), intervalMs),
    [router, intervalMs]
  );

  return null;
}
