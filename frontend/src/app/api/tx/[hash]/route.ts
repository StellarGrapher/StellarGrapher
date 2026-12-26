import { NextResponse } from "next/server";
import { xdr } from "@stellar/stellar-sdk";
import { getTransaction, isNotFound } from "@/lib/horizon";
import { getInvocationReturnValue } from "@/lib/soroban";
import { decodeInvocation, getResourceUsage } from "@/lib/xdr";
import { rateLimitAsync, getClientKey, rateLimitedResponse } from "@/lib/rate-limit";
<<<<<<< HEAD
import { apiError } from "@/lib/api-error";
import { apiRoute, methodNotAllowed } from "@/lib/api-route";
=======
import { isValidTxHash } from "@/lib/route-params";
import { apiError } from "@/lib/api-error";
import { apiRoute, methodNotAllowed } from "@/lib/api-route";
import { logger } from "@/lib/logger";
>>>>>>> origin/main

export const dynamic = "force-dynamic";

interface Params { params: { hash: string } }

export const GET = apiRoute(async (req: Request, { params }: Params) => {
  const key = `tx:${getClientKey(req)}`;
  const limitResult = await rateLimitAsync(key, 30, 60_000);
  if (!limitResult.success) {
    return rateLimitedResponse(limitResult.retryAfter);
<<<<<<< HEAD
=======
  }

  if (!isValidTxHash(params.hash)) {
    return apiError(400, "INVALID_PARAMETER", "Invalid transaction hash format");
>>>>>>> origin/main
  }

  let tx;
  try {
    tx = await getTransaction(params.hash);
<<<<<<< HEAD
  } catch {
    return apiError(404, "TRANSACTION_NOT_FOUND", "Transaction not found");
=======
  } catch (err) {
    if (isNotFound(err)) {
      return apiError(404, "TRANSACTION_NOT_FOUND", "Transaction not found");
    }
    logger.warn("[tx] transaction lookup failed", err);
    return apiError(502, "UPSTREAM_ERROR", "Horizon could not fetch the transaction");
>>>>>>> origin/main
  }

  let invocation: ReturnType<typeof decodeInvocation> = null;
  let resources: ReturnType<typeof getResourceUsage> = null;
  try {
    const envelope = xdr.TransactionEnvelope.fromXDR(tx.envelopeXdr, "base64");
    invocation = decodeInvocation(envelope);
    resources = getResourceUsage(envelope);
  } catch {
    // Envelope uses a newer XDR type this SDK version cannot decode.
    // Return the Horizon fields with envelope-derived fields set to null (#26).
  }
  const returnValue = invocation ? await getInvocationReturnValue(tx.hash) : null;

  return NextResponse.json({ ...tx, invocation, resources, returnValue });
});

export const { POST, PUT, PATCH, DELETE } = {
  POST: methodNotAllowed("GET, OPTIONS"),
  PUT: methodNotAllowed("GET, OPTIONS"),
  PATCH: methodNotAllowed("GET, OPTIONS"),
  DELETE: methodNotAllowed("GET, OPTIONS"),
};
