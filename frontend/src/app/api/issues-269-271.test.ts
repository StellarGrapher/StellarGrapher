import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/horizon", () => ({
  getLedgerThroughput: vi.fn(),
  getLedger: vi.fn(),
  getTransaction: vi.fn(),
  isNotFound: vi.fn(),
  HorizonError: class HorizonError extends Error {},
}));
vi.mock("@/lib/indexed-db", () => ({
  countIndexedActiveContracts: vi.fn(),
  isIndexerConfigured: vi.fn(),
}));
vi.mock("@/lib/health", () => ({
  getHealthReport: vi.fn(),
}));
vi.mock("@/lib/search", () => ({
  search: vi.fn(),
  classifySearchQuery: vi.fn(() => "text"),
  groupSearchHits: vi.fn(),
  searchHitsFromEvents: vi.fn(),
}));
vi.mock("@/lib/soroban", () => ({
  getContractEventsPage: vi.fn(),
  getFullStorageEntries: vi.fn(),
  getAccount: vi.fn(),
  getContractInfo: vi.fn(),
  isRpcUnreachableError: vi.fn(),
  searchEvents: vi.fn(),
  getInvocationReturnValue: vi.fn(),
}));

import { GET as getNetworkStats } from "./stats/network/route";
import { GET as getLedger } from "./ledger/[seq]/route";
import { GET as getHealth } from "./health/route";
import { GET as getSearch } from "./search/route";
import { GET as getStorageFull } from "./contract/[id]/storage/full/route";
import { GET as getTransaction } from "./tx/[hash]/route";
import { POST as postMethodNotAllowed } from "./ledger/[seq]/route";
import { getLedgerThroughput, getLedger as fetchLedger } from "@/lib/horizon";
import { countIndexedActiveContracts, isIndexerConfigured } from "@/lib/indexed-db";
import { getHealthReport } from "@/lib/health";
import { searchEvents } from "@/lib/soroban";

const request = (path: string, headers?: Record<string, string>) =>
  new Request(`http://localhost${path}`, { headers });

async function expectStructuredError(response: Response, status: number, code: string) {
  expect(response.status).toBe(status);
  expect(response.headers.get("Cache-Control")).toBe("no-store");
  const body = await response.json();
  expect(body).toMatchObject({ error: { code, message: expect.any(String) } });
  expect(JSON.stringify(body)).not.toMatch(/stack|secret|password|rpc response/i);
}

beforeEach(() => vi.clearAllMocks());

