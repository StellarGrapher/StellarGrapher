"use client";

interface Props {
  /** What is refreshed, e.g. "events". Completes the accessible name. */
  what: string;
  refreshing: boolean;
  onRefresh: () => void;
}

/** Fetches a live panel's data now instead of at its next automatic update. */
export default function RefreshButton({ what, refreshing, onRefresh }: Props) {
  // aria-disabled rather than disabled, so a keyboard user keeps focus on the
  // button while the request runs.
  return (
    <button
      type="button"
      aria-label={refreshing ? `Refreshing… ${what}` : `Refresh ${what}`}
      aria-disabled={refreshing}
      onClick={() => {
        if (!refreshing) onRefresh();
      }}
      className="shrink-0 rounded border border-prism-border px-2 py-1 text-xs text-prism-muted hover:text-prism-strong aria-disabled:cursor-default aria-disabled:opacity-50 print:hidden"
    >
      {refreshing ? "Refreshing…" : "Refresh"}
    </button>
  );
}
