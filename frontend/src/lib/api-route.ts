import { apiError } from "./api-error";
import { compressResponse } from "./compression";
<<<<<<< HEAD
=======
import { logger } from "./logger";
import { trackUpstreamRetry } from "./upstream-retry";

/** Statuses a handler answers with when an upstream call it needed was refused. */
const UPSTREAM_FAILURE_STATUSES = [404, 500, 502];

/**
 * Pass an upstream's wait on to the caller. Replaces the handler's own failure,
 * which may wrongly say the record doesn't exist, and keeps its headers (CORS).
 */
function upstreamBusyResponse(failure: Response, retryAfter: number): Response {
  const headers: Record<string, string> = {};
  failure.headers.forEach((value, name) => {
    headers[name] = value;
  });
  return apiError(503, "UPSTREAM_BUSY", "An upstream node asked Prism to wait. Try again shortly.", {
    details: { retryAfter },
    headers: { ...headers, "Retry-After": String(retryAfter) },
  });
}
>>>>>>> origin/main

/**
 * Wrap a route handler so that anything it throws becomes a structured 500, and
 * large responses are compressed. `decorate` adds route-specific headers (CORS)
<<<<<<< HEAD
 * to the 500, which the handler never got the chance to do itself.
=======
 * to the 500, which the handler never got the chance to do itself. A failure
 * caused by an upstream's `Retry-After` becomes a 503 with the same header.
>>>>>>> origin/main
 */
export function apiRoute<Rest extends unknown[]>(
  handler: (req: Request, ...rest: Rest) => Promise<Response>,
  decorate?: (req: Request, res: ReturnType<typeof apiError>) => Response
) {
  return async (req: Request, ...rest: Rest): Promise<Response> => {
<<<<<<< HEAD
    let res: Response;
    try {
      res = await handler(req, ...rest);
    } catch (err) {
      console.error(`[api] unhandled error for ${new URL(req.url).pathname}`, err);
      const failure = apiError(500, "INTERNAL_ERROR", "Internal server error");
      res = decorate ? decorate(req, failure) : failure;
    }
    return compressResponse(req, res);
  };
}

=======
    const { result: res, retryAfter } = await trackUpstreamRetry(async () => {
      try {
        return await handler(req, ...rest);
      } catch (err) {
        logger.error(`[api] unhandled error for ${new URL(req.url).pathname}`, err);
        const failure = apiError(500, "INTERNAL_ERROR", "Internal server error");
        return decorate ? decorate(req, failure) : failure;
      }
    });
    const busy = retryAfter !== undefined && UPSTREAM_FAILURE_STATUSES.includes(res.status);
    return compressResponse(req, busy ? upstreamBusyResponse(res, retryAfter) : res);
  };
}

export function isAbortError(error: unknown): boolean {
  return (
    (error instanceof DOMException && error.name === "AbortError") ||
    (error instanceof Error && (
      error.name === "AbortError" ||
      /request.*cancel|cancel.*request|aborted/i.test(error.message)
    ))
  );
}

export function isDatabaseTimeoutError(error: unknown): boolean {
  if (!error) return false;
  const record = error as { code?: unknown; name?: unknown; message?: unknown };
  if (record.code === "57014" || record.code === "QUERY_TIMEOUT") return true;
  const name = typeof record.name === "string" ? record.name : "";
  const message = typeof record.message === "string" ? record.message : String(error);
  return /timeout/i.test(name) || /statement timeout|query timeout|canceling statement due to statement timeout/i.test(message);
}

/** Race a downstream operation so an aborted client request fails promptly. */
export function abortable<T>(request: Request, operation: Promise<T>): Promise<T> {
  if (request.signal.aborted) return Promise.reject(new DOMException("Request cancelled", "AbortError"));
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(new DOMException("Request cancelled", "AbortError"));
    request.signal.addEventListener("abort", onAbort, { once: true });
    operation.then(resolve, reject).finally(() => {
      request.signal.removeEventListener("abort", onAbort);
    });
  });
}

>>>>>>> origin/main
/** A handler for the methods a route doesn't support; `allow` lists the ones it does. */
export function methodNotAllowed(allow: string) {
  return async () =>
    apiError(405, "METHOD_NOT_ALLOWED", `Method not allowed. Use ${allow}.`, {
      headers: { Allow: allow },
    });
}
