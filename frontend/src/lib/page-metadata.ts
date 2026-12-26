import type { Metadata } from "next";
import { config, type StellarNetwork } from "./config";

const NETWORK_LABELS: Record<StellarNetwork, string> = {
  mainnet: "Mainnet",
  testnet: "Testnet",
  futurenet: "Futurenet",
};

/**
 * Compose a page title that names the active network, e.g. `Account (Testnet)`.
 * Falls back to the plain title when no network is selected (or the value is
 * not a known network), so client-side title updates can reuse this helper.
 */
export function composePageTitle(
  title: string,
  network?: StellarNetwork | null
): string {
  if (!network) return title;
  const label = NETWORK_LABELS[network];
  return label ? `${title} (${label})` : title;
}

/**
 * Page metadata that names the active network. IDs and hashes look identical on
 * every network, so a browser tab or shared link has to say which one it is for.
 * Only use it on dynamic pages: a prerendered one would keep the network the
 * image was built with.
 */
export function pageMetadata(
  { title, description }: { title: string; description: string },
  network: StellarNetwork | null = config.network
): Metadata {
  const label = network ? NETWORK_LABELS[network] : undefined;
  const named = {
    title: composePageTitle(title, network),
    description: label
      ? `${description} Network: Stellar ${label}.`
      : description,
  };
  return { ...named, openGraph: { ...named, type: "website" }, twitter: named };
}