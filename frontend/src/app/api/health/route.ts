import { NextResponse } from "next/server";
import { getHealthReport } from "@/lib/health";
import { apiRoute, methodNotAllowed } from "@/lib/api-route";

export const dynamic = "force-dynamic";

/**
 * The readiness report under its original path; new setups should probe
 * /api/health/ready and /api/health/live. 200 when every configured component
 * answers, 503 otherwise, with the same body shape.
 */
export const GET = apiRoute(async () => {
  const report = await getHealthReport();
  return NextResponse.json(report, {
    status: report.status === "ok" ? 200 : 503,
    headers: { "Cache-Control": "no-store" },
  });
});

export const { POST, PUT, PATCH, DELETE } = {
  POST: methodNotAllowed("GET, OPTIONS"),
  PUT: methodNotAllowed("GET, OPTIONS"),
  PATCH: methodNotAllowed("GET, OPTIONS"),
  DELETE: methodNotAllowed("GET, OPTIONS"),
};
