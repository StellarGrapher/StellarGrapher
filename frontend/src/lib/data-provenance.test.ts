import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { STREAM_MAX_AGE_MS, STREAM_POLL_MS } from "./event-stream";
import { LEDGER_CACHE_CONTROL } from "./http-cache";

const repoRoot = path.resolve(import.meta.dirname, "../../..");
const DOC = "docs/data-provenance.md";
const read = (file: string) => readFileSync(path.join(repoRoot, file), "utf8");

const doc = read(DOC);
const indexerSource = read("indexer/src/index.ts");
const horizonSource = read("frontend/src/lib/horizon.ts");

/** The default passed to requirePositiveInt(name, default) in the indexer. */
function indexerDefault(name: string): string {
  const match = indexerSource.match(new RegExp(`requirePositiveInt\\("${name}", (\\d+)\\)`));
  if (!match) throw new Error(`no default found for ${name}`);
  return match[1];
}

/** GitHub-style heading slug, as used by the #anchors in our Markdown links. */
function slug(heading: string): string {
  return heading
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N} _-]/gu, "")
    .replace(/ /g, "-");
}

function anchorsIn(markdown: string): Set<string> {
  return new Set([...markdown.matchAll(/^#{1,6} (.+)$/gm)].map((m) => slug(m[1])));
}

describe("data provenance page", () => {
  it("states the indexer's default poll interval as the code defines it", () => {
    expect(doc).toContain(`\`${indexerDefault("INDEXER_POLL_INTERVAL_MS")}\``);
  });

  it("states the indexer's default lag threshold as the code defines it", () => {
    expect(doc).toContain(`\`${indexerDefault("HEALTH_MAX_LEDGER_LAG")}\``);
  });

  it("documents the Horizon cache windows in horizon.ts", () => {
    const finalized = horizonSource.match(/REVALIDATE_FINALIZED = (\d+)/)?.[1];
    const short = horizonSource.match(/REVALIDATE_SHORT = (\d+)/)?.[1];
    expect(doc).toContain(`${finalized} s`);
    expect(doc).toContain(`${short} s`);
  });

  it("documents the event stream poll rate and maximum age", () => {
    expect(doc).toContain(`${STREAM_POLL_MS / 1000} seconds`);
    expect(doc).toContain(`${STREAM_MAX_AGE_MS / 60_000} minutes`);
  });

  it("documents the cache max-age the JSON API sends", () => {
    expect(LEDGER_CACHE_CONTROL).toBe("public, max-age=6");
    expect(doc).toContain("cached for 6 s");
  });

  it("keeps the indexer default in ENVIRONMENT.md in line with the code", () => {
    const env = read("ENVIRONMENT.md");
    const row = env.match(/\| `POLL_INTERVAL_MS`\s*\|[^|]*\|\s*`(\d+)`/);
    expect(row?.[1]).toBe(indexerDefault("INDEXER_POLL_INTERVAL_MS"));
  });

  it("is linked from the README documentation table", () => {
    expect(read("README.md")).toContain("(./docs/data-provenance.md)");
  });

  it("links only to files and headings that exist", () => {
    const dir = path.dirname(DOC);
    const problems: string[] = [];
    for (const [, href] of doc.matchAll(/\]\(([^)\s]+)\)/g)) {
      if (/^[a-z]+:/i.test(href)) continue;
      const [file, anchor] = href.split("#");
      const target = path.normalize(path.join(dir, file || DOC));
      if (!existsSync(path.join(repoRoot, target))) {
        problems.push(href);
        continue;
      }
      if (anchor && !anchorsIn(read(target)).has(anchor)) problems.push(href);
    }
    expect(problems).toEqual([]);
  });
});
