import { NextResponse } from "next/server";

/** Every code the API can return. Documented in docs/api-reference.md. */
export type ApiErrorCode =
  | "MISSING_PARAMETER"
  | "INVALID_PARAMETER"
  | "INVALID_LEDGER_SEQUENCE"
  | "INVALID_CURSOR"
<<<<<<< HEAD
=======
  | "INVALID_RANGE"
>>>>>>> origin/main
  | "INVALID_SORT"
  | "INVALID_JSON"
  | "INVALID_ARGUMENTS"
  | "INVALID_STORAGE_KEY"
  | "NOT_A_WASM_CONTRACT"
  | "NOT_FOUND"
<<<<<<< HEAD
=======
  | "ACCOUNT_NOT_FOUND"
>>>>>>> origin/main
  | "CONTRACT_NOT_FOUND"
  | "NO_CONTRACT_SPEC"
  | "TRANSACTION_NOT_FOUND"
  | "LEDGER_NOT_FOUND"
  | "STORAGE_ENTRY_NOT_FOUND"
<<<<<<< HEAD
  | "METHOD_NOT_ALLOWED"
  | "PAYLOAD_TOO_LARGE"
  | "RATE_LIMITED"
  | "INTERNAL_ERROR"
  | "INDEXER_NOT_CONFIGURED"
  | "RPC_UNREACHABLE"
  | "UPSTREAM_ERROR";
=======
  | "EVENTS_UNAVAILABLE"
  | "METHOD_NOT_ALLOWED"
  | "PAYLOAD_TOO_LARGE"
  | "RATE_LIMITED"
  | "DATABASE_TIMEOUT"
  | "REQUEST_CANCELLED"
  | "INTERNAL_ERROR"
  | "INDEXER_NOT_CONFIGURED"
  | "RPC_UNREACHABLE"
  | "UPSTREAM_ERROR"
  | "UPSTREAM_BUSY";
>>>>>>> origin/main

/** The body of every 4xx and 5xx response. */
export interface ApiErrorBody {
  error: {
    code: ApiErrorCode;
    message: string;
    details?: Record<string, unknown>;
  };
}

<<<<<<< HEAD
=======
const MAX_PROVIDER_ERROR_LENGTH = 300;

/** Remove provider credentials and bound text that can be returned to API callers. */
export function redactProviderError(error: unknown): string {
  if (error instanceof Error) return redactProviderErrorText(error.message);
  if (typeof error === "string") return redactProviderErrorText(error);
  return "Provider request failed";
}

export function redactProviderErrorText(text: string): string {
  const redacted = text
    .replace(/(https?:\/\/)[^\s/@]+:[^\s/@]+@/gi, "$1[redacted]@")
    .replace(/(\b(?:bearer|authorization|api[_-]?key|token|secret|password)\b\s*[:=]?\s*)[^\s,&]+/gi, "$1[redacted]")
    .replace(/([?&](?:api[_-]?key|token|auth|secret|password)=)[^&#\s]+/gi, "$1[redacted]")
    .replace(/([?&](?:x-api-key|access[_-]?token)=)[^&#\s]+/gi, "$1[redacted]")
    .replace(/\/{3,}/g, "//")
    .trim();

  if (!redacted) return "Provider request failed";
  return redacted.length > MAX_PROVIDER_ERROR_LENGTH
    ? `${redacted.slice(0, MAX_PROVIDER_ERROR_LENGTH - 1)}…`
    : redacted;
}

/** Return provider origin metadata without credentials, query strings or paths. */
export function safeProviderUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  try {
    const url = new URL(raw);
    return url.protocol === "http:" || url.protocol === "https:"
      ? url.origin
      : null;
  } catch {
    return null;
  }
}

>>>>>>> origin/main
/** Build a structured error response. */
export function apiError(
  status: number,
  code: ApiErrorCode,
  message: string,
  { details, headers }: { details?: Record<string, unknown>; headers?: Record<string, string> } = {}
): NextResponse<ApiErrorBody> {
  return NextResponse.json(
    { error: { code, message, ...(details ? { details } : {}) } },
<<<<<<< HEAD
    { status, headers }
=======
    { status, headers: { "Cache-Control": "no-store", ...headers } }
>>>>>>> origin/main
  );
}
