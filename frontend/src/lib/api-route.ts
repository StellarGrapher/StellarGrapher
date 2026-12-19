import { apiError } from "./api-error";
import { compressResponse } from "./compression";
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

/**
 * Wrap a route handler so that anything it throws becomes a structured 500, and
 * large responses are compressed. `decorate` adds route-specific headers (CORS)
 * to the 500, which the handler never got the chance to do itself. A failure
 * caused by an upstream's `Retry-After` becomes a 503 with the same header.
 */
export function apiRoute<Rest extends unknown[]>(
  handler: (req: Request, ...rest: Rest) => Promise<Response>,
  decorate?: (req: Request, res: ReturnType<typeof apiError>) => Response
) {
  return async (req: Request, ...rest: Rest): Promise<Response> => {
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

/** A handler for the methods a route doesn't support; `allow` lists the ones it does. */
export function methodNotAllowed(allow: string) {
  return async () =>
    apiError(405, "METHOD_NOT_ALLOWED", `Method not allowed. Use ${allow}.`, {
      headers: { Allow: allow },
    });
}
