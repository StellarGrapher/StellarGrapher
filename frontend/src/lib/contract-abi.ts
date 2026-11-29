import type { ContractWasmInfo } from "@/types";

export interface ContractAbi {
  functions: {
    name: string;
    inputs: { name: string; type: string }[];
    outputs: string[];
    docs: string;
  }[];
  events: {
    name: string;
    prefixTopics: string[];
    params: { name: string; type: string; location: "topic" | "data" }[];
    dataFormat: "map" | "vec" | "single-value";
    docs: string;
  }[];
  /** One entry per error case, across every error enum the contract declares. */
  errors: { enum: string; name: string; code: number; docs: string }[];
}

/** Shape a parsed contract spec as the ABI served by /api/contract/[id]/abi. */
export function toContractAbi({ functions, events, types }: ContractWasmInfo): ContractAbi {
  return {
    functions: functions.map(({ name, inputs, outputs, doc }) => ({
      name,
      inputs,
      outputs,
      docs: doc ?? "",
    })),
    events: events.map(({ doc, ...event }) => ({ ...event, docs: doc ?? "" })),
    errors: types.flatMap((type) =>
      type.kind === "error"
        ? type.cases.map((c) => ({ enum: type.name, name: c.name, code: c.value, docs: c.doc ?? "" }))
        : []
    ),
  };
}
