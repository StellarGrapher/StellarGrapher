import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { StrKey } from "@stellar/stellar-sdk";

vi.mock("./indexed-db", () => ({
  isIndexerConfigured: vi.fn(() => false),
  getIndexedContract: vi.fn(async () => null),
}));

import { apiError } from "./api-error";
import { apiRoute } from "./api-route";
import { getLatestLedger } from "./horizon";
import { checkRpcHealth, getContractInfo } from "./soroban";
import {
  _clearUpstreamRetryForTesting,
  MAX_RETRY_AFTER_SECONDS,
  parseRetryAfter,
  UpstreamBusyError,
} from "./upstream-retry";

const NOW = new Date("2026-12-01T00:00:00Z");
const CONTRACT_ID = StrKey.encodeContract(Buffer.alloc(32, 1));

const refusal = (status: number, headers: Record<string, string> = {}) =>
  new Response("{}", { status, headers: { "Content-Type": "application/json", ...headers } });

function stubFetch(respond: () => Response) {
  const fetchMock = vi.fn(async () => respond());
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  _clearUpstreamRetryForTesting();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("parseRetryAfter", () => {
  it("reads seconds and HTTP dates", () => {
    expect(parseRetryAfter("42")).toBe(42);
    expect(parseRetryAfter("Tue, 01 Dec 2026 00:00:30 GMT")).toBe(30);
  });

  it("ignores missing, malformed and past values", () => {
    for (const value of [null, undefined, "", "0", "-5", "1.5", "soon", "Mon, 30 Nov 2026 00:00:00 GMT"]) {
      expect(parseRetryAfter(value)).toBeNull();
    }
  });

  it("caps very long waits", () => {
    expect(parseRetryAfter("86400")).toBe(MAX_RETRY_AFTER_SECONDS);
  });
});

describe("calls to an upstream that sent Retry-After", () => {
  it("holds off Horizon until the wait is over", async () => {
    const fetchMock = stubFetch(() => refusal(429, { "Retry-After": "10" }));
    await expect(getLatestLedger()).rejects.toMatchObject({ status: 429 });
    await expect(getLatestLedger()).rejects.toMatchObject({ status: 429 });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    vi.setSystemTime(NOW.getTime() + 10_000);
    await expect(getLatestLedger()).rejects.toMatchObject({ status: 429 });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("keeps calling Horizon when it gives no Retry-After", async () => {
    const fetchMock = stubFetch(() => refusal(429));
    await expect(getLatestLedger()).rejects.toMatchObject({ status: 429 });
    await expect(getLatestLedger()).rejects.toMatchObject({ status: 429 });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("holds off the RPC node, without reporting contracts as missing", async () => {
    const fetchMock = stubFetch(() => refusal(503, { "Retry-After": "10" }));
    await expect(checkRpcHealth()).rejects.toBeInstanceOf(UpstreamBusyError);
    await expect(getContractInfo(CONTRACT_ID)).rejects.toBeInstanceOf(UpstreamBusyError);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe("API responses while an upstream is waiting", () => {
  const request = () => new Request("http://localhost/api/ledger/1");
  // What routes do today: any lookup failure becomes a 404.
  const route = apiRoute(async () => {
    try {
      return Response.json(await getLatestLedger());
    } catch {
      return apiError(404, "LEDGER_NOT_FOUND", "Ledger not found", {
        headers: { "Access-Control-Allow-Origin": "*" },
      });
    }
  });

  it("answers 503 with the remaining wait and keeps CORS headers", async () => {
    stubFetch(() => refusal(429, { "Retry-After": "30" }));
    await route(request());
    vi.setSystemTime(NOW.getTime() + 10_000);

    const res = await route(request());
    expect(res.status).toBe(503);
    expect(res.headers.get("Retry-After")).toBe("20");
    expect(res.headers.get("Access-Control-Allow-Origin")).toBe("*");
    expect((await res.json()).error).toMatchObject({
      code: "UPSTREAM_BUSY",
      details: { retryAfter: 20 },
    });
  });

  it("leaves other failures alone", async () => {
    stubFetch(() => refusal(404));
    const res = await route(request());
    expect(res.status).toBe(404);
    expect(res.headers.has("Retry-After")).toBe(false);
  });
});
