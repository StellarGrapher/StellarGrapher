import { NETWORKS, type StellarNetwork } from "./config";

/** The network picked with `?network=`, or `current` when that is missing or unknown. */
export function selectedNetwork(search: string, current: StellarNetwork): StellarNetwork {
  const picked = new URLSearchParams(search).get("network");
  return NETWORKS.find((network) => network === picked) ?? current;
}

function isLocal(url: URL): boolean {
  return url.hostname === "localhost" || url.hostname === "127.0.0.1";
}

/**
 * An absolute link to the page being viewed that names its network. Contract
 * IDs and hashes look the same on every network, so a link without it doesn't
 * say which one it's about.
 *
 * `siteUrl` is the deployment's public address. When it's still the localhost
 * default, a link built on it would only work on the server itself, so the
 * address the page was opened on is used instead.
 */
export function networkLink(
  siteUrl: string,
  browserOrigin: string | null,
  pathname: string,
  search: string,
  network: StellarNetwork
): string {
  const site = new URL(siteUrl);
  const url = new URL(isLocal(site) && browserOrigin ? browserOrigin : site.origin);
  url.pathname = pathname;
  const params = new URLSearchParams(search);
  params.set("network", network);
  url.search = params.toString();
  return url.toString();
}
