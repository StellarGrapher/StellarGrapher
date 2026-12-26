import { NextResponse } from "next/server";
import { runGraphql } from "@/lib/graphql";
import { isIndexerConfigured } from "@/lib/indexed-db";
import { rateLimitRequest } from "@/lib/rate-limit";
import { readCappedBody } from "@/lib/request-body";
import { apiError } from "@/lib/api-error";
import { apiRoute, methodNotAllowed } from "@/lib/api-route";

export const dynamic = "force-dynamic";

const MAX_BODY_BYTES = 64 * 1024;

export const POST = apiRoute(async (req: Request) => {
  const limited = rateLimitRequest(req, { scope: "graphql" });
  if (limited) return limited;

  if (!isIndexerConfigured()) {
    return apiError(
      503,
      "INDEXER_NOT_CONFIGURED",
      "No indexer configured for this deployment — GraphQL only serves indexed data."
    );
  }

  const raw = await readCappedBody(req, MAX_BODY_BYTES);
  if (raw === null) return apiError(413, "PAYLOAD_TOO_LARGE", "Request body too large");

  let body: { query?: unknown; variables?: unknown; operationName?: unknown } | null;
  try {
    body = JSON.parse(raw);
  } catch {
    return apiError(400, "INVALID_JSON", "Invalid JSON body");
  }

  const { query, variables, operationName } = body ?? {};
  if (typeof query !== "string" || !query) {
    return apiError(400, "MISSING_PARAMETER", "Missing required field: query");
  }
  if (variables != null && (typeof variables !== "object" || Array.isArray(variables))) {
    return apiError(400, "INVALID_PARAMETER", "variables must be an object");
  }
  if (operationName != null && typeof operationName !== "string") {
    return apiError(400, "INVALID_PARAMETER", "operationName must be a string");
  }

  const result = await runGraphql({
    query,
    variables: variables as Record<string, unknown> | null | undefined,
    operationName,
  });
  return NextResponse.json(result.body, { status: result.status });
});

export const { GET, PUT, PATCH, DELETE } = {
  GET: methodNotAllowed("POST, OPTIONS"),
  PUT: methodNotAllowed("POST, OPTIONS"),
  PATCH: methodNotAllowed("POST, OPTIONS"),
  DELETE: methodNotAllowed("POST, OPTIONS"),
};
