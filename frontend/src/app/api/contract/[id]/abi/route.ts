import { NextResponse } from "next/server";
import { getContractInfo, getContractWasmInfo } from "@/lib/soroban";
import { rateLimitRequest } from "@/lib/rate-limit";
import { apiError } from "@/lib/api-error";
import { rpcFailureResponse } from "@/lib/upstream-error";
import { apiRoute, methodNotAllowed } from "@/lib/api-route";
import { toContractAbi } from "@/lib/contract-abi";
import { cacheHeaders, ledgerEtag, notModified } from "@/lib/http-cache";

export const dynamic = "force-dynamic";

interface Params { params: { id: string } }

function noSpec() {
  return apiError(404, "NO_CONTRACT_SPEC", "This contract has no spec section");
}

export const GET = apiRoute(async (req: Request, { params }: Params) => {
  const limited = rateLimitRequest(req, { scope: "contract-abi" });
  if (limited) return limited;

  let info: Awaited<ReturnType<typeof getContractInfo>>;
  try {
    info = await getContractInfo(params.id);
  } catch (err) {
    const failure = rpcFailureResponse(err);
    if (failure) return failure;
    throw err;
  }

  if (!info) {
    return apiError(404, "CONTRACT_NOT_FOUND", "Contract not found");
  }
  // Stellar Asset Contracts are built into the protocol: no WASM, so no spec.
  if (info.executable !== "wasm") return noSpec();

  const seq = info.lastModifiedLedgerSeq;
  const etag = seq === undefined ? null : ledgerEtag("abi", seq);
  const unchanged = etag && notModified(req, etag);
  if (unchanged) return unchanged;

  // Read the cache age before the lookup, which may refill the cache.
  const ageSeconds = info.wasmHash ? wasmAbiCacheAgeSeconds(info.wasmHash) : null;
  const wasm = await getContractWasmInfo(params.id);
  if (!wasm) return apiError(502, "UPSTREAM_ERROR", "Could not fetch WASM bytecode");
  if (!wasm.hasSpec) return noSpec();

  return NextResponse.json(toContractAbi(wasm), { headers: etag ? cacheHeaders(etag, ageSeconds) : undefined });
});

export const { POST, PUT, PATCH, DELETE } = {
  POST: methodNotAllowed("GET, OPTIONS"),
  PUT: methodNotAllowed("GET, OPTIONS"),
  PATCH: methodNotAllowed("GET, OPTIONS"),
  DELETE: methodNotAllowed("GET, OPTIONS"),
};
