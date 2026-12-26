// Run with: node --test scripts/
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { findBrokenLinks } from "./check-markdown-links.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const script = resolve(here, "check-markdown-links.mjs");

// Builds a temporary docs tree: returns the root directory.
function makeTree(files) {
  const root = mkdtempSync(join(tmpdir(), "md-links-"));
  for (const [path, content] of Object.entries(files)) {
    const abs = join(root, path);
    mkdirSync(dirname(abs), { recursive: true });
    writeFileSync(abs, content);
  }
  return root;
}

test("links to existing files and directories are accepted", () => {
  const root = makeTree({
    "docs/guide.md": "# Guide\n",
    "docs/sub/index.md": "# Sub\n",
    "README.md": "[guide](./docs/guide.md) [dir](docs/sub) [up](docs/guide.md#section)\n",
  });
  assert.deepEqual(findBrokenLinks(readFrom(root, "README.md"), "README.md", root), []);
});

test("a missing local file is reported with its line number", () => {
  const root = makeTree({ "README.md": "intro\n\nSee [gone](docs/missing.md).\n" });
  const findings = findBrokenLinks(readFrom(root, "README.md"), "README.md", root);
  assert.equal(findings.length, 1);
  assert.equal(findings[0].line, 3);
  assert.equal(findings[0].target, "docs/missing.md");
  assert.match(findings[0].message, /docs\/missing\.md/);
});

test("links resolve relative to the containing file, and root-relative links from the repo root", () => {
  const root = makeTree({
    "docs/a.md": "[up](../README.md) [root](/docs/b.md) [sibling](b.md)\n",
    "docs/b.md": "# b\n",
    "README.md": "# readme\n",
  });
  assert.deepEqual(findBrokenLinks(readFrom(root, "docs/a.md"), "docs/a.md", root), []);

  // `/b.md` is root-relative, so docs/b.md does not satisfy it.
  const rootMissing = findBrokenLinks("[x](/b.md)\n", "docs/a.md", root);
  assert.equal(rootMissing.length, 1);
});

test("external URLs, mailto links and same-page anchors are not checked", () => {
  const root = makeTree({
    "README.md":
      "[site](https://example.com/nope.md) [mail](mailto:a@example.com) " +
      "[proto](//cdn.example.com/x.md) [top](#missing-heading)\n",
  });
  assert.deepEqual(findBrokenLinks(readFrom(root, "README.md"), "README.md", root), []);
});

test("links inside fenced code blocks and inline code are ignored", () => {
  const root = makeTree({
    "README.md": [
      "Use `[x](nope.md)` as the syntax.",
      "```markdown",
      "[example](not-a-file.md)",
      "```",
      "~~~",
      "[tilde](also-missing.md)",
      "~~~",
      "",
    ].join("\n"),
  });
  assert.deepEqual(findBrokenLinks(readFrom(root, "README.md"), "README.md", root), []);
});

test("image links and titled links are checked", () => {
  const root = makeTree({
    "README.md": '![logo](assets/logo.png) [t](missing.md "A title")\n',
  });
  const findings = findBrokenLinks(readFrom(root, "README.md"), "README.md", root);
  assert.deepEqual(findings.map((f) => f.target), ["assets/logo.png", "missing.md"]);
});

test("percent-encoded paths are decoded before checking", () => {
  const root = makeTree({
    "docs/my guide.md": "# guide\n",
    "README.md": "[guide](docs/my%20guide.md)\n",
  });
  assert.deepEqual(findBrokenLinks(readFrom(root, "README.md"), "README.md", root), []);
});

test("the CLI exits 1 for a broken link and 0 when all links resolve", () => {
  const bad = makeTree({ "bad.md": "[x](nowhere.md)\n" });
  assert.throws(
    () => execFileSync(process.execPath, [script, join(bad, "bad.md")], { stdio: "pipe" }),
    (error) => error.status === 1 && /nowhere\.md/.test(error.stderr.toString()),
  );

  const good = makeTree({ "good.md": "[self](good.md)\n" });
  const out = execFileSync(process.execPath, [script, join(good, "good.md")], {
    encoding: "utf8",
  });
  assert.match(out, /no broken local links/);
});

function readFrom(root, path) {
  return readFileSync(join(root, path), "utf8");
}
