import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Docs live at the repo root and in indexer/; the source is read to check the docs against it.
const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8");
const source = readFileSync(new URL("./index.ts", import.meta.url), "utf8");
const envDoc = readFileSync(new URL("../../ENVIRONMENT.md", import.meta.url), "utf8");
const troubleshooting = readFileSync(new URL("../../docs/troubleshooting.md", import.meta.url), "utf8");
const db = readFileSync(new URL("./db.ts", import.meta.url), "utf8");

/** The body of one `## ` section of the indexer README, up to the next `## ` heading. */
function lagSection(): string {
  const start = readme.indexOf("\n## Diagnosing and Resolving Indexer Lag\n");
  if (start === -1) throw new Error("lag section missing from indexer/README.md");
  const rest = readme.slice(start + 1);
  const next = rest.indexOf("\n## ", 1);
  return next === -1 ? rest : rest.slice(0, next);
}

describe("indexer lag runbook", () => {
  it("documents the health and metric signals that the code exposes", () => {
    const section = lagSection();
    expect(section).toContain("/healthz");
    expect(section).toContain("indexer_lag_ledgers");
    expect(source).toContain('name: "indexer_lag_ledgers"');
    expect(section).toContain("HEALTH_MAX_LEDGER_LAG");
    expect(section).toContain("INDEXER_POLL_INTERVAL_MS");
  });

  it("quotes log messages that the indexer actually emits", () => {
    const quoted = [...lagSection().matchAll(/`([^`]+)`/g)].map((m) => m[1]);
    const logMessages = [
      "ledger lag",
      "processed through ledger",
      "poll failed, retrying",
      "RPC endpoint failed repeatedly; switched to fallback",
      "slow database query",
      "database pool wait",
    ];
    for (const message of logMessages) {
      expect(quoted, `runbook should quote "${message}"`).toContain(message);
      expect(source + db, `indexer should emit "${message}"`).toContain(message);
    }
    // The gap wording is quoted as a fragment of the full log message.
    expect(source).toContain("ledger is before the RPC node's retention window, skipping ahead");
    expect(source).toContain("RPC returned a partial page; recording a gap");
  });

  it("uses the real poll-interval variable name everywhere in the docs", () => {
    // The bare name is not a real variable: the code reads INDEXER_POLL_INTERVAL_MS.
    const stale = /(?<!INDEXER_)\bPOLL_INTERVAL_MS\b/;
    expect(envDoc).not.toMatch(stale);
    expect(troubleshooting).not.toMatch(stale);
    expect(readme).not.toMatch(stale);
  });

  it("links from troubleshooting to the lag runbook heading", () => {
    expect(troubleshooting).toContain("../indexer/README.md#diagnosing-and-resolving-indexer-lag");
    expect(readme).toContain("## Diagnosing and Resolving Indexer Lag");
  });
});
