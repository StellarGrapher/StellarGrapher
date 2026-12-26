import { describe, expect, it } from "vitest";
import { ttlStatus } from "./ttl";

describe("ttlStatus", () => {
  it.each([
    [1001, "green", "Active"],
    [1000, "orange", "Expiring Soon"],
    [100, "orange", "Expiring Soon"],
    [99, "red", "Expiring Soon"],
    [0, "red", "Expired"],
    [-5, "red", "Expired"],
  ])("classifies %i ledgers", (ttl, tone, label) => {
    expect(ttlStatus(ttl)).toEqual({ tone, label });
  });
});
