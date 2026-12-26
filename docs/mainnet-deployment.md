# Mainnet deployment runbook

How to put Prism in front of the public against Stellar mainnet, keep it healthy
and roll it back. It covers both deployment modes from the
[README](../README.md#self-hosting):

| Mode       | Runs                          | Gives you                                                        |
| ---------- | ----------------------------- | ---------------------------------------------------------------- |
| Standalone | Frontend                      | Live chain state, and history within the RPC retention window    |
| Indexed    | Frontend, indexer, PostgreSQL | Also storage enumeration and history since the indexer started   |

You can start standalone and add the indexer later, but the indexer only moves
forward: it has no data from before it first ran.

## 1. Before you start

- A host with Docker and the Compose plugin (2.24.4 or later), and a checkout of
  the release you are deploying.
- A domain name, and a reverse proxy that terminates TLS for it.
- A mainnet Horizon endpoint and a mainnet Soroban RPC endpoint. The defaults
  (`https://horizon.stellar.org` and `https://mainnet.sorobanrpc.com`) are shared
  and rate-limited, so use your own node or a provider plan for real traffic,
  above all in indexed mode. The RPC endpoint must be `https`.
- For indexed mode, disk for a database that grows with every ledger, and
  somewhere off the host to keep backups.

**Never point the indexer at a database that has indexed another network.** Its
cursor and rows don't record which network they came from. The commands below use
their own Compose project name, which gives mainnet its own volume.

## 2. Configure

Save the settings for your mode as `mainnet.env` in the repository root, replace
the example values, and keep the file out of git with mode `600`. Set both
endpoints: Compose defaults them to testnet, whatever `NEXT_PUBLIC_NETWORK` says.

Standalone:

```dotenv
NEXT_PUBLIC_NETWORK=mainnet
NEXT_PUBLIC_HORIZON_URL=https://horizon.stellar.org
NEXT_PUBLIC_SOROBAN_RPC_URL=https://mainnet.sorobanrpc.com
NEXT_PUBLIC_SITE_URL=https://explorer.example.com
```

Indexed:

```dotenv
NEXT_PUBLIC_NETWORK=mainnet
NEXT_PUBLIC_HORIZON_URL=https://horizon.stellar.org
NEXT_PUBLIC_SOROBAN_RPC_URL=https://mainnet.sorobanrpc.com
NEXT_PUBLIC_SITE_URL=https://explorer.example.com
POSTGRES_PASSWORD=replace-with-generated-value
```

Generate the password with `openssl rand -hex 24`. It becomes part of a
connection URL, so stay with letters and digits. PostgreSQL only reads it when
the volume is first created; changing it later also needs an `ALTER ROLE`.

In indexed mode, also save this as `compose.mainnet.yml`, so that only the
reverse proxy on the same host can reach the frontend:

```yaml
services:
  frontend:
    ports: !override
      - "127.0.0.1:3000:3000"
```

Other variables, such as `SOROBAN_RPC_URLS` for RPC failover, aren't passed
through by `docker-compose.yml`. Add them under the service's `environment` in
the same file. [ENVIRONMENT.md](../ENVIRONMENT.md) and the
[indexer README](../indexer/README.md#configuration) list them all.

## 3. Deploy

Standalone:

```bash
docker build -t prism-frontend:mainnet frontend
docker run -d --name prism-mainnet --restart unless-stopped \
  --env-file mainnet.env -p 127.0.0.1:3000:3000 prism-frontend:mainnet
```

Indexed:

```bash
alias prism='docker compose -p prism-mainnet --env-file mainnet.env -f docker-compose.yml -f compose.mainnet.yml'
prism config --quiet
prism up -d --build
```

The indexer applies database migrations before it starts.

Both services check their environment first and exit with status 1, listing every
problem, rather than serve the wrong network. If a container keeps restarting,
read the lines marked `[config]` (frontend) or `invalid production environment`
(indexer):

```bash
docker logs prism-mainnet     # standalone
prism logs frontend indexer   # indexed
```

## 4. Put the reverse proxy in front

- Overwrite `X-Forwarded-For` with the client's address, as shown in
  [Rate limits and reverse proxies](../README.md#rate-limits-and-reverse-proxies).
  Otherwise all visitors share one rate limit, or can evade it.
- Send `Strict-Transport-Security` from the proxy. Prism decides whether to send
  it when the image is built, when `NEXT_PUBLIC_SITE_URL` isn't set yet.
- Don't expose PostgreSQL (5432) or the indexer's health and metrics ports.

## 5. Verify

Don't announce the deployment until all of these pass:

1. `curl -s https://explorer.example.com/api/health` reports `"status":"ok"`.
   `db` is `ok` in indexed mode and `not_configured` in standalone mode.
2. `latestLedger` from `/api/stats/network` is within a few ledgers of
   `curl -s https://horizon.stellar.org | grep history_latest_ledger`. A testnet
   endpoint gives a very different number.
3. A mainnet contract you know opens at `/contract/<id>` and shows its data.
4. A ledger that can't exist, `/api/ledger/4294967295`, answers `404` with
   `LEDGER_NOT_FOUND`. A `502` means Horizon isn't answering.
5. In indexed mode, the indexer is healthy and its `cursor` advances between two
   runs of:

   ```bash
   prism exec indexer node -e "fetch('http://127.0.0.1:8080/healthz').then(r => r.text()).then(console.log)"
   ```

## 6. Monitor

| Signal                                       | Act when                                                             |
| -------------------------------------------- | -------------------------------------------------------------------- |
| `GET /api/health`                            | It answers `503`; `components` names what is down                     |
| API responses with status `502`              | They persist: Horizon or the RPC node is failing, not missing records |
| `upstream request` log lines (frontend)      | `outcome` is `error`, or `durationMs` climbs                          |
| Indexer `GET /healthz`                       | It answers `503`: polls fail, or the cursor lags the network          |
| Rows in the `IndexerGap` table               | Any appear: those ledgers were skipped and need a backfill            |
| Free disk space                              | It runs low; consider `INDEXER_RETENTION_DAYS`                        |

An indexer that stays down longer than the RPC node's retention window leaves a
gap, so treat its alerts as urgent. [Upstream request
logs](./api-reference.md#upstream-request-logs) describes the log fields.

## 7. Back up (indexed mode)

Back up daily, and before every upgrade. Indexed history older than the RPC
node's retention window can't be fetched again.

```bash
prism exec -T postgres pg_dump -U prism -Fc prism > prism-$(date +%F).dump
```

Copy the dump off the host, and test a restore before you depend on it.

## 8. Upgrade

1. Read [CHANGELOG.md](../CHANGELOG.md) for breaking changes and note the commit
   you are running: `git rev-parse HEAD`.
2. Take a backup (indexed mode).
3. Check out the new release and repeat [step 3](#3-deploy). In standalone mode,
   run `docker rm -f prism-mainnet` after the build and before `docker run`.
4. Repeat [step 5](#5-verify).

## 9. Roll back

Check out the commit you noted and deploy it again as in [step 3](#3-deploy).

Database migrations aren't reversed. If the old indexer can't run on the new
schema, restore the backup taken before the upgrade. **This discards everything
indexed since**, and the indexer then catches up from the restored cursor as far
as the RPC node's retention window allows:

```bash
prism stop indexer frontend
prism exec postgres dropdb -U prism --force prism
prism exec postgres createdb -U prism prism
prism exec -T postgres pg_restore -U prism -d prism < prism-YYYY-MM-DD.dump
prism up -d --build
```

Never run `prism down -v`: it deletes the database volume.

## 10. When something is wrong

| Symptom                                             | Likely cause and fix                                                                                             |
| --------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Container restarts straight after starting          | Invalid environment. Fix what the log lists and deploy again.                                                    |
| `... looks like testnet, but ... is set to mainnet` | An endpoint is missing from `mainnet.env`, so Compose used its testnet default.                                  |
| API answers `502`                                   | Horizon or the RPC node is down or rate-limiting. Check the provider, then switch the endpoint and redeploy.     |
| API answers `429` for everyone                      | The proxy isn't setting `X-Forwarded-For`; see [step 4](#4-put-the-reverse-proxy-in-front).                      |
| Indexer lag grows                                   | The RPC endpoint is too slow or rate-limited. Use a dedicated one.                                               |

[troubleshooting.md](./troubleshooting.md) covers problems that aren't specific
to mainnet.
