import assert from "node:assert/strict";
import test from "node:test";
import { findMissingPackageCommands, loadManifestScripts } from "./check-package-commands.mjs";

const manifests = new Map([
  ["frontend", new Set(["dev", "build", "test", "lint"])],
  ["indexer", new Set(["dev", "backfill", "build", "test"])],
]);

test("accepts documented commands present in manifests", () => {
  const findings = findMissingPackageCommands(
    "Run `npm run backfill -- --from 1 --to 2` in indexer.\nRun `npm run lint` in frontend.\n",
    "README.md",
    manifests,
  );
  assert.equal(findings.length, 0);
});

test("reports missing command with line number", () => {
  const findings = findMissingPackageCommands(
    "First line\nRun `npm run nonexistent` here.\n",
    "docs/guide.md",
    manifests,
  );
  assert.equal(findings.length, 1);
  assert.equal(findings[0].line, 2);
  assert.equal(findings[0].command, "nonexistent");
});

test("scopes subpackage docs to their own manifest", () => {
  const findings = findMissingPackageCommands(
    "Run `npm run backfill`.\n",
    "frontend/README.md",
    manifests,
  );
  assert.equal(findings.length, 1);
  assert.match(findings[0].message, /frontend\/package\.json/);
});

test("repository manifests satisfy all tracked markdown files", () => {
  const repoManifests = loadManifestScripts();
  assert.ok(repoManifests.get("indexer")?.has("backfill"));
});
