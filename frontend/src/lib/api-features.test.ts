import { brotliDecompressSync, gunzipSync } from "node:zlib";
import { describe, expect, it, vi } from "vitest";
import { apiError } from "./api-error";
import { apiErrorMessage } from "./api-error-message";
import { apiRoute } from "./api-route";
import { compressResponse } from "./compression";
import { toContractAbi } from "./contract-abi";

const request = (acceptEncoding?: string) =>
  new Request("http://localhost/api/x", {
    headers: acceptEncoding ? { "accept-encoding": acceptEncoding } : {},
  });

describe("structured API errors", () => {
  it("uses the { error: { code, message } } shape", async () => {
    const body = await apiError(404, "LEDGER_NOT_FOUND", "Ledger not found").json();
    expect(body).toEqual({ error: { code: "LEDGER_NOT_FOUND", message: "Ledger not found" } });
    expect(apiErrorMessage(body)).toBe("Ledger not found");
  });

  it("turns a thrown error into a 500 without leaking its message", async () => {
    vi.spyOn(console, "error").mockImplementationOnce(() => {});
    const res = await apiRoute(async () => {
      throw new Error("password=hunter2");
    })(request());
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({
      error: { code: "INTERNAL_ERROR", message: "Internal server error" },
    });
  });
});

describe("compressResponse", () => {
  const large = { data: "x".repeat(4096) };

  it.each([
    ["br", "gzip, br", brotliDecompressSync],
    ["gzip", "gzip", gunzipSync],
  ])("compresses large bodies with %s", async (encoding, accept, decompress) => {
    const res = await compressResponse(request(accept), Response.json(large));
    expect(res.headers.get("content-encoding")).toBe(encoding);
    expect(res.headers.get("vary")).toBe("Accept-Encoding");
    const body = decompress(Buffer.from(await res.arrayBuffer()));
    expect(JSON.parse(body.toString())).toEqual(large);
  });

  it("leaves small bodies, and clients without support, uncompressed", async () => {
    const small = await compressResponse(request("br"), Response.json({ ok: true }));
    expect(small.headers.has("content-encoding")).toBe(false);
    const plain = await compressResponse(request("br;q=0"), Response.json(large));
    expect(plain.headers.has("content-encoding")).toBe(false);
    expect(await plain.json()).toEqual(large);
  });
});

describe("toContractAbi", () => {
  it("returns functions, events and flattened errors with docs", () => {
    const abi = toContractAbi({
      size: 1,
      functions: [{ name: "get", inputs: [], outputs: ["U32"], doc: "Read it." }],
      events: [],
      types: [{ kind: "error", name: "Error", cases: [{ name: "Missing", value: 1 }] }],
    });
    expect(abi).toEqual({
      functions: [{ name: "get", inputs: [], outputs: ["U32"], docs: "Read it." }],
      events: [],
      errors: [{ enum: "Error", name: "Missing", code: 1, docs: "" }],
    });
  });
});
