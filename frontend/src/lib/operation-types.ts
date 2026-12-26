// Soroban operation types a transaction can be filtered by. This module is
// imported by client components, so it must not pull in the Stellar SDK.

export const SOROBAN_OPERATION_TYPES = [
  "invokeHostFunction",
  "uploadContractWasm",
  "createContract",
  "extendFootprintTtl",
  "restoreFootprint",
] as const;

export type SorobanOperationType = (typeof SOROBAN_OPERATION_TYPES)[number];

/**
 * Keep the rows carrying at least one of the selected operation types. An empty
 * selection is the "All" state and keeps every row.
 */
export function filterByOperationType<T extends { operationTypes: SorobanOperationType[] }>(
  rows: T[],
  selected: ReadonlySet<SorobanOperationType>
): T[] {
  if (selected.size === 0) return rows;
  return rows.filter((row) => row.operationTypes.some((type) => selected.has(type)));
}
