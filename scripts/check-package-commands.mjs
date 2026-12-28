#!/usr/bin/env node
// Checks that `npm run <script>` commands documented in Markdown files exist
// in at least one project package.json manifest (or in the package manifest
// nearest the Markdown file when located inside a subpackage directory).
//
// Exits 1 and prints each missing command as `file:line: message`; exits 0 otherwise.

import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(here, "..");

const NPM_RUN_RE = /\bnpm\s+run\s+([A-Za-z0-9:_-]+)/g;
const PACKAGE_PREFIX_RE = /\b(frontend|indexer)\b/;

export function loadManifestScripts(rootDir = REPO_ROOT) {
  const manifests = new Map();
  for (const pkg of ["frontend", "indexer"]) {
    const manifestPath = resolve(rootDir, pkg, "package.json");
    if (!existsSync(manifestPath)) continue;
    const data = JSON.parse(readFileSync(manifestPath, "utf8"));
    manifests.set(pkg, new Set(Object.keys(data.scripts ?? {})));
  }
  return manifests;
}

export function findMissingPackageCommands(text, filePath, manifests, rootDir = REPO_ROOT) {
  const rel = relative(rootDir, resolve(rootDir, filePath));
  const localPkg = rel.startsWith("frontend/")
    ? "frontend"
    : rel.startsWith("indexer/")
      ? "indexer"
      : null;

  const allScripts = new Set();
  for (const scripts of manifests.values()) {
    for (const s of scripts) allScripts.add(s);
  }

  const findings = [];
  text.split(/\r?\n/).forEach((line, idx) => {
    for (const match of line.matchAll(NPM_RUN_RE)) {
      const cmd = match[1];
      const prefixMatch = line.match(PACKAGE_PREFIX_RE);
      const targetPkg = localPkg ?? (prefixMatch ? prefixMatch[1] : null);
      const pool = targetPkg && manifests.has(targetPkg) ? manifests.get(targetPkg) : allScripts;

      if (!pool.has(cmd)) {
        const scope = targetPkg ? `${targetPkg}/package.json` : "any package.json";
        findings.push({
          line: idx + 1,
          command: cmd,
          message: `documented command "npm run ${cmd}" not found in ${scope}`,
        });
      }
    }
  });
  return findings;
}

function trackedMarkdownFiles(rootDir = REPO_ROOT) {
  const out = execFileSync("git", ["ls-files", "*.md"], {
    cwd: rootDir,
    encoding: "utf8",
  });
  return out
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function main() {
  const args = process.argv.slice(2);
  const files = args.length > 0 ? args : trackedMarkdownFiles();
  const manifests = loadManifestScripts();
  const errors = [];

  for (const file of files) {
    const abs = resolve(REPO_ROOT, file);
    if (!existsSync(abs)) continue;
    const text = readFileSync(abs, "utf8");
    for (const f of findMissingPackageCommands(text, file, manifests)) {
      errors.push(`${file}:${f.line}: ${f.message}`);
    }
  }

  if (errors.length > 0) {
    for (const e of errors) console.error(e);
    process.exitCode = 1;
    return;
  }
  console.log(`Checked ${files.length} Markdown files; all documented npm run commands exist.`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
