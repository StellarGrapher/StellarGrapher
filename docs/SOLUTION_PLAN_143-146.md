# Solution plan: issues #143 to #146

How each issue would be solved. This document only describes the approach; no workflow or template files are changed here.

## #143: Compose smoke test (`.github/workflows/compose-smoke.yml`)

- **Trigger:** `pull_request` with `paths` on `docker-compose.yml`, `**/Dockerfile` and `indexer/**`.
- **Steps:** checkout, then `docker compose up --build --wait --wait-timeout 300`. `--wait` uses the healthchecks already defined for `postgres`, `indexer` and `frontend` in `docker-compose.yml`.
- **Health check:** `curl --fail --retry 10 --retry-delay 3 http://localhost:3000/api/health` (route: `frontend/src/app/api/health/route.ts`).
- **Teardown:** `docker compose down -v` in a step with `if: always()`; print `docker compose logs` first on failure.
- **Notes:** the `stellar-quickstart` service is behind a profile and stays off. The frontend and indexer use public testnet URLs, so the job needs outbound network access.

## #144: Issue and PR templates

Already present: `.github/ISSUE_TEMPLATE/bug_report.yml`, `feature_request.yml`, `config.yml` and `.github/pull_request_template.md`.
Remaining work is a check against the acceptance criteria:

- Bug report: steps to reproduce, expected and actual behaviour, and an environment field.
- Feature request: problem, proposed solution and alternatives considered.
- PR template: description, testing done and a checklist.

Add any missing field; otherwise close the issue as already done.

## #145: PR checklist

`pull_request_template.md` already has the CHANGELOG item and per-area checks (lint, tests, build).
Remaining work: add the items it lacks, "new tests added for new code" and "docs updated if applicable". The lint and test items stay grouped by area, because `npm run lint` does not apply to `contracts/`.

## #146: Node.js version matrix

- In `.github/workflows/ci.yml`, give the `frontend` and `indexer` jobs `strategy: { fail-fast: false, matrix: { node: ["20", "22"] } }` and `node-version: ${{ matrix.node }}`.
- `fail-fast: false` keeps one version's failure from cancelling the other.
- Both versions must pass before merge. This is set in branch protection by requiring the `frontend (20)`, `frontend (22)`, `indexer (20)` and `indexer (22)` checks.
- `frontend/package.json` has `"engines": ">=20 <21"`, which npm warns about on Node 22. Widen it to `>=20 <23` or the matrix will print warnings.
- Only the test steps need the matrix; build and e2e can stay on Node 20 to save time.

## Order

1. #146 and #143 (workflow changes, independent).
2. #144 and #145 (small template edits).
