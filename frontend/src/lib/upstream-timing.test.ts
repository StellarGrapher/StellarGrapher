import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { timeUpstream } from "./upstream-timing";

const info = vi.spyOn(console, "info");
const warn = vi.spyOn(console, "warn");

beforeEach(() => {
  info.mockReset().mockImplementation(() => {});
  warn.mockReset().mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
});

/** The single JSON line written to `spy`. */
function line(spy: typeof info): Record<string, unknown> {
  expect(spy).toHaveBeenCalledOnce();
  return JSON.parse(spy.mock.calls[0][0] as string);
}

describe("timeUpstream (#207)", () => {
  it("logs the duration of a request as one JSON line", async () => {
    vi.useFakeTimers();
    const response = { status: 200 };
    const pending = timeUpstream("horizon", "/ledgers/12", async () => {
      await new Promise((resolve) => setTimeout(resolve, 250));
      return response;
    });
    await vi.advanceTimersByTimeAsync(250);

    expect(await pending).toBe(response);
    expect(line(info)).toEqual({
      level: "info",
      timestamp: expect.any(String),
      service: "frontend",
      requestId: null,
      msg: "upstream request",
      upstream: "horizon",
      operation: "/ledgers/12",
      outcome: "ok",
      status: 200,
      durationMs: 250,
    });
    expect(warn).not.toHaveBeenCalled();
  });

  it("treats a 404 as an answer rather than a failure", async () => {
    await timeUpstream("horizon", "/ledgers/12", async () => ({ status: 404 }));
    expect(line(info)).toMatchObject({ outcome: "not_found", status: 404 });
  });

  it("warns about a failing status", async () => {
    await timeUpstream("horizon", "/ledgers/12", async () => ({ status: 503 }));
    expect(line(warn)).toMatchObject({ level: "warn", outcome: "error", status: 503 });
  });

  it("warns about a JSON-RPC error, which arrives in a 200", async () => {
    await timeUpstream("soroban-rpc", "getEvents", async () => ({
      status: 200,
      data: { error: { code: -32600, message: "bad request" } },
    }));
    expect(line(warn)).toMatchObject({ upstream: "soroban-rpc", operation: "getEvents", outcome: "error" });
  });

  it("times a request that throws, without logging its message", async () => {
    const error = new TypeError("connect failed: https://user:secret@rpc.example.com");
    await expect(
      timeUpstream("soroban-rpc", "getHealth", async () => {
        throw error;
      })
    ).rejects.toBe(error);
    expect(line(warn)).toMatchObject({
      outcome: "error",
      status: null,
      durationMs: expect.any(Number),
      error: "TypeError",
    });
    expect(warn.mock.calls[0][0]).not.toContain("secret");
  });

  it("times Soroban RPC calls by method name", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json({ jsonrpc: "2.0", id: 1, result: { status: "healthy" } }))
    );
    try {
      const { checkRpcHealth } = await import("./soroban");
      await checkRpcHealth();
    } finally {
      vi.unstubAllGlobals();
    }
    expect(line(info)).toMatchObject({
      upstream: "soroban-rpc",
      operation: "getHealth",
      outcome: "ok",
      status: 200,
    });
  });
});
