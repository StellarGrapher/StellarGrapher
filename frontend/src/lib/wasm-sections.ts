import type { WasmSection } from "@/types";

const SECTION_NAMES = [
  "custom", "type", "import", "function", "table", "memory", "global",
  "export", "start", "element", "code", "data", "data count",
];
const HEADER_BYTES = 8;

/**
 * Split a WASM module into its sections. Each size includes the section's id and
 * length bytes, so the sizes plus the 8-byte module header add up to the module.
 * Returns null when the bytes aren't a well-formed module.
 */
export function parseWasmSections(wasm: Uint8Array): WasmSection[] | null {
  if (wasm.length < HEADER_BYTES || [0, 0x61, 0x73, 0x6d].some((b, i) => wasm[i] !== b)) return null;

  let offset = HEADER_BYTES;
  // Unsigned LEB128, at most 5 bytes for a u32.
  const readU32 = (): number | null => {
    let result = 0;
    for (let shift = 0; shift < 35 && offset < wasm.length; shift += 7) {
      const byte = wasm[offset++];
      result += (byte & 0x7f) * 2 ** shift;
      if ((byte & 0x80) === 0) return result;
    }
    return null;
  };

  const sections: WasmSection[] = [{ kind: "other", name: "module header", size: HEADER_BYTES }];
  while (offset < wasm.length) {
    const start = offset;
    const id = wasm[offset++];
    const length = readU32();
    if (length === null || id >= SECTION_NAMES.length || offset + length > wasm.length) return null;
    const end = offset + length;

    let name = SECTION_NAMES[id];
    if (id === 0) {
      const nameLength = readU32();
      if (nameLength === null || offset + nameLength > end) return null;
      name = new TextDecoder().decode(wasm.subarray(offset, offset + nameLength)) || "(unnamed)";
    }

    const kind = id === 0 ? "custom" : id === 10 ? "code" : id === 11 ? "data" : "other";
    sections.push({ kind, name, size: end - start });
    offset = end;
  }
  return sections;
}
