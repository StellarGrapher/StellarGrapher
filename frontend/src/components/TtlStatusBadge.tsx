import { ttlStatus } from "@/lib/ttl";

const TONES = {
  green: "bg-green-700",
  orange: "bg-orange-700",
  red: "bg-red-600",
};

/** Coloured TTL status for a contract card. Renders nothing when the TTL is unknown. */
export default function TtlStatusBadge({ ttl }: { ttl: number | null | undefined }) {
  if (ttl == null) return null;
  const { label, tone } = ttlStatus(ttl);
  return (
    <span
      className={`shrink-0 whitespace-nowrap rounded px-2 py-0.5 text-xs font-semibold text-white ${TONES[tone]}`}
      title={ttl <= 0 ? "TTL has run out" : `${ttl.toLocaleString("en-US")} ledgers remaining`}
    >
      {label}
    </span>
  );
}
