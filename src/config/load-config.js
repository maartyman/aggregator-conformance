import { readFile } from "node:fs/promises";
import path from "node:path";
import { normalizeConfig, validateConfig } from "./validate-config.js";

export async function loadConfig({ configPath, baseUrl, profiles = [], report }) {
  const fromFile = configPath ? await readConfigFile(configPath) : {};
  const merged = {
    ...fromFile,
    ...(baseUrl ? { baseUrl } : {}),
    ...(profiles.length > 0 ? { profiles } : {}),
    ...(report ? { report } : {}),
  };

  if (!merged.baseUrl) {
    throw new Error("Missing baseUrl. Provide --base-url or a config file with baseUrl.");
  }

  const config = normalizeConfig({
    ...merged,
    baseUrl: normalizeBaseUrl(merged.baseUrl),
  });
  const validation = validateConfig(config);
  if (!validation.valid) {
    throw new Error(`Invalid config:\n- ${validation.errors.join("\n- ")}`);
  }

  return config;
}

export async function readConfigFile(configPath) {
  const body = await readFile(configPath, "utf8");
  const ext = path.extname(configPath).toLowerCase();

  if (ext === ".json") {
    return JSON.parse(body);
  }

  if (ext === ".yml" || ext === ".yaml") {
    return parseSimpleYaml(body);
  }

  throw new Error(`Unsupported config extension: ${ext || "(none)"}`);
}

function normalizeBaseUrl(value) {
  const url = new URL(value);
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error(`baseUrl must use http or https: ${value}`);
  }
  return url.href;
}

export function parseSimpleYaml(body) {
  const root = {};
  const stack = [{ indent: -1, value: root }];

  for (const rawLine of body.split(/\r?\n/)) {
    const withoutComment = rawLine.replace(/\s+#.*$/, "");
    if (!withoutComment.trim()) continue;

    const indent = withoutComment.match(/^ */)[0].length;
    const line = withoutComment.trim();

    while (stack.at(-1).indent >= indent) {
      stack.pop();
    }

    const parent = stack.at(-1).value;

    if (line.startsWith("- ")) {
      if (!Array.isArray(parent)) {
        throw new Error("Unsupported YAML list placement. Use JSON for complex configs.");
      }
      parent.push(parseScalar(line.slice(2)));
      continue;
    }

    const match = /^([^:]+):(.*)$/.exec(line);
    if (!match) {
      throw new Error(`Unsupported YAML line: ${line}`);
    }

    const key = match[1].trim();
    const rawValue = match[2].trim();

    if (rawValue === "") {
      const container = nextNonEmptyLineIsList(body, rawLine) ? [] : {};
      parent[key] = container;
      stack.push({ indent, value: container });
    } else {
      parent[key] = parseScalar(rawValue);
    }
  }

  return root;
}

function nextNonEmptyLineIsList(body, currentLine) {
  const lines = body.split(/\r?\n/);
  const index = lines.indexOf(currentLine);
  for (const line of lines.slice(index + 1)) {
    if (!line.trim()) continue;
    return line.trim().startsWith("- ");
  }
  return false;
}

function parseScalar(value) {
  if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
    return value.slice(1, -1);
  }
  if (value === "true") return true;
  if (value === "false") return false;
  if (value === "null") return null;
  if (/^-?\d+(\.\d+)?$/.test(value)) return Number(value);
  if (value.startsWith("[") && value.endsWith("]")) {
    const inner = value.slice(1, -1).trim();
    if (!inner) return [];
    return inner.split(",").map((item) => parseScalar(item.trim()));
  }
  return value;
}
