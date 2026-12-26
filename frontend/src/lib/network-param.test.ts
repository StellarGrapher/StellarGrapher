import { describe, expect, it } from "vitest";
import { selectedNetwork, withNetwork } from "./network-param";

describe("withNetwork", () => {
  it("adds the selected network to in-app links", () => {
    expect(withNetwork("/explorer", "futurenet")).toBe("/explorer?network=futurenet");
    expect(withNetwork("/search?q=a%20b", "mainnet")).toBe("/search?q=a%20b&network=mainnet");
    expect(withNetwork("/tx/abc#events", "mainnet")).toBe("/tx/abc?network=mainnet#events");
  });

  it("leaves links alone without a known selection", () => {
    for (const raw of [null, undefined, "", "bogus", "mainnet&x=1", ["mainnet", "testnet"]]) {
      expect(withNetwork("/explorer", raw)).toBe("/explorer");
    }
  });

  it("leaves external links and explicit networks alone", () => {
    expect(withNetwork("https://example.com/a", "mainnet")).toBe("https://example.com/a");
    expect(withNetwork("//example.com/a", "mainnet")).toBe("//example.com/a");
    expect(withNetwork("#top", "mainnet")).toBe("#top");
    expect(withNetwork("/xdr?network=testnet", "mainnet")).toBe("/xdr?network=testnet");
  });
});

describe("selectedNetwork", () => {
  it("accepts only known networks", () => {
    expect(selectedNetwork("futurenet")).toBe("futurenet");
    expect(selectedNetwork("FUTURENET")).toBeNull();
    expect(selectedNetwork(undefined)).toBeNull();
  });
});
