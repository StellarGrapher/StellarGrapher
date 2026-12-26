/** An upstream that can't answer is a 502; a 404 means the record is missing (#204). */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { rpc, StrKey } from "@stellar/stellar-sdk";

vi.mock("./indexed-db", () => ({
  isIndexerConfigured: vi.fn(() => false),
  getIndexedContract: vi.fn(async () => null),
  getIndexedGaps: vi.fn(async () => []),
}));
vi.mock("./rate-limit", () => ({
  rateLimitRequest: vi.fn(() => null),
  rateLimitAsync: vi.fn(async () => ({ success: true })),
  getClientKey: vi.fn(() => "127.0.0.1"),
}));

import { GET as getContract } from "@/app/api/contract/[id]/route";
import { GET as getAbi } from "@/app/api/contract/[id]/abi/route";
import { GET as getStorage } from "@/app/api/contract/[id]/storage/route";
import { GET as getLedger } from "@/app/api/ledger/[seq]/route";
import { GET as getTx } from "@/app/api/tx/[hash]/route";
import { GET as search } from "@/app/api/search/route";
import { getContractInfo, RpcError } from "./soroban";

const CONTRACT_ID = StrKey.encodeContract(Buffer.alloc(32, 1));
const HASH = "a".repeat(64);
const contractParams = { params: { id: CONTRACT_ID } };

async function outcome(res: Response): Promise<[number, string]> {
  return [res.status, (await res.json()).error.code];
}

beforeEach(() => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "info").mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("Soroban RPC lookups", () => {
  // What the SDK throws from getContractData whatever actually went wrong.
  const sdkNotFound = { code: 404, message: "Contract data not found" };

  const missing = () => {
    vi.spyOn(rpc.Server.prototype, "getContractData").mockRejectedValue(sdkNotFound);
    vi.spyOn(rpc.Server.prototype, "getLedgerEntries").mockResolvedValue({ entries: [] } as never);
  };
  const failing = (error: unknown) => {
    vi.spyOn(rpc.Server.prototype, "getContractData").mockRejectedValue(sdkNotFound);
    vi.spyOn(rpc.Server.prototype, "getLedgerEntries").mockRejectedValue(error);
  };

  const requests: [string, string, () => Promise<Response>][] = [
    ["contract", "CONTRACT_NOT_FOUND", () => getContract(new Request("http://localhost/api"), contractParams)],
    ["abi", "CONTRACT_NOT_FOUND", () => getAbi(new Request("http://localhost/api"), contractParams)],
    [
      "storage",
      "STORAGE_ENTRY_NOT_FOUND",
      () => getStorage(new Request("http://localhost/api?key=Admin&kind=symbol"), contractParams),
    ],
  ];

  it.each(requests)("/%s answers 404 when the node has no such entry", async (_name, code, send) => {
    missing();
    expect(await outcome(await send())).toEqual([404, code]);
  });

  it.each(requests)("/%s answers 502 when the node can't be reached", async (_name, _code, send) => {
    failing(new Error("fetch failed"));
    expect(await outcome(await send())).toEqual([502, "RPC_UNREACHABLE"]);
  });

  it.each(requests)("/%s answers 502 when the node answers with a failure", async (_name, _code, send) => {
    failing(new Error("Request failed with status code 503"));
    expect(await outcome(await send())).toEqual([502, "UPSTREAM_ERROR"]);
  });

  it("keeps the message of a JSON-RPC error, which is a plain object", async () => {
    failing({ code: -32603, message: "internal error" });
    const lookup = getContractInfo(CONTRACT_ID);
    await expect(lookup).rejects.toBeInstanceOf(RpcError);
    await expect(lookup).rejects.toThrow("internal error");
  });

  it("still reports a malformed storage key as the caller's mistake", async () => {
    const res = await getStorage(
      new Request("http://localhost/api?key=nope&kind=address"),
      contractParams
    );
    expect(await outcome(res)).toEqual([400, "INVALID_STORAGE_KEY"]);
  });

  it("makes a search fail instead of reporting no hits", async () => {
    failing(new Error("Request failed with status code 503"));
    const res = await search(new Request(`http://localhost/api/search?q=${CONTRACT_ID}`));
    expect(await outcome(res)).toEqual([502, "UPSTREAM_ERROR"]);
  });
});

describe("Horizon lookups", () => {
  const horizonAnswers = (status: number) =>
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("{}", { status }))
    );
  const ledger = () => getLedger(new Request("http://localhost/api"), { params: { seq: "12" } });
  const tx = () => getTx(new Request("http://localhost/api"), { params: { hash: HASH } });

  it("answers 404 for records Horizon doesn't have", async () => {
    horizonAnswers(404);
    expect(await outcome(await ledger())).toEqual([404, "LEDGER_NOT_FOUND"]);
    expect(await outcome(await tx())).toEqual([404, "TRANSACTION_NOT_FOUND"]);
  });

  it("answers 404 for a ledger older than Horizon's history", async () => {
    horizonAnswers(410);
    expect(await outcome(await ledger())).toEqual([404, "LEDGER_NOT_FOUND"]);
  });

  it("answers 502 when Horizon fails", async () => {
    horizonAnswers(503);
    expect(await outcome(await ledger())).toEqual([502, "UPSTREAM_ERROR"]);
    expect(await outcome(await tx())).toEqual([502, "UPSTREAM_ERROR"]);
  });

  it("answers 502 when Horizon can't be reached", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("fetch failed")));
    expect(await outcome(await ledger())).toEqual([502, "UPSTREAM_ERROR"]);
    expect(await outcome(await tx())).toEqual([502, "UPSTREAM_ERROR"]);
  });
});
