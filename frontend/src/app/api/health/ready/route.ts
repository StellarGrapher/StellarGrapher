import { NextResponse } from "next/server";
import { getHealthReport } from "@/lib/health";
import { apiRoute, methodNotAllowed } from "@/lib/api-route";

export const dynamic = "force-dynamic";

/**
 * Readiness: 200 when every configured component answers, 503 otherwise. The
 * database only counts when an indexer is configured.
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
