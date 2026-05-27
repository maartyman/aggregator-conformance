#!/usr/bin/env node

import { readdir } from "node:fs/promises";
import { spawn } from "node:child_process";

const ROOT = new URL("../", import.meta.url);
const JS_DIRS = ["src", "test", "scripts", "docker"];

const files = [];
for (const dir of JS_DIRS) {
  files.push(...await findJavaScriptFiles(new URL(`${dir}/`, ROOT)));
}

for (const file of files) {
  await checkSyntax(file);
}

console.log(`Checked JavaScript syntax for ${files.length} files.`);

async function findJavaScriptFiles(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const found = [];

  for (const entry of entries) {
    const url = new URL(entry.name, dir);
    if (entry.isDirectory()) {
      found.push(...await findJavaScriptFiles(new URL(`${entry.name}/`, dir)));
    } else if (entry.isFile() && entry.name.endsWith(".js")) {
      found.push(url);
    }
  }

  return found;
}

function checkSyntax(file) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ["--check", file.pathname], {
      stdio: "inherit",
    });

    child.on("error", reject);
    child.on("exit", (code) => {
      if (code === 0) {
        resolve();
      } else {
        reject(new Error(`Syntax check failed for ${file.pathname}`));
      }
    });
  });
}
