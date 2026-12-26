import type { KeyboardEvent } from "react";

/**
 * Arrow-key navigation for a list of rows. Attach to the list container as `onKeyDown` and
 * mark each row with `data-nav-item` (plus `tabIndex={-1}` if the row isn't otherwise focusable).
 * Rows keep their existing Tab behaviour; this only adds movement between rows.
 */
export function handleListArrowKeys(e: KeyboardEvent<HTMLElement>) {
  if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
  if (e.key !== "ArrowDown" && e.key !== "ArrowUp" && e.key !== "Home" && e.key !== "End") return;

  const rows = Array.from(e.currentTarget.querySelectorAll<HTMLElement>("[data-nav-item]"));
  const current = rows.findIndex((row) => row.contains(e.target as Node));
  if (current === -1) return;

  const last = rows.length - 1;
  const next =
    e.key === "ArrowDown"
      ? Math.min(current + 1, last)
      : e.key === "ArrowUp"
        ? Math.max(current - 1, 0)
        : e.key === "Home"
          ? 0
          : last;

  // Only take over the key when focus actually moves; at either end the page can still scroll.
  if (next === current) return;
  e.preventDefault();
  rows[next].focus();
}
