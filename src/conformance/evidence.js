import { readConfigFile } from "../config/load-config.js";
import { loadCapabilityManifest, resolveCapabilities } from "../capabilities/manifest.js";
import { loadConformanceCatalog, selectApplicableAssertions } from "./catalog.js";
import { loadResultEvidence } from "./results.js";

const RESULT_STATUSES = new Set(["pass", "fail", "skip", "not-applicable", "error"]);

export async function buildConformancePlan(deploymentPath) {
  const deployment = await loadDeployment(deploymentPath);
  const capabilityManifest = await loadCapabilityManifest();
  const capabilityErrors = capabilityManifest.errors;
  const resolved = resolveCapabilities(deployment, capabilityManifest);
  const catalog = await loadConformanceCatalog();
  const selected = selectApplicableAssertions(catalog, resolved.capabilities);

  return {
    deployment,
    capabilityErrors,
    capabilityWarnings: resolved.warnings,
    missingCapabilities: resolved.missing,
    capabilities: resolved.capabilities,
    catalog,
    selected,
    applicable: selected.filter((entry) => entry.applicable).map((entry) => entry.assertion),
    notApplicable: selected.filter((entry) => !entry.applicable),
  };
}

export async function verifyCoverage({ deploymentPath, coveragePath }) {
  const plan = await buildConformancePlan(deploymentPath);
  const coverage = await loadCoverage(coveragePath);
  const applicableIds = new Set(plan.applicable.map((assertion) => assertion.id));
  const allIds = new Set(plan.catalog.assertions.map((assertion) => assertion.id));
  const coveredIds = new Set(Object.keys(coverage.covers ?? {}));
  const issues = [];
  const warnings = [...plan.capabilityWarnings];

  for (const error of plan.capabilityErrors) {
    issues.push({ type: "invalid-capability-manifest", message: error });
  }

  for (const name of plan.missingCapabilities) {
    issues.push({
      type: "missing-capability-declaration",
      capability: name,
      message: `Deployment descriptor must explicitly declare capabilities.${name} as true or false.`,
    });
  }

  for (const id of applicableIds) {
    if (!coveredIds.has(id)) {
      issues.push({ type: "missing-coverage", assertion: plan.catalog.byId.get(id) });
    }
  }

  for (const id of coveredIds) {
    if (!allIds.has(id)) {
      issues.push({ type: "unknown-assertion", id, message: `Coverage references unknown assertion ${id}.` });
      continue;
    }
    if (!applicableIds.has(id)) {
      const selected = plan.selected.find((entry) => entry.assertion.id === id);
      warnings.push(`Coverage references non-applicable assertion ${id}: ${selected?.reason ?? "not applicable"}.`);
    }
    const entry = coverage.covers[id];
    if (!entry || !Array.isArray(entry.tests) || entry.tests.length === 0) {
      issues.push({ type: "invalid-coverage", id, message: `Coverage for ${id} must list at least one test.` });
    }
  }

  return { plan, coverage, issues, warnings };
}

export async function verifyConformance({ deploymentPath, coveragePath, resultsPath, resultsPaths }) {
  const coverageCheck = await verifyCoverage({ deploymentPath, coveragePath });
  const results = await loadResults(resultsPaths ?? resultsPath);
  const applicableIds = new Set(coverageCheck.plan.applicable.map((assertion) => assertion.id));
  const coveredIds = new Set(Object.keys(coverageCheck.coverage.covers ?? {}));
  const resultEntries = results.results ?? [];
  const resultIds = new Set(resultEntries.map((result) => result.assertion));
  const issues = [...coverageCheck.issues];
  const warnings = [...coverageCheck.warnings];
  const seenResults = new Set();

  if (!Array.isArray(resultEntries)) {
    issues.push({ type: "invalid-results", message: "results must be an array." });
    return { ...coverageCheck, results, issues, warnings };
  }

  for (const id of applicableIds) {
    if (!resultIds.has(id)) {
      issues.push({ type: "missing-result", assertion: coverageCheck.plan.catalog.byId.get(id) });
    }
  }

  for (const result of resultEntries) {
    if (!result || typeof result !== "object") {
      issues.push({ type: "invalid-result", message: "Each result must be an object." });
      continue;
    }
    const assertion = coverageCheck.plan.catalog.byId.get(result.assertion);
    if (!assertion) {
      issues.push({ type: "unknown-result", id: result.assertion, message: `Result references unknown assertion ${result.assertion}.` });
      continue;
    }
    if (!RESULT_STATUSES.has(result.status)) {
      issues.push({ type: "invalid-result", id: result.assertion, message: `Result ${result.assertion} has invalid status ${result.status}.` });
      continue;
    }
    if (seenResults.has(result.assertion)) {
      warnings.push(`Multiple results were provided for ${result.assertion}; all provided statuses are included in the evidence check.`);
    }
    seenResults.add(result.assertion);
    if (!applicableIds.has(result.assertion) && result.status !== "not-applicable") {
      warnings.push(`Result for non-applicable assertion ${result.assertion} should use status not-applicable.`);
    }
    if (applicableIds.has(result.assertion) && !coveredIds.has(result.assertion)) {
      issues.push({ type: "missing-coverage", assertion });
    }
    if (result.status === "fail" || result.status === "error") {
      issues.push({ type: "failed-result", assertion, result });
    }
    if (result.status === "skip" && !result.message) {
      issues.push({ type: "invalid-result", id: result.assertion, message: `Skipped result ${result.assertion} must include a reason in message.` });
    }
  }

  return { ...coverageCheck, results, issues, warnings };
}

export function summarizePlan(plan) {
  return {
    implementation: plan.deployment.implementation,
    version: plan.deployment.version,
    applicable: plan.applicable.length,
    notApplicable: plan.notApplicable.length,
    total: plan.selected.length,
  };
}

export function summarizeCoverage(check) {
  const applicableIds = new Set(check.plan.applicable.map((assertion) => assertion.id));
  const coveredApplicable = Object.keys(check.coverage.covers ?? {}).filter((id) => applicableIds.has(id)).length;
  return {
    ...summarizePlan(check.plan),
    coveredApplicable,
    missingCoverage: check.issues.filter((issue) => issue.type === "missing-coverage").length,
    issues: check.issues.length,
    warnings: check.warnings.length,
  };
}

export function summarizeConformance(check) {
  return {
    ...summarizeCoverage(check),
    passed: (check.results.results ?? []).filter((result) => result.status === "pass").length,
    failed: check.issues.filter((issue) => issue.type === "failed-result").length,
    missingResults: check.issues.filter((issue) => issue.type === "missing-result").length,
  };
}

async function loadDeployment(deploymentPath) {
  if (!deploymentPath) throw new Error("Missing --deployment.");
  const deployment = await readConfigFile(deploymentPath);
  if (!deployment.implementation) throw new Error("Deployment descriptor is missing implementation.");
  if (!deployment.capabilities || typeof deployment.capabilities !== "object") {
    throw new Error("Deployment descriptor is missing capabilities.");
  }
  return deployment;
}

async function loadCoverage(coveragePath) {
  if (!coveragePath) throw new Error("Missing --coverage.");
  const coverage = await readConfigFile(coveragePath);
  if (!coverage.implementation) throw new Error("Coverage manifest is missing implementation.");
  if (!coverage.covers || typeof coverage.covers !== "object") {
    throw new Error("Coverage manifest is missing covers.");
  }
  return coverage;
}

async function loadResults(resultsPaths) {
  const results = await loadResultEvidence(resultsPaths);
  if (!Array.isArray(results.results)) throw new Error("Results manifest is missing results array.");
  return results;
}
