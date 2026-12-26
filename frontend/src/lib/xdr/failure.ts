import { xdr } from "@stellar/stellar-sdk";
import { normalizeBase64 } from "./identify";

export interface TransactionFailure {
  /** The transaction-level code, e.g. "txFailed" or "txBadSeq". */
  resultCode: string;
  /** Per-operation outcomes, in order. */
  operations: { index: number; code: string; failed: boolean }[];
}

/**
 * What Horizon's result XDR says about a transaction's outcome.
 *
 * `undecodable` is kept apart from `succeeded` so a page can tell the reader
 * that a failure exists even when its reason can't be read. `missing` is kept
 * apart from `undecodable` too: no result XDR at all means the data never
 * arrived, which is a different problem from XDR we can't parse.
 */
export type TransactionFailureResult =
  | { status: "succeeded" }
  | { status: "failed"; failure: TransactionFailure }
  | { status: "undecodable" }
  | { status: "missing" };

/**
 * Decode why a transaction failed from Horizon's result XDR.
 *
 * Note that a failed transaction's operations are not all failures: the
 * ledger applies them in order and rolls the lot back, so earlier operations
 * commonly report success alongside the one that actually broke — which is why
 * each operation is reported with its own verdict rather than collapsed into a
 * single message.
 */
export function decodeTransactionFailure(resultXdrBase64: string): TransactionFailureResult {
  const base64 = normalizeBase64(resultXdrBase64 ?? "");
  if (!base64) return { status: "missing" };

  let result: xdr.TransactionResult;
  try {
    result = xdr.TransactionResult.fromXDR(base64, "base64");
  } catch {
    return { status: "undecodable" };
  }

  const resultCode = result.result().switch().name;
  if (resultCode === "txSuccess") return { status: "succeeded" };

  let operations: TransactionFailure["operations"] = [];
  try {
    operations = (result.result().results() ?? []).map((op, index) => {
      // An opInner result nests the operation's own result union; the generic
      // value() accessor reaches it without switching on every op type.
      const code =
        op.switch().name === "opInner"
          ? (op.tr() as unknown as { value(): { switch(): { name: string } } })
              .value()
              .switch()
              .name
          : op.switch().name;
      return { index, code, failed: !/Success$/.test(code) };
    });
  } catch {
    // Codes like txBadSeq carry no per-operation results.
  }

  return { status: "failed", failure: { resultCode, operations } };
}
