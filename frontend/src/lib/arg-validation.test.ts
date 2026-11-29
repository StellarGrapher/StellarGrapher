import { describe, expect, it } from "vitest";
import { validateArg } from "./arg-validation";
import type { ContractTypeDef } from "@/types";

describe("validateArg", () => {
  it("requires every argument except Option and Void", () => {
    expect(validateArg("  ", "String")).toBe("This field is required.");
    expect(validateArg("", "Option<U32>")).toBeNull();
    expect(validateArg("", "Void")).toBeNull();
  });

  it("checks integer syntax and bounds", () => {
    expect(validateArg("-170141183460469231731687303715884105728", "I128")).toBeNull();
    expect(validateArg("170141183460469231731687303715884105728", "I128")).toMatch(/i128/);
    expect(validateArg("1.5", "I128")).toMatch(/i128/);
    expect(validateArg("-1", "U32")).toMatch(/u32/);
    expect(validateArg("4294967295", "U32")).toBeNull();
  });

  it("checks other scalars", () => {
    expect(validateArg("yes", "Bool")).not.toBeNull();
    expect(validateArg("has space", "Symbol")).not.toBeNull();
    expect(validateArg("GABC", "Address")).not.toBeNull();
    expect(validateArg(`C${"A".repeat(55)}`, "Address")).toBeNull();
    expect(validateArg("0xabc", "Bytes")).not.toBeNull();
  });

  it("checks containers and their elements", () => {
    expect(validateArg("[1, 2]", "Vec<U32>")).toBeNull();
    expect(validateArg('[1, "x"]', "Vec<U32>")).toMatch(/^Item 2/);
    expect(validateArg('{"a": -1}', "Map<Symbol, U32>")).toMatch(/^Key "a"/);
    expect(validateArg("abc", "Option<I64>")).toMatch(/i64/);
  });

  it("checks contract-defined types", () => {
    const types: ContractTypeDef[] = [
      { kind: "struct", name: "Note", fields: [{ name: "text", type: "String" }] },
      { kind: "enum", name: "Colour", cases: [{ name: "Red", value: 0 }] },
    ];
    expect(validateArg("{}", "Note", types)).toMatch(/text/);
    expect(validateArg('{"text": "hi"}', "Note", types)).toBeNull();
    expect(validateArg("Blue", "Colour", types)).toMatch(/Red/);
  });
});
