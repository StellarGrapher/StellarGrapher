# Production RPC provider requirements

Prism defaults to public endpoints on mainnet: `https://mainnet.sorobanrpc.com`
for Soroban RPC and `https://horizon.stellar.org` for Horizon. They are shared
and make no promises to your deployment, so use them to try Prism out and
configure a provider, or your own node, for production.

## Requirements

### Network and transport

- The endpoint must serve mainnet, whose passphrase is
  `Public Global Stellar Network ; September 2015`. Prism warns when an
  endpoint's hostname names another network, but it can't detect a mismatch on a
  hostname that gives no hint.
- It must be an `https://` URL. The Stellar SDK refuses plain HTTP unless told
  otherwise, and Prism doesn't tell it to. Before going live, run
  `bash scripts/verify-tls.sh` to check the certificate chain, hostname and expiry of
  `NEXT_PUBLIC_SOROBAN_RPC_URL`, `NEXT_PUBLIC_HORIZON_URL` and
  `NEXT_PUBLIC_SITE_URL` (when it is `https://`). It exits non-zero on any
  failure, so it can run in a deploy check or a cron job.
- It must answer within 10 seconds, the timeout of every RPC request.
- It must run an RPC release that supports the current mainnet protocol.
  Transaction events are read from the `events` field of `getTransaction`, which
  releases before protocol 23 don't return.

### Methods

| Method                | Used by           | For                                                            |
| --------------------- | ----------------- | -------------------------------------------------------------- |
| `getHealth`           | frontend, indexer | `/api/health`; the indexer's starting ledger.                  |
| `getLatestLedger`     | frontend, indexer | TTLs and event windows; the indexer's lag.                     |
| `getLedgerEntries`    | frontend, indexer | Contract instances, storage, WASM, TTLs and fee settings.      |
| `getEvents`           | frontend          | Events and invocations in standalone mode.                     |
| `getTransaction`      | frontend          | Return values, transaction events, standalone invocations.     |
| `simulateTransaction` | frontend          | Contract simulation.                                           |
| `getTransactions`     | indexer           | Reading every transaction, 50 per page.                        |

Some providers disable or price `getEvents`, `getTransactions` and
`simulateTransaction` separately, so check these first. Prism never submits
transactions.

### Retention

- **Standalone (no `DATABASE_URL`).** The contract page asks `getEvents` for the
  last 17,280 ledgers (about 24 hours). A node that keeps fewer rejects the
  request and the event list shows an error, so it must retain more than 17,280
  ledgers. Anything older than the node's window can't be shown.
- **Indexed.** History comes from Postgres, so retention sets how long the
  indexer may be down. If the cursor falls out of the node's window, the skipped
  ledgers are recorded as a gap and history for them is missing. Choose a window
  longer than your worst expected outage; 7 days is a comfortable target. It also
  limits how far back `INDEXER_START_LEDGER` and the backfill command can reach.

On your own `stellar-rpc` node the window is `HISTORY_RETENTION_WINDOW`, in
ledgers (120,960 is about 7 days).

### Rate limits

- **Indexer.** Each poll (`INDEXER_POLL_INTERVAL_MS`, default 6 seconds) makes a
  `getLatestLedger` call and at least one `getTransactions` call, with another
  page for every further 50 transactions on the network. It reads all
  transactions, even with `INDEXER_CONTRACT_IDS` set, so size the plan for
  mainnet's total traffic and leave room to catch up after downtime.
- **Frontend.** Usage follows visitors. A contract page makes several calls, and
  in standalone mode up to 20 more `getTransaction` calls for the invocation
  list, repeated as the page refreshes. Running the indexer removes most of this.

### Credentials

Prism sends no authentication headers, so a provider has to accept requests by
URL alone. **`NEXT_PUBLIC_SOROBAN_RPC_URL` is public**: it appears in error
pages, in the "copy as cURL" command and in `/api/contract/[id]` responses. Don't
put a secret key in it. Restrict the key to your server's IP address at the
provider, or point Prism at your own HTTPS proxy that adds the credential.

The indexer's `SOROBAN_RPC_URL` and `SOROBAN_RPC_URLS` are not shown to visitors,
but they are written to its logs.

## Configuration

Set the network and both endpoints together. Docker Compose defaults the
endpoints to testnet, so setting only `NEXT_PUBLIC_NETWORK` there mixes networks.

```bash
# Frontend, or the root .env for Docker Compose
NEXT_PUBLIC_NETWORK=mainnet
NEXT_PUBLIC_SOROBAN_RPC_URL=https://rpc.example.com
NEXT_PUBLIC_HORIZON_URL=https://horizon.example.com
```

Compose passes `NEXT_PUBLIC_SOROBAN_RPC_URL` to the indexer too. When running the
indexer yourself, configure it separately. Its default is **testnet**:

```bash
# Indexer
SOROBAN_RPC_URL=https://rpc.example.com
# Optional failover; the first entry is the primary. Every entry must serve mainnet.
SOROBAN_RPC_URLS=https://rpc.example.com,https://rpc-backup.example.net
```

Use a fresh database when moving an indexer from testnet to mainnet. Rows don't
record their network, and the old cursor doesn't apply.

## Simulating calls on mainnet

The contract page's **Invoke (simulate)** tool never signs or submits anything,
on any network. On a mainnet deployment it also explains what submitting the
call would mean, because a simulation is often the last step before someone
signs the same call in a wallet or the CLI:

- a submitted call spends real XLM on fees and its state changes are final;
- the ledger can change between the simulation and the submission, so the real
  result may differ;
- simulation doesn't check signatures, so every authorization a wallet asks for
  still needs reviewing.

After a successful simulation it adds the minimum fee (inclusion plus resource
fee, in XLM) and how many ledger entries the call would write. Testnet and
futurenet deployments don't show the notice. It follows `NEXT_PUBLIC_NETWORK`,
in both standalone and indexed mode.

## Checking a provider

```bash
RPC=https://rpc.example.com
call() { curl -s "$RPC" -H 'Content-Type: application/json' -d "{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"$1\"}"; }

call getNetwork   # passphrase must be the mainnet one above
call getHealth    # "healthy"; latestLedger - oldestLedger must be over 17280
```

Once Prism is running, `/api/health` should report `"rpc": "ok"` and the
indexer's `/healthz` a small `lag`. For `429` responses, see
[troubleshooting](./troubleshooting.md#rpc-endpoint-returning-429).
