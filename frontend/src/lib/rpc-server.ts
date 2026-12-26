import { rpc } from "@stellar/stellar-sdk";

/**
 * A Soroban RPC client whose requests fail after `timeoutMs`.
 *
 * The SDK declares a `timeout` option on `rpc.Server` but its constructor
 * ignores it, so the limit is set on the HTTP client every call goes through.
 */
export function createRpcServer(url: string, timeoutMs: number): rpc.Server {
  const server = new rpc.Server(url);
  server.httpClient.defaults.timeout = timeoutMs;
  return server;
}
