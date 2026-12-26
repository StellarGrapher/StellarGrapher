import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const repoRoot = path.resolve(import.meta.dirname, "../../..");
const read = (file: string) => readFileSync(path.join(repoRoot, file), "utf8");

const guideFile = "docs/partial-outage-guide.md";
const guide = read(guideFile);

/** GitHub's heading-to-anchor rule: lowercase, drop punctuation, spaces become hyphens. */
const slug = (heading: string) =>
  heading
    .trim()
    .toLowerCase()
    .replace(/[^\w\- ]/g, "")
    .replace(/ /g, "-");

const anchorsIn = (markdown: string) =>
  new Set(
    [...markdown.matchAll(/^#{1,6} (.+)$/gm)].map((m) => slug(m[1].replace(/`/g, "")))
  );

/** Relative links (not http(s), not mailto) with a `#fragment` split out. */
function relativeLinks(markdown: string) {
  return [...markdown.matchAll(/\]\(([^)\s]+)\)/g)]
    .map((m) => m[1])
    .filter((href) => !/^[a-z]+:/i.test(href))
    .map((href) => {
      const [file, fragment] = href.split("#");
      return { file, fragment };
    });
}

describe("partial outage guide", () => {
  it("links only to files and headings that exist", () => {
    const dir = path.dirname(guideFile);
    const broken: string[] = [];
    for (const { file, fragment } of relativeLinks(guide)) {
      const target = file ? path.normalize(path.join(dir, file)) : guideFile;
      if (!existsSync(path.join(repoRoot, target))) {
        broken.push(target);
        continue;
      }
      if (fragment && !anchorsIn(read(target)).has(fragment)) {
        broken.push(`${target}#${fragment}`);
      }
    }
    expect(broken).toEqual([]);
  });

  it("notices a link to a heading that doesn't exist", () => {
    const sample = "[x](./troubleshooting.md#no-such-heading)";
    const [{ file, fragment }] = relativeLinks(sample);
    expect(anchorsIn(read("docs/troubleshooting.md")).has(fragment!)).toBe(false);
    expect(file).toBe("./troubleshooting.md");
  });

  it("describes the health statuses the API actually returns", () => {
    const route = read("frontend/src/lib/health.ts");
    for (const status of ["ok", "down", "not_configured"]) {
      expect(route).toContain(`"${status}"`);
      expect(guide).toContain(`\`${status}\``);
    }
    expect(guide).toContain("3 seconds");
  });

  it("is reachable from the README and troubleshooting guide", () => {
    expect(read("README.md")).toContain("(./docs/partial-outage-guide.md)");
    expect(read("docs/troubleshooting.md")).toContain("(./partial-outage-guide.md)");
  });
});
