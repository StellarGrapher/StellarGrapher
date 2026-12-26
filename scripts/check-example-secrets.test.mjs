// Run with: node --test scripts/
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { scanText, isExampleConfigPath } from "./check-example-secrets.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const script = resolve(here, "check-example-secrets.mjs");
// Stellar strkey shape: prefix letter + 55 base32 characters (fake, never a real key).
const STRKEY_BODY = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567" + "ABCDEFGHIJKLMNOPQRSTUVW";
const FAKE_SEED = "S" + STRKEY_BODY;

test("placeholder and empty values are accepted", () => {
  const text = [
    "ADMIN_TOKEN=",
    "# ADMIN_TOKEN=",
    "POSTGRES_PASSWORD: ${POSTGRES_PASSWORD:-prism}",
    "DATABASE_URL=postgresql://prism:prism@localhost:5432/prism",
    "RATE_LIMIT_REDIS_URL=redis://localhost:6379",
    "API_TOKEN=<your-token>",
    "",
  ].join("\n");
  assert.deepEqual(scanText(text), []);
});

test("a commented-out secret value is still flagged", () => {
  const findings = scanText("# ADMIN_TOKEN=s3cr3t-value-123\n");
  assert.equal(findings.length, 1);
  assert.equal(findings[0].line, 1);
  assert.match(findings[0].message, /ADMIN_TOKEN/);
});

test("a quoted non-placeholder value is flagged", () => {
  assert.equal(scanText('DB_PASSWORD="hunter2hunter2"\n').length, 1);
});

test("a Stellar secret seed is flagged under any key", () => {
  const findings = scanText(`SOROBAN_SOURCE=${FAKE_SEED}\n`);
  assert.equal(findings.length, 1);
  assert.match(findings[0].message, /Stellar secret seed/);
});

test("a Stellar public key is not flagged", () => {
  const publicKey = "G" + STRKEY_BODY;
  assert.deepEqual(scanText(`ACCOUNT=${publicKey}\n`), []);
});

test("a URL with a real password is flagged", () => {
  const findings = scanText("DATABASE_URL=postgresql://prism:realpass99@db.internal:5432/prism\n");
  assert.equal(findings.length, 1);
  assert.match(findings[0].message, /URL contains/);
});

test("private key blocks and token prefixes are flagged", () => {
  assert.equal(scanText("-----BEGIN RSA PRIVATE KEY-----\n").length, 1);
  assert.equal(scanText("X=ghp_" + "a".repeat(36) + "\n").length, 1);
});

test("only config example files are selected for scanning", () => {
  assert.equal(isExampleConfigPath(".env.example"), true);
  assert.equal(isExampleConfigPath("indexer/.env.example"), true);
  assert.equal(isExampleConfigPath("docker-compose.yml"), true);
  assert.equal(isExampleConfigPath("docker-compose.prod.yaml"), true);
  assert.equal(isExampleConfigPath(".env"), false);
  assert.equal(isExampleConfigPath("indexer/src/config.ts"), false);
});

test("CLI exits 1 on a leaked secret and 0 on a clean file", () => {
  const dir = mkdtempSync(join(tmpdir(), "example-secrets-"));
  const leaky = join(dir, ".env.example");
  const clean = join(dir, "docker-compose.yml");
  writeFileSync(leaky, "ADMIN_TOKEN=s3cr3t-value-123\n");
  writeFileSync(clean, "environment:\n  ADMIN_TOKEN: ${ADMIN_TOKEN:-}\n");

  assert.throws(
    () => execFileSync(process.execPath, [script, leaky], { stdio: "pipe" }),
    (error) => error.status === 1 && /ADMIN_TOKEN is set/.test(error.stderr.toString()),
  );
  const ok = execFileSync(process.execPath, [script, clean], { encoding: "utf8" });
  assert.match(ok, /No secrets found/);
});

test("the repository's published examples are clean", () => {
  const output = execFileSync(process.execPath, [script], {
    cwd: resolve(here, ".."),
    encoding: "utf8",
  });
  assert.match(output, /No secrets found in \d+ configuration example file/);
});
