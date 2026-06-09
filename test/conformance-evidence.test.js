import assert from "node:assert/strict";
import { mkdtemp, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { buildConformancePlan, verifyConformance, verifyCoverage } from "../src/conformance/evidence.js";
import { loadResultEvidence } from "../src/conformance/results.js";

const CORE_SERVER_ASSERTIONS = [
  "AGGR-SERVER-001",
  "AGGR-SERVER-002",
  "AGGR-SERVER-003",
  "AGGR-SERVER-004",
  "AGGR-SERVER-005",
  "AGGR-SERVER-006",
  "AGGR-SERVER-007",
  "AGGR-SERVER-008",
];

const MANAGEMENT_AUTH_ASSERTIONS = [
  "AGGR-MGMT-055",
  "AGGR-MGMT-056",
  "AGGR-MGMT-057",
  "AGGR-MGMT-058",
  "AGGR-MGMT-059",
  "AGGR-MGMT-060",
  "AGGR-MGMT-061",
  "AGGR-MGMT-062",
  "AGGR-MGMT-063",
  "AGGR-MGMT-064",
];

const COMPLETE_CAPABILITIES = {
  "core.discovery": false,
  "rdf.catalog": false,
  "management.endpoint": false,
  "management.none": false,
  "management.provision": false,
  "management.authorization_code": false,
  "management.device_code": false,
  "instance.description": false,
  "service.collection": false,
  "service.description": false,
  "service.create": false,
  "service.delete": false,
  "service.patch": false,
  "service.put": false,
  "provenance.log": false,
  "security.uma": false,
  "security.cors": false,
};

test("buildConformancePlan selects assertions from deployment capabilities", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "aggr-conformance-"));
  const deploymentPath = await writeJson(dir, "deployment.json", {
    implementation: "minimal-aggregator",
    capabilities: completeCapabilities({
      "core.discovery": true,
      "service.collection": false,
    }),
  });

  const plan = await buildConformancePlan(deploymentPath);

  assert.deepEqual(plan.applicable.map((assertion) => assertion.id), CORE_SERVER_ASSERTIONS);
  assert.equal(plan.notApplicable.some((entry) => entry.assertion.id === "AGGR-SVC-001"), true);
});

test("verifyCoverage fails when a known capability is omitted from deployment", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "aggr-conformance-"));
  const capabilities = completeCapabilities({ "core.discovery": true });
  delete capabilities["security.cors"];
  const deploymentPath = await writeJson(dir, "deployment.json", {
    implementation: "minimal-aggregator",
    capabilities,
  });
  const coveragePath = await writeJson(dir, "coverage.json", {
    implementation: "minimal-aggregator",
    covers: Object.fromEntries(CORE_SERVER_ASSERTIONS.map((id) => [id, { tests: [`${id}-test`] }])),
  });

  const check = await verifyCoverage({ deploymentPath, coveragePath });
  const issue = check.issues.find((entry) => entry.type === "missing-capability-declaration");

  assert.equal(issue.capability, "security.cors");
  assert.match(issue.message, /capabilities\.security\.cors as true or false/);
  assert.equal(check.warnings.includes("Missing capability declaration in deployment descriptor: security.cors"), true);
});

test("authenticated management-flow assertions are gated by non-none flow capabilities", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "aggr-conformance-"));
  const deploymentPath = await writeJson(dir, "deployment.json", {
    implementation: "management-aggregator",
    capabilities: completeCapabilities({
      "management.endpoint": true,
      "management.provision": true,
      "management.authorization_code": true,
      "management.device_code": true,
    }),
  });

  const plan = await buildConformancePlan(deploymentPath);
  const applicable = new Set(plan.applicable.map((assertion) => assertion.id));

  for (const id of MANAGEMENT_AUTH_ASSERTIONS) {
    assert.equal(applicable.has(id), true, `${id} should apply when authenticated management flows are enabled`);
  }
});

test("authenticated management-flow assertions do not apply to none-only management", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "aggr-conformance-"));
  const deploymentPath = await writeJson(dir, "deployment.json", {
    implementation: "none-management-aggregator",
    capabilities: completeCapabilities({
      "management.endpoint": true,
      "management.none": true,
    }),
  });

  const plan = await buildConformancePlan(deploymentPath);
  const applicable = new Set(plan.applicable.map((assertion) => assertion.id));

  for (const id of MANAGEMENT_AUTH_ASSERTIONS) {
    assert.equal(applicable.has(id), false, `${id} should not apply to none-only management`);
  }
});

test("verifyCoverage reports missing applicable assertion coverage", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "aggr-conformance-"));
  const deploymentPath = await writeJson(dir, "deployment.json", {
    implementation: "minimal-aggregator",
    capabilities: completeCapabilities({ "core.discovery": true }),
  });
  const coveragePath = await writeJson(dir, "coverage.json", {
    implementation: "minimal-aggregator",
    covers: {
      "AGGR-SERVER-001": { tests: ["server-loads"] },
    },
  });

  const check = await verifyCoverage({ deploymentPath, coveragePath });

  assert.equal(check.issues.filter((issue) => issue.type === "missing-coverage").length, 7);
});

