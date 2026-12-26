import { NextResponse } from "next/server";
import { apiRoute } from "@/lib/api-route";
import { getContractTtls } from "@/lib/soroban";
import { rateLimitRequest } from "@/lib/rate-limit";
import { MAX_TTL_IDS } from "@/lib/ttl";
import { apiError } from "@/lib/api-error";

export const dynamic = "force-dynamic";

export const GET = apiRoute(async (req: Request) => {
  const limited = rateLimitRequest(req, { scope: "contract-ttls" });
  if (limited) return limited;

  const ids = (new URL(req.url).searchParams.get("ids") ?? "").split(",").filter(Boolean);
  if (ids.length > MAX_TTL_IDS) {
    return apiError(400, "INVALID_PARAMETER", `At most ${MAX_TTL_IDS} contract IDs`);
  }
  return NextResponse.json({ ttls: await getContractTtls(ids) });
});
