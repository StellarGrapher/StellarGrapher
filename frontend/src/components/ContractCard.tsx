import Link from "./NetworkLink";
import TtlStatusBadge from "./TtlStatusBadge";
import { shortHash } from "@/lib/format";

interface Props {
  contractId: string;
  ttl?: number;
  /** Secondary line, e.g. the deployment ledger. */
  detail?: string;
}

/** One contract in a list, with its TTL status at a glance. */
export default function ContractCard({ contractId, ttl, detail }: Props) {
  return (
    <Link
      href={`/contract/${encodeURIComponent(contractId)}`}
      className="flex items-center justify-between gap-3 rounded-lg border border-prism-border bg-prism-surface p-3 text-sm hover:border-prism-accent transition"
    >
      <div className="min-w-0">
        <p className="truncate font-mono text-prism-accent" title={contractId}>
          {shortHash(contractId, 8)}
        </p>
        {detail && <p className="text-xs text-prism-muted">{detail}</p>}
      </div>
      <TtlStatusBadge ttl={ttl} />
    </Link>
  );
}
