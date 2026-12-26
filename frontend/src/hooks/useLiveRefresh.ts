import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Polls `load` every `intervalMs` and lets the user trigger it too. Both share
 * one request at a time, so an older response can't overwrite a newer one.
 * `refreshing` covers only manual refreshes, which keeps the control from
 * flickering on every poll. `load` must be stable and handle its own errors.
 */
export function useLiveRefresh(load: () => Promise<void>, intervalMs: number) {
  const [refreshing, setRefreshing] = useState(false);
  const inFlight = useRef<Promise<void> | null>(null);

  const poll = useCallback(() => {
    inFlight.current ??= load().finally(() => {
      inFlight.current = null;
    });
    return inFlight.current;
  }, [load]);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await poll();
    } finally {
      setRefreshing(false);
    }
  }, [poll]);

  useEffect(() => {
    const id = setInterval(poll, intervalMs);
    return () => clearInterval(id);
  }, [poll, intervalMs]);

  return { poll, refresh, refreshing };
}
