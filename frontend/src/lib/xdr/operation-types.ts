import { xdr } from "@stellar/stellar-sdk";
import type { SorobanOperationType } from "../operation-types";
import { v1Tx } from "./invocation";

/**
 * The distinct Soroban operation types in a base64 transaction envelope.
 *
 * Uploading Wasm and creating a contract are both InvokeHostFunction operations
 * on the wire; they are reported under their own names so that
 * `invokeHostFunction` means an actual contract call. Returns an empty list for
 * classic transactions and for envelopes this SDK can't decode.
 */
export function sorobanOperationTypes(envelopeXdr: string): SorobanOperationType[] {
  try {
    const tx = v1Tx(xdr.TransactionEnvelope.fromXDR(envelopeXdr, "base64"));
    if (!tx) return [];
    const types = new Set<SorobanOperationType>();
    for (const op of tx.operations()) {
      const body = op.body();
      switch (body.switch().name) {
        case "extendFootprintTtl":
          types.add("extendFootprintTtl");
          break;
        case "restoreFootprint":
          types.add("restoreFootprint");
          break;
        case "invokeHostFunction": {
          const hostFn = body.invokeHostFunctionOp().hostFunction().switch().name;
          if (hostFn === "hostFunctionTypeUploadContractWasm") types.add("uploadContractWasm");
          else if (hostFn === "hostFunctionTypeInvokeContract") types.add("invokeHostFunction");
          else types.add("createContract");
          break;
        }
      }
    }
    return Array.from(types);
  } catch {
    return [];
  }
}
