import { apiError } from "./api-error";
import { isRpcUnreachableError, RpcError } from "./soroban";

/**
 * The 502 for a Soroban RPC outage, or null when `error` is something else (an
 * indexer database failure, a bug). A 404 is only for records the node
 * positively reported as missing.
 */
export function rpcFailureResponse(error: unknown, options?: Parameters<typeof apiError>[3]) {
  if (!(error instanceof RpcError)) return null;
  return isRpcUnreachableError(error)
    ? apiError(502, "RPC_UNREACHABLE", "RPC unreachable", options)
    : apiError(502, "UPSTREAM_ERROR", "The Soroban RPC node could not answer the request", options);
}
