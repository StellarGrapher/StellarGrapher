import { NextResponse } from "next/server";
import { getIndexedAccountContracts } from "@/lib/indexed-db";
import { parsePageRequest } from "@/lib/history-cursor";
import { ACCOUNT_CONTRACT_PAGE_SIZE } from "@/lib/contract-lists";
import { rateLimitRequest } from "@/lib/rate-limit";
import { apiError } from "@/lib/api-error";
import { apiRoute, methodNotAllowed } from "@/lib/api-route";

export const dynamic = "force-dynamic";

interface Params { params: { id: string } }

export const GET = apiRoute(async (req: Request, { params }: Params) => {
  const limited = rateLimitRequest(req, { scope: "account-contracts" });
  if (limited) return limited;

  const request = parsePageRequest(new URL(req.url), ACCOUNT_CONTRACT_PAGE_SIZE);
  if (!request) return apiError(400, "INVALID_CURSOR", "Invalid cursor");

  const { items, nextCursor } = await getIndexedAccountContracts(params.id, request);
  return NextResponse.json({ contracts: items, nextCursor });
});

export const { POST, PUT, PATCH, DELETE } = {
  POST: methodNotAllowed("GET, OPTIONS"),
  PUT: methodNotAllowed("GET, OPTIONS"),
  PATCH: methodNotAllowed("GET, OPTIONS"),
  DELETE: methodNotAllowed("GET, OPTIONS"),
};
