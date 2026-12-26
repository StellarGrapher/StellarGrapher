import { Account, Keypair, Networks, Operation, TransactionBuilder } from "@stellar/stellar-sdk";
import { afterEach, describe, expect, it, vi } from "vitest";
import { sendTransactionCurl } from "./curl";
import { buildFeeHistogram } from "./fee-histogram";
import { getTransactionsPage } from "./horizon";
import { isNearBottom } from "./infinite-scroll";
import { filterByOperationType, type SorobanOperationType } from "./operation-types";
import { sorobanOperationTypes } from "./xdr";

function envelope(operation: ReturnType<typeof Operation.payment>): string {
  const source = Keypair.fromRawEd25519Seed(Buffer.alloc(32, 7)).publicKey();
  return new TransactionBuilder(new Account(source, "1"), { fee: "100", networkPassphrase: Networks.TESTNET })
    .addOperation(operation)
    .setTimeout(0)
    .build()
    .toEnvelope()
    .toXDR("base64");
}

describe("infinite scroll", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("triggers within 200 px of the bottom", () => {
    const list = { scrollHeight: 1000, clientHeight: 400 };
    expect(isNearBottom({ ...list, scrollTop: 399 })).toBe(false);
    expect(isNearBottom({ ...list, scrollTop: 400 })).toBe(true);
  });

  it("returns a cursor for a full page and null at the end of history", async () => {
    const record = (token: string) => ({ hash: token, paging_token: token, fee_charged: "100" });
    const fetchMock = vi.fn(async () =>
      Response.json({ _embedded: { records: [record("9"), record("8")] } })
    );
    vi.stubGlobal("fetch", fetchMock);

    expect((await getTransactionsPage(2)).nextCursor).toBe("8");
    expect((await getTransactionsPage(3, "10")).nextCursor).toBeNull();
    expect(String((fetchMock.mock.calls[1] as unknown[])[0])).toContain("&cursor=10");
  });
});

describe("operation type filter", () => {
  it("classifies Soroban operations and ignores classic or undecodable ones", () => {
    expect(sorobanOperationTypes(envelope(Operation.restoreFootprint({})))).toEqual(["restoreFootprint"]);
    expect(sorobanOperationTypes(envelope(Operation.extendFootprintTtl({ extendTo: 100 })))).toEqual([
      "extendFootprintTtl",
    ]);
    expect(sorobanOperationTypes(envelope(Operation.uploadContractWasm({ wasm: Buffer.from([0]) })))).toEqual([
      "uploadContractWasm",
    ]);
    expect(sorobanOperationTypes(envelope(Operation.bumpSequence({ bumpTo: "5" })))).toEqual([]);
    expect(sorobanOperationTypes("not xdr")).toEqual([]);
  });

  it("keeps everything for All, and any selected type otherwise", () => {
    const rows: { operationTypes: SorobanOperationType[] }[] = [
      { operationTypes: ["restoreFootprint"] },
      { operationTypes: ["createContract"] },
      { operationTypes: [] },
    ];
    expect(filterByOperationType(rows, new Set())).toHaveLength(3);
    expect(filterByOperationType(rows, new Set(["restoreFootprint", "createContract"]))).toEqual(rows.slice(0, 2));
  });
});

describe("fee histogram", () => {
  it("covers every fee in 10 contiguous buckets", () => {
    const fees = [100, 100, 150, 500, 2_000, 90_000, 1_000_000];
    const buckets = buildFeeHistogram(fees);
    expect(buckets).toHaveLength(10);
    expect(buckets[0].min).toBe(100);
    expect(buckets[9].max).toBe(1_000_000);
    buckets.slice(1).forEach((b, i) => expect(b.min).toBe(buckets[i].max + 1));
    expect(buckets.reduce((sum, b) => sum + b.count, 0)).toBe(fees.length);
  });

  it("handles empty and uniform samples", () => {
    expect(buildFeeHistogram([])).toEqual([]);
    expect(buildFeeHistogram([100, 100])).toEqual([{ min: 100, max: 100, count: 2 }]);
  });
});

describe("copy as cURL", () => {
  it("posts the original XDR to sendTransaction with shell-safe quoting", () => {
    const command = sendTransactionCurl("https://rpc.example/it's", "AAAA+/==");
    expect(command).toContain(`curl -X POST 'https://rpc.example/it'\\''s'`);
    expect(command).toContain(`"method":"sendTransaction","params":{"transaction":"AAAA+/=="}`);
  });
});