describe("GET /api/stats/network conditional requests (#269)", () => {
  it("returns normal success headers and data", async () => {
    vi.mocked(getLedgerThroughput).mockResolvedValue({
      latestLedger: 20_000,
      tps: 12.5,
      avgLedgerCloseMs: 5000,
    });
    vi.mocked(countIndexedActiveContracts).mockResolvedValue(3);

    const response = await getNetworkStats(request("/api/stats/network"));

    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("public, max-age=6");
    expect(response.headers.get("ETag")).toMatch(/^W\/"/);
    expect(await response.json()).toEqual({
      tps: 12.5,
      avgLedgerCloseMs: 5000,
      activeContracts: 3,
      latestLedger: 20_000,
    });
  });

  it("returns 304 for a matching validator", async () => {
    vi.mocked(getLedgerThroughput).mockResolvedValue({
      latestLedger: 20_000,
      tps: 12.5,
      avgLedgerCloseMs: 5000,
    });
    vi.mocked(countIndexedActiveContracts).mockResolvedValue(3);
    const first = await getNetworkStats(request("/api/stats/network"));
    const etag = first.headers.get("ETag")!;

    const response = await getNetworkStats(
      request("/api/stats/network", { "If-None-Match": etag })
    );

    expect(response.status).toBe(304);
    expect(await response.text()).toBe("");
  });

  it("returns 200 when the ledger or active-contract validator changes", async () => {
    vi.mocked(getLedgerThroughput).mockResolvedValue({
      latestLedger: 20_001,
      tps: 12.5,
      avgLedgerCloseMs: 5000,
    });
    vi.mocked(countIndexedActiveContracts).mockResolvedValue(4);

    const response = await getNetworkStats(
      request("/api/stats/network", { "If-None-Match": 'W/"network-stats-20000-3"' })
    );

    expect(response.status).toBe(200);
  });

  it.each([
    undefined,
    "not-an-etag",
    "W/",
  ])("handles missing or invalid If-None-Match safely: %s", async (value) => {
    vi.mocked(getLedgerThroughput).mockResolvedValue({
      latestLedger: 20_000,
      tps: 12.5,
      avgLedgerCloseMs: 5000,
    });
    vi.mocked(countIndexedActiveContracts).mockResolvedValue(null);
    const headers = value === undefined ? undefined : { "If-None-Match": value };

    const response = await getNetworkStats(request("/api/stats/network", headers));

    expect(response.status).toBe(200);
    expect((await response.json()).activeContracts).toBeNull();
  });

  it("returns a structured 502 when active-contract data retrieval fails", async () => {
    vi.mocked(getLedgerThroughput).mockResolvedValue({
      latestLedger: 20_000,
      tps: 12.5,
      avgLedgerCloseMs: 5000,
    });
    vi.mocked(countIndexedActiveContracts).mockRejectedValue(new Error("database secret"));

    await expectStructuredError(
      await getNetworkStats(request("/api/stats/network")),
      502,
      "UPSTREAM_ERROR"
    );
  });
});

describe("cache-control policies (#270)", () => {
  it("keeps ledger responses cacheable and 304 responses cache-consistent", async () => {
    vi.mocked(fetchLedger).mockResolvedValue({
      sequence: 123,
    } as never);

    const first = await getLedger(request("/api/ledger/123"), { params: { seq: "123" } });
    expect(first.headers.get("Cache-Control")).toBe("public, max-age=6");
    expect(first.headers.get("ETag")).toBeTruthy();

    const second = await getLedger(
      request("/api/ledger/123", { "If-None-Match": first.headers.get("ETag")! }),
      { params: { seq: "123" } }
    );
    expect(second.status).toBe(304);
  });

  it("uses no-store for health results", async () => {
    vi.mocked(getHealthReport).mockResolvedValue({
      status: "ok",
      components: { rpc: "ok", horizon: "ok", db: "not_configured" },
    });
    const response = await getHealth(request("/api/health"));
    expect(response.headers.get("Cache-Control")).toBe("no-store");
  });

  it("does not apply public caching to route errors", async () => {
    vi.mocked(fetchLedger).mockRejectedValue(new Error("not found"));
    const response = await getLedger(request("/api/ledger/999"), { params: { seq: "999" } });
    await expectStructuredError(response, 404, "LEDGER_NOT_FOUND");
  });
});

describe("structured route error contracts (#271)", () => {
  it("returns a structured 400 for missing search parameters", async () => {
    await expectStructuredError(
      await getSearch(request("/api/search")),
      400,
      "MISSING_PARAMETER"
    );
  });

  it("returns a structured 400 for invalid transaction hashes", async () => {
    await expectStructuredError(
      await getTransaction(request("/api/tx/bad"), { params: { hash: "bad" } }),
      400,
      "INVALID_PARAMETER"
    );
  });

  it("returns a structured indexer-unavailable response", async () => {
    vi.mocked(isIndexerConfigured).mockReturnValue(false);
    const contractId = `C${"A".repeat(55)}`;
    await expectStructuredError(
      await getStorageFull(request(`/api/contract/${contractId}/storage/full`), {
        params: { id: contractId },
      }),
      501,
      "INDEXER_NOT_CONFIGURED"
    );
  });

  it("returns a structured 405 for unsupported methods", async () => {
    await expectStructuredError(
      await postMethodNotAllowed(),
      405,
      "METHOD_NOT_ALLOWED"
    );
  });

  it("returns a non-leaking structured 500 for internal failures", async () => {
    vi.mocked(searchEvents).mockRejectedValue(new Error("database.password=supersecret"));
    await expectStructuredError(
      await getSearch(request("/api/search?q=alice")),
      500,
      "INTERNAL_ERROR"
    );
  });
});
