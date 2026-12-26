import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { resolveConfig } from "./config";

const repoRoot = path.resolve(import.meta.dirname, "../../..");
const read = (file: string) => readFileSync(path.join(repoRoot, file), "utf8");

const doc = read("docs/mainnet-rpc.md");
const sources = [
  "frontend/src/lib/soroban.ts",
  "frontend/src/lib/soroban-fees.ts",
  "indexer/src/index.ts",
  "indexer/src/backfill.ts",
].map(read);

/** Every method of the Stellar RPC API. */
const RPC_METHODS = [
  "getEvents",
  "getFeeStats",
  "getHealth",
  "getLatestLedger",
  "getLedgerEntries",
  "getLedgers",
  "getNetwork",
  "getTransaction",
  "getTransactions",
  "getVersionInfo",
  "sendTransaction",
  "simulateTransaction",
];

/** RPC methods the source calls that have no row in the provider requirements table. */
function undocumentedMethods(source: string): string[] {
  return RPC_METHODS.filter(
    (method) => source.includes(`.${method}(`) && !doc.includes(`| \`${method}\``)
  );
}

describe("production RPC provider requirements", () => {
  it("lists every RPC method Prism calls", () => {
    expect(undocumentedMethods(sources.join("\n"))).toEqual([]);
  });

  it("notices a call the document doesn't list", () => {
    expect(undocumentedMethods("await server().getLedgers({})")).toEqual(["getLedgers"]);
  });

  it("names the mainnet endpoints Prism falls back to", () => {
    const { sorobanRpcUrl, horizonUrl } = resolveConfig({ NEXT_PUBLIC_NETWORK: "mainnet" });
    expect(doc).toContain(`\`${sorobanRpcUrl}\``);
    expect(doc).toContain(`\`${horizonUrl}\``);
  });
});
