import { describe, expect, it } from "vitest";
import { mainnetInvocationRisks } from "./invocation-risk";
import type { SimulationResult } from "./soroban";

const simulated: SimulationResult = {
  success: true,
  resourceFeeStroops: "99900",
  feeBreakdown: { inclusionFee: "100", resourceFee: "99900", refundableFee: "500" },
  resources: { instructions: 1000, readBytes: 100, writeBytes: 50, readEntries: 2, writeEntries: 1 },
};

describe("mainnetInvocationRisks", () => {
  it("returns nothing off mainnet", () => {
    expect(mainnetInvocationRisks("testnet", simulated)).toBeNull();
    expect(mainnetInvocationRisks("futurenet")).toBeNull();
  });

  it("explains the general risks on mainnet before any simulation", () => {
    const risks = mainnetInvocationRisks("mainnet");
    expect(risks).toHaveLength(3);
    expect(risks?.join(" ")).toMatch(/real XLM/);
  });

  it("adds the fee and state change from a successful simulation", () => {
    const risks = mainnetInvocationRisks("mainnet", simulated)!;
    expect(risks).toContain("This call would cost at least 0.0100000 XLM in fees, more when the network is busy.");
    expect(risks).toContain("This call would write 1 ledger entry, so it changes on-chain state.");
  });

  it("doesn't claim a fee or state change for a failed or read-only simulation", () => {
    expect(mainnetInvocationRisks("mainnet", { success: false, error: "boom" })).toHaveLength(3);
    const readOnly = mainnetInvocationRisks("mainnet", {
      success: true,
      resourceFeeStroops: "not a number",
      resources: { ...simulated.resources!, writeEntries: 0 },
    });
    expect(readOnly).toHaveLength(3);
  });
});
