import { NextResponse } from "next/server";
<<<<<<< HEAD
import { getAccount, getLedger, getTransaction, HorizonError } from "@/lib/horizon";
import { getContractInfo, isRpcUnreachableError, searchEvents } from "@/lib/soroban";
import { classifySearchQuery } from "@/lib/search";
import { rateLimitRequest } from "@/lib/rate-limit";
import { apiError } from "@/lib/api-error";
import { apiRoute, methodNotAllowed } from "@/lib/api-route";
=======
import { getAccount, getLedger, getTransaction, HorizonError, isNoRecord } from "@/lib/horizon";
import { getContractInfo, isRpcUnreachableError, RpcError, searchEvents } from "@/lib/soroban";
import { classifySearchQuery, groupSearchHits, searchHitsFromEvents } from "@/lib/search";
import { rateLimitRequest } from "@/lib/rate-limit";
import { apiError } from "@/lib/api-error";
import { apiRoute, methodNotAllowed } from "@/lib/api-route";
import { MAX_LEDGER_SEQUENCE } from "@/lib/history-range";
>>>>>>> origin/main

export const dynamic = "force-dynamic";

const MAX_QUERY_LENGTH = 200;
<<<<<<< HEAD
const MAX_LEDGER_SEQUENCE = 4_294_967_295;
=======
const EVENT_SAMPLE = 20;
>>>>>>> origin/main

interface SearchHit {
  id: string;
  type: "contract" | "transaction" | "account" | "ledger";
  label: string;
}

interface SearchResults {
  contracts: SearchHit[];
  transactions: SearchHit[];
  accounts: SearchHit[];
  ledgers: SearchHit[];
}

<<<<<<< HEAD
/** Horizon's ways of saying "no such record": malformed, missing, or pruned from history. */
const NO_RECORD_STATUSES = [400, 404, 410];

=======
>>>>>>> origin/main
/** The record, or null when Horizon says there is none. Outages still throw. */
async function findRecord<T>(lookup: Promise<T>): Promise<T | null> {
  try {
    return await lookup;
  } catch (err) {
<<<<<<< HEAD
    if (err instanceof HorizonError && NO_RECORD_STATUSES.includes(err.status)) return null;
=======
    if (isNoRecord(err)) return null;
>>>>>>> origin/main
    throw err;
  }
}

async function search(query: string): Promise<SearchResults> {
  const results: SearchResults = { contracts: [], transactions: [], accounts: [], ledgers: [] };
  const contractHit = (id: string): SearchHit => ({ id, type: "contract", label: `Contract ${id}` });
  const transactionHit = (id: string): SearchHit => ({
    id,
    type: "transaction",
    label: `Transaction ${id}`,
  });

  switch (classifySearchQuery(query)) {
    case "transaction": {
      const tx = await findRecord(getTransaction(query.toLowerCase()));
      if (tx) results.transactions.push(transactionHit(tx.hash));
      break;
    }
    case "contract": {
      if (await getContractInfo(query)) results.contracts.push(contractHit(query));
      break;
    }
    case "account": {
      const account = await findRecord(getAccount(query));
      if (account) {
        results.accounts.push({ id: account.id, type: "account", label: `Account ${account.id}` });
      }
      break;
    }
    case "ledger": {
      const sequence = Number(query);
      if (sequence > MAX_LEDGER_SEQUENCE) break;
      const ledger = await findRecord(getLedger(sequence));
      if (ledger) {
        const id = String(ledger.sequence);
        results.ledgers.push({ id, type: "ledger", label: `Ledger ${id}` });
      }
      break;
    }
    case "text": {
      // Matches in indexed event data; empty when no indexer is configured.
<<<<<<< HEAD
      const events = await searchEvents(query);
=======
      const events = await searchEvents(query, EVENT_SAMPLE);
>>>>>>> origin/main
      results.contracts = Array.from(new Set(events.map((e) => e.contractId))).map(contractHit);
      results.transactions = Array.from(new Set(events.map((e) => e.txHash))).map(transactionHit);
      break;
    }
  }

  return results;
}

export const GET = apiRoute(async (req: Request) => {
  const limited = rateLimitRequest(req, { scope: "search" });
  if (limited) return limited;

  const query = (new URL(req.url).searchParams.get("q") ?? "").trim();
  if (!query) return apiError(400, "MISSING_PARAMETER", "Missing required query param: q");
<<<<<<< HEAD
  if (query.length > MAX_QUERY_LENGTH) {
    return apiError(400, "INVALID_PARAMETER", `q must be at most ${MAX_QUERY_LENGTH} characters`);
=======
  if (query.length > MAX_SEARCH_QUERY_LENGTH) {
    return apiError(400, "INVALID_PARAMETER", `q must be at most ${MAX_SEARCH_QUERY_LENGTH} characters`);
>>>>>>> origin/main
  }

  try {
    return NextResponse.json(await search(query));
  } catch (err) {
    if (err instanceof HorizonError) {
      return apiError(502, "UPSTREAM_ERROR", "Horizon could not complete the search");
    }
    if (isRpcUnreachableError(err)) {
      return apiError(502, "RPC_UNREACHABLE", "An upstream node is unreachable");
    }
<<<<<<< HEAD
=======
    if (err instanceof RpcError) {
      return apiError(502, "UPSTREAM_ERROR", "The Soroban RPC node could not complete the search");
    }
>>>>>>> origin/main
    throw err;
  }
});

export const { POST, PUT, PATCH, DELETE } = {
  POST: methodNotAllowed("GET, OPTIONS"),
  PUT: methodNotAllowed("GET, OPTIONS"),
  PATCH: methodNotAllowed("GET, OPTIONS"),
  DELETE: methodNotAllowed("GET, OPTIONS"),
};
