import { summarizeConformance, summarizeCoverage, summarizePlan } from "./evidence.js";

export function renderPlanText(plan) {
  const summary = summarizePlan(plan);
  const lines = [
    `Implementation: ${summary.implementation}${summary.version ? ` ${summary.version}` : ""}`,
    `Applicable assertions: ${summary.applicable}`,
    `Not applicable assertions: ${summary.notApplicable}`,
    `Total catalog assertions: ${summary.total}`,
    "",
    "Applicable",
  ];

  for (const assertion of plan.applicable) {
    lines.push(`${assertion.id} ${assertion.requirement} ${assertion.level}/${assertion.section}`);
    lines.push(`  ${assertion.title}`);
    lines.push(`  Spec: ${assertion.spec}`);
    if (assertion.requiresCapabilities?.length) lines.push(`  Capabilities: ${assertion.requiresCapabilities.join(", ")}`);
  }

  if (plan.notApplicable.length > 0) {
    lines.push("", "Not applicable");
    for (const entry of plan.notApplicable) {
      lines.push(`${entry.assertion.id} ${entry.reason}`);
    }
  }

  for (const warning of plan.capabilityWarnings) lines.push(`WARN ${warning}`);
  for (const error of plan.capabilityErrors) lines.push(`ERROR ${error}`);
  return lines.join("\n");
}

export function renderCoverageText(check) {
  const summary = summarizeCoverage(check);
  const lines = [
    check.issues.length === 0 ? "PASS Coverage is complete." : "FAIL Coverage is incomplete.",
    `Implementation: ${summary.implementation}${summary.version ? ` ${summary.version}` : ""}`,
    `Applicable assertions: ${summary.applicable}`,
    `Covered applicable assertions: ${summary.coveredApplicable}`,
    `Missing coverage: ${summary.missingCoverage}`,
  ];

  appendIssues(lines, check.issues);
  for (const warning of check.warnings) lines.push(`WARN ${warning}`);
  return lines.join("\n");
}

export function renderCheckText(check) {
  const summary = summarizeConformance(check);
  const lines = [
    check.issues.length === 0 ? "PASS Conformance evidence is complete." : "FAIL Conformance evidence failed.",
    `Implementation: ${summary.implementation}${summary.version ? ` ${summary.version}` : ""}`,
    `Applicable assertions: ${summary.applicable}`,
    `Covered applicable assertions: ${summary.coveredApplicable}`,
    `Passed results: ${summary.passed}`,
    `Failed results: ${summary.failed}`,
    `Missing coverage: ${summary.missingCoverage}`,
    `Missing results: ${summary.missingResults}`,
  ];

  appendIssues(lines, check.issues);
  for (const warning of check.warnings) lines.push(`WARN ${warning}`);
  return lines.join("\n");
}

export function renderPlanJson(plan) {
  return JSON.stringify({
    summary: summarizePlan(plan),
    applicable: plan.applicable,
    notApplicable: plan.notApplicable.map((entry) => ({
      assertion: entry.assertion,
      reason: entry.reason,
      missingCapabilities: entry.missingCapabilities,
    })),
    warnings: plan.capabilityWarnings,
    errors: plan.capabilityErrors,
  }, null, 2);
}

export function renderCoverageJson(check) {
  return JSON.stringify({
    summary: summarizeCoverage(check),
    issues: check.issues.map(reportIssue),
    warnings: check.warnings,
  }, null, 2);
}

export function renderCheckJson(check) {
  return JSON.stringify({
    summary: summarizeConformance(check),
    issues: check.issues.map(reportIssue),
    warnings: check.warnings,
  }, null, 2);
}

function appendIssues(lines, issues) {
  if (issues.length === 0) return;
  lines.push("");
  for (const issue of issues) {
    const reported = reportIssue(issue);
    lines.push(`${reported.type.toUpperCase()} ${reported.id ?? ""}`.trim());
    lines.push(`  ${reported.message}`);
    if (reported.spec) lines.push(`  Spec: ${reported.spec}`);
    if (reported.shape) lines.push(`  Shape: ${reported.shape}`);
  }
}

function reportIssue(issue) {
  const assertion = issue.assertion;
  if (assertion) {
    return {
      type: issue.type,
      id: assertion.id,
      title: assertion.title,
      message: issue.result?.message ?? issue.message ?? assertion.description,
      spec: assertion.spec,
      shape: assertion.shape,
      status: issue.result?.status,
      test: issue.result?.test,
    };
  }
  return {
    type: issue.type,
    id: issue.id ?? issue.capability,
    message: issue.message,
  };
}
