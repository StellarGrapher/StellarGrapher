import { NETWORKS, type StellarNetwork } from "./config";

/** The query parameter that carries the selected network between pages. */
export const NETWORK_PARAM = "network";

/** A raw `?network=` value as a known network, or null when it is missing or unknown. */
export function selectedNetwork(raw: string | string[] | null | undefined): StellarNetwork | null {
  return NETWORKS.find((network) => network === raw) ?? null;
}

/**
 * Carry the selected network over to an in-app link. External links, and links
 * that already name a network, are returned as they are.
 */
export function withNetwork(href: string, raw: string | string[] | null | undefined): string {
  const network = selectedNetwork(raw);
  if (!network || !/^\/(?!\/)/.test(href)) return href;
  const [, path, query = "", hash = ""] = /^([^?#]*)(\?[^#]*)?(#.*)?$/.exec(href) ?? [];
  if (path === undefined || new URLSearchParams(query).has(NETWORK_PARAM)) return href;
  const separator = query.length > 1 ? `${query}&` : "?";
  return `${path}${separator}${NETWORK_PARAM}=${network}${hash}`;
}
