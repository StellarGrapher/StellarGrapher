// Kept free of server imports so client components can use it.

/** The human-readable message of an API error body, or null when there isn't one. */
export function apiErrorMessage(body: unknown): string | null {
  const error = (body as { error?: unknown } | null | undefined)?.error;
  const message = (error as { message?: unknown } | null | undefined)?.message;
  return typeof message === "string" && message ? message : null;
}
