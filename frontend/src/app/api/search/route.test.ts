import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/horizon", () => ({
  HorizonError: class extends Error {
    constructor(readonly status: number) {
      super();
    }
  },
<<<<<<< HEAD
=======
  isNoRecord: (err: { status?: number }) => err.status === 404,
>>>>>>> origin/main
  getAccount: vi.fn(),
  getLedger: vi.fn().mockResolvedValue({ sequence: 12 }),
  getTransaction: vi.fn(),
}));
vi.mock("@/lib/soroban", () => ({
  getContractInfo: vi.fn(),
  isRpcUnreachableError: vi.fn(() => false),
  searchEvents: vi.fn(),
}));
vi.mock("@/lib/rate-limit", () => ({ rateLimitRequest: vi.fn(() => null) }));

import { GET } from "./route";
import { getTransaction, HorizonError } from "@/lib/horizon";

const get = (query: string) => GET(new Request(`http://localhost/api/search${query}`));

describe("GET /api/search", () => {
  it("returns categorised hits", async () => {
    expect(await (await get("?q=12")).json()).toEqual({
      contracts: [],
      transactions: [],
      accounts: [],
      ledgers: [{ id: "12", type: "ledger", label: "Ledger 12" }],
    });
  });

  it("returns 400 without a query", async () => {
    const res = await get("");
    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe("MISSING_PARAMETER");
  });

  it("treats a missing record as no hit and an outage as 502", async () => {
    const hash = "a".repeat(64);
    const HorizonFailure = HorizonError as unknown as new (status: number) => Error;
    vi.mocked(getTransaction).mockRejectedValueOnce(new HorizonFailure(404));
    expect((await (await get(`?q=${hash}`)).json()).transactions).toEqual([]);
    vi.mocked(getTransaction).mockRejectedValueOnce(new HorizonFailure(503));
    expect((await get(`?q=${hash}`)).status).toBe(502);
  });
});
