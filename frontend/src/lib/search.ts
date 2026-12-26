<<<<<<< HEAD
export type SearchKind = "transaction" | "contract" | "account" | "ledger" | "text";

=======
import type { ContractEvent } from "@/types";

export type SearchKind = "transaction" | "contract" | "account" | "ledger" | "text";

/** Longest trimmed `q` the search API and /search page accept. Longer terms are rejected, never searched. */
export const MAX_SEARCH_QUERY_LENGTH = 200;

>>>>>>> origin/main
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
<<<<<<< HEAD
=======
}

export type SearchCategory = "contracts" | "transactions" | "accounts" | "ledgers";

export const SEARCH_CATEGORIES: { key: SearchCategory; label: string }[] = [
  { key: "contracts", label: "Contracts" },
  { key: "transactions", label: "Transactions" },
  { key: "accounts", label: "Accounts" },
  { key: "ledgers", label: "Ledgers" },
];

export const MAX_HITS_PER_CATEGORY = 3;

export interface SearchHit {
  category: SearchCategory;
  id: string;
  href: string;
}

const ROUTE_CATEGORIES: Record<string, SearchCategory> = {
  contract: "contracts",
  tx: "transactions",
  account: "accounts",
  ledger: "ledgers",
};

/** The hit for a query that is itself a complete identifier, or null. */
export function exactSearchHit(raw: string): SearchHit | null {
  const href = resolveSearchRoute(raw);
  const category = href ? ROUTE_CATEGORIES[href.split("/")[1]] : undefined;
  return href && category ? { category, id: raw.trim(), href } : null;
}

/** Every record that a set of matching events points at, in the events' order. */
export function searchHitsFromEvents(events: ContractEvent[]): SearchHit[] {
  return events.flatMap((e) => {
    const accounts = [...e.topic, e.value].join(" ").match(/\bG[A-Z2-7]{55}\b/g) ?? [];
    return [e.contractId, e.txHash, String(e.ledger), ...accounts].flatMap(
      (id) => exactSearchHit(id) ?? []
    );
  });
}

/** Group hits by category, dropping duplicates and capping each group. Empty groups are left out. */
export function groupSearchHits(hits: SearchHit[]) {
  return SEARCH_CATEGORIES.map(({ key, label }) => {
    const unique = new Map(hits.filter((h) => h.category === key).map((h) => [h.href, h]));
    return { key, label, hits: Array.from(unique.values()).slice(0, MAX_HITS_PER_CATEGORY) };
  }).filter((group) => group.hits.length > 0);
}

export interface EmptySearchGuidance {
  /** Short headline shown above the guidance list. */
  title: string;
  /** One-line explanation of what can be searched. */
  description: string;
  /** Searchable entity types, in the order they should be listed. */
  entityTypes: string[];
}

const SEARCHABLE_ENTITY_TYPES = [
  "Transaction hashes",
  "Contract IDs",
  "Account addresses",
  "Ledger sequences",
];

/**
 * Guidance shown when a search returns no results. Names the network when one
 * is known, and adapts the wording for indexed mode (where only indexed
 * records are searchable) versus standalone mode.
 */
export function emptySearchGuidance(
  network: string | null | undefined,
  indexed = false
): EmptySearchGuidance {
  const name = network?.trim();
  const scope = name ? `on ${name}` : "on this network";
  return {
    title: `No results found ${scope}`,
    description: indexed
      ? `Only indexed records ${scope} are searchable. Try a different query or check that the record has been indexed.`
      : `Try searching for one of the following ${scope}:`,
    entityTypes: SEARCHABLE_ENTITY_TYPES,
  };
>>>>>>> origin/main
}
