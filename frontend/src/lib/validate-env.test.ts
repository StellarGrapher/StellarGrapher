import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { validateEnv, validateStartupEnv } from "./validate-env";

const mainnet = {
  NEXT_PUBLIC_NETWORK: "mainnet",
  NEXT_PUBLIC_SITE_URL: "https://explorer.example.com",
};

describe("validateEnv (#201)", () => {
  it("accepts a standalone deployment without a database", () => {
    expect(validateEnv(mainnet)).toEqual({ errors: [], warnings: [] });
  });

  it("accepts an indexed deployment", () => {
    const env = { ...mainnet, DATABASE_URL: "postgresql://prism:s3cret@db:5432/prism", DATABASE_SSL: "true" };
    expect(validateEnv(env)).toEqual({ errors: [], warnings: [] });
  });

  it("accepts the docker compose defaults", () => {
    const { errors } = validateEnv({
      NEXT_PUBLIC_NETWORK: "testnet",
      NEXT_PUBLIC_HORIZON_URL: "https://horizon-testnet.stellar.org",
      NEXT_PUBLIC_SOROBAN_RPC_URL: "https://soroban-testnet.stellar.org",
      NEXT_PUBLIC_SITE_URL: "http://localhost:3000",
      DATABASE_URL: "postgresql://prism:prism@postgres:5432/prism",
      DATABASE_POOL_MAX: "10",
      DATABASE_IDLE_TIMEOUT_MS: "10000",
      DATABASE_SSL: "false",
    });
    expect(errors).toEqual([]);
  });

  it("rejects a misspelled network instead of falling back to testnet", () => {
    expect(validateEnv({ ...mainnet, NEXT_PUBLIC_NETWORK: "mainet" }).errors).toEqual([
      expect.stringContaining("NEXT_PUBLIC_NETWORK"),
    ]);
  });

  it("rejects endpoints that serve another network", () => {
    const { errors } = validateEnv({
      ...mainnet,
      NEXT_PUBLIC_SOROBAN_RPC_URL: "https://user:secret@soroban-testnet.stellar.org",
    });
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain("looks like testnet");
    expect(errors[0]).not.toContain("secret");
  });

  it("reports every malformed value at once, without echoing credentials", () => {
    const { errors } = validateEnv({
      ...mainnet,
      NEXT_PUBLIC_HORIZON_URL: "horizon.example.com",
      NEXT_PUBLIC_SITE_URL: "explorer.example.com",
      DATABASE_URL: "mysql://prism:secret@db/prism",
      DATABASE_POOL_MAX: "ten",
      RATE_LIMIT_REDIS_URL: "cache:6379",
    });
    for (const name of [
      "NEXT_PUBLIC_HORIZON_URL",
      "NEXT_PUBLIC_SITE_URL",
      "DATABASE_URL",
      "DATABASE_POOL_MAX",
      "RATE_LIMIT_REDIS_URL",
    ]) {
      expect(errors.some((error) => error.startsWith(name))).toBe(true);
    }
    expect(errors.join()).not.toContain("secret");
  });

  it("ignores database settings in standalone mode", () => {
    expect(validateEnv({ ...mainnet, DATABASE_POOL_MAX: "ten" }).errors).toEqual([]);
  });

  it("warns about local-only settings on mainnet", () => {
    const { errors, warnings } = validateEnv({
      NEXT_PUBLIC_NETWORK: "mainnet",
      DATABASE_URL: "postgresql://prism:prism@postgres:5432/prism",
    });
    expect(errors).toEqual([]);
    expect(warnings).toEqual([
      expect.stringContaining("NEXT_PUBLIC_SITE_URL"),
      expect.stringContaining("DATABASE_URL"),
    ]);
  });
});

describe("validateStartupEnv (#201)", () => {
  const invalid = { NODE_ENV: "production", NEXT_PUBLIC_NETWORK: "mainet" };

  beforeEach(() => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("exits with a failure when the environment is invalid", () => {
    const exit = vi.fn();
    validateStartupEnv(invalid, exit);
    expect(exit).toHaveBeenCalledWith(1);
  });

  it("only warns when nothing is fatal", () => {
    const exit = vi.fn();
    validateStartupEnv({ NODE_ENV: "production" }, exit);
    expect(console.warn).toHaveBeenCalled();
    expect(exit).not.toHaveBeenCalled();
  });

  it("leaves development servers and builds alone", () => {
    const exit = vi.fn();
    validateStartupEnv({ ...invalid, NODE_ENV: "development" }, exit);
    validateStartupEnv({ ...invalid, NEXT_PHASE: "phase-production-build" }, exit);
    expect(exit).not.toHaveBeenCalled();
  });
});
