import { logger } from "./logger";

export type Upstream = "horizon" | "soroban-rpc";

/** `not_found` is an ordinary answer, so only `error` means the upstream failed. */
export type UpstreamOutcome = "ok" | "not_found" | "error";

/** The HTTP status of a thrown error, when the upstream got as far as sending one. */
function statusOf(error: unknown): number | undefined {
  return (error as { response?: { status?: number } } | null)?.response?.status;
}

/** Soroban RPC reports its own failures inside a 200 response. */
function hasRpcError(response: object): boolean {
  const data = (response as { data?: unknown }).data;
  return typeof data === "object" && data !== null && "error" in data;
}

function outcomeOf(response: { status: number }): UpstreamOutcome {
  if (response.status === 404) return "not_found";
  return response.status >= 400 || hasRpcError(response) ? "error" : "ok";
}

/**
 * Run one request to Horizon or the Soroban RPC node and log how long it took
 * as a structured line. The result, or the error, passes through untouched.
 * `operation` is the Horizon path or the RPC method; never pass a full URL,
 * which can hold credentials.
 */
export async function timeUpstream<R extends { status: number }>(
  upstream: Upstream,
  operation: string,
  request: () => Promise<R>
): Promise<R> {
  const startedAt = performance.now();
  const record = (outcome: UpstreamOutcome, status: number | undefined, error?: string) =>
    logger.event(outcome === "error" ? "warn" : "info", "upstream request", {
      upstream,
      operation,
      outcome,
      status: status ?? null,
      durationMs: Math.round(performance.now() - startedAt),
      ...(error ? { error } : {}),
    });

  try {
    const response = await request();
    record(outcomeOf(response), response.status);
    return response;
  } catch (error) {
    // The name alone: a message can quote the endpoint's URL.
    record("error", statusOf(error), error instanceof Error ? error.name : "unknown");
    throw error;
  }
}