test("verifyConformance passes complete coverage and passing results", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "aggr-conformance-"));
  const deploymentPath = await writeJson(dir, "deployment.json", {
    implementation: "minimal-aggregator",
    capabilities: completeCapabilities({ "core.discovery": true }),
  });
  const coveragePath = await writeJson(dir, "coverage.json", {
    implementation: "minimal-aggregator",
    covers: Object.fromEntries(CORE_SERVER_ASSERTIONS.map((id) => [id, { tests: [`${id}-test`] }])),
  });
  const resultsPath = await writeJson(dir, "results.json", {
    implementation: "minimal-aggregator",
    results: CORE_SERVER_ASSERTIONS.map((id) => ({
      assertion: id,
      status: "pass",
      test: `${id}-test`,
    })),
  });

  const check = await verifyConformance({ deploymentPath, coveragePath, resultsPath });

  assert.deepEqual(check.issues, []);
});

test("verifyConformance accepts multiple single-result evidence files", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "aggr-conformance-"));
  const deploymentPath = await writeJson(dir, "deployment.json", {
    implementation: "minimal-aggregator",
    capabilities: completeCapabilities({ "core.discovery": true }),
  });
  const coveragePath = await writeJson(dir, "coverage.json", {
    implementation: "minimal-aggregator",
    covers: Object.fromEntries(CORE_SERVER_ASSERTIONS.map((id) => [id, { tests: [`${id}-test`] }])),
  });
  const resultsPaths = [];
  for (const id of CORE_SERVER_ASSERTIONS) {
    resultsPaths.push(await writeJson(dir, `${id}.json`, {
      assertion: id,
      status: "pass",
      test: `${id}-test`,
    }));
  }

  const check = await verifyConformance({ deploymentPath, coveragePath, resultsPaths });

  assert.deepEqual(check.issues, []);
  assert.equal(check.results.results.length, CORE_SERVER_ASSERTIONS.length);
});

test("verifyConformance reports failed assertion with catalog metadata", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "aggr-conformance-"));
  const deploymentPath = await writeJson(dir, "deployment.json", {
    implementation: "minimal-aggregator",
    capabilities: completeCapabilities({ "core.discovery": true }),
  });
  const coveragePath = await writeJson(dir, "coverage.json", {
    implementation: "minimal-aggregator",
    covers: Object.fromEntries(CORE_SERVER_ASSERTIONS.map((id) => [id, { tests: [`${id}-test`] }])),
  });
  const resultsPath = await writeJson(dir, "results.json", {
    implementation: "minimal-aggregator",
    results: CORE_SERVER_ASSERTIONS.map((id) => ({
      assertion: id,
      status: id === "AGGR-SERVER-002" ? "fail" : "pass",
      test: `${id}-test`,
      message: id === "AGGR-SERVER-002" ? "Missing required members." : undefined,
    })),
  });

  const check = await verifyConformance({ deploymentPath, coveragePath, resultsPath });
  const failed = check.issues.find((issue) => issue.type === "failed-result");

  assert.equal(failed.assertion.id, "AGGR-SERVER-002");
  assert.equal(failed.assertion.spec, "spec.bs#server-description");
});

test("minimal-core implementer example is complete and passing", async () => {
  const check = await verifyConformance({
    deploymentPath: "examples/implementer/minimal-core/deployment.yml",
    coveragePath: "examples/implementer/minimal-core/coverage.yml",
    resultsPath: "examples/implementer/minimal-core/results.pass.json",
  });

  assert.deepEqual(check.issues, []);
  assert.equal(check.plan.applicable.length, 8);
});

test("minimal-core implementer result fragments merge into complete passing evidence", async () => {
  const resultsPaths = [
    "examples/implementer/minimal-core/results/server-description-shape.json",
    "examples/implementer/minimal-core/results/server-description-required-members.json",
    "examples/implementer/minimal-core/results/server-description-endpoints.json",
    "examples/implementer/minimal-core/results/server-description-flows.json",
    "examples/implementer/minimal-core/results/server-description-formats.json",
    "examples/implementer/minimal-core/results/server-description-version.json",
    "examples/implementer/minimal-core/results/client-id-document-dereferenceable.json",
    "examples/implementer/minimal-core/results/client-id-document-oauth-metadata.json",
  ];
  const merged = await loadResultEvidence(resultsPaths);
  const check = await verifyConformance({
    deploymentPath: "examples/implementer/minimal-core/deployment.yml",
    coveragePath: "examples/implementer/minimal-core/coverage.yml",
    resultsPaths,
  });

  assert.equal(merged.results.length, 8);
  assert.deepEqual(check.issues, []);
});

test("failing-core implementer example demonstrates missing and failed evidence", async () => {
  const check = await verifyConformance({
    deploymentPath: "examples/implementer/failing-core/deployment.yml",
    coveragePath: "examples/implementer/failing-core/coverage.yml",
    resultsPath: "examples/implementer/failing-core/results.fail.json",
  });

  assert.equal(check.issues.some((issue) => issue.type === "missing-coverage"), true);
  assert.equal(check.issues.some((issue) => issue.type === "missing-result"), true);
  assert.equal(check.issues.some((issue) => issue.type === "failed-result"), true);
});

async function writeJson(dir, fileName, value) {
  const filePath = path.join(dir, fileName);
  await writeFile(filePath, `${JSON.stringify(value, null, 2)}\n`);
  return filePath;
}

function completeCapabilities(overrides = {}) {
  return { ...COMPLETE_CAPABILITIES, ...overrides };
}
