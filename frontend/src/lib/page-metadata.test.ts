import { afterEach, describe, expect, it, vi } from "vitest";
import { parseNetwork } from "./config";
import { pageMetadata } from "./page-metadata";

const page = { title: "Contract CABC", description: "A contract." };

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("pageMetadata", () => {
  it("names the network in the title, description and social cards", () => {
    const named = {
      title: "Contract CABC (Mainnet)",
      description: "A contract. Network: Stellar Mainnet.",
    };
    const metadata = pageMetadata(page, "mainnet");
    expect(metadata).toMatchObject(named);
    expect(metadata.openGraph).toMatchObject(named);
    expect(metadata.twitter).toMatchObject(named);
  });

  it("uses the configured network by default", async () => {
    vi.stubEnv("NEXT_PUBLIC_NETWORK", "futurenet");
    vi.resetModules();
    const fresh = await import("./page-metadata");
    expect(fresh.pageMetadata(page).title).toBe("Contract CABC (Futurenet)");
  });

  it("names testnet when the configured network is unknown, as the rest of the app does", () => {
    expect(pageMetadata(page, parseNetwork("mainet")).title).toBe("Contract CABC (Testnet)");
  });
});
