import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/soroban", () => ({ checkRpcHealth: vi.fn(async () => {}) }));
vi.mock("@/lib/horizon", () => ({ checkHorizonHealth: vi.fn(async () => {}) }));
vi.mock("@/lib/indexed-db", () => ({
  isIndexerConfigured: vi.fn(() => false),
  pingDatabase: vi.fn(async () => {}),
}));

import { checkHorizonHealth } from "@/lib/horizon";
import { _clearHealthCacheForTesting } from "@/lib/health";
import { isIndexerConfigured, pingDatabase } from "@/lib/indexed-db";
import { checkRpcHealth } from "@/lib/soroban";
import { GET as live } from "./live/route";
import { GET as ready } from "./ready/route";

const request = (probe: string) => new Request(`http://localhost/api/health/${probe}`);

beforeEach(() => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
  vi.clearAllMocks();
  _clearHealthCacheForTesting();
});

describe("GET /api/health/live", () => {
  it("is ok without checking any dependency", async () => {
    const res = await live(request("live"));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: "ok" });
    expect(checkRpcHealth).not.toHaveBeenCalled();
    expect(checkHorizonHealth).not.toHaveBeenCalled();
    expect(pingDatabase).not.toHaveBeenCalled();
  });
});

describe("GET /api/health/ready", () => {
  it("is ready in standalone mode", async () => {
    const res = await ready(request("ready"));
    expect(res.status).toBe(200);
    expect((await res.json()).components.db).toBe("not_configured");
  });

  it("isn't ready while an upstream is down, though the process is still live", async () => {
    vi.mocked(checkHorizonHealth).mockRejectedValueOnce(new Error("refused"));
    const res = await ready(request("ready"));
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({
      status: "degraded",
      components: { rpc: "ok", horizon: "down", db: "not_configured" },
    });
    expect((await live(request("live"))).status).toBe(200);
  });

  it("isn't ready in indexed mode while Postgres is down", async () => {
    vi.mocked(isIndexerConfigured).mockReturnValueOnce(true);
    vi.mocked(pingDatabase).mockRejectedValueOnce(new Error("refused"));
    const res = await ready(request("ready"));
    expect(res.status).toBe(503);
    expect((await res.json()).components.db).toBe("down");
  });
});
