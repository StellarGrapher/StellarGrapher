// Client-side checks for the invoke tool's arguments. Deliberately free of
// runtime imports so stellar-sdk stays out of the browser bundle; the server's
// coerceArgInput remains the authority (it also verifies address checksums).
import type { ContractTypeDef } from "@/types";

const INTEGER_TYPES: Record<string, { bits: number; signed: boolean }> = {
  u32: { bits: 32, signed: false },
  i32: { bits: 32, signed: true },
  u64: { bits: 64, signed: false },
  i64: { bits: 64, signed: true },
  u128: { bits: 128, signed: false },
  i128: { bits: 128, signed: true },
  u256: { bits: 256, signed: false },
  i256: { bits: 256, signed: true },
};

/** True when the argument may be left empty. */
export function isOptionalType(type: string): boolean {
  return /^Option<.+>$/.test(type.trim()) || type.trim().toLowerCase() === "void";
}

/** Split a generic's argument list on top-level commas. */
function splitTypeArgs(inner: string): string[] {
  const args: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < inner.length; i++) {
    if (inner[i] === "<") depth++;
    else if (inner[i] === ">") depth--;
    else if (inner[i] === "," && depth === 0) {
      args.push(inner.slice(start, i).trim());
      start = i + 1;
    }
  }
  args.push(inner.slice(start).trim());
  return args;
}

function parseJson(raw: string): { value: unknown } | null {
  try {
    return { value: JSON.parse(raw) };
  } catch {
    return null;
  }
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function elementInput(value: unknown): string {
  return typeof value === "string" ? value : JSON.stringify(value);
}

/** Validate one raw argument against its spec type. Returns an error message, or null when valid. */
export function validateArg(raw: string, type: string, types: ContractTypeDef[] = []): string | null {
  if (raw.trim() === "") return isOptionalType(type) ? null : "This field is required.";
  return checkValue(raw, type.trim(), types);
}

function checkValue(raw: string, type: string, types: ContractTypeDef[]): string | null {
  const value = raw.trim();
  const lower = type.toLowerCase();

  const integer = INTEGER_TYPES[lower];
  if (integer) {
    const one = BigInt(1);
    const span = one << BigInt(integer.signed ? integer.bits - 1 : integer.bits);
    const min = integer.signed ? -span : BigInt(0);
    const max = span - one;
    const pattern = integer.signed ? /^-?\d+$/ : /^\d+$/;
    if (!pattern.test(value) || BigInt(value) < min || BigInt(value) > max) {
      return integer.bits <= 32
        ? `Must be a valid ${lower} (whole number from ${min} to ${max}).`
        : `Must be a valid ${lower} (${integer.signed ? "signed" : "unsigned"} whole number within ${integer.bits} bits).`;
    }
    return null;
  }

  if (lower === "bool") {
    return /^(true|false)$/i.test(value) ? null : 'Must be "true" or "false".';
  }
  if (lower === "symbol") {
    return /^[A-Za-z0-9_]{1,32}$/.test(raw)
      ? null
      : "Must be a symbol: up to 32 letters, digits or underscores.";
  }
  if (lower === "address") {
    return /^([GC][A-Z2-7]{55}|M[A-Z2-7]{68})$/.test(value)
      ? null
      : "Must be a valid account (G… or M…) or contract (C…) address.";
  }
  if (lower === "bytes" || lower === "bytesn") {
    return /^(0x)?([0-9a-fA-F]{2})*$/.test(value) ? null : "Must be hex with an even number of digits.";
  }

  const generic = /^(Vec|Map|Option)<(.+)>$/.exec(type);
  if (generic) {
    const [, name, inner] = generic;
    if (name === "Option") {
      return value.toLowerCase() === "null" ? null : checkValue(raw, inner.trim(), types);
    }
    const parsed = parseJson(value);
    if (name === "Vec") {
      if (!parsed || !Array.isArray(parsed.value)) return 'Must be a JSON array, e.g. ["a", "b"].';
      for (let i = 0; i < parsed.value.length; i++) {
        const error = checkValue(elementInput(parsed.value[i]), inner.trim(), types);
        if (error) return `Item ${i + 1}: ${error}`;
      }
      return null;
    }
    if (!parsed || !isPlainObject(parsed.value)) return 'Must be a JSON object, e.g. {"key": 1}.';
    const [keyType, valueType] = splitTypeArgs(inner);
    for (const [key, entry] of Object.entries(parsed.value)) {
      const error =
        checkValue(key, keyType, types) ?? checkValue(elementInput(entry), valueType, types);
      if (error) return `Key "${key}": ${error}`;
    }
    return null;
  }

  const def = types.find((d) => d.name === type);
  if (!def || def.kind === "error") return null;

  if (def.kind === "enum") {
    return def.cases.some((c) => c.name === value || c.value === Number(value))
      ? null
      : `Must be one of: ${def.cases.map((c) => c.name).join(", ")}.`;
  }

  const parsed = parseJson(value);
  if (def.kind === "union") {
    if (def.cases.some((c) => c.name === value && c.types.length === 0)) return null;
    const keys = parsed && isPlainObject(parsed.value) ? Object.keys(parsed.value) : [];
    return keys.length === 1 && def.cases.some((c) => c.name === keys[0])
      ? null
      : `Must be a variant name or {"Variant": [...]}. Cases: ${def.cases.map((c) => c.name).join(", ")}.`;
  }

  if (def.fields.length > 0 && def.fields.every((f) => /^\d+$/.test(f.name))) {
    return parsed && Array.isArray(parsed.value) && parsed.value.length === def.fields.length
      ? null
      : `Must be a JSON array of ${def.fields.length} value(s).`;
  }
  if (!parsed || !isPlainObject(parsed.value)) {
    return `Must be a JSON object with fields: ${def.fields.map((f) => f.name).join(", ")}.`;
  }
  const object = parsed.value;
  const missing = def.fields.filter((f) => !(f.name in object)).map((f) => f.name);
  return missing.length > 0 ? `Missing field(s): ${missing.join(", ")}.` : null;
}
