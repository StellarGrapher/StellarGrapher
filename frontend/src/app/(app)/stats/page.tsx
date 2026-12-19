import type { Metadata } from "next";
import AutoRefresh from "@/components/AutoRefresh";
import FeeHistogram from "@/components/FeeHistogram";
import LedgerStats from "@/components/LedgerStats";
import RouteRefreshButton from "@/components/RouteRefreshButton";
import { getLatestLedger } from "@/lib/horizon";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Network Stats — Prism" };

export default async function StatsPage() {
  const ledger = await getLatestLedger().catch(() => null);

  return (
    <div className="space-y-8">
      <AutoRefresh />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Network Stats</h1>
        <RouteRefreshButton what="latest ledger" />
      </div>
      {ledger ? (
        <LedgerStats ledger={ledger} />
      ) : (
        <p className="text-sm text-prism-muted">Couldn&apos;t load the latest ledger.</p>
      )}
      <section aria-labelledby="fees-heading" className="space-y-3">
        <h2 id="fees-heading" className="text-lg font-semibold">Transaction fees</h2>
        <FeeHistogram />
      </section>
    </div>
  );
}
