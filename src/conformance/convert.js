import { readFile } from "node:fs/promises";

const ASSERTION_PATTERN = /AGGR-[A-Z]+-\d{3}/;
const COMPACT_ASSERTION_PATTERN = /(AGGR)([A-Z]+)(\d{3})\b/;

export async function convertResults({ format, inputPath, implementation, version }) {
  if (!inputPath) throw new Error("Missing --input for convert.");
  const text = await readFile(inputPath, "utf8");
  const results = convertResultText(format, text);
  return {
    ...(implementation ? { implementation } : {}),
    ...(version ? { version } : {}),
    results,
  };
}

export function convertResultText(format, text) {
  if (format === "junit") return convertJunit(text);
  if (format === "go-test") return convertGoTest(text);
  if (format === "jest") return convertJest(text);
  throw new Error(`Unknown convert format: ${format}`);
}

function convertJunit(text) {
  const results = [];
  const testcasePattern = /<testcase\b([^>]*?)\/>|<testcase\b([^>]*?)>([\s\S]*?)<\/testcase>/g;
  for (const match of text.matchAll(testcasePattern)) {
    const attributes = parseXmlAttributes(match[1] ?? match[2] ?? "");
    const body = match[3] ?? "";
    const name = [attributes.classname, attributes.name].filter(Boolean).join(" ");
    const assertion = extractAssertionId(name);
    if (!assertion) continue;
    results.push({
      assertion,
      status: junitStatus(body),
      test: attributes.name ?? assertion,
      ...(junitMessage(body) ? { message: junitMessage(body) } : {}),
    });
  }
  return results;
}

function convertGoTest(text) {
  const byTest = new Map();
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue;
    let event;
    try {
      event = JSON.parse(line);
    } catch {
      continue;
    }
    if (!event.Test || !["pass", "fail", "skip"].includes(event.Action)) continue;
    const assertion = extractAssertionId(event.Test);
    if (!assertion) continue;
    byTest.set(event.Test, {
      assertion,
      status: event.Action === "skip" ? "skip" : event.Action,
      test: event.Test,
      ...(event.Output && event.Action !== "pass" ? { message: event.Output.trim() } : {}),
    });
  }
  return [...byTest.values()];
}

function convertJest(text) {
  const report = JSON.parse(text);
  const results = [];
  for (const suite of report.testResults ?? []) {
    for (const assertionResult of suite.assertionResults ?? []) {
      const name = [assertionResult.fullName, assertionResult.title, ...(assertionResult.ancestorTitles ?? [])].filter(Boolean).join(" ");
      const assertion = extractAssertionId(name);
      if (!assertion) continue;
      results.push({
        assertion,
        status: jestStatus(assertionResult.status),
        test: assertionResult.fullName ?? assertionResult.title ?? assertion,
        ...(assertionResult.failureMessages?.length ? { message: assertionResult.failureMessages.join("\n") } : {}),
      });
    }
  }
  return results;
}

function junitStatus(body) {
  if (/<failure\b/.test(body)) return "fail";
  if (/<error\b/.test(body)) return "error";
  if (/<skipped\b/.test(body)) return "skip";
  return "pass";
}

function junitMessage(body) {
  const match = /<(?:failure|error|skipped)\b([^>]*)>([\s\S]*?)<\/(?:failure|error|skipped)>|<(?:failure|error|skipped)\b([^>]*)\/>/.exec(body);
  if (!match) return undefined;
  const attributes = parseXmlAttributes(match[1] ?? match[3] ?? "");
  const bodyText = stripXml(match[2] ?? "").trim();
  return attributes.message ?? (bodyText || undefined);
}

function jestStatus(status) {
  if (status === "passed") return "pass";
  if (status === "failed") return "fail";
  if (status === "pending" || status === "skipped" || status === "todo") return "skip";
  return "error";
}

function extractAssertionId(value) {
  const explicit = ASSERTION_PATTERN.exec(value);
  if (explicit) return explicit[0];
  const compact = COMPACT_ASSERTION_PATTERN.exec(value.replaceAll("_", ""));
  if (!compact) return undefined;
  return `${compact[1]}-${compact[2]}-${compact[3]}`;
}

function parseXmlAttributes(value) {
  const attributes = {};
  for (const match of value.matchAll(/([A-Za-z_:][-A-Za-z0-9_:.]*)=("[^"]*"|'[^']*')/g)) {
    attributes[match[1]] = decodeXml(match[2].slice(1, -1));
  }
  return attributes;
}

function stripXml(value) {
  return decodeXml(value.replace(/<[^>]+>/g, ""));
}

function decodeXml(value) {
  return value
    .replaceAll("&quot;", '"')
    .replaceAll("&apos;", "'")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&amp;", "&");
}
