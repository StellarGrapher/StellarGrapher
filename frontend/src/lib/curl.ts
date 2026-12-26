/** Quote a value as a single POSIX shell word. */
function shellQuote(value: string): string {
  return `'${value.replace(/'/g, `'\\''`)}'`;
}

/** A curl command that submits a signed transaction envelope to Soroban RPC's sendTransaction. */
export function sendTransactionCurl(rpcUrl: string, envelopeXdr: string): string {
  const body = JSON.stringify({
    jsonrpc: "2.0",
    id: 1,
    method: "sendTransaction",
    params: { transaction: envelopeXdr },
  });
  return [
    `curl -X POST ${shellQuote(rpcUrl)}`,
    `  -H 'Content-Type: application/json'`,
    `  -d ${shellQuote(body)}`,
  ].join(" \\\n");
}
