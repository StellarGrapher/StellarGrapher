import { headers } from "next/headers";
import { REQUEST_ID_HEADER } from "./request-id";

/** The ID middleware gave the request being served, if there is one. */
function currentRequestId(): string | null {
  try {
    return headers().get(REQUEST_ID_HEADER);
  } catch {
    // Not serving a request (startup, background work, tests).
    return null;
  }
}

function write(level: "warn" | "error", message: string, ...details: unknown[]) {
  console[level](`[req:${currentRequestId() ?? "-"}] ${message}`, ...details);
}

/**
 * One JSON object per line, shaped like the indexer's logs (indexer/src/logger.ts)
 * so an aggregator can query the fields of both.
 */
function writeEvent(level: "info" | "warn", msg: string, fields: Record<string, unknown>) {
  console[level](
    JSON.stringify({
      level,
      timestamp: new Date().toISOString(),
      service: "frontend",
      requestId: currentRequestId(),
      msg,
      ...fields,
    })
  );
}

/**
 * Server-side logging. Messages are prefixed with the request ID; events are
 * JSON lines that carry it as `requestId`.
 */
export const logger = {
  warn: (message: string, ...details: unknown[]) => write("warn", message, ...details),
  error: (message: string, ...details: unknown[]) => write("error", message, ...details),
  event: writeEvent,
};
