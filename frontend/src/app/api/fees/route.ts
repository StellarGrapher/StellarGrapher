import { NextResponse } from "next/server";
import { apiRoute } from "@/lib/api-route";
import { getRecentFees } from "@/lib/horizon";
import { rateLimitRequest } from "@/lib/rate-limit";
import { apiError } from "@/lib/api-error";

export const dynamic = "force-dynamic";

export const GET = apiRoute(async (req: Request) => {
  // The stats page polls every 6 s, and clients can share one bucket.
  const limited = rateLimitRequest(req, { scope: "fees", max: 120 });
  if (limited) return limited;

  try {
    return NextResponse.json(await getRecentFees());
  } catch {
    return apiError(502, "UPSTREAM_ERROR", "Couldn't load recent fees");
  }
});
