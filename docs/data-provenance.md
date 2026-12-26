# Data provenance and freshness

This page says where each explorer view gets its data, and how old that data can be. Use it to answer two questions: "where did this number come from?" and "why does this page not match what I just saw on-chain?"

Prism reads from up to four sources:

| Source | What it holds | Configured by |
| --- | --- | --- |
| **Horizon** | Classic ledgers, transactions, accounts, fees, network pulse | `NEXT_PUBLIC_HORIZON_URL` |
| **Soroban RPC** | Live contract state, WASM, storage entries, and the RPC node's recent events | `NEXT_PUBLIC_SOROBAN_RPC_URL` |
| **Postgres (indexer)** | Events, invocations, storage keys and contract history since the indexer started | `DATABASE_URL` (unset means no indexer) |
| **Browser / server clock** | Only the "as of" timestamps shown when a page is printed | none |

The indexer is optional. Without `DATABASE_URL` the frontend runs standalone, and every view that depends on the indexer shows less data (see [Without the indexer](#without-the-indexer)).

## Freshness by view

"Refresh" is how often the page asks its source again. "Staleness" is the most an already-loaded view can lag behind the chain. Ledgers close about every 6 seconds.

| View | Main source | Refresh | Notes |
| --- | --- | --- | --- |
| Landing page (`/`) | Network pulse from Horizon | Every 8 s (`AutoRefresh`) | Polls rather than streams. |
| Stats (`/stats`) | Horizon latest ledger and recent fee samples | Every 6 s (`AutoRefresh`); fee histogram every 6 s | The fee histogram keeps its last good data and shows "Refresh failed" if a poll fails. |
| Ledger (`/ledger/[seq]`) | Horizon | Server render per request | A closed ledger is final, so Horizon caches it for 300 s. The "latest" lookup uses a 10 s cache. |
| Transaction (`/tx/[hash]`) | Horizon; the invocation return value comes from the indexer, then RPC | Server render per request | A transaction is final once it is in a ledger, so Horizon caches it for 300 s. |
| Account (`/account/[id]`) | Horizon balances; indexer for the contract list | Server render per request | The contract list comes from the indexer. Without it, the list is empty. |
| Contract overview (`/contract/[id]`) | RPC for info, WASM, and TTLs; indexer for history | Server render per request, then polling | Contract JSON responses are cached for 6 s; WASM is immutable (see [API caching](./api-reference.md#caching)). |
| Contract events | Indexer when configured; otherwise RPC | Live stream from the indexer (checked every 3 s); polling every 6 s otherwise | Without the indexer, the list covers only the RPC node's retention window. |
| Contract invocations | Indexer when configured; otherwise RPC | Server render per request; the live list polls | Same retention limit as events without the indexer. |
| Storage | RPC for a single key (live); indexer for enumerating all keys | Server render per request | Key enumeration needs the indexer. RPC can't list keys. |
| Search (`/search`) | Horizon and RPC for lookups; indexer for event text search | Server render per request | Event text search returns nothing without the indexer. |
| XDR decoder (`/xdr`) | None (decodes the pasted input) | Not applicable | Output reflects only the input. |

### What "live" means

- **Polling** (`AutoRefresh`, the stats fee histogram, and the fallback in the live event log) asks the source again on a timer. Data is at most one interval old, plus the time the source takes to respond.
- **Streaming** (the contract event stream at `/api/contract/[id]/events/stream`) is server-sent events from the indexer. The server checks the database every 3 seconds and sends the latest page when it changes. A stream ends after 5 minutes, and the browser reconnects.
- **Cached responses** can be up to the number of seconds in `max-age` or the Horizon revalidate window old. A `304 Not Modified` means the browser's copy is still current for the ledger it describes.

## How far behind the chain the indexer can be

The indexer polls the RPC node every `INDEXER_POLL_INTERVAL_MS` (default `6000`). When it is behind, it polls again straight away. Indexed data therefore trails the chain by roughly one poll interval, plus whatever the RPC node and the indexer's own writes take.

`/healthz` on the indexer reports `lag`, the number of ledgers the cursor trails the network. It returns `503` when `lag` is above `HEALTH_MAX_LEDGER_LAG` (default `60`, about 6 minutes of ledgers) or when the last poll failed. See the [partial outage guide](./partial-outage-guide.md) for what to do when it does.

Indexed history is forward-only. It starts at `INDEXER_START_LEDGER` (or the latest ledger on a fresh database), so a contract deployed earlier shows no indexed history before that point.

## Without the indexer

When `DATABASE_URL` is unset:

- **Events and invocations** come from the RPC node. The node keeps only a short window (public nodes typically about 24 hours). Older activity is not shown, and the list does not page.
- **Storage keys** cannot be listed. Single-key lookups still work.
- **Account contract lists** and **event search** are empty.
- The event stream endpoint (`/api/contract/[id]/events/stream`) returns `503` with `INDEXER_NOT_CONFIGURED`, and the UI falls back to polling.

Pages show these limits in place of data. An empty list here means "not in the RPC window or not indexed", not "the contract has no events".

## Reading an "as of" time

- **Printed pages.** The print-only line under the header reads "Snapshot printed" with the UTC time the print started. The time is refreshed for prints started from the browser menu too. It records when the page was printed, not when the chain data was read, so a page printed long after it was opened can show older data.
- **Hashes and ledger numbers** identify exact data. When you report a problem, quote the transaction hash or ledger sequence rather than a time. Those values don't depend on when the page was loaded.

## Reporting stale data

If a view looks wrong, check in this order:

1. Reload the page. A cached response can be up to about 6 seconds old, and Horizon responses up to 10 seconds (300 seconds for finalized ledgers and transactions).
2. Compare with an external source. Call the endpoint named in [troubleshooting](./troubleshooting.md) or `curl` the RPC node directly.
3. If the view uses the indexer, check `/healthz` for `lag` and `lastPollFailed`.

Open an issue with the page URL, the time you loaded it, and the transaction hash or ledger sequence you compared.

## Related

- [API reference: caching](./api-reference.md#caching) — the `Cache-Control` and `ETag` behavior of the JSON API.
- [Partial outage guide](./partial-outage-guide.md) — which dependency to check when data stops advancing.
- [Indexer README](../indexer/README.md) — how the indexer polls and writes.
- [README: architecture](../README.md#architecture) — how the frontend, indexer and Postgres fit together.
