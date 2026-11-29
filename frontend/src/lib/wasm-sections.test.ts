import { describe, expect, it } from "vitest";
import { parseWasmSections } from "./wasm-sections";

const header = [0, 0x61, 0x73, 0x6d, 1, 0, 0, 0];

describe("parseWasmSections", () => {
  it("sizes code, data and custom sections so they add up to the module", () => {
    const wasm = new Uint8Array([
      ...header,
      10, 1, 0, // code
      11, 1, 0, // data
      0, 4, 2, 0x68, 0x69, 0xff, // custom "hi"
    ]);
    const sections = parseWasmSections(wasm)!;
    expect(sections.map((s) => [s.kind, s.name, s.size])).toEqual([
      ["other", "module header", 8],
      ["code", "code", 3],
      ["data", "data", 3],
      ["custom", "hi", 6],
    ]);
    expect(sections.reduce((sum, s) => sum + s.size, 0)).toBe(wasm.length);
  });

  it("returns null for bytes it can't parse", () => {
    expect(parseWasmSections(new Uint8Array([1, 2, 3]))).toBeNull();
    expect(parseWasmSections(new Uint8Array([...header, 10, 50, 0]))).toBeNull();
  });
});
