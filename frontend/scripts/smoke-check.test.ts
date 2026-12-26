import { afterEach, describe, expect, it, vi } from "vitest";
import { runSmokeChecks } from "./smoke-check.mjs";

const URL_BASE = "https://explorer.example.com";

/** Serves a healthy standalone testnet deployment, with overrides for the health answer. */
function stubDeployment(health: object = {}, status = 200, homeHeaders?: Record<string, string>) {
  const fetchMock = vi.fn(async (url: string) => {
    if (url.endsWith("/api/health")) {
      return Response.json(
        {
          status: "ok",
          network: "testnet",
          components: { rpc: "ok", horizon: "ok", db: "not_configured" },
          ...health,
        },
        { status }
      );
    }
    if (url.endsWith("/api/stats/network")) return Response.json({ latestLedger: 1234 });
    return new Response("<html></html>", {
      headers: homeHeaders ?? { "Strict-Transport-Security": "max-age=31536000" },
    });
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

const failures = async (network: string, mode: string) =>
  (await runSmokeChecks(URL_BASE, { network, mode })).filter((r) => !r.ok).map((r) => r.name);

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("runSmokeChecks", () => {
  it("passes a healthy standalone deployment", async () => {
    const fetchMock = stubDeployment();
    const results = await runSmokeChecks(`${URL_BASE}/`, { network: "testnet", mode: "standalone" });
    expect(results.filter((r) => !r.ok)).toEqual([]);
    expect(fetchMock.mock.calls.map(([url]) => url)).toContain(`${URL_BASE}/api/health`);
  });

  it("passes a healthy indexed deployment", async () => {
    stubDeployment({ components: { rpc: "ok", horizon: "ok", db: "ok" } });
    expect(await failures("testnet", "indexed")).toEqual([]);
  });

  it("fails when the deployment is on another network or has no indexer database", async () => {
    stubDeployment();
    expect(await failures("mainnet", "indexed")).toEqual(["network", "indexed mode"]);
  });

  it("fails a degraded deployment and names the component that is down", async () => {
    stubDeployment(
      { status: "degraded", components: { rpc: "down", horizon: "ok", db: "not_configured" } },
      503
    );
    const results = await runSmokeChecks(URL_BASE, { network: "testnet", mode: "standalone" });
    const health = results.find((r) => r.name === "health");
    expect(health?.ok).toBe(false);
    expect(health?.detail).toContain('"rpc":"down"');
  });

  it("fails an HTTPS deployment that sends no HSTS header", async () => {
    stubDeployment({}, 200, {});
    expect(await failures("testnet", "standalone")).toEqual(["home page"]);
  });

  it("reports every check as failed, instead of throwing, when the host is unreachable", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("fetch failed")));
    const results = await runSmokeChecks(URL_BASE, { network: "testnet", mode: "standalone" });
    expect(results.every((r) => !r.ok)).toBe(true);
  });
});
