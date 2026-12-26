"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import RefreshButton from "./RefreshButton";

/** Manual counterpart of AutoRefresh: re-runs this route's server components now. */
export default function RouteRefreshButton({ what }: { what: string }) {
  const router = useRouter();
  const [refreshing, startTransition] = useTransition();

  return (
    <RefreshButton
      what={what}
      refreshing={refreshing}
      onRefresh={() => startTransition(() => router.refresh())}
    />
  );
}
