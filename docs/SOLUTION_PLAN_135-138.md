# Solution plan: issues #135 to #138

How each issue would be solved. This document only describes the approach; no Dockerfile or workflow is changed here.

## #135: Frontend container HEALTHCHECK (`frontend/Dockerfile`)

`docker-compose.yml` already defines a healthcheck for the frontend, but the image itself has none, so plain `docker run` users get no health status.

- Add to the runner stage, before `CMD`:
  `HEALTHCHECK --interval=30s --timeout=5s --retries=3 CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"`
- Use `node` because the Alpine image has no `curl`.
- Check by running `docker compose up -d` and then `docker compose ps`, which should show `healthy`.
- Optionally add `--start-period=20s` so slow starts are not counted as failures.

## #136: Indexer container HEALTHCHECK (`indexer/Dockerfile`)

The indexer already serves `/healthz` (and `/metrics`) from `indexer/src/index.ts` on port 8080.

- Add `HEALTHCHECK --interval=30s --timeout=5s --retries=3` calling `http://127.0.0.1:8080/healthz` with the same `node -e fetch(...)` pattern.
- Prefer `/healthz` over `/metrics`: it is cheap and does not render the whole metrics payload on every probe.
- Match the existing compose healthcheck, which already uses these values apart from the 30s start period.

## #137: `.dockerignore` files

Both `frontend/.dockerignore` and `indexer/.dockerignore` already exist, but they only exclude `node_modules`, build output, env files and logs. Add what the issue lists:

- `.git`, `*.md`, `tests/`, `e2e/`, `**/*.test.*`, `coverage/`, and `Dockerfile` / `.dockerignore` themselves.
- Keep `README.md` out of the exclusion only if something in the build reads it (nothing seems to).
- Log the build context size before and after: `docker build --progress=plain` prints "transferring context", which can be pasted into the PR.
- Check that `npm run build` still works, since a test file excluded by mistake can break `tsc`.

## #138: Release workflow (`.github/workflows/release.yml`)

The file exists and already pushes semver-tagged images to GHCR on `v*` tags. Two criteria are missing: it never creates a GitHub Release, and nothing builds notes from merged PRs.

- Add a `release` job with `permissions: contents: write` that runs after the images job (`needs: images`).
- Create the release with `gh release create "$GITHUB_REF_NAME" --generate-notes --verify-tag`; `--generate-notes` builds the body from merged PRs since the previous tag.
- Optionally add `.github/release.yml` to group notes by label.
- Keep the existing semver image tags (`{{version}}`, `{{major}}.{{minor}}`).

## Order

1. #135 and #136 (a few lines each, independent).
2. #137 (check the build still passes).
3. #138 (needs a test tag in a fork to verify).
