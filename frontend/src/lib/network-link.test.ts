import { describe, expect, it } from "vitest";
import { networkLink, selectedNetwork } from "./network-link";

const SITE = "https://prism.example.com";

describe("selectedNetwork", () => {
  it("uses the network picked in the URL", () => {
    expect(selectedNetwork("network=futurenet", "testnet")).toBe("futurenet");
  });

  it("falls back to the deployment's network when missing or unknown", () => {
    expect(selectedNetwork("", "mainnet")).toBe("mainnet");
    expect(selectedNetwork("network=nope", "mainnet")).toBe("mainnet");
  });
});

describe("networkLink", () => {
  it("links to the current page on the public site, with its network", () => {
    expect(networkLink(SITE, "http://10.0.0.5:3000", "/contract/CABC", "", "mainnet")).toBe(
      "https://prism.example.com/contract/CABC?network=mainnet"
    );
  });

  it("keeps other query parameters and replaces an existing network", () => {
    expect(networkLink(SITE, null, "/search", "q=CABC&network=nope", "testnet")).toBe(
      "https://prism.example.com/search?q=CABC&network=testnet"
    );
  });

  it("uses the browser's address when the site URL is the localhost default", () => {
    expect(
      networkLink("http://localhost:3000", "https://explorer.example.com", "/xdr", "", "testnet")
    ).toBe("https://explorer.example.com/xdr?network=testnet");
    expect(networkLink("http://localhost:3000", null, "/xdr", "", "testnet")).toBe(
      "http://localhost:3000/xdr?network=testnet"
    );
  });

  it("never lets the path change the host", () => {
    expect(new URL(networkLink(SITE, null, "//evil.example", "", "testnet")).host).toBe(
      "prism.example.com"
    );
  });
});
