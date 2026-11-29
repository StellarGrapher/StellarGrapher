import { NextResponse } from "next/server";
import { getFullStorageEntries } from "@/lib/soroban";
import { isIndexerConfigured } from "@/lib/indexed-db";
import { rateLimitRequest } from "@/lib/rate-limit";
import { isValidContractId } from "@/lib/route-params";
import { apiError } from "@/lib/api-error";
import { apiRoute, methodNotAllowed } from "@/lib/api-route";

export const dynamic = "force-dynamic";

interface Params { params: { id: string } }

export const GET = apiRoute(async (req: Request, { params }: Params) => {
  const limited = rateLimitRequest(req, { scope: "contract-storage-full" });
  if (limited) return limited;

  if (!isValidContractId(params.id)) {
    return NextResponse.json({ error: "Invalid contract ID format" }, { status: 400 });
  }

  if (!isIndexerConfigured()) {
    return apiError(
      501,
      "INDEXER_NOT_CONFIGURED",
      "No indexer configured for this deployment — full storage enumeration isn't available."
    );
  }

  const entries = await getFullStorageEntries(params.id);
  return NextResponse.json({ entries });
});

export const { POST, PUT, PATCH, DELETE } = {
  POST: methodNotAllowed("GET, OPTIONS"),
  PUT: methodNotAllowed("GET, OPTIONS"),
  PATCH: methodNotAllowed("GET, OPTIONS"),
  DELETE: methodNotAllowed("GET, OPTIONS"),
};
