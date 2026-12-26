"use client";

import Link from "./NetworkLink";
import { useEffect, useState } from "react";
import { shortHash, timeAgo } from "@/lib/format";
import TtlStatusBadge from "@/components/TtlStatusBadge";
import { useContractTtls } from "@/hooks/useContractTtls";
import {
  clearRecentlyViewed,
  readRecentlyViewed,
  type RecentEntityType,
  type RecentEntry,
} from "@/lib/recently-viewed";

const ENTITIES: Record<RecentEntityType, { label: string; path: string; icon: string }> = {
  contract: { label: "Contract", path: "/contract", icon: "M8 5l-5 7 5 7M16 5l5 7-5 7" },
  transaction: { label: "Transaction", path: "/tx", icon: "M4 8h15l-4-4M20 16H5l4 4" },
  ledger: { label: "Ledger", path: "/ledger", icon: "M4 5h16M4 12h16M4 19h16" },
};

export default function RecentlyViewed() {
  // Starts empty so the server and first browser render match; history is only
  // readable after mount.
  const [entries, setEntries] = useState<RecentEntry[]>([]);

  useEffect(() => {
    setEntries(readRecentlyViewed());
  }, []);

  const ttls = useContractTtls(entries.filter((e) => e.type === "contract").map((e) => e.id));

  if (entries.length === 0) return null;

  return (
    <section aria-labelledby="recently-viewed-heading" className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h2 id="recently-viewed-heading" className="text-lg font-medium">
          Recently Viewed
        </h2>
        <button
          type="button"
          onClick={() => {
            clearRecentlyViewed();
            setEntries([]);
          }}
          className="text-xs text-prism-muted hover:text-prism-strong transition"
        >
          Clear history
        </button>
      </div>
      <ul className="space-y-2">
        {entries.map((entry) => {
          const { label, path, icon } = ENTITIES[entry.type];
          return (
            <li key={`${entry.type}:${entry.id}`}>
              <Link
                href={`${path}/${encodeURIComponent(entry.id)}`}
                className="flex items-center gap-3 rounded-lg border border-prism-border bg-prism-surface p-3 text-sm hover:border-prism-accent transition"
              >
                <svg
                  role="img"
                  aria-label={label}
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="h-4 w-4 shrink-0 text-prism-accent"
                >
                  <path d={icon} />
                </svg>
                <span className="min-w-0 flex-1 truncate font-mono" title={entry.id}>
                  {entry.type === "ledger" ? `#${entry.id}` : shortHash(entry.id)}
                </span>
                {entry.type === "contract" && <TtlStatusBadge ttl={ttls[entry.id]} />}
                <span className="shrink-0 text-xs text-prism-muted">
                  {timeAgo(new Date(entry.viewedAt).toISOString())}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
