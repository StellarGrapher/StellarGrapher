import { apiError } from "./api-error";
import { compressResponse } from "./compression";
import { logger } from "./logger";

/**
 * Wrap a route handler so that anything it throws becomes a structured 500, and
 * large responses are compressed. `decorate` adds route-specific headers (CORS)
 * to the 500, which the handler never got the chance to do itself.
 */
export function apiRoute<Rest extends unknown[]>(
  handler: (req: Request, ...rest: Rest) => Promise<Response>,
  decorate?: (req: Request, res: ReturnType<typeof apiError>) => Response
) {
  return async (req: Request, ...rest: Rest): Promise<Response> => {
    let res: Response;
    try {
      if (req.signal.aborted) {
        const failure = apiError(499, "REQUEST_CANCELLED", "Request cancelled");
        return compressResponse(req, decorate ? decorate(req, failure) : failure);
      }

      res = await new Promise<Response>((resolve, reject) => {
        const onAbort = () => reject(new DOMException("Request cancelled", "AbortError"));
        req.signal.addEventListener("abort", onAbort, { once: true });
        Promise.resolve(handler(req, ...rest))
          .then((response) => resolve(response))
          .catch(reject)
          .finally(() => req.signal.removeEventListener("abort", onAbort));
      });
    } catch (err) {
      if (isAbortError(err) || req.signal.aborted) {
        const failure = apiError(499, "REQUEST_CANCELLED", "Request cancelled");
        res = decorate ? decorate(req, failure) : failure;
        return compressResponse(req, res);
      }
      if (isDatabaseTimeoutError(err)) {
        logger.warn(`[api] database query timeout for ${new URL(req.url).pathname}`);
        const failure = apiError(504, "DATABASE_TIMEOUT", "Database query timed out");
        res = decorate ? decorate(req, failure) : failure;
        return compressResponse(req, res);
      }
      logger.error(`[api] unhandled error for ${new URL(req.url).pathname}`, err);
      const failure = apiError(500, "INTERNAL_ERROR", "Internal server error");
      res = decorate ? decorate(req, failure) : failure;
    }
    return compressResponse(req, res);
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

/** A handler for the methods a route doesn't support; `allow` lists the ones it does. */
export function methodNotAllowed(allow: string) {
  return async () =>
    apiError(405, "METHOD_NOT_ALLOWED", `Method not allowed. Use ${allow}.`, {
      headers: { Allow: allow },
    });
}
