"use client";

import Link from "next/link";
import type { ComponentProps } from "react";
import { useNetworkHref } from "@/hooks/useNetworkHref";

type Props = Omit<ComponentProps<typeof Link>, "href"> & { href: string };

/** next/link for in-app pages, keeping the selected network in the URL. */
export default function NetworkLink({ href, ...props }: Props) {
  const networkHref = useNetworkHref();
  return <Link {...props} href={networkHref(href)} />;
}
