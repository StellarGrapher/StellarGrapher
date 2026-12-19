import { AsyncLocalStorage } from "node:async_hooks";

export type Upstream = "Horizon" | "Soroban RPC";

/** Longest wait honoured, so one odd header can't cut an upstream off for hours. */
export const MAX_RETRY_AFTER_SECONDS = 300;

/** When each upstream may be called again, in epoch milliseconds. In memory, per process. */
const retryAt = new Map<Upstream, number>();

/**
 * The longest wait met while serving the current API request. Kept apart from
 * the errors themselves because the SDK and several lookups replace a throttled
 * call with a generic "not found".
 */
const currentRequest = new AsyncLocalStorage<{ retryAfter?: number }>();

/** An upstream sent `Retry-After`, and that time hasn't passed yet. */
export class UpstreamBusyError extends Error {
  constructor(
    readonly upstream: Upstream,
    /** Seconds left to wait. */
    readonly retryAfter: number
  ) {
    super(`${upstream} asked Prism to wait ${retryAfter} s before retrying`);
    this.name = "UpstreamBusyError";
  }
}

/**
 * Seconds to wait according to a `Retry-After` value, which is either a number
 * of seconds or an HTTP date. Null when it is missing, malformed or already past.
 */
export function parseRetryAfter(value: string | null | undefined): number | null {
  const raw = value?.trim();
  if (!raw) return null;
  let seconds: number;
  if (/^\d+$/.test(raw)) {
    seconds = Number(raw);
  } else if (/^[A-Za-z]{3,9},? /.test(raw)) {
    seconds = Math.ceil((Date.parse(raw) - Date.now()) / 1000);
  } else {
    return null;
  }
  return seconds > 0 ? Math.min(seconds, MAX_RETRY_AFTER_SECONDS) : null;
}

/** The error to throw instead of calling an upstream that is still waiting, or null to go ahead. */
export function upstreamBusy(upstream: Upstream): UpstreamBusyError | null {
  const remainingMs = (retryAt.get(upstream) ?? 0) - Date.now();
  if (remainingMs <= 0) return null;
  const retryAfter = Math.ceil(remainingMs / 1000);
  const request = currentRequest.getStore();
  if (request) request.retryAfter = Math.max(request.retryAfter ?? 0, retryAfter);
  return new UpstreamBusyError(upstream, retryAfter);
}

/**
 * Remember the `Retry-After` of a 429 or 503 so later calls hold off. Returns
 * the matching error, or null when the upstream didn't ask for a wait.
 */
export function noteUpstreamFailure(
  upstream: Upstream,
  res: { status: number; headers?: Headers } | undefined
): UpstreamBusyError | null {
  if (res?.status !== 429 && res?.status !== 503) return null;
  const seconds = parseRetryAfter(res.headers?.get("retry-after"));
  if (seconds === null) return null;
  // Concurrent calls can each be told to wait; the longest one counts.
  retryAt.set(upstream, Math.max(retryAt.get(upstream) ?? 0, Date.now() + seconds * 1000));
  return upstreamBusy(upstream);
}

/** Run `fn`, reporting the longest upstream wait it ran into, if any. */
export async function trackUpstreamRetry<T>(
  fn: () => Promise<T>
): Promise<{ result: T; retryAfter?: number }> {
  const request: { retryAfter?: number } = {};
  const result = await currentRequest.run(request, fn);
  return { result, retryAfter: request.retryAfter };
}

/** Exported for testing only — forgets every pending wait. */
export function _clearUpstreamRetryForTesting(): void {
  retryAt.clear();
}
