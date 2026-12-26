import Link from "./NetworkLink";
import type { InvocationHistoryItem } from "@/types";
import { shortHash } from "@/lib/format";
import EmptyState from "@/components/EmptyState";
import ErrorState from "@/components/ErrorState";
import RelativeTime from "@/components/RelativeTime";
import RetryButton from "@/components/RetryButton";
import Term from "@/components/Term";

const INVOKE_DOCS_URL =
  "https://developers.stellar.org/docs/build/guides/transactions/invoke-contract-tx-sdk";

interface Props {
  items: InvocationHistoryItem[];
  /** True when no indexer is configured, so the items come from recent RPC events. */
  derivedFromEvents: boolean;
  /** The active function-name filter, trimmed. Empty when no filter is applied. */
  filterQuery?: string;
}

export default function InvocationHistory({ items, derivedFromEvents, filterQuery = "" }: Props) {
  const notice = (
    <>
      <p className="text-xs text-prism-muted mb-3">
        Each invocation declares a <Term term="footprint">footprint</Term>. Open a transaction to see its
        resource usage.
      </p>
      {derivedFromEvents && (
        <p className="text-xs text-prism-muted mb-3">
          No indexer is configured, so these invocations are derived from the contract&apos;s recent events
          on the RPC node. A contract that emits no events won&apos;t appear here, and history only reaches
          back as far as the node&apos;s retention window.
        </p>
      )}
    </>
  );

  if (items.length === 0 && filterQuery !== "") {
    return (
      <>
        {notice}
        <EmptyState icon="search" title="No matching invocations">
          No loaded invocations have a function name containing &quot;{filterQuery}&quot;. Clear the filter to see
          all loaded invocations.
        </EmptyState>
      </>
    );
  }

  if (items.length === 0) {
    return (
      <>
        {notice}
        {error ? (
          errorBlock
        ) : (
          <EmptyState
            icon="invocations"
            title="No invocation history"
            action={{ label: "Invoke a contract", href: INVOKE_DOCS_URL }}
          >
            No recent invocations found. This contract may not emit events (invocation history is derived from
            them), or its recent activity may be outside the RPC node&apos;s retention window.
          </EmptyState>
        )}
      </>
    );
  }

  return (
    <>
      {notice}
      {errorBlock}
      <div className="space-y-2">
        {items.map((item) => (
          <Link
            key={item.txHash}
            href={`/tx/${item.txHash}`}
            className="flex items-center justify-between gap-3 rounded-lg border border-prism-border bg-prism-surface p-3 hover:border-prism-accent transition text-sm"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span
                className={`text-xs px-2 py-0.5 rounded font-mono shrink-0 ${
                  item.successful ? "bg-prism-green/20 text-prism-green" : "bg-prism-red/20 text-prism-red"
                }`}
              >
                <span aria-hidden="true">{item.successful ? "ok" : "fail"}</span>
                <span className="sr-only">{item.successful ? "Succeeded" : "Failed"}</span>
              </span>
              <span className="min-w-0 font-mono text-prism-accent truncate">{item.functionName ?? "(unknown fn)"}</span>
              <span className="text-prism-muted font-mono text-xs truncate hidden sm:inline">
                {shortHash(item.txHash)}
              </span>
            </div>
            <span className="text-prism-muted text-xs shrink-0">
              <RelativeTime iso={item.timestamp} />
            </span>
          </Link>
        ))}
      </div>
    </>
  );
}
