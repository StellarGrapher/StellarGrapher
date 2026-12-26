# Deployment Smoke Checklist

Run this after every deploy, upgrade or configuration change of a public Prism
instance. It takes about ten minutes. Every step is read-only.

Follow the section for your [deployment mode](../README.md#self-hosting):

- **Standalone**: the frontend only, without a `DATABASE_URL`.
- **Indexed**: the frontend, the indexer and Postgres.

## 1. Automated checks

From a checkout, with Node 20 and from a machine outside the deployment:

```bash
node frontend/scripts/smoke-check.mjs https://explorer.example.com \
  --network mainnet --mode standalone   # or --mode indexed
```

It prints one `PASS` or `FAIL` line per check and exits non-zero if any failed,
so it can also run as a post-deploy step.

| Check | Passes when | If it fails |
| ----- | ----------- | ----------- |
| `home page` | `/` answers `200`, with `Strict-Transport-Security` on an `https://` URL | Check the proxy. For the header, set `NEXT_PUBLIC_SITE_URL` to the public `https://` URL and rebuild. |
| `health` | `/api/health` answers `200` with `"status": "ok"` | The output names the component that is `down`: check its URL and that the server can reach it. |
| `network` | `/api/health` reports the network you passed | Fix `NEXT_PUBLIC_NETWORK` and restart the frontend. |
| `standalone mode` / `indexed mode` | `db` is `not_configured` (standalone) or `ok` (indexed) | Unset or set `DATABASE_URL` on the frontend. |
| `live ledger data` | `/api/stats/network` returns a latest ledger | Check `NEXT_PUBLIC_HORIZON_URL`. |

## 2. Both modes

In a browser, on the public URL:

- [ ] No "Config mismatch" banner is shown. With Docker Compose, mainnet needs
      `NEXT_PUBLIC_HORIZON_URL` and `NEXT_PUBLIC_SOROBAN_RPC_URL` set as well as
      `NEXT_PUBLIC_NETWORK`, because their Compose defaults are testnet's.
- [ ] `/stats` shows the latest ledger and the fee chart, and the ledger number
      moves on within about 20 seconds.
- [ ] Searching for a recent transaction hash opens its page.
- [ ] A known contract's page shows its overview, storage, invocations and
      events, and **Refresh** on the events panel completes without an error.
- [ ] The browser console shows no Content-Security-Policy errors.

From a terminal:

- [ ] `http://` redirects to `https://`, and the certificate is valid.
- [ ] Rate limits count each client separately. Follow the check at the end of
      [Rate limits and reverse proxies](../README.md#rate-limits-and-reverse-proxies).
- [ ] Port 3000 answers only through the proxy, not on the public address.

## 3. Indexed mode only

- [ ] The indexer is keeping up: `/healthz` answers `200` with a small `lag`.
      Compose doesn't publish its port, so ask from inside the container:

      ```bash
      docker compose exec indexer node -e \
        "fetch('http://127.0.0.1:8080/healthz').then(r => r.text()).then(console.log)"
      ```

- [ ] Run it again a minute later: `cursor` has advanced.
- [ ] A contract active since the indexer started lists its storage keys. The
      indexer is forward-only, so older activity is missing by design.
- [ ] Postgres (5432) and the indexer (8080, 9090) can't be reached from the
      internet.
- [ ] `POSTGRES_PASSWORD` isn't the development default.

## If a step fails

Roll back to the previous image or commit if users are affected, then see
[troubleshooting](./troubleshooting.md). Don't announce the deployment until
every step passes.
