import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Pool } from "pg";
import { StrKey, rpc } from "@stellar/stellar-sdk";

vi.mock("@/lib/rate-limit", () => ({ rateLimitRequest: vi.fn(() => null) }));

import { GET as getEventsRoute } from "@/app/api/contract/[id]/events/route";
import { GET as getInvocationsRoute } from "@/app/api/contract/[id]/invocations/route";
import { GET as getLedgerContractsRoute } from "@/app/api/ledger/[seq]/contracts/route";
import { encodeCursor } from "@/lib/history-cursor";
import {
  getIndexedAccountContracts,
  getIndexedEvents,
  getIndexedInvocations,
  getIndexedLedgerContracts,
} from "@/lib/indexed-db";
import { runGraphql } from "@/lib/graphql";
import { getInvocationHistoryPage } from "@/lib/soroban";

const CONTRACT_ID = StrKey.encodeContract(Buffer.alloc(32, 7));
const ACCOUNT_ID = StrKey.encodeEd25519PublicKey(Buffer.alloc(32, 9));
const SAME_ISO = "2026-06-01T12:00:00.000Z";
const SAME_DATE = new Date(SAME_ISO);

interface FakeEventRow {
  id: string;
  eventId: string;
  contractId: string;
  type: string;
  topic: string[];
  value: string;
  deployer: null;
  salt: null;
  wasmHash: null;
  txHash: string;
  ledger: number;
  createdAt: Date;
}

function makeEqualTimestampEvents(): FakeEventRow[] {
  // 5 events sharing the exact same close timestamp across same and adjacent ledgers
  const specs: Array<[number, string]> = [
    [500, "evt-001"],
    [500, "evt-002"],
    [500, "evt-003"],
    [501, "evt-001"],
    [501, "evt-002"],
  ];
  return specs.map(([ledger, id]) => ({
    id,
    eventId: `${ledger}-${id}`,
    contractId: CONTRACT_ID,
    type: "contract",
    topic: ["transfer"],
    value: id,
    deployer: null,
    salt: null,
    wasmHash: null,
    txHash: "a".repeat(64),
    ledger,
    createdAt: SAME_DATE,
  }));
}

function filterKeyset<T extends { ledger: number; id: string; createdAt: Date }>(
  rows: T[],
  beforeLedger: number | null,
  beforeId: string | null,
  limit: number
): T[] {
  const ordered = [...rows].sort((a, b) =>
    b.ledger !== a.ledger ? b.ledger - a.ledger : b.id.localeCompare(a.id)
  );
  const filtered =
    beforeLedger === null || beforeId === null
      ? ordered
      : ordered.filter(
          (r) => r.ledger < beforeLedger || (r.ledger === beforeLedger && r.id < beforeId)
        );
  return filtered.slice(0, limit);
}

