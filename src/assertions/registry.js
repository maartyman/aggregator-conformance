import { readdir, readFile } from "node:fs/promises";

const DEFAULT_ASSERTIONS_DIR = new URL("../../assertions/", import.meta.url);
const REQUIRED_FIELDS = [
  "id",
  "title",
  "description",
  "section",
  "requirement",
  "spec",
  "profile",
  "level",
  "requiresCapabilities",
  "requiresInputs",
  "testKind",
  "examples",
  "text",
];
const ASSERTION_ID_PATTERN = /^AGGR-[A-Z]+-\d{3}$/;

export async function loadAssertionRegistry(assertionsDir = DEFAULT_ASSERTIONS_DIR) {
  const files = (await readdir(assertionsDir))
    .filter((file) => file.endsWith(".yml") || file.endsWith(".yaml"))
    .sort();

  const assertions = [];
  for (const file of files) {
    const source = new URL(file, assertionsDir);
    const body = await readFile(source, "utf8");
    assertions.push(...parseAssertionYaml(body, file));
  }

  const byId = new Map();
  for (const assertion of assertions) {
    validateAssertion(assertion);
    if (byId.has(assertion.id)) {
      throw new Error(`Duplicate assertion ID: ${assertion.id}`);
    }
    byId.set(assertion.id, assertion);
  }

  return { assertions, byId };
}

export function enrichResultsWithAssertions(results, registry) {
  return results.map((result) => {
    const assertion = registry.byId.get(result.id);
    if (!assertion) return result;

    return {
      ...result,
      assertion: reportAssertionMetadata(assertion),
    };
  });
}

export function assertKnownAssertionIds(results, registry) {
  const unknown = [...new Set(
    results
      .map((result) => result.id)
      .filter((id) => ASSERTION_ID_PATTERN.test(id) && !registry.byId.has(id)),
  )].sort();

  if (unknown.length > 0) {
    throw new Error(`Unknown assertion ID${unknown.length === 1 ? "" : "s"} emitted by conformance code: ${unknown.join(", ")}`);
  }
}

export function findUnexercisedAssertions(exercisedIds, registry) {
  const exercised = new Set(exercisedIds);
  return registry.assertions
    .filter((assertion) => !exercised.has(assertion.id))
    .map((assertion) => assertion.id);
}

export function listAssertions(registry, { profile, section } = {}) {
  return registry.assertions
    .filter((assertion) => !profile || assertion.profile === profile)
    .filter((assertion) => !section || assertion.section === section)
    .map(reportAssertionMetadata);
}

export function parseAssertionYaml(body, source = "assertions") {
  const assertions = [];
  let current = null;

  for (const rawLine of body.split(/\r?\n/)) {
    const line = stripComment(rawLine).trim();
    if (!line) continue;

    if (line.startsWith("- ")) {
      if (current) assertions.push(current);
      current = {};
      assignYamlPair(current, line.slice(2), source);
      continue;
    }

    if (!current) {
      throw new Error(`Unsupported assertion YAML before first list item in ${source}: ${line}`);
    }
    assignYamlPair(current, line, source);
  }

  if (current) assertions.push(current);
  return assertions;
}

export function extractAssertionIds(text) {
  return [...new Set(text.match(/AGGR-[A-Z]+-\d{3}/g) ?? [])].sort();
}

function validateAssertion(assertion) {
  for (const field of REQUIRED_FIELDS) {
    if (assertion[field] === undefined || assertion[field] === "") {
      throw new Error(`Assertion ${assertion.id ?? "(unknown)"} is missing required field: ${field}`);
    }
  }
  if (!ASSERTION_ID_PATTERN.test(assertion.id)) {
    throw new Error(`Invalid assertion ID: ${assertion.id}`);
  }
  for (const field of ["requiresCapabilities", "requiresInputs", "examples"]) {
    if (!Array.isArray(assertion[field]) || assertion[field].some((value) => typeof value !== "string")) {
      throw new Error(`Assertion ${assertion.id} field ${field} must be an array of strings.`);
    }
  }
  if (assertion.shape !== undefined && typeof assertion.shape !== "string") {
    throw new Error(`Assertion ${assertion.id} field shape must be a string.`);
  }
}

function reportAssertionMetadata(assertion) {
  return {
    id: assertion.id,
    profile: assertion.profile,
    section: assertion.section,
    requirement: assertion.requirement,
    spec: assertion.spec,
    text: assertion.text,
  };
}

function assignYamlPair(target, line, source) {
  const match = /^([^:]+):(.*)$/.exec(line);
  if (!match) {
    throw new Error(`Unsupported assertion YAML line in ${source}: ${line}`);
  }

  const key = match[1].trim();
  const value = parseYamlScalar(match[2].trim());
  target[key] = value;
}

function parseYamlScalar(value) {
  if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
    return value.slice(1, -1);
  }
  if (value.startsWith("[") && value.endsWith("]")) {
    const inner = value.slice(1, -1).trim();
    if (!inner) return [];
    return splitInlineArray(inner).map(parseYamlScalar);
  }
  if (value === "true") return true;
  if (value === "false") return false;
  return value;
}

function splitInlineArray(value) {
  const items = [];
  let quoted = false;
  let quote = "";
  let current = "";

  for (let index = 0; index < value.length; index += 1) {
    const char = value[index];
    if ((char === '"' || char === "'") && (index === 0 || value[index - 1] !== "\\")) {
      if (!quoted) {
        quoted = true;
        quote = char;
      } else if (quote === char) {
        quoted = false;
        quote = "";
      }
    }
    if (!quoted && char === ",") {
      items.push(current.trim());
      current = "";
    } else {
      current += char;
    }
  }

  if (current.trim()) items.push(current.trim());
  return items;
}

function stripComment(line) {
  let quoted = false;
  let quote = "";

  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    if ((char === '"' || char === "'") && (index === 0 || line[index - 1] !== "\\")) {
      if (!quoted) {
        quoted = true;
        quote = char;
      } else if (quote === char) {
        quoted = false;
        quote = "";
      }
    }
    if (!quoted && char === "#" && (index === 0 || /\s/.test(line[index - 1]))) {
      return line.slice(0, index);
    }
  }

  return line;
}
