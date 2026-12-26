#!/usr/bin/env node
// Checks that local links in Markdown documentation point at files that exist.
//
// Scanned by default: every git-tracked `*.md` file. Pass paths to scan those
// instead. Links are resolved relative to the file that contains them, except
// root-relative links (`/docs/x.md`), which resolve from the repository root.
//
// Not checked: external URLs (any scheme such as https:, mailto:), protocol-
// relative URLs, and same-page anchors (`#section`). Fenced code blocks and
// inline code spans are ignored, so examples are never flagged.
//
// Exits 1 and prints each broken link as `file:line: message`; exits 0 otherwise.

import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve, relative } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(here, "..");

// Inline links and images: [text](target) and ![alt](target "title").
const INLINE_LINK = /!?\[[^\]]*\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g;
const INLINE_CODE = /`[^`]*`/g;
const FENCE = /^\s*(```|~~~)/;
const EXTERNAL = /^([a-z][a-z0-9+.-]*:|\/\/)/i;

// Returns one `{ line, target, message }` per local link whose target is missing.
// `filePath` is the Markdown file (absolute or relative to REPO_ROOT).
export function findBrokenLinks(text, filePath, rootDir = REPO_ROOT) {
  const absFile = resolve(rootDir, filePath);
  const findings = [];
  let inFence = false;

  text.split(/\r?\n/).forEach((rawLine, index) => {
    if (FENCE.test(rawLine)) {
      inFence = !inFence;
      return;
    }
    if (inFence) return;

    const line = rawLine.replace(INLINE_CODE, "");
    for (const match of line.matchAll(INLINE_LINK)) {
      const target = match[1];
      if (target.startsWith("#") || EXTERNAL.test(target)) continue;

      const pathPart = decodePath(target.split(/[#?]/)[0]);
      if (pathPart === "") continue;

      const resolved = pathPart.startsWith("/")
        ? resolve(rootDir, pathPart.slice(1))
        : resolve(dirname(absFile), pathPart);

      if (!existsSync(resolved)) {
        findings.push({
          line: index + 1,
          target,
          message: `broken link to ${target} (no such file: ${relative(rootDir, resolved) || "."})`,
        });
      }
    }
  });

  return findings;
}

function decodePath(value) {
  try {
    return decodeURI(value);
  } catch {
    return value;
  }
}

function trackedMarkdownFiles() {
  const out = execFileSync("git", ["ls-files", "-z", "--", "*.md"], {
    cwd: REPO_ROOT,
    encoding: "utf8",
  });
  return out.split("\0").filter(Boolean);
}

function main(argv) {
  const files = argv.length > 0 ? argv : trackedMarkdownFiles();
  let failures = 0;

  for (const file of files) {
    const abs = resolve(REPO_ROOT, file);
    const text = readFileSync(abs, "utf8");
    for (const finding of findBrokenLinks(text, abs)) {
      failures += 1;
      console.error(`${relative(REPO_ROOT, abs)}:${finding.line}: ${finding.message}`);
    }
  }

  if (failures > 0) {
    console.error(`\n${failures} broken local link(s) found.`);
    process.exit(1);
  }
  console.log(`Checked ${files.length} Markdown file(s): no broken local links.`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2));
}
