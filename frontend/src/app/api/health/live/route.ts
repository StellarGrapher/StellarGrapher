import { NextResponse } from "next/server";
import { apiRoute, methodNotAllowed } from "@/lib/api-route";

export const dynamic = "force-dynamic";

/**
 * Liveness: 200 whenever the process can answer at all. It checks no upstream,
 * because restarting Prism can't fix one that is down.
 */
export const GET = apiRoute(async () =>
  NextResponse.json({ status: "ok" }, { headers: { "Cache-Control": "no-store" } })
);

export const { POST, PUT, PATCH, DELETE } = {
  POST: methodNotAllowed("GET, OPTIONS"),
  PUT: methodNotAllowed("GET, OPTIONS"),
  PATCH: methodNotAllowed("GET, OPTIONS"),
  DELETE: methodNotAllowed("GET, OPTIONS"),
};
