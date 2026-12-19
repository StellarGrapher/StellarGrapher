import Link from "./NetworkLink";

export type EmptyStateIcon = "storage" | "events" | "invocations" | "search";

const ICON_PATHS: Record<EmptyStateIcon, string> = {
  storage:
    "M4 6c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3zm0 0v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3",
  events: "M13 2 4 14h7l-1 8 9-12h-7l1-8z",
  invocations: "M12 7v5l3 2m6-2a9 9 0 1 1-18 0 9 9 0 0 1 18 0z",
  search: "m21 21-4.3-4.3M18 11a7 7 0 1 1-14 0 7 7 0 0 1 14 0z",
};

interface Props {
  icon: EmptyStateIcon;
  title: string;
  /** A short explanation of why there is nothing to show. */
  children: React.ReactNode;
  /** Where to go next. Absolute URLs open in a new tab. */
  action?: { label: string; href: string };
}

/** What a list or a section shows when it has nothing to display. */
export default function EmptyState({ icon, title, children, action }: Props) {
  const actionClass = "mt-3 inline-block text-sm font-medium text-prism-accent hover:underline";

  return (
    <div className="flex flex-col items-center rounded-xl border border-dashed border-prism-border bg-prism-surface px-6 py-8 text-center">
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="mb-3 h-10 w-10 text-prism-muted"
      >
        <path d={ICON_PATHS[icon]} />
      </svg>
      <p className="mb-1 text-sm font-semibold text-prism-strong break-all">{title}</p>
      <p className="max-w-md text-sm text-prism-muted">{children}</p>
      {action &&
        (action.href.startsWith("http") ? (
          <a href={action.href} target="_blank" rel="noopener noreferrer" className={actionClass}>
            {action.label} &rarr;
          </a>
        ) : (
          <Link href={action.href} className={actionClass}>
            {action.label} &rarr;
          </Link>
        ))}
    </div>
  );
}
