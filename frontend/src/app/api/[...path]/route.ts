import { apiError } from "@/lib/api-error";

export const dynamic = "force-dynamic";

/** Catch-all so unknown API paths get the structured error rather than an HTML 404. */
function notFound() {
  return apiError(404, "NOT_FOUND", "No such API endpoint");
}

export const GET = notFound;
export const POST = notFound;
export const PUT = notFound;
export const PATCH = notFound;
export const DELETE = notFound;
