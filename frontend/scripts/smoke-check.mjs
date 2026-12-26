#!/usr/bin/env node
// Automates the API half of docs/deployment-smoke-checklist.md. Read-only, and
// needs nothing but Node 20:
//   node frontend/scripts/smoke-check.mjs <url> --network <name> --mode standalone|indexed
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

const NETWORKS = ["testnet", "mainnet", "futurenet"];
const MODES = ["standalone", "indexed"];
const TIMEOUT_MS = 15_000;

/**
 * Run every check against a deployment and return the outcome of each.
 *
 * @param {string} baseUrl
 * @param {{ network: string, mode: string }} expected
 * @returns {Promise<{ name: string, ok: boolean, detail: string }[]>}
 */
export async function runSmokeChecks(baseUrl, { network, mode }) {
  const base = baseUrl.replace(/\/+$/, "");
  /** @param {string} path */
  const get = (path) => fetch(`${base}${path}`, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  /** @type {{ name: string, ok: boolean, detail: string }[]} */
  const results = [];
  /**
   * @param {string} name
   * @param {() => Promise<string>} run Resolves to a detail, or throws why it failed.
   */
  const check = async (name, run) => {
    try {
      results.push({ name, ok: true, detail: await run() });
    } catch (err) {
      results.push({ name, ok: false, detail: err instanceof Error ? err.message : String(err) });
    }
  };
  /**
   * @param {boolean} condition
   * @param {string} message
   */
  const assert = (condition, message) => {
    if (!condition) throw new Error(message);
  };

  await check("home page", async () => {
    const res = await get("/");
    assert(res.status === 200, `expected 200, got ${res.status}`);
    if (base.startsWith("https://")) {
      assert(
        res.headers.has("strict-transport-security"),
        "no Strict-Transport-Security header; is NEXT_PUBLIC_SITE_URL the https:// URL?"
      );
    }
    return "200";
  });

  /** @type {any} */
  let health;
  await check("health", async () => {
    const res = await get("/api/health");
    health = await res.json();
    assert(res.status === 200 && health.status === "ok", `${res.status} ${JSON.stringify(health)}`);
    return "ok";
  });
  await check("network", async () => {
    assert(health?.network === network, `expected ${network}, got ${health?.network ?? "nothing"}`);
    return network;
  });
  await check(`${mode} mode`, async () => {
    const expected = mode === "indexed" ? "ok" : "not_configured";
    const db = health?.components?.db;
    assert(db === expected, `expected db to be ${expected}, got ${db ?? "nothing"}`);
    return `db ${db}`;
  });

  await check("live ledger data", async () => {
    const res = await get("/api/stats/network");
    assert(res.status === 200, `expected 200, got ${res.status}`);
    const { latestLedger } = await res.json();
    assert(latestLedger > 0, `unexpected latestLedger: ${latestLedger}`);
    return `ledger ${latestLedger}`;
  });

  return results;
}

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      network: { type: "string", default: "testnet" },
      mode: { type: "string", default: "standalone" },
    },
  });
  const network = values.network ?? "";
  const mode = values.mode ?? "";
  if (positionals.length !== 1 || !NETWORKS.includes(network) || !MODES.includes(mode)) {
    console.error(
      `Usage: smoke-check.mjs <url> [--network ${NETWORKS.join("|")}] [--mode ${MODES.join("|")}]`
    );
    process.exit(2);
  }

  const results = await runSmokeChecks(positionals[0], { network, mode });
  for (const { name, ok, detail } of results) console.log(`${ok ? "PASS" : "FAIL"}  ${name}: ${detail}`);
  if (results.some((r) => !r.ok)) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
