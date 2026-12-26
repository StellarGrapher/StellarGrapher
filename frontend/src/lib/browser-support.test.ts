import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const repoRoot = path.resolve(import.meta.dirname, "../../..");
const read = (file: string) => readFileSync(path.join(repoRoot, file), "utf8");

const doc = read("docs/browser-support.md");
const playwrightConfig = read("frontend/playwright.config.ts");

/** Browser rows in the "Supported browsers" table, e.g. "Google Chrome". */
function supportedBrowsers(markdown: string): string[] {
  const section = markdown.split("## Supported browsers")[1]?.split("\n## ")[0] ?? "";
  return [...section.matchAll(/^\| ([^|]+?) \|/gm)]
    .map((m) => m[1].trim())
    .filter((name) => name !== "Browser" && !name.startsWith("---"));
}

describe("browser support policy", () => {
  it("lists the browsers it supports", () => {
    expect(supportedBrowsers(doc)).toEqual([
      "Google Chrome",
      "Microsoft Edge",
      "Mozilla Firefox",
      "Apple Safari",
    ]);
  });

  it("states that automated end-to-end tests run only Desktop Chrome, matching Playwright", () => {
    expect(playwrightConfig).toContain('devices["Desktop Chrome"]');
    expect(playwrightConfig).not.toMatch(/\bprojects\s*:/);
    expect(doc).toContain("Desktop Chrome only");
  });

  it("names the Next.js major version the frontend actually uses", () => {
    const pkg = JSON.parse(read("frontend/package.json"));
    const major = String(pkg.dependencies.next).match(/\d+/)?.[0];
    expect(doc).toContain(`Next.js ${major}`);
  });

  it("does not claim a browserslist the repository does not define", () => {
    const pkg = JSON.parse(read("frontend/package.json"));
    expect(pkg.browserslist).toBeUndefined();
    expect(existsSync(path.join(repoRoot, "frontend/.browserslistrc"))).toBe(false);
  });

  it("is linked from the README documentation table", () => {
    expect(read("README.md")).toContain("(./docs/browser-support.md)");
  });

  it("links only to files that exist", () => {
    const dir = path.dirname("docs/browser-support.md");
    const broken = [...doc.matchAll(/\]\(([^)\s#]+)(?:#[^)]*)?\)/g)]
      .map((m) => m[1])
      .filter((href) => !/^[a-z]+:/i.test(href))
      .map((href) => path.normalize(path.join(dir, href)))
      .filter((target) => !existsSync(path.join(repoRoot, target)));
    expect(broken).toEqual([]);
  });
});
