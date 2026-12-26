import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// The compose file lives at the repo root, one level above indexer/.
const compose = readFileSync(new URL("../../docker-compose.yml", import.meta.url), "utf8");

/** The indented lines under one service key, up to the next service. */
function serviceBlock(name: string): string[] {
  const lines = compose.split("\n");
  const start = lines.indexOf(`  ${name}:`);
  if (start === -1) throw new Error(`service ${name} not found in docker-compose.yml`);
  const block: string[] = [];
  for (const line of lines.slice(start + 1)) {
    if (/^ {2}\S/.test(line)) break;
    block.push(line);
  }
  return block;
}

describe("docker-compose log rotation", () => {
  // Without these options Docker's json-file driver never rotates, so a long-running
  // container grows its log without bound. Keep these in step with indexer/README.md.
  for (const service of ["indexer", "frontend"]) {
    it(`caps ${service} logs with json-file rotation`, () => {
      const block = serviceBlock(service).join("\n");
      expect(block).toMatch(/^ {4}logging:\n {6}driver: json-file\n {6}options:\n {8}max-size: "10m"\n {8}max-file: "5"$/m);
    });
  }
});
