# Backing up and restoring the indexer database

Only the indexed deployment mode has a database. A standalone frontend (no
`DATABASE_URL`) reads everything from RPC and Horizon and has nothing to back up.

## Why back it up

The indexer is forward-only. It keeps contract deployments, invocations, events,
storage changes and its cursor in Postgres, and only data still inside the RPC
node's retention window (about 24 hours on public nodes, often 7 days on a
provider) can be indexed again. If the database is lost, history older than that
window is gone, and so is storage-key enumeration for keys that haven't changed
since. A backup is the only copy.

Take one before every upgrade that adds a migration, and before any
[migration rollback](../indexer/README.md#rolling-back-a-migration).

## Taking a backup

`pg_dump` reads a consistent snapshot, so the indexer and frontend can keep
running. The indexer writes each page of rows and its cursor in one transaction,
so a dump never holds rows without the cursor that covers them.

With Docker Compose, from the repository root:

```bash
docker compose exec -T postgres pg_dump -U prism -Fc prism > prism-$(date +%Y%m%d-%H%M).dump
```

Without Docker, against any Postgres the indexer uses:

```bash
pg_dump -Fc "$DATABASE_URL" > prism-$(date +%Y%m%d-%H%M).dump
```

`-Fc` writes the custom format, which is compressed and lets `pg_restore`
restore selected tables. Keep the dumps somewhere other than the Postgres host or
the `prism-postgres-data` volume.

Check that a dump is readable before relying on it. This lists its contents
without touching a database, and fails on a truncated or corrupt file:

```bash
pg_restore --list prism-20261223-0300.dump > /dev/null && echo ok
```

### Scheduling

Back up more often than the RPC node's retention window: a gap between the last
backup and a failure longer than the window can't be refilled. A daily dump
against a 7-day window leaves room for a missed run. For example, in the crontab
of the Docker host:

```cron
0 3 * * * cd /srv/prism && docker compose exec -T postgres pg_dump -U prism -Fc prism > /backups/prism-$(date +\%Y\%m\%d).dump && find /backups -name 'prism-*.dump' -mtime +14 -delete
```

`%` must be escaped in a crontab. When `INDEXER_RETENTION_DAYS` is set, the
indexer deletes old events and invocations from the database; dumps taken
earlier still hold them.

## Restoring

Restore into an empty database while nothing is using it.

```bash
# 1. Stop everything that uses the schema. Postgres keeps running.
docker compose stop indexer frontend

# 2. Replace the database with the backup.
docker compose exec -T postgres dropdb -U prism prism
docker compose exec -T postgres createdb -U prism prism
docker compose exec -T postgres pg_restore -U prism -d prism --no-owner --exit-on-error < prism-20261223-0300.dump

# 3. Start the release whose migrations match the backup.
docker compose up -d
```

Without Docker, stop the indexer and frontend, drop and recreate the database
(with `dropdb` and `createdb`, or your provider's tools), then:

```bash
pg_restore -d "$DATABASE_URL" --no-owner --exit-on-error prism-20261223-0300.dump
```

`--no-owner` lets you restore into a server whose roles differ from the one the
dump was taken on, such as a managed Postgres. `--exit-on-error` stops at the
first failure instead of leaving a partly restored database; if it stops, drop
the database and start again.

### Matching the release

The indexer container runs `prisma migrate deploy` before it starts:

- **Backup older than the release.** The missing migrations are applied on
  start, as in any upgrade.
- **Backup newer than the release.** The schema has tables or columns the
  release doesn't know about, and Prisma's history lists migrations it doesn't
  have. Check out the release the backup was taken on, or a newer one, before
  step 3. To see which migrations a backup holds, run
  `SELECT migration_name FROM _prisma_migrations ORDER BY finished_at;` against
  the restored database.

### After a restore

The indexer continues from the restored cursor:

- If that ledger is still inside the RPC node's retention window, it catches up
  and history has no hole.
- If it isn't, the indexer records the skipped range in `indexer_gaps` and jumps
  to the latest ledger. The frontend reports the range as `historyGaps` from
  `GET /api/contract/{id}`. If a node still holds those ledgers, load them with
  `npm run backfill -- --from <first> --to <last>`; see the
  [indexer README](../indexer/README.md).

Check the result with the indexer's `GET /healthz` (a small `lag`) and the
frontend's `/api/health` (`"db": "ok"` under `components`).

## Moving to another server

Take a backup on the old server, restore it on the new one, and point
`DATABASE_URL` at it. Stop the old indexer first: two indexers writing to
different copies leave one of them behind. Don't restore a testnet backup into a
mainnet deployment; rows don't record their network.
