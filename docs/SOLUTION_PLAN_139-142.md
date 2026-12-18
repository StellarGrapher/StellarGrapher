# Solution plan: issues #139 to #142

How each issue would be solved. This document only describes the approach; no config files are changed here.

## #139: Dependabot (`.github/dependabot.yml`)

The file already exists with weekly npm updates for `frontend/` and `indexer/`, weekly cargo for `contracts/`, and docker updates. Two acceptance criteria are not met:

- **Rust monthly:** change the `cargo` entry's `schedule.interval` from `weekly` to `monthly`.
- **Label:** add `labels: ["dependencies"]` to each entry. Create the `dependencies` label in the repo first, or Dependabot skips it.

## #140: CODEOWNERS (`.github/CODEOWNERS`)

New file, with one rule per area. The last matching rule wins, so the catch-all goes first:

```
*            @<maintainers-team>
/frontend/   @<frontend-reviewers>
/indexer/    @<indexer-reviewers>
/contracts/  @<rust-reviewers>
```

Root config files (`/*.md`, `docker-compose.yml`, `.github/`) fall under the first rule and go to all maintainers. Owners must be real GitHub users or teams with write access, so the handles are placeholders until the maintainers pick them.

## #141: Pre-commit hooks

Use Husky and lint-staged, because the project is Node-based and contributors already run `npm install`.

- Add `husky` and `lint-staged` as dev dependencies at the repo root, with a `.husky/pre-commit` that runs `npx lint-staged`.
- lint-staged config: `*.{ts,tsx}` runs `eslint --fix` then `tsc --noEmit`. Because `tsc` checks the whole project, it runs as a function entry so it receives no file list. `*.rs` runs `cargo fmt --check`.
- Document the one-time setup (`npm install` at the root enables the hook) and how to skip it (`--no-verify`) in `CONTRIBUTING.md`.

An alternative is a `.pre-commit-config.yaml` with local hooks, which suits Python-style tooling better.

## #142: Helm chart (`deploy/helm/prism/`)

New chart with `Chart.yaml`, `values.yaml` and `templates/`:

- **Deployments and Services:** `frontend` and `indexer`, each with `replicas`, `resources`, `image.repository` and `image.tag` values.
- **Postgres:** optional, behind `postgres.enabled`. When it is off, `DATABASE_URL` comes from an external secret.
- **Secrets:** `DATABASE_URL` and RPC settings are injected from a `Secret` (`existingSecret` or chart-created).
- **Probes:** frontend `/api/health`; indexer `/healthz` on port 8080 (both already used by `docker-compose.yml`).
- **`values.yaml`:** document every value with a comment.
- **CI:** a job running `helm lint deploy/helm/prism` and `helm template` on pull requests.

## Order

1. #139 (two-line change).
2. #140 and #141 (small, independent).
3. #142 (largest).
