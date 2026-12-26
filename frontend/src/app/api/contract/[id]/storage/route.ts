import { NextResponse } from "next/server";
import { lookupStorageEntry, parseStorageKeyInput, type StorageKeyKind } from "@/lib/soroban";
import { rateLimitRequest } from "@/lib/rate-limit";
<<<<<<< HEAD
import { apiError } from "@/lib/api-error";
=======
import { isValidContractId } from "@/lib/route-params";
import { apiError, redactProviderError } from "@/lib/api-error";
>>>>>>> origin/main
import { apiRoute, methodNotAllowed } from "@/lib/api-route";

export const dynamic = "force-dynamic";

interface Params { params: { id: string } }

const VALID_KINDS: StorageKeyKind[] = ["symbol", "string", "u32", "address"];

export const GET = apiRoute(async (req: Request, { params }: Params) => {
  const limited = rateLimitRequest(req, { scope: "contract-storage" });
  if (limited) return limited;

  if (!isValidContractId(params.id)) {
    return apiError(400, "INVALID_PARAMETER", "Invalid contract ID format");
  }

  const searchParams = new URL(req.url).searchParams;
  const key = searchParams.get("key");
  const kind = searchParams.get("kind") as StorageKeyKind | null;
  const durability = searchParams.get("durability") === "temporary" ? "temporary" : "persistent";

  if (!key) {
    return apiError(400, "MISSING_PARAMETER", "Missing required query param: key");
  }
  if (!kind || !VALID_KINDS.includes(kind)) {
    return apiError(400, "INVALID_PARAMETER", `kind must be one of: ${VALID_KINDS.join(", ")}`);
  }

  try {
    const scKey = parseStorageKeyInput(key, kind);
    const entry = await lookupStorageEntry(params.id, scKey, durability);
    if (!entry) {
      return apiError(404, "STORAGE_ENTRY_NOT_FOUND", "No entry found for that key");
    }
    return NextResponse.json(entry);
  } catch (err) {
<<<<<<< HEAD
    return apiError(400, "INVALID_STORAGE_KEY", err instanceof Error ? err.message : "Invalid key");
=======
    return apiError(400, "INVALID_STORAGE_KEY", redactProviderError(err));
>>>>>>> origin/main
  }
});

export const { POST, PUT, PATCH, DELETE } = {
  POST: methodNotAllowed("GET, OPTIONS"),
  PUT: methodNotAllowed("GET, OPTIONS"),
  PATCH: methodNotAllowed("GET, OPTIONS"),
  DELETE: methodNotAllowed("GET, OPTIONS"),
};
