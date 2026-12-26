/** Keeps the settings in docs/mainnet-deployment.md deployable (#202). */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { validateEnv } from "./validate-env";

const runbook = readFileSync(
  path.resolve(import.meta.dirname, "../../../docs/mainnet-deployment.md"),
  "utf8"
);

/** The variables of every ```dotenv block, in order. */
const environments = Array.from(runbook.matchAll(/```dotenv\n([\s\S]*?)```/g), ([, block]) =>
  Object.fromEntries(
    block
      .split("\n")
      .filter((line) => line.includes("=") && !line.startsWith("#"))
      .map((line) => [line.slice(0, line.indexOf("=")), line.slice(line.indexOf("=") + 1)])
  )
);

describe("mainnet runbook", () => {
  it("gives an environment for the standalone and the indexed mode", () => {
    expect(environments).toHaveLength(2);
    const [standalone, indexed] = environments;
    expect(standalone).not.toHaveProperty("POSTGRES_PASSWORD");
    expect(indexed).toHaveProperty("POSTGRES_PASSWORD");
  });

  it("passes startup validation as mainnet in both modes", () => {
    for (const env of environments) {
      expect(env.NEXT_PUBLIC_NETWORK).toBe("mainnet");
      expect(validateEnv(env)).toEqual({ errors: [], warnings: [] });
    }
  });

  it("sets the endpoints Compose would otherwise default to testnet", () => {
    for (const env of environments) {
      const composeDefaults = {
        NEXT_PUBLIC_NETWORK: env.NEXT_PUBLIC_NETWORK,
        NEXT_PUBLIC_HORIZON_URL: "https://horizon-testnet.stellar.org",
        NEXT_PUBLIC_SOROBAN_RPC_URL: "https://soroban-testnet.stellar.org",
      };
      expect(validateEnv(composeDefaults).errors).toHaveLength(2);
      expect(validateEnv({ ...composeDefaults, ...env }).errors).toEqual([]);
    }
  });
});
