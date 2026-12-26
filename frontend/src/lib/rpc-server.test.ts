import { afterEach, describe, expect, it, vi } from "vitest";
import { createRpcServer } from "./rpc-server";
import { isRpcUnreachableError } from "./soroban";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("createRpcServer", () => {
  it("returns the answer of a node that responds in time", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json({ jsonrpc: "2.0", id: 1, result: { status: "healthy" } }))
    );
    await expect(createRpcServer("https://rpc.example.com", 1_000).getHealth()).resolves.toEqual({
      status: "healthy",
    });
  });

  it("gives up on a node that never responds, and reports it as unreachable", async () => {
    // Settles only when the request is aborted, like a connection that hangs.
    vi.stubGlobal(
      "fetch",
      vi.fn(
        (_url: string, init: RequestInit) =>
          new Promise((_, reject) => {
            init.signal?.addEventListener("abort", () => reject(init.signal?.reason));
          })
      )
    );
    const error = await createRpcServer("https://rpc.example.com", 20)
      .getHealth()
      .catch((err: unknown) => err);
    expect(String(error)).toMatch(/timeout of 20 ?ms exceeded/);
    expect(isRpcUnreachableError(error)).toBe(true);
  });
});
