import type { Metadata } from "next";
import { config, type StellarNetwork } from "./config";

const NETWORK_LABELS: Record<StellarNetwork, string> = {
  mainnet: "Mainnet",
  testnet: "Testnet",
  futurenet: "Futurenet",
};

/**
 * Page metadata that names the active network. IDs and hashes look identical on
 * every network, so a browser tab or shared link has to say which one it is for.
 * Only use it on dynamic pages: a prerendered one would keep the network the
 * image was built with.
 */
export function pageMetadata(
  { title, description }: { title: string; description: string },
  network: StellarNetwork = config.network
): Metadata {
  const label = NETWORK_LABELS[network];
  const named = {
    title: `${title} (${label})`,
    description: `${description} Network: Stellar ${label}.`,
  };
  return { ...named, openGraph: { ...named, type: "website" }, twitter: named };
}
