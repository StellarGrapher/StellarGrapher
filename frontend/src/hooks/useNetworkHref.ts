"use client";

import { useCallback } from "react";
import { useSearchParams } from "next/navigation";
import { NETWORK_PARAM, withNetwork } from "@/lib/network-param";

/** Returns a function that adds the current `?network=` selection to an in-app href. */
export function useNetworkHref(): (href: string) => string {
  // Null when rendered outside the App Router, as component tests do.
  const network = useSearchParams()?.get(NETWORK_PARAM);
  return useCallback((href: string) => withNetwork(href, network), [network]);
}
