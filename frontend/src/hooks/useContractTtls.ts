import { useEffect, useState } from "react";
import { MAX_TTL_IDS } from "@/lib/ttl";

/** Remaining TTLs for contracts listed in the browser. Unknown contracts are absent. */
export function useContractTtls(contractIds: string[]): Record<string, number> {
  const [ttls, setTtls] = useState<Record<string, number>>({});
  // A string key, so a new array with the same IDs doesn't refetch.
  const key = contractIds.slice(0, MAX_TTL_IDS).join(",");

  useEffect(() => {
    if (!key) return;
    let cancelled = false;
    fetch(`/api/contracts/ttl?ids=${encodeURIComponent(key)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data?.ttls) setTtls(data.ttls);
      })
      .catch(() => {
        // Badges are an extra; the list still works without them.
      });
    return () => {
      cancelled = true;
    };
  }, [key]);

  return ttls;
}
