"use client";

import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { NETWORKS, type StellarNetwork } from "@/lib/config";
import { NETWORK_PARAM, selectedNetwork } from "@/lib/network-param";

interface NetworkSelectorProps {
  /** The network this deployment reads from. */
  current: StellarNetwork;
}

/**
 * A drop-down that lets the user switch the active Stellar network.
 *
 * The selection is passed as a `?network=<value>` query parameter so that the
 * server can resolve which endpoints to use for the next navigation. This keeps
 * the selector compatible with server components: no client-side state leaks
 * into server renders. NetworkLink and useNetworkHref carry the parameter from
 * page to page.
 *
 * Endpoints are still fixed per deployment, so a selection that differs from
 * `current` is labelled with the network the data really comes from.
 */
export function NetworkSelector({ current }: NetworkSelectorProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const selected = selectedNetwork(searchParams.get(NETWORK_PARAM)) ?? current;

  function handleChange(e: React.ChangeEvent<HTMLSelectElement>) {
    const next = e.target.value as StellarNetwork;
    const params = new URLSearchParams(searchParams.toString());
    params.set(NETWORK_PARAM, next);
    router.push(`${pathname}?${params.toString()}`);
  }

  return (
    <span className="inline-flex items-center gap-1.5">
      <select
        aria-label="Select Stellar network"
        value={selected}
        onChange={handleChange}
        className="text-xs font-mono bg-transparent border border-prism-border rounded px-1.5 py-0.5 text-prism-muted hover:text-prism-strong focus:outline-none cursor-pointer"
      >
        {NETWORKS.map((network) => (
          <option key={network} value={network}>
            {network}
          </option>
        ))}
      </select>
      {selected !== current && (
        <span role="status" className="text-xs text-prism-red">
          Showing {current} data
        </span>
      )}
    </span>
  );
}
