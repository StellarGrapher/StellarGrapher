import { NextResponse } from "next/server";
import { getLedger, isNoRecord } from "@/lib/horizon";
import { rateLimitRequest } from "@/lib/rate-limit";
import { apiError } from "@/lib/api-error";
import { apiRoute, methodNotAllowed } from "@/lib/api-route";
<<<<<<< HEAD
=======
import { logger } from "@/lib/logger";
import { cacheHeaders, ledgerEtag, notModified } from "@/lib/http-cache";
import { MAX_LEDGER_SEQUENCE } from "@/lib/history-range";
>>>>>>> origin/main

export const dynamic = "force-dynamic";

interface Params { params: { seq: string } }

export const GET = apiRoute(async (req: Request, { params }: Params) => {
  const limited = rateLimitRequest(req, { scope: "ledger" });
  if (limited) return limited;

  if (!/^\d+$/.test(params.seq)) {
    return apiError(400, "INVALID_LEDGER_SEQUENCE", "Invalid ledger sequence");
  }
  const seq = parseInt(params.seq, 10);
<<<<<<< HEAD
  if (seq > 4_294_967_295) {
=======
  if (seq > MAX_LEDGER_SEQUENCE) {
>>>>>>> origin/main
    return apiError(400, "INVALID_LEDGER_SEQUENCE", "Invalid ledger sequence");
  }

  try {
    const ledger = await getLedger(seq);
<<<<<<< HEAD
    return NextResponse.json(ledger);
  } catch {
    return apiError(404, "LEDGER_NOT_FOUND", "Ledger not found");
=======
    const etag = ledgerEtag("ledger", ledger.sequence);
    return notModified(req, etag) ?? NextResponse.json(ledger, { headers: cacheHeaders(etag) });
  } catch (err) {
    if (isNoRecord(err)) return apiError(404, "LEDGER_NOT_FOUND", "Ledger not found");
    logger.warn("[ledger] ledger lookup failed", err);
    return apiError(502, "UPSTREAM_ERROR", "Horizon could not fetch the ledger");
>>>>>>> origin/main
  }
});

export const { POST, PUT, PATCH, DELETE } = {
  POST: methodNotAllowed("GET, OPTIONS"),
  PUT: methodNotAllowed("GET, OPTIONS"),
  PATCH: methodNotAllowed("GET, OPTIONS"),
  DELETE: methodNotAllowed("GET, OPTIONS"),
};
