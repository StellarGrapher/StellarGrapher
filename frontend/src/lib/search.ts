export type SearchKind = "transaction" | "contract" | "account" | "ledger" | "text";

/**
 * What a trimmed, non-empty search query looks like.
 *
 * Formats recognised:
 *  - Transaction hash: 64 hex characters
 *  - Contract ID: Soroban strkey — starts with C, 56 base-32 chars total
 *  - Account address: ED25519 strkey — starts with G, 56 base-32 chars total
 *  - Ledger sequence: one or more decimal digits
 */
export function classifySearchQuery(q: string): SearchKind {
  if (/^[0-9a-fA-F]{64}$/.test(q)) return "transaction";
  if (/^C[A-Z2-7]{55}$/.test(q)) return "contract";
  if (/^G[A-Z2-7]{55}$/.test(q)) return "account";
  if (/^\d+$/.test(q)) return "ledger";
  return "text";
}

/**
 * Resolves a raw search query to a Next.js route string, or null when the
 * query is empty. Both the SearchBar and the /search page call this so they
 * always agree on routing.
 */
export function resolveSearchRoute(raw: string): string | null {
  const q = raw.trim();
  if (!q) return null;

  switch (classifySearchQuery(q)) {
    case "transaction":
      return `/tx/${q}`;
    case "contract":
      return `/contract/${q}`;
    case "account":
      return `/account/${q}`;
    case "ledger":
      return `/ledger/${q}`;
    default:
      return `/search?q=${encodeURIComponent(q)}`;
  }
}
