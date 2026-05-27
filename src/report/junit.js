import { countStatuses } from "./text.js";

export function renderJunitReport(results, { suiteName = "aggregator-conformance" } = {}) {
  const counts = countStatuses(results);
  const tests = results.length;
  const failures = counts.fail;
  const skipped = counts.skip;
  const cases = results.map(renderTestCase).join("\n");

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<testsuites tests="${tests}" failures="${failures}" skipped="${skipped}" time="0">`,
    `  <testsuite name="${escapeXmlAttribute(suiteName)}" tests="${tests}" failures="${failures}" skipped="${skipped}" time="0">`,
    cases,
    "  </testsuite>",
    "</testsuites>",
  ].filter(Boolean).join("\n");
}

function renderTestCase(result) {
  const classname = result.assertion
    ? `${result.assertion.profile}.${result.assertion.section}`
    : "aggregator-conformance";
  const attributes = [
    `classname="${escapeXmlAttribute(classname)}"`,
    `name="${escapeXmlAttribute(result.id)}"`,
    'time="0"',
  ].join(" ");

  if (result.status === "pass") {
    return `    <testcase ${attributes}>${renderSystemOut(result)}</testcase>`;
  }

  if (result.status === "skip") {
    return [
      `    <testcase ${attributes}>`,
      `      <skipped message="${escapeXmlAttribute(result.message)}" />`,
      renderIndentedSystemOut(result),
      "    </testcase>",
    ].filter(Boolean).join("\n");
  }

  if (result.status === "fail") {
    return [
      `    <testcase ${attributes}>`,
      `      <failure message="${escapeXmlAttribute(result.message)}">${escapeXmlText(failureBody(result))}</failure>`,
      renderIndentedSystemOut(result),
      "    </testcase>",
    ].filter(Boolean).join("\n");
  }

  return [
    `    <testcase ${attributes}>`,
    `      <system-out>${escapeXmlText(systemOutText(result))}</system-out>`,
    "    </testcase>",
  ].join("\n");
}

function renderIndentedSystemOut(result) {
  const text = systemOutText(result);
  if (!text) return "";
  return `      <system-out>${escapeXmlText(text)}</system-out>`;
}

function renderSystemOut(result) {
  const text = systemOutText(result);
  if (!text) return "";
  return `<system-out>${escapeXmlText(text)}</system-out>`;
}

function systemOutText(result) {
  const lines = [];
  if (result.assertion) {
    lines.push(`${result.assertion.requirement} ${result.assertion.spec}`);
    lines.push(result.assertion.text);
  }
  if (result.status === "warn") {
    lines.push(`WARN: ${result.message}`);
  }
  return lines.join("\n");
}

function failureBody(result) {
  const lines = [result.message];
  if (result.details) {
    lines.push(JSON.stringify(result.details, null, 2));
  }
  return lines.join("\n");
}

function escapeXmlAttribute(value) {
  return escapeXmlText(String(value)).replace(/"/g, "&quot;");
}

function escapeXmlText(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}
