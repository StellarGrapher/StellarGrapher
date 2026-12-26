#!/usr/bin/env node
// Scans published configuration examples for accidentally committed secrets.
//
// Scanned by default: every git-tracked `.env.example` file and every
// git-tracked `docker-compose*.yml` file. Pass paths to scan those instead.
//
// Exits 1 and prints each finding as `file:line: message` when a secret-looking
// value is found; exits 0 otherwise. Placeholders such as empty values,
// `${VAR}` interpolation, `<angle-bracket>` hints and the documented local
// development password `prism` are allowed.

import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { basename, fileURLToPath } from "node:url";
import { resolve } from "node:path";

const EXAMPLE_FILE = /(^|\/)\.env\.example$/;
const COMPOSE_FILE = /(^|\/)docker-compose[^/]*\.ya?ml$/;

// Stellar secret seeds: "S" followed by 55 base32 characters.
const STELLAR_SEED = /\bS[A-Z2-7]{55}\b/;
const PRIVATE_KEY_BLOCK = /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----/;
const TOKEN_PREFIXES = [
  /\bgh[pousr]_[A-Za-z0-9]{36,}\b/, // GitHub tokens
  /\bAKIA[0-9A-Z]{16}\b/, // AWS access key IDs
  /\bxox[abprs]-[A-Za-z0-9-]{10,}\b/, // Slack tokens
];

// Matches `KEY=value`, `KEY: value`, and commented-out `# KEY=value` lines.
const ASSIGNMENT = /^\s*(?:#\s*)?([A-Za-z_][A-Za-z0-9_]*)\s*[:=]\s*(.*?)\s*$/;
const SENSITIVE_KEY = /(SECRET|TOKEN|PASSWORD|PASSWD|PRIVATE_KEY|API_KEY|ACCESS_KEY|CREDENTIALS?)$/i;
// URLs with embedded credentials: scheme://user:password@host
const URL_CREDENTIALS = /\b[a-z][a-z0-9+.-]*:\/\/[^\s/:@]+:([^\s@/]+)@/i;

const PLACEHOLDER_VALUE = /^(|\$\{.*\}|\$[A-Za-z_].*|<.*>|prism|changeme|change-me|example|placeholder|your[-_ ].*|x{3,}|\*+)$/i;

function unquote(value) {
  const trimmed = value.trim();
  const match = /^(["'])(.*)\1$/.exec(trimmed);
  return match ? match[2] : trimmed;
}

function isPlaceholder(value) {
  return PLACEHOLDER_VALUE.test(unquote(value));
}

// Returns [{ line, message }] for one file's text.
export function scanText(text) {
  const findings = [];
  text.split(/\r?\n/).forEach((raw, index) => {
    const line = index + 1;
    const add = (message) => findings.push({ line, message });

    if (STELLAR_SEED.test(raw)) add("looks like a Stellar secret seed (S...)");
    if (PRIVATE_KEY_BLOCK.test(raw)) add("contains a private key block");
    for (const pattern of TOKEN_PREFIXES) {
      if (pattern.test(raw)) add("looks like an access token");
    }

    const urlMatch = URL_CREDENTIALS.exec(raw);
    if (urlMatch && !isPlaceholder(urlMatch[1])) {
      add("URL contains a non-placeholder password");
    }

    const assignment = ASSIGNMENT.exec(raw);
    if (assignment && SENSITIVE_KEY.test(assignment[1]) && !isPlaceholder(assignment[2])) {
      add(`${assignment[1]} is set to a non-placeholder value`);
    }
  });
  return findings;
}

export function isExampleConfigPath(path) {
  return EXAMPLE_FILE.test(path) || COMPOSE_FILE.test(path);
}

function trackedConfigFiles(root) {
  const output = execFileSync("git", ["ls-files"], { cwd: root, encoding: "utf8" });
  return output.split("\n").filter(isExampleConfigPath);
}

function main(argv) {
  const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
  const files = argv.length > 0 ? argv : trackedConfigFiles(root);
  let total = 0;
  for (const file of files) {
    const path = resolve(root, file);
    for (const finding of scanText(readFileSync(path, "utf8"))) {
      total += 1;
      console.error(`${file}:${finding.line}: ${finding.message}`);
    }
  }
  if (total > 0) {
    console.error(`\n${total} potential secret(s) found in published configuration examples.`);
    console.error("Replace the value with a placeholder or leave it empty.");
    return 1;
  }
  console.log(`No secrets found in ${files.length} configuration example file(s).`);
  return 0;
}

if (process.argv[1] && basename(process.argv[1]) === basename(fileURLToPath(import.meta.url))) {
  process.exitCode = main(process.argv.slice(2));
}
