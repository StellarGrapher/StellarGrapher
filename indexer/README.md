# Prism Indexer

An optional indexer that polls Soroban RPC and persists contract deployments, invocations (including successful return values), storage changes, and events into PostgreSQL. It removes the RPC node's ~24-hour retention limit and enables full storage-key enumeration — neither of which is possible with plain RPC access.

## Quick Start

```bash
cd indexer
npm install

# Set the database connection string
export DATABASE_URL="postgresql://user:password@localhost:5432/prism"

# Generate the Prisma client and run migrations
npm run prisma:generate
npm run prisma:migrate

# Start the indexer (watch mode)
npm run dev
```

To index a historical ledger range, run:

```bash
npm run backfill -- --from 1000 --to 2000
```

The backfill uses the same transaction processor as live indexing. Its progress is checkpointed in PostgreSQL at least every 100 ledgers, so rerunning the same range resumes safely after an interruption. Inserts are idempotent; a different range cannot replace an incomplete backfill. After a range is complete, a new range may be started. The requested end ledger must be available from the configured RPC node.

To continue an interrupted backfill from its saved checkpoint, run:

```bash
npm run backfill -- --resume
```

`--resume` reads the stored checkpoint (range and last processed ledger) and continues from there; `--from`/`--to` are optional and ignored when a checkpoint exists. The checkpoint is cleared once the range completes successfully.

Or run everything together with Docker Compose from the repository root:

```bash
docker compose up
```

## Configuration

