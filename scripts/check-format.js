#!/usr/bin/env node

import { readFile, readdir, stat } from "node:fs/promises";

const ROOT = new URL("../", import.meta.url);
const TARGETS = [
  ".github",
  "assertions",
  "docs",
  "examples",
  "fixtures",
  "scripts",
  "schemas",
  "shapes",
  "src",
  "test",
  "LICENSE",
  "package-lock.json",
  "package.json",
  "README.md",
  "PLAN.md",
];
const TEXT_EXTENSIONS = new Set([
  ".js",
  ".json",
  ".md",
  ".ttl",
  ".yml",
  ".yaml",
]);
const SKIP_DIRS = new Set([".git", "node_modules"]);

const failures = [];
const files = [];
for (const target of TARGETS) {
  files.push(...await findTextFiles(new URL(target, ROOT)));
}

for (const file of files) {
  const body = await readFile(file, "utf8");
  if (!body.endsWith("\n")) {
    failures.push(`${file.pathname}: missing final newline`);
  }

  const lines = body.split(/\r?\n/);
  for (let index = 0; index < lines.length; index += 1) {
    if (/[ \t]$/.test(lines[index])) {
      failures.push(`${file.pathname}:${index + 1}: trailing whitespace`);
    }
  }
}

if (failures.length > 0) {
  console.error(failures.join("\n"));
  process.exitCode = 1;
} else {
  console.log(`Checked formatting for ${files.length} text files.`);
}

async function findTextFiles(dir) {
  const fileStat = await stat(dir);
  if (fileStat.isFile()) {
    return [dir];
  }

  const directory = ensureDirectoryUrl(dir);
  const entries = await readdir(directory, { withFileTypes: true });
  const found = [];

  for (const entry of entries) {
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) {
        found.push(...await findTextFiles(new URL(`${entry.name}/`, directory)));
      }
      continue;
    }

    if (entry.isFile() && TEXT_EXTENSIONS.has(extension(entry.name))) {
      found.push(new URL(entry.name, directory));
    }
  }

  return found;
}

function ensureDirectoryUrl(url) {
  return url.pathname.endsWith("/") ? url : new URL(`${url.pathname.split("/").at(-1)}/`, new URL("./", url));
}

function extension(fileName) {
  const index = fileName.lastIndexOf(".");
  return index === -1 ? "" : fileName.slice(index);
}
