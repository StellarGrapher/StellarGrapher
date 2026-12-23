import RelativeTime from "@/components/RelativeTime";

const SOURCE_LABELS = {
  rpc: "Soroban RPC node",
  horizon: "Horizon API",
  indexer: "Prism indexer",
} as const;

interface Props {
  source: keyof typeof SOURCE_LABELS;
  /** ISO time the data was fetched. Pages render per request, so this is the time of the request. */
  fetchedAt: string;
}

/** Names where a data section came from and when it was fetched. */
export default function DataSourceNote({ source, fetchedAt }: Props) {
  return (
    <p className="text-xs text-prism-muted mb-3">
      Source: {SOURCE_LABELS[source]} · Fetched <RelativeTime iso={fetchedAt} />
    </p>
  );
}
