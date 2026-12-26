"use client";

import { useTransition } from "react";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { NETWORKS, type StellarNetwork } from "@/lib/config";
import { NETWORK_PARAM, selectedNetwork } from "@/lib/network-param";
import { DISCARD_INPUT_MESSAGE, hasUnsavedInput } from "@/lib/unsaved-input";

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
  const [pending, startTransition] = useTransition();

  function handleChange(e: React.ChangeEvent<HTMLSelectElement>) {
    const next = e.target.value as StellarNetwork;
    // Declining leaves the controlled select on the current network.
    if (hasUnsavedInput() && !window.confirm(DISCARD_INPUT_MESSAGE)) return;
    const params = new URLSearchParams(searchParams.toString());
    params.set(NETWORK_PARAM, next);
    startTransition(() => {
      router.push(`${pathname}?${params.toString()}`);
    });
  }

  return (
    <span className="inline-flex items-center gap-1.5">
      <select
        aria-label="Select Stellar network"
        aria-busy={pending}
        value={selected}
        onChange={handleChange}
        disabled={pending}
        className="text-xs font-mono bg-transparent border border-prism-border rounded px-1.5 py-0.5 text-prism-muted hover:text-prism-strong focus:outline-none cursor-pointer disabled:cursor-wait disabled:opacity-60"
      >
        {NETWORKS.map((network) => (
          <option key={network} value={network}>
            {network}
          </option>
        ))}
      </select>
      {pending && (
        <span
          role="status"
          className="inline-flex items-center gap-1 text-xs font-mono text-prism-muted"
        >
          <span
            aria-hidden="true"
            className="h-3 w-3 animate-spin rounded-full border-2 border-prism-border border-t-prism-accent"
          />
          <span className="sr-only sm:not-sr-only">Switching network…</span>
        </span>
      )}
      {!pending && selected !== current && (
        <span role="status" className="text-xs text-prism-red">
          Showing {current} data
        </span>
      )}
    </span>
  );
}