describe("deterministic pagination with equal timestamps (#272)", () => {
  const origDbUrl = process.env.DATABASE_URL;

  beforeEach(() => {
    process.env.DATABASE_URL = "postgresql://prism:prism@localhost:5432/prism";
  });

  afterEach(() => {
    if (origDbUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = origDbUrl;
    vi.restoreAllMocks();
  });

  it("pages indexed events with identical timestamps deterministically without duplicates or drops", async () => {
    const dataset = makeEqualTimestampEvents();
    const querySpy = vi.spyOn(Pool.prototype, "query").mockImplementation((async (
      sql: string,
      params: unknown[]
    ) => {
      expect(sql).toContain("ORDER BY ledger DESC, id DESC");
      const [, beforeLedger, beforeId, limit] = params as [
        string,
        number | null,
        string | null,
        number,
      ];
      return { rows: filterKeyset(dataset, beforeLedger, beforeId, limit) };
    }) as never);

    const collected: string[] = [];
    let cursor: string | undefined;
    for (let step = 0; step < 5; step++) {
      const res = await getEventsRoute(
        new Request(
          `http://localhost/api/contract/${CONTRACT_ID}/events?limit=2&startTime=${SAME_ISO}&endTime=${SAME_ISO}${cursor ? `&cursor=${cursor}` : ""}`
        ),
        { params: { id: CONTRACT_ID } }
      );
      expect(res.status).toBe(200);
      const body = await res.json();
      collected.push(...body.events.map((e: { id: string }) => e.id));
      if (!body.nextCursor) break;
      cursor = body.nextCursor;
    }

    expect(querySpy).toHaveBeenCalledTimes(3);
    expect(collected).toEqual([
      "501-evt-002",
      "501-evt-001",
      "500-evt-003",
      "500-evt-002",
      "500-evt-001",
    ]);
  });

  it("pages indexed invocations, account contracts, and ledger contracts deterministically when timestamps match", async () => {
    const invRows = ["inv-c", "inv-a", "inv-b"].map((id, idx) => ({
      id,
      txHash: `${idx}${"b".repeat(63)}`,
      ledger: 900,
      createdAt: SAME_DATE,
      functionName: "transfer",
      args: [],
      successful: true,
      sourceAccount: ACCOUNT_ID,
    }));
    vi.spyOn(Pool.prototype, "query").mockImplementation((async (
      sql: string,
      params: unknown[]
    ) => {
      if (sql.includes('FROM "Invocation"')) {
        const [, bL, bId, lim] = params as [string, number | null, string | null, number];
        return { rows: filterKeyset(invRows, bL, bId, lim) };
      }
      const cRows = ["C3", "C1", "C2"].map((c) => ({
        contractId: c,
        creator: ACCOUNT_ID,
        deployerAccountId: ACCOUNT_ID,
        deploymentLedger: 900,
        deploymentTxHash: "c".repeat(64),
        createdAt: SAME_DATE,
        ledger: 900,
        id: c,
      }));
      const [, bL, bId, lim] = params as [unknown, number | null, string | null, number];
      return { rows: filterKeyset(cRows, bL, bId, lim) };
    }) as never);

    const p1 = await getIndexedInvocations(CONTRACT_ID, { limit: 2 });
    expect(p1.nextCursor).toBe(encodeCursor({ ledger: 900, id: "inv-b" }));
    const p2 = await getIndexedInvocations(CONTRACT_ID, {
      limit: 2,
      before: { ledger: 900, id: "inv-b" },
    });
    expect(p2.nextCursor).toBeNull();
    expect([...p1.items, ...p2.items].map((i) => i.txHash[0])).toEqual(["0", "2", "1"]);

    const ac1 = await getIndexedAccountContracts(ACCOUNT_ID, { limit: 2 });
    expect(ac1.items.map((c) => c.contractId)).toEqual(["C3", "C2"]);
    expect(ac1.nextCursor).toBe(encodeCursor({ ledger: 900, id: "C2" }));

    const lc1 = await getIndexedLedgerContracts(900, {
      limit: 2,
      before: { ledger: 900, id: "C2" },
    });
    expect(lc1.items.map((c) => c.contractId)).toEqual(["C1"]);
    expect(lc1.nextCursor).toBeNull();
  });

  it("breaks equal-timestamp ties deterministically on /events and /invocations sort=timestamp regardless of input order", async () => {
    const baseEvents = makeEqualTimestampEvents();
    const reversedEvents = [...baseEvents].reverse();
    for (const dir of ["asc", "desc"] as const) {
      const runOrder = async (rows: FakeEventRow[]) => {
        vi.spyOn(Pool.prototype, "query").mockResolvedValueOnce({ rows } as never);
        const res = await getEventsRoute(
          new Request(
            `http://localhost/api/contract/${CONTRACT_ID}/events?limit=10&sort=timestamp&dir=${dir}`
          ),
          { params: { id: CONTRACT_ID } }
        );
        const body = await res.json();
        return body.events.map((e: { id: string }) => e.id);
      };
      const fromBase = await runOrder(baseEvents);
      const fromReversed = await runOrder(reversedEvents);
      expect(fromBase).toEqual(fromReversed);
      expect(fromBase).toEqual(
        dir === "asc"
          ? ["500-evt-001", "500-evt-002", "500-evt-003", "501-evt-001", "501-evt-002"]
          : ["501-evt-002", "501-evt-001", "500-evt-003", "500-evt-002", "500-evt-001"]
      );
    }
  });

  it("breaks equal-timestamp ties deterministically on /invocations?sort=timestamp and GraphQL events paging", async () => {
    const invRows = ["tx-1", "tx-3", "tx-2"].map((tag, idx) => ({
      id: `id-${idx}`,
      txHash: `${tag.replace("tx-", "")}${"d".repeat(63)}`,
      ledger: 777,
      createdAt: SAME_DATE,
      functionName: "swap",
      args: [],
      successful: true,
      sourceAccount: ACCOUNT_ID,
    }));
    vi.spyOn(Pool.prototype, "query").mockResolvedValueOnce({ rows: invRows } as never);
    const ascRes = await getInvocationsRoute(
      new Request(
        `http://localhost/api/contract/${CONTRACT_ID}/invocations?limit=10&sort=timestamp&dir=asc`
      ),
      { params: { id: CONTRACT_ID } }
    );
    const ascBody = await ascRes.json();
    expect(ascBody.invocations.map((i: { txHash: string }) => i.txHash[0])).toEqual(["1", "2", "3"]);

    const gqlDataset = makeEqualTimestampEvents();
    vi.spyOn(Pool.prototype, "query").mockImplementation((async (
      _sql: string,
      params: unknown[]
    ) => {
      const limit = params[params.length - 1] as number;
      const hasBefore = params.length === 4;
      const bL = hasBefore ? (params[1] as number) : null;
      const bId = hasBefore ? (params[2] as string) : null;
      return { rows: filterKeyset(gqlDataset, bL, bId, limit) };
    }) as never);

    const g1 = await runGraphql({
      query: `query ($id: String!) { events(contractId: $id, limit: 3) { items { eventId createdAt } nextCursor } }`,
      variables: { id: CONTRACT_ID },
    });
    const page1 = (g1.body as { data: { events: { items: Array<{ eventId: string }>; nextCursor: string } } }).data.events;
    expect(page1.items.map((e) => e.eventId)).toEqual(["501-evt-002", "501-evt-001", "500-evt-003"]);
    const g2 = await runGraphql({
      query: `query ($id: String!, $c: String) { events(contractId: $id, limit: 3, cursor: $c) { items { eventId } nextCursor } }`,
      variables: { id: CONTRACT_ID, c: page1.nextCursor },
    });
    const page2 = (g2.body as { data: { events: { items: Array<{ eventId: string }>; nextCursor: string | null } } }).data.events;
    expect(page2.items.map((e) => e.eventId)).toEqual(["500-evt-002", "500-evt-001"]);
    expect(page2.nextCursor).toBeNull();
  });

  it("handles boundary exact-fit limits, standalone RPC equal-timestamp fallback, and explicit error statuses", async () => {
    const twoRows = makeEqualTimestampEvents().slice(0, 2);
    vi.spyOn(Pool.prototype, "query").mockResolvedValueOnce({ rows: twoRows } as never);
    const exactFit = await getIndexedEvents(CONTRACT_ID, { limit: 2 });
    expect(exactFit.nextCursor).toBeNull();

    // Standalone mode (no DATABASE_URL): deterministic txHash tie-break for equal ledger/timestamp + cursor boundary
    delete process.env.DATABASE_URL;
    expect(
      await getInvocationHistoryPage(CONTRACT_ID, { limit: 5, before: { ledger: 500, id: "x" } })
    ).toEqual({ items: [], nextCursor: null });

    vi.spyOn(rpc.Server.prototype, "getLatestLedger").mockResolvedValue({ sequence: 600 } as never);
    vi.spyOn(rpc.Server.prototype, "getEvents").mockResolvedValue({
      events: ["1" + "a".repeat(63), "3" + "a".repeat(63), "2" + "a".repeat(63)].map((txHash, i) => ({
        id: `e-${i}`,
        type: "contract",
        topic: [],
        value: { switch: () => ({ name: "scvVoid" }) },
        txHash,
        ledger: 555,
        ledgerClosedAt: SAME_ISO,
      })),
    } as never);
    vi.spyOn(rpc.Server.prototype, "getTransaction").mockImplementation((async (txHash: string) => ({
      status: rpc.Api.GetTransactionStatus.SUCCESS,
      ledger: 555,
      createdAt: 1780315200,
      envelopeXdr: "",
      txHash,
    })) as never);
    const rpcPage = await getInvocationHistoryPage(CONTRACT_ID, { limit: 5 });
    expect(rpcPage.items.map((i) => i.txHash[0])).toEqual(["3", "2", "1"]);
    expect(rpcPage.nextCursor).toBeNull();

    // Explicit failure responses: 400 INVALID_CURSOR, 400 INVALID_RANGE, 400 INVALID_SORT, 503 INDEXER_NOT_CONFIGURED, 502 UPSTREAM_ERROR
    const badCursor = await getEventsRoute(
      new Request(`http://localhost/api/contract/${CONTRACT_ID}/events?cursor=malformed`),
      { params: { id: CONTRACT_ID } }
    );
    expect(badCursor.status).toBe(400);
    expect((await badCursor.json()).error.code).toBe("INVALID_CURSOR");

    const badRange = await getEventsRoute(
      new Request(
        `http://localhost/api/contract/${CONTRACT_ID}/events?startTime=2026-06-02T00:00:00Z&endTime=2026-06-01T00:00:00Z`
      ),
      { params: { id: CONTRACT_ID } }
    );
    expect(badRange.status).toBe(400);
    expect((await badRange.json()).error.code).toBe("INVALID_RANGE");

    const badSort = await getInvocationsRoute(
      new Request(`http://localhost/api/contract/${CONTRACT_ID}/invocations?sort=unknown`),
      { params: { id: CONTRACT_ID } }
    );
    expect(badSort.status).toBe(400);
    expect((await badSort.json()).error.code).toBe("INVALID_SORT");

    const noIndexer = await getLedgerContractsRoute(
      new Request("http://localhost/api/ledger/500/contracts"),
      { params: { seq: "500" } }
    );
    expect(noIndexer.status).toBe(503);
    expect((await noIndexer.json()).error.code).toBe("INDEXER_NOT_CONFIGURED");

    vi.spyOn(rpc.Server.prototype, "getLatestLedger").mockRejectedValueOnce(new Error("RPC offline"));
    const upstreamErr = await getEventsRoute(
      new Request(`http://localhost/api/contract/${CONTRACT_ID}/events`),
      { params: { id: CONTRACT_ID } }
    );
    expect(upstreamErr.status).toBe(502);
    expect((await upstreamErr.json()).error.code).toBe("UPSTREAM_ERROR");
  });
});
