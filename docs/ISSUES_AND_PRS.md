# StellarGrapher: issues and pull requests

Repo: https://github.com/product-labo/StellarGrapher (local clone: `drip/StellarGrapher`).
PRs are opened from the fork `soyaya/StellarGrapher`, because the account has read-only access upstream.

| Issue | Title | PR | Branch |
|---|---|---|---|
| #131 | Add service worker for offline caching of static assets | [#3](https://github.com/product-labo/StellarGrapher/pull/3) | `perf/service-worker-offline` |
| #132 | Profile and optimise ledger stats polling loop | [#4](https://github.com/product-labo/StellarGrapher/pull/4) | `perf/ledger-stats-rerenders` |
| #133 | Add multi-stage Docker build to reduce image size | [#1](https://github.com/product-labo/StellarGrapher/pull/1) | `devops/indexer-multistage-docker` |
| #134 | Publish Docker images to GHCR | [#2](https://github.com/product-labo/StellarGrapher/pull/2) | `ci/publish-ghcr-docker` |

## #131: service worker (PR #3)
Added `frontend/public/sw.js` (cache-first for `/_next/static` and images, network-first for `/api`), `frontend/public/offline.html` as the navigation fallback, and `ServiceWorkerRegister`, mounted in the `(app)` layout and active in production only. `next-pwa` was not used because it does not support the App Router.
Not verified: behaviour in a real browser.

## #132: ledger stats polling (PR #4)
`AutoRefresh` runs `router.refresh()` every 6 seconds. `FeeHistogram` takes no props and has its own timer, so it is wrapped in `React.memo`. `LedgerStats` is a server component and changes only when the ledger data changes.
Not done: the React DevTools Profiler flamegraph the issue asks for.

## #133: multi-stage Docker build (PR #1)
The frontend Dockerfile was already multi-stage. The indexer Dockerfile now has build, production-dependency and runtime stages. The Prisma CLI stays in the final image because the container runs `prisma migrate deploy` on start.
Not verified: image size (the 50% target) and `docker history` output.

## #134: GHCR publishing (PR #2)
New `.github/workflows/docker.yml` builds both images on pushes to `main` and `v*` tags. Tags are `latest`, the git SHA and semver. Images are signed by digest with keyless cosign. It replaces `release.yml`, which only handled tags.
Not verified: the workflow has not run on GitHub. It needs Actions and package write permission on the repo.

## Notes
- The frontend typecheck (`tsc --noEmit`) passed on the service-worker branch.
- Issues are disabled on `product-labo/StellarGrapher`, so #131 to #134 could not be closed there.
