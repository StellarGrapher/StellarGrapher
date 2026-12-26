export interface TtlStatus {
  label: "Active" | "Expiring Soon" | "Expired";
  tone: "green" | "orange" | "red";
}

/**
 * Classify a contract's remaining TTL in ledgers: green above 1000, orange from
 * 100 to 1000, red below 100 or already expired.
 */
export function ttlStatus(ttl: number): TtlStatus {
  if (ttl <= 0) return { label: "Expired", tone: "red" };
  if (ttl < 100) return { label: "Expiring Soon", tone: "red" };
  if (ttl <= 1000) return { label: "Expiring Soon", tone: "orange" };
  return { label: "Active", tone: "green" };
}

/** Most contract IDs one TTL lookup accepts (the RPC's getLedgerEntries key limit). */
export const MAX_TTL_IDS = 200;
