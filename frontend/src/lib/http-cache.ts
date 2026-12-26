/** Ledger-bound data can change with the next ledger, which closes about every 6 seconds. */
export const LEDGER_CACHE_CONTROL = "public, max-age=6";

/**
 * A weak ETag built from the ledger sequences that version a response. Weak,
 * because compression changes the bytes without changing the data.
 */
export function ledgerEtag(kind: string, ...ledgers: (number | undefined)[]): string {
  return `W/"${[kind, ...ledgers.map((ledger) => ledger ?? "x")].join("-")}"`;
}

/**
 * Headers for a cacheable 200. `ageSeconds` is how long the body sat in a
 * server-side cache (RFC 9111 `Age`). Omit it for a body built for this request.
 */
export function cacheHeaders(etag: string, ageSeconds?: number | null): Record<string, string> {
  const headers: Record<string, string> = { ETag: etag, "Cache-Control": LEDGER_CACHE_CONTROL };
  if (ageSeconds != null) headers.Age = String(Math.max(0, Math.floor(ageSeconds)));
  return headers;
}

<<<<<<< HEAD
=======
/** Whether `If-None-Match` names this ETag, using the weak comparison RFC 9110 requires. */
export function matchesEtag(ifNoneMatch: string | null, etag: string): boolean {
  if (!ifNoneMatch) return false;

  const opaque = (tag: string) => tag.trim().replace(/^W\//, "");
  return ifNoneMatch.split(",").some((tag) => {
    const trimmed = tag.trim();
    return trimmed === "*" || opaque(trimmed) === opaque(etag);
  });
}

>>>>>>> origin/main
/**
 * ETag for a contract's WASM response. The upload ledger alone could repeat
 * (a contract upgraded between two WASMs uploaded in one ledger), so the hash
 * is included. Weak, because compressed and plain bodies share it.
 */
export function wasmEtag(uploadLedger: number, wasmHash: string): string {
  return `W/"${uploadLedger}-${wasmHash.slice(0, 16)}"`;
}

/** The 304 to send when the client already holds this version, otherwise null. */
export function notModified(req: Request, etag: string): Response | null {
  if (!matchesEtag(req.headers.get("if-none-match"), etag)) return null;
  return new Response(null, { status: 304, headers: cacheHeaders(etag) });
}
