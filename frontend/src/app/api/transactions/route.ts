import { NextResponse } from "next/server";
import { apiRoute } from "@/lib/api-route";
import { getTransactionsPage } from "@/lib/horizon";
import { sorobanOperationTypes } from "@/lib/xdr";
import { rateLimitRequest } from "@/lib/rate-limit";
import { apiError } from "@/lib/api-error";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 20;

export const GET = apiRoute(async (req: Request) => {
  // Scrolling through history asks for many pages in quick succession.
  const limited = rateLimitRequest(req, { scope: "transactions", max: 120 });
  if (limited) return limited;

  const cursor = new URL(req.url).searchParams.get("cursor");
  if (cursor !== null && !/^\d{1,20}$/.test(cursor)) {
    return apiError(400, "INVALID_CURSOR", "Invalid cursor");
  }

  try {
    const page = await getTransactionsPage(PAGE_SIZE, cursor ?? undefined);
    return NextResponse.json({
      items: page.items.map((tx) => ({
        hash: tx.hash,
        status: tx.successful ? "success" : "failed",
        ledger: tx.ledger,
        operationTypes: sorobanOperationTypes(tx.envelopeXdr),
      })),
      nextCursor: page.nextCursor,
    });
  } catch {
    return apiError(502, "UPSTREAM_ERROR", "Couldn't load transactions");
  }
});
