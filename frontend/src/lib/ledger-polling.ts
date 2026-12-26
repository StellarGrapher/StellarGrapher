/** The slowest a hidden tab polls. */
export const MAX_HIDDEN_INTERVAL_MS = 5 * 60_000;

type VisibilitySource = Pick<Document, "hidden" | "addEventListener" | "removeEventListener">;

/**
 * Call `poll` every `intervalMs` while the tab is visible. While it is hidden
 * the delay doubles after each poll, up to MAX_HIDDEN_INTERVAL_MS. Coming back
 * restores the normal pace, polling at once if the data is older than
 * `intervalMs`. Returns a function that stops polling.
 */
export function startLedgerPolling(
  poll: () => void,
  intervalMs: number,
  doc: VisibilitySource = document
): () => void {
  let delay = intervalMs;
  let lastPoll = Date.now();
  let timer: ReturnType<typeof setTimeout>;

  function run() {
    lastPoll = Date.now();
    poll();
    delay = doc.hidden ? Math.max(intervalMs, Math.min(delay * 2, MAX_HIDDEN_INTERVAL_MS)) : intervalMs;
    timer = setTimeout(run, delay);
  }

  function onVisibilityChange() {
    if (doc.hidden) return;
    clearTimeout(timer);
    const remaining = intervalMs - (Date.now() - lastPoll);
    if (remaining > 0) timer = setTimeout(run, remaining);
    else run();
  }

  timer = setTimeout(run, delay);
  doc.addEventListener("visibilitychange", onVisibilityChange);
  return () => {
    clearTimeout(timer);
    doc.removeEventListener("visibilitychange", onVisibilityChange);
  };
}
