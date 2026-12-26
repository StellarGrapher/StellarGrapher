import { describe, expect, it, vi } from "vitest";
import { productionEnvErrors, requireValidProductionEnv } from "./env.js";

const valid = {
  NODE_ENV: "production",
  DATABASE_URL: "postgresql://prism:secret@postgres:5432/prism",
  SOROBAN_RPC_URL: "https://rpc.example.com",
};

describe("productionEnvErrors (#201)", () => {
  it("accepts a complete environment", () => {
    expect(productionEnvErrors(valid)).toEqual([]);
  });

  it("accepts a failover list in place of a single endpoint", () => {
    const env = {
      DATABASE_URL: valid.DATABASE_URL,
      SOROBAN_RPC_URLS: "https://a.example.com, https://b.example.com",
    };
    expect(productionEnvErrors(env)).toEqual([]);
  });

  it("reports every missing variable at once", () => {
    expect(productionEnvErrors({ DATABASE_URL: " " })).toEqual([
      "DATABASE_URL is required",
      "SOROBAN_RPC_URL or SOROBAN_RPC_URLS is required",
    ]);
  });

  it("rejects unusable URLs without echoing them", () => {
    const errors = productionEnvErrors({
      DATABASE_URL: "mysql://prism:secret@db/prism",
      SOROBAN_RPC_URLS: "https://a.example.com,http://user:secret@b.example.com",
    });
    expect(errors).toHaveLength(2);
    expect(errors[1]).toContain("SOROBAN_RPC_URLS");
    expect(errors.join()).not.toContain("secret");
  });
});

describe("requireValidProductionEnv (#201)", () => {
  it("exits only for an invalid production environment", () => {
    const stderr = vi.spyOn(process.stderr, "write").mockImplementation((() => true) as never);
    const exit = vi.fn();
    try {
      requireValidProductionEnv(valid, exit);
      requireValidProductionEnv({ NODE_ENV: "development" }, exit);
      expect(exit).not.toHaveBeenCalled();

      requireValidProductionEnv({ NODE_ENV: "production" }, exit);
      expect(exit).toHaveBeenCalledWith(1);
    } finally {
      stderr.mockRestore();
    }
  });
});