| Environment Variable | Default                              | Description                          |
| -------------------- | ------------------------------------ | ------------------------------------ |
| `DATABASE_URL`       | *(required)*                         | PostgreSQL connection string         |
| `SOROBAN_RPC_URL`    | `https://soroban-testnet.stellar.org` | Soroban RPC endpoint to poll. No default with `NODE_ENV=production` (see [startup validation](../ENVIRONMENT.md#startup-validation)) |
| `SOROBAN_RPC_URLS`   | *(unset)*                            | Comma-separated RPC endpoints; the first is the primary and the rest are failover targets. Overrides `SOROBAN_RPC_URL` |
| `SOROBAN_RPC_TIMEOUT_MS` | `10000`                          | Milliseconds before one RPC request fails. A timeout counts towards the failover threshold |
| `SOROBAN_RPC_FAILOVER_THRESHOLD` | `3`                    | Consecutive failures before switching to the next RPC endpoint |
| `INDEXER_POLL_INTERVAL_MS` | `6000`                         | Milliseconds between poll cycles; must be a positive integer |
| `HEALTH_PORT`        | `8080`                               | Port for the `GET /healthz` endpoint |
| `METRICS_LISTEN_ADDR` | `127.0.0.1:9090`                    | Listen address (`host:port`) for the Prometheus `GET /metrics` endpoint |
| `HEALTH_MAX_LEDGER_LAG` | `60`                              | Ledgers behind the network before `/healthz` returns 503 |
| `INDEXER_START_LEDGER` | *(latest ledger)*                  | First ledger to index on a fresh database; must be inside the RPC node's retention window. Ignored once a cursor exists |
| `INDEXER_CONTRACT_IDS` | *(all contracts)*                 | Comma-separated contract IDs to index. Empty or unset indexes every contract; invalid IDs abort startup |
| `ADMIN_TOKEN`        | *(unset — admin API disabled)*       | Bearer token required by `POST /admin/reindex` |
| `INDEXER_RETENTION_DAYS` | *(unset — unlimited)*             | Days of events and invocations to keep. A daily task deletes older rows; contracts are never pruned |
| `SLOW_QUERY_MS`      | `500`                                | Log queries slower than this many milliseconds (params redacted) |
| `LOG_LEVEL`          | `info`                               | Lowest level written: `debug`, `info`, `warn` or `error`. Unrecognised values fall back to `info` |

## Database Roles

Out of the box, the migrations, the indexer and the frontend all connect as one role. That role owns the tables, so a compromised indexer or frontend can drop them. Docker Compose does this: it creates `prism` as the Postgres superuser and gives it to every service. For a production deployment, split the access into three roles:

| Role | Connects | Privileges |
| ---- | -------- | ---------- |
| `prism_migrator` | `prisma migrate deploy`, `npm run prisma:rollback` | Owns the database and the `public` schema. Creates and drops tables. |
| `prism_indexer` | The indexer's `DATABASE_URL` | Reads and writes indexed rows and cursors. Deletes rows for retention. No DDL. |
| `prism_frontend` | The frontend's `DATABASE_URL` | `SELECT` on the tables the explorer reads. Read-only. |

Run this once as the current owner, before the first migration on a new database. Replace each `CHANGE_ME` with a generated password:

```sql
CREATE ROLE prism_migrator LOGIN PASSWORD 'CHANGE_ME';
CREATE ROLE prism_indexer LOGIN PASSWORD 'CHANGE_ME';
CREATE ROLE prism_frontend LOGIN PASSWORD 'CHANGE_ME';

-- The migrator owns the database and schema, so every table it creates is its own.
ALTER DATABASE prism OWNER TO prism_migrator;
ALTER SCHEMA public OWNER TO prism_migrator;
GRANT CONNECT ON DATABASE prism TO prism_indexer, prism_frontend;
GRANT USAGE ON SCHEMA public TO prism_indexer, prism_frontend;

-- Indexer: upserts cursors and dead letters, appends indexed data, and prunes with INDEXER_RETENTION_DAYS.
GRANT SELECT, INSERT, UPDATE ON "IndexerCursor", "BackfillCursor", "DeadLetterEvent" TO prism_indexer;
GRANT SELECT, INSERT ON "Contract", "Invocation", "InvocationStorageChange", "ContractEventRecord", "StorageChange", "TokenEvent", "IndexerGap" TO prism_indexer;
GRANT DELETE ON "Invocation", "InvocationStorageChange", "ContractEventRecord", "TokenEvent", "BackfillCursor" TO prism_indexer;
GRANT SELECT ON "_prisma_migrations" TO prism_indexer;

-- Frontend: read-only.
GRANT SELECT ON "Contract", "Invocation", "ContractEventRecord", "StorageChange", "TokenEvent", "IndexerGap" TO prism_frontend;
```

Then point each service at its own role. Use the migrator's URL for migrations and rollbacks, and the indexer's or frontend's URL everywhere else:

```bash
DATABASE_URL="postgresql://prism_migrator:...@localhost:5432/prism" npm run prisma:migrate
DATABASE_URL="postgresql://prism_indexer:...@localhost:5432/prism" npm run dev
DATABASE_URL="postgresql://prism_frontend:...@localhost:5432/prism" npm run dev   # from frontend/
```

Two consequences of the split:

- The indexer container runs `prisma migrate deploy` on start. With the indexer's URL it can only read the migration history, so a release that adds a migration makes the indexer fail to start with a permission error. Apply new migrations with the migrator's URL before starting the new release.
- A database that already has tables is owned by `prism`. Run `REASSIGN OWNED BY prism TO prism_migrator;` in that database, as a superuser, to hand the existing objects over, then run the grants above.

The grants above cover the tables and queries in this release. CI fails if a model in `indexer/prisma/schema.prisma` is missing from the indexer's grants, if a table the frontend queries is missing from the frontend's grants, or if a runtime role gains DDL (`scripts/check-db-roles.test.mjs`). When you add a table, add its grants here in the same change.

## Rolling Back a Migration

Only deployments that run the indexer have a database. A standalone frontend has nothing to roll back.

Every migration in `prisma/migrations/` has a `down.sql` that undoes its `migration.sql`. `npm run prisma:rollback` runs those scripts and removes the migrations from Prisma's history, all in one transaction: if any step fails, the database is left unchanged.

| Option | Effect |
| ------ | ------ |
| *(none)* | Show what would be rolled back (the latest migration only), without changing anything |
| `--to <migration>` | Roll back every migration applied after this one, which stays applied |
| `--confirm` | Actually roll back |

**A rollback deletes data.** Dropping a table or column loses what the indexer stored in it, and only the part still inside the RPC node's retention window can be indexed again. Always take a backup first; see [Backing up and restoring the indexer database](../docs/postgres-backup.md).

With Docker Compose, from the repository root:

```bash
# 1. Stop everything that uses the schema. Postgres keeps running.
docker compose stop indexer frontend

# 2. Back up the database.
docker compose exec -T postgres pg_dump -U prism -Fc prism > prism-backup.dump

# 3. Check the plan, then run it. Use the release you are rolling back FROM:
#    older ones don't contain the newer down.sql files.
docker compose run --rm indexer node dist/rollback.js --to 20261101000000_token_events
docker compose run --rm indexer node dist/rollback.js --to 20261101000000_token_events --confirm

# 4. Check out the release that matches the restored schema, then rebuild and start it.
docker compose up -d --build
```

Don't restart the newer release after step 3: the indexer container runs `prisma migrate deploy` on start, which would apply the migrations again.

Without Docker, stop the indexer and frontend, set `DATABASE_URL`, and run the same steps from `indexer/`:

```bash
pg_dump -Fc "$DATABASE_URL" > prism-backup.dump
npm run prisma:rollback -- --to 20261101000000_token_events
npm run prisma:rollback -- --to 20261101000000_token_events --confirm
```

If something goes wrong, restore the backup while the indexer and frontend are stopped:

```bash
docker compose exec -T postgres dropdb -U prism prism
docker compose exec -T postgres createdb -U prism prism
docker compose exec -T postgres pg_restore -U prism -d prism < prism-backup.dump
```

**A migration that failed halfway** is a different case: the indexer won't start and Prisma reports error `P3009`. The rollback command refuses to run until it is cleared. Undo anything the migration left behind, then mark it as rolled back so a fixed version can be applied:

```bash
npx prisma migrate resolve --rolled-back <migration>
```

## Backup and Restore

The database is the only copy of history older than the RPC node's retention window. [docs/postgres-backup.md](../docs/postgres-backup.md) covers taking and scheduling `pg_dump` backups, verifying them, restoring with `pg_restore`, matching the restored schema to a release, and what the indexer does when the restored cursor is older than the node's window.

## Admin Re-indexing

`POST /admin/reindex` re-processes a ledger range without restarting the indexer or moving the live cursor:

```bash
curl -X POST http://localhost:8080/admin/reindex \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H "content-type: application/json" \
  -d '{"fromLedger": 1000, "toLedger": 2000, "contractId": "C..."}'
```

`contractId` is optional; when set, only transactions that invoke, create, or emit events for that contract are re-processed. Progress is logged per ledger. Writes are idempotent (`skipDuplicates`), so re-indexing never duplicates rows and does not interfere with ongoing live indexing. Only one re-index runs at a time (a concurrent request gets `409`); `401` means a missing or wrong token, `400` a malformed body.

## How It Works

1. On first run, the live indexer seeds a cursor (`IndexerCursor`) at the current latest ledger, or just before `INDEXER_START_LEDGER` if set. **No historical backfill is performed automatically.**
2. Each poll cycle fetches new transactions from the RPC node, processes them in pages of 50, and advances the cursor.
3. Both live indexing and backfill use RPC transaction cursors to safely paginate across pages, including pages that split a ledger.
4. Processing is idempotent — `skipDuplicates` on insert means a crash-before-cursor-advance is safe to replay.

### Cursor Model

The live cursor is a single row (`id = 1`) tracking the last processed ledger and RPC page position. Live indexing remains forward-only; use the backfill command to load historical ranges. Backfill progress is tracked independently in `BackfillCursor`, allowing it to coexist with the live cursor.

## Event processing flow

Each poll cycle is **poll → decode → persist → notify**. The happy path and the
two error paths (RPC failure and retention gap) are shown below.

```mermaid
sequenceDiagram
    autonumber
    participant I as Indexer
    participant R as Soroban RPC
    participant DB as Postgres (Prisma)
    participant H as Health server

    loop every poll (INDEXER_POLL_INTERVAL_MS, or immediately when behind)
        I->>R: getLatestLedger()
        R-->>I: latest ledger
        I->>R: getTransactions(startLedger=cursor+1, limit=50)
        R-->>I: page of transactions

        Note over I: decode each tx: invocations,<br/>deployments, storage changes, events
        I->>DB: BEGIN
        DB->>DB: createMany(...) with skipDuplicates
        I->>DB: setCursor(lastLedger, paginationCursor)
        I->>DB: COMMIT
        I->>H: update snapshot (cursor, latestLedger, lag)
    end

    Note over I,R: Error path — RPC unreachable or 429
    I->>R: getTransactions(...)
    R--xI: error / timeout
    Note over I: lastPollFailed=true, no cursor advance,<br/>backoffDelay(failures) then retry

    Note over I,R: Error path — ledger before retention window
    I->>R: getTransactions(startLedger=cursor+1)
    R--xI: "oldest ledger: N" (N > cursor+1)
    Note over I,DB: record IndexerGap, jump cursor to latest
    I->>DB: COMMIT (gap + cursor)
```

A crash before the cursor advances is safe: the same page is reprocessed and
`skipDuplicates` prevents double-inserts. The health server returns `503` while
`lastPollFailed` is true or the lag exceeds `HEALTH_MAX_LEDGER_LAG`.

## Tables

The entity-relationship diagram below is generated from
`prisma/schema.prisma` (see [ADR 0002](../adr/0002-forward-only-indexer.md) for
why the live tables are forward-only). The relationships are **logical** — they
are expressed by the `contractId` column, not by database foreign keys.

```mermaid
erDiagram
    Contract ||--o{ Invocation : "contractId"
    Contract ||--o{ StorageChange : "contractId"
    Contract ||--o{ ContractEventRecord : "contractId"

    IndexerCursor {
        int id PK
        int lastLedger
        string paginationCursor
        datetime updatedAt
    }
    BackfillCursor {
        int id PK
        int fromLedger
        int toLedger
        int lastLedger
        string paginationCursor
        boolean completed
        datetime updatedAt
    }
    IndexerGap {
        string id PK
        int fromLedger
        int toLedger
        string reason
        datetime createdAt
    }
    Contract {
        string contractId PK
        string creator
        int deploymentLedger
        string deploymentTxHash UK
        datetime createdAt
    }
    Invocation {
        string id PK
        string txHash UK
        int ledger
        datetime createdAt
        string contractId
        string functionName
        json args
        boolean successful
        string sourceAccount
        string returnValue
    }
    StorageChange {
        string id PK
        string contractId
        string durability
        string keyDisplay
        string valueDisplay
        string changeType
        int ledger
        string txHash
        datetime createdAt
    }
    ContractEventRecord {
        string id PK
        string eventId UK
        string contractId
        string type
        json topic
        string value
        string txHash
        int ledger
        datetime createdAt
    }
```

### `indexer_cursor`
Singleton row (id always 1) tracking how far the indexer has processed.

| Column      | Type     | Description                    |
| ----------- | -------- | ------------------------------ |
| `lastLedger` | `Int`   | Last processed ledger          |
| `paginationCursor` | `String?` | RPC page position when a ledger has more transactions |
| `updatedAt`  | `DateTime` | Last cursor advance time     |

### `invocations`
One row per Soroban contract function invocation.

| Column         | Type      | Description                           |
| -------------- | --------- | ------------------------------------- |
| `txHash`       | `String`  | Transaction hash (unique)             |
| `ledger`       | `Int`     | Ledger sequence number                |
| `contractId`   | `String`  | Contract address                      |
| `functionName` | `String`  | Invoked function name                 |
| `args`         | `Json`    | Decoded arguments                     |
| `successful`   | `Boolean` | Whether the invocation succeeded      |
| `sourceAccount`| `String`  | Transaction source account            |
| `returnValue`  | `String?` | Decoded return value for a successful invocation |

### `contracts`
One row per observed contract deployment.

| Column             | Type     | Description                         |
| ------------------ | -------- | ----------------------------------- |
| `contractId`       | `String` | Deployed contract address           |
| `creator`          | `String` | Transaction source account          |
| `deploymentLedger` | `Int`    | Ledger sequence of the deployment   |
| `deploymentTxHash` | `String` | Transaction that deployed the contract |

### `backfill_cursor`
Singleton row tracking the active (or most recently completed) fixed-range backfill, including its RPC pagination cursor.

### `storage_changes`
Append-only log of every observed change to a contract storage entry. The "current value" for a key is its most recent non-removed row — this is what makes full key enumeration possible.

| Column        | Type     | Description                                      |
| ------------- | -------- | ------------------------------------------------ |
| `contractId`  | `String` | Contract address                                 |
| `durability`  | `String` | `persistent` / `temporary` / `instance`          |
| `keyDisplay`  | `String` | Human-readable decoded key                       |
| `valueDisplay`| `String` | Decoded value (null when removed)                |
| `changeType`  | `String` | `created` / `updated` / `removed` / `state`      |
| `ledger`      | `Int`    | Ledger sequence number                           |
| `txHash`      | `String` | Transaction hash                                 |

### `invocation_storage_changes`
Per-invocation before/after view of the contract storage entries an invocation modified, derived from the transaction meta (`ledgerEntryState` = before, `created`/`updated`/`removed` = after). Query by `invocationId` to see exactly what a call changed.

| Column         | Type      | Description                                              |
| -------------- | --------- | -------------------------------------------------------- |
| `invocationId` | `String`  | `Invocation.id` of the call that made the change         |
| `contractId`   | `String`  | Contract address                                         |
| `durability`   | `String`  | `persistent` / `temporary` / `instance`                  |
| `key`          | `String`  | Human-readable decoded key (`__instance__` for the instance entry) |
| `valueBefore`  | `String?` | Decoded value before the invocation (null when created)  |
| `valueAfter`   | `String?` | Decoded value after the invocation (null when removed)   |
| `ledger`       | `Int`     | Ledger sequence number                                   |
| `txHash`       | `String`  | Transaction hash                                         |

### `contract_event_records`
One row per contract event emitted.

| Column       | Type     | Description                    |
| ------------ | -------- | ------------------------------ |
| `eventId`    | `String` | Unique event identifier        |
| `contractId` | `String` | Contract address               |
| `type`       | `String` | Event type                     |
| `topic`      | `Json`   | Event topics                   |
| `value`      | `String` | Event value (decoded)          |

### `indexer_gaps`
One row per ledger range the live indexer skipped without indexing, because the RPC node's retention window had already passed the cursor. Gaps apply to every contract. The frontend returns them as `historyGaps` from `GET /api/contract/{id}`.

| Column        | Type     | Description                          |
| ------------- | -------- | ------------------------------------ |
| `fromLedger`  | `Int`    | First ledger skipped                 |
| `toLedger`    | `Int`    | Last ledger skipped                  |
| `reason`      | `String` | Why the range was skipped            |

## Data Retention

When `INDEXER_RETENTION_DAYS` is set, the indexer runs a pruning task at startup and then once every 24 hours. It deletes contract events, token events, invocation storage changes, and invocations whose `createdAt` is older than the window and logs the pruned row counts (also exported as `indexer_rows_pruned_total`). The `contracts` table is permanent and is never pruned. Unset, retention is unlimited and no pruning runs.

## Failure Behaviour

- **Crash before cursor advance**: Safe. The next run reprocesses the same page; `skipDuplicates` prevents double-inserts.
- **RPC unreachable**: The indexer retries with exponential backoff and jitter (1s doubling to a 60s cap) and resets once a poll succeeds. No data is lost — the cursor only advances after successful processing.
- **Database unreachable**: The indexer throws and exits. Restart after the database is available; the cursor is preserved.
- **SIGTERM / SIGINT**: The indexer finishes the page it is processing, saves the cursor, disconnects Prisma, and exits. A second signal exits immediately.

## Health Endpoint

`GET /healthz` on `HEALTH_PORT` returns the indexer's state as JSON:

```json
{ "healthy": true, "cursor": 1234, "latestLedger": 1236, "lag": 2, "lastPollFailed": false }
```

It returns `200` when the last poll succeeded and `lag` (`latestLedger - cursor`) is at most `HEALTH_MAX_LEDGER_LAG`. Otherwise it returns `503`. The Compose file uses this endpoint for the indexer's healthcheck.

## Metrics Endpoint

`GET /metrics` on `METRICS_LISTEN_ADDR` (default `http://localhost:9090/metrics`) returns Prometheus text format:

| Metric | Type | Description |
| ------ | ---- | ----------- |
| `indexer_ledgers_processed_total` | counter | Ledgers processed by the indexer |
| `indexer_events_indexed_total` | counter | Contract events indexed |
| `indexer_errors_total` | counter | Errors encountered while polling/indexing |
| `indexer_lag_ledgers` | gauge | Ledgers between the indexer cursor and the network latest ledger |
| `indexer_rows_pruned_total` | counter | Rows removed by the retention task, partitioned by table |

Default Node.js process metrics are also exposed.
The indexer also logs its ledger lag every 60 seconds.

## Logs and Retention

The indexer writes one JSON object per line: `level`, `timestamp`, `service` and `msg`, plus context fields. `warn` and `error` go to stderr; everything else goes to stdout. Set `LOG_LEVEL` to choose the lowest level written.

Two kinds of retention are involved, and they are separate:

- **Log lines** are kept by whatever collects them. With `docker compose up`, Docker's `json-file` driver keeps them under `/var/lib/docker/containers/` and rotates each container's file at `max-size: 10m`, keeping `max-file: 5` files. That caps a container at about 50 MB of logs, and the oldest lines are deleted first. `docker compose logs` only shows what is still on disk. For a longer history, ship stdout to a log aggregator (Loki, CloudWatch or similar) and set its retention there.
- **Indexed data** is the Postgres database. `INDEXER_RETENTION_DAYS` prunes that data. It does not touch logs.

On a host that does not run the compose file, set up rotation with whatever runs the process (systemd journal limits, a container runtime's log driver, or `logrotate` for redirected output). The indexer does not rotate or delete log files itself.

Logs never contain `ADMIN_TOKEN` or `DATABASE_URL`, and slow-query lines redact their parameters. Logs do include each RPC endpoint URL as configured. If a provider puts an API key in that URL, the key is in the logs, so restrict who can read them and their retention accordingly.

## Diagnosing and Resolving Indexer Lag

Lag is `latestLedger - cursor`: how many ledgers the indexer has yet to process. Once caught up, a small lag (a few ledgers) is normal, because the indexer polls every `INDEXER_POLL_INTERVAL_MS`. Lag that keeps growing, or stays above `HEALTH_MAX_LEDGER_LAG`, means the indexer is not keeping up.

### 1. Read the health endpoint

```bash
curl -s http://localhost:8080/healthz
```

| What you see | Meaning | Next step |
| ------------ | ------- | --------- |
| `"lastPollFailed": true` | The latest poll failed, so the cursor is not moving | Step 3, first row |
| `"healthy": false`, `"lastPollFailed": false` | Lag is above `HEALTH_MAX_LEDGER_LAG` | Steps 2 and 3 |
| Connection refused | The process is not running, or `HEALTH_PORT` differs | Check the container or process and its logs |

### 2. Find out whether lag is growing

- **Metrics:** `indexer_lag_ledgers` (see [Metrics Endpoint](#metrics-endpoint)). Falling means catching up, flat and high means stalled, rising means falling behind.
- **Logs:** a `ledger lag` line is written at most once a minute with `lag`, `latestNetworkLedger` and `lastIndexedLedger`. Each committed page logs `processed through ledger`, so no recent lines of that kind means the cursor has stopped.

```bash
docker compose logs --since 10m indexer | grep -E 'ledger lag|processed through ledger|poll failed'
```

### 3. Match the symptom to a cause

| Symptom in logs or health | Likely cause | Fix |
| ------------------------- | ------------ | --- |
| `poll failed, retrying` with `retryInMs` growing | RPC is unreachable, erroring or rate-limiting (HTTP `429`) | Test the endpoint with `getHealth`. Add a fallback with `SOROBAN_RPC_URLS`, or use your own node or a higher-limit plan (see [RPC endpoint returning 429](../docs/troubleshooting.md#rpc-endpoint-returning-429)). The indexer retries with backoff and resumes on its own once the RPC recovers. |
| `RPC endpoint failed repeatedly; switched to fallback` | The primary endpoint failed `SOROBAN_RPC_FAILOVER_THRESHOLD` times in a row | Fix or replace the primary. The indexer switches back when it recovers. |
| `ledger is before the RPC node's retention window, skipping ahead` or `RPC returned a partial page; recording a gap` | The indexer fell behind the RPC node's retention window, so ledgers were skipped rather than lagging | The skipped ledgers cannot be fetched again from that node. Check `indexer_gaps` (exposed as `historyGaps`). Keep the indexer running so the cursor stays inside the window. |
| `slow database query` or `database pool wait` warnings, cursor advancing slowly | Postgres is the bottleneck | Check database load, disk and connection count. The slow-query threshold is set by `SLOW_QUERY_MS`. Pages hold a fixed 50 transactions, so batch size is not a tuning option. |
| Lag stays high and no errors are logged, and `processed through ledger` has stopped | The process is stuck or stopped | Restart it. The cursor is saved on restart, and a page in progress is finished before exit (see [Failure Behaviour](#failure-behaviour)). |
| Lag is large right after a first start | No cursor existed, so the indexer began at the latest ledger | This is not lag. Set `INDEXER_START_LEDGER` to start earlier, within the RPC retention window, and use `backfill` for history beyond the live start. |

### Tuning notes

- `INDEXER_POLL_INTERVAL_MS` applies only when the indexer is caught up. While behind, it polls back to back, so lowering the interval does not speed up catch-up.
- `HEALTH_MAX_LEDGER_LAG` changes only what `/healthz` reports (and the Compose healthcheck). It does not change indexing speed, so raising it hides lag rather than fixing it.
- After a backlog clears, `lag` falls back to a few ledgers and `/healthz` returns `200` again. No manual step is needed.

## Retention Gap

Live indexing starts at the ledger current on first launch. Historical data can be loaded separately with the backfill command, subject to the configured RPC node's available history. Data outside the live start point and any completed backfill ranges remains unindexed.

## Running Tests

```bash
cd indexer
npm test
```

Tests cover the XDR decoder (`decode.test.ts`) — the most correctness-critical component, which turns raw transaction envelopes into typed invocation/storage/event records — and the indexer's page/cursor logic (`index.test.ts`).

### Postgres round-trip integration test

`src/integration.test.ts` runs the indexer's real poll loop (`main()`) against a mock Soroban RPC server, writes the decoded rows to a real PostgreSQL instance, and reads them back through Prisma to verify event count, fields and ordering. It is skipped unless `TEST_DATABASE_URL` points at a disposable database:

```bash
docker compose up -d postgres
TEST_DATABASE_URL="postgresql://prism:prism@localhost:5432/prism_test" npm test
```

The test applies the Prisma migrations to that database, truncates the indexer tables, and leaves the schema in place. CI runs it against a `postgres:16` service container.
