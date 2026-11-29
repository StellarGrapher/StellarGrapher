import { NextResponse } from "next/server";
import { getRecentFees } from "@/lib/horizon";
import { rateLimitRequest } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  // The stats page polls every 6 s, and clients can share one bucket.
  const limited = rateLimitRequest(req, { scope: "fees", max: 120 });
  if (limited) return limited;

  try {
    return NextResponse.json(await getRecentFees());
  } catch {
    return NextResponse.json({ error: "Couldn't load recent fees" }, { status: 502 });
  }
}
