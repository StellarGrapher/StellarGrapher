"use client";

import { useEffect, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import CopyButton from "./CopyButton";
import type { StellarNetwork } from "@/lib/config";
import { networkLink, selectedNetwork } from "@/lib/network-link";

interface Props {
  /** The network this deployment serves, used when the URL doesn't name one. */
  current: StellarNetwork;
  siteUrl: string;
}

/** Copies a public link to the current page that names the selected network. */
export default function NetworkLinkButton({ current, siteUrl }: Props) {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  // Only known in the browser; set after mount so the first render matches the server's.
  const [origin, setOrigin] = useState<string | null>(null);
  useEffect(() => setOrigin(window.location.origin), []);

  const network = selectedNetwork(search, current);
  return (
    <CopyButton
      value={networkLink(siteUrl, origin, pathname, search, network)}
      what={`public ${network} link`}
      text="Copy link"
    />
  );
}
