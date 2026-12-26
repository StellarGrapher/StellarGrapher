# Investigating partial outages

A partial outage is when Prism still serves some pages or API routes but others
are missing data, return errors, or go stale. The cause is usually one of four
dependencies: the Soroban RPC node, Horizon, the indexer, or Postgres. This guide
gives an order to check them in, so you find the failing piece before you start
changing configuration.

For a symptom with a known fix, check [troubleshooting](./troubleshooting.md)
first. This guide is for symptoms that don't match one.

## 1. Find out which component is failing

Start with the frontend's health report:

```bash
curl -s http://localhost:3000/api/health
```

```json
{ "status": "degraded", "components": { "rpc": "ok", "horizon": "down", "db": "ok" } }
```

Each component is `ok`, `down`, or `not_configured`. `down` means the check
failed or took longer than 3 seconds. The reason is written to the frontend log,
not the response, because it can name internal hosts. `not_configured` for `db`
is expected when the frontend runs without `DATABASE_URL`, and it doesn't make
the status `degraded`.

Then check the indexer, if you run one:

```bash
curl -s -i http://localhost:8080/healthz
```

`200` means the last poll succeeded and the cursor is within
`HEALTH_MAX_LEDGER_LAG` ledgers of the network. `503` means either the last poll
failed (`"lastPollFailed": true`) or `lag` is too high. The `lag` field tells you
which: a large `lag` with `lastPollFailed: false` means the indexer is running
but falling behind, and `lastPollFailed: true` means it can't reach the RPC node
or the database.

## 2. Map the symptom to the component

| What you see | Most likely component | Check next |
| --- | --- | --- |
| `/api/health` shows `rpc: down`; contract and ledger pages fail | Soroban RPC | Step 3 |
| `horizon: down`; routes that read from Horizon (such as ledger, transaction, or network-stats) fail | Horizon | Step 3 |
| `db: down`; storage enumeration, older events, and invocation history fail | Postgres | Step 4 |
| Health is `ok`, but history stops advancing on contract pages | Indexer | Step 5 |
| Only some routes fail with `429` | Rate limit, not an outage | [API rate limiting](./api-reference.md#rate-limiting) |
| Pages load, but an older contract shows a gap | Expected for forward-only indexing | Step 6 |

A `503` from `/api/health` means at least one component is `down`. The body still
lists every component, so a single response is enough to find the one that failed.

## 3. Check the RPC and Horizon endpoints directly

Call the endpoints Prism is configured to use, outside Prism. If they answer here
but not from Prism, the problem is on the network path between them (a firewall,
proxy, or DNS change), not the provider.

```bash
curl -s -X POST "$NEXT_PUBLIC_SOROBAN_RPC_URL" -H 'Content-Type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"getHealth"}'
curl -s "$NEXT_PUBLIC_HORIZON_URL/" -o /dev/null -w '%{http_code}\n'
```

- A `429` from the RPC node means the provider is rate-limiting your IP. See
  [RPC endpoint returning 429](./troubleshooting.md#rpc-endpoint-returning-429).
- A `getHealth` response that isn't `"healthy"` means the node itself is unhealthy.
  Switch to another provider or wait; Prism can't fix it.
- If the RPC node answers but Prism reports `rpc: down`, check that the frontend
  was built with the right URL. `NEXT_PUBLIC_*` values are fixed at build time, so
  changing them needs a rebuild.

## 4. Check Postgres

```bash
docker compose ps postgres          # should show "healthy"
docker compose logs --tail=100 indexer
```

Look for `ECONNREFUSED`, `password authentication failed`, or TLS errors. The
[Postgres connection refused](./troubleshooting.md#postgres-connection-refused)
section covers the usual causes. Note that the indexer exits when the database
is unreachable and does not retry, so you must restart it once the database is
back. Its cursor is kept, so no data is lost.

## 5. Check the indexer's metrics

```bash
curl -s http://localhost:9090/metrics | grep -E '^indexer_(lag_ledgers|errors_total|dead_letter_queue_size)'
```

- `indexer_lag_ledgers` rising steadily points to RPC throughput or a 429 problem.
  A flat, non-zero value after a restart usually means the indexer is still catching up.
- `indexer_errors_total` increasing alongside `lastPollFailed: true` points to the
  RPC node or the database (step 3 or 4).
- `indexer_dead_letter_queue_size` above zero means some transactions couldn't be
  decoded or persisted. The indexer skips them and keeps the rest of the page, so
  their data is missing from indexed history until they are resolved. Check the
  indexer logs for the failing stage (`indexer_dead_letter_events_total` is
  labelled by stage).

The indexer also logs its ledger lag about every 60 seconds, so the logs show the
trend when the metrics endpoint isn't scraped.

## 6. Distinguish gaps from failures

The indexer is forward-only. It records ledgers from the point it first started,
plus any ranges loaded with the backfill command. When the RPC node's retention
window (about 24 hours on the shared public nodes) passes the cursor, the indexer
records the skipped range in `indexer_gaps` and keeps going. The frontend exposes
those ranges as `historyGaps` on `GET /api/contract/{id}`.

So, before treating missing history as an outage, check whether the missing
ledgers fall inside a recorded gap or before the indexer's first start. If they
do, the data was never available to Prism, and you need a backfill for that range
rather than a fix.

## 7. Confirm recovery

Re-run the checks in order:

1. `curl -s http://localhost:3000/api/health` returns `200` with every component `ok`
   (or `not_configured`).
2. `curl -i http://localhost:8080/healthz` returns `200` with a small `lag` and
   `"lastPollFailed": false`.
3. `indexer_dead_letter_queue_size` returns to `0`.
4. A contract page that failed before now loads its history.

If a component is still failing after its own check passes, compare the
frontend's and the indexer's `RPC`, `HORIZON`, and `DATABASE_*` values with
[ENVIRONMENT.md](../ENVIRONMENT.md). The two services read them separately.

## Related

- [troubleshooting.md](./troubleshooting.md) — fixes for known symptoms.
- [api-reference.md](./api-reference.md#health) — the `/api/health` response.
- [indexer/README.md](../indexer/README.md#health-endpoint) — `/healthz`, metrics,
  and failure behaviour.
- [mainnet-rpc.md](./mainnet-rpc.md) — what a production RPC provider must support.
