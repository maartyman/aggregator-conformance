import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import test from "node:test";
import {
  assertKnownAssertionIds,
  enrichResultsWithAssertions,
  extractAssertionIds,
  findUnexercisedAssertions,
  listAssertions,
  loadAssertionRegistry,
  parseAssertionYaml,
} from "../src/assertions/registry.js";
import { renderJsonReport } from "../src/report/json.js";

test("loadAssertionRegistry loads assertion metadata by ID", async () => {
  const registry = await loadAssertionRegistry();
  const assertion = registry.byId.get("AGGR-SERVER-001");

  assert.equal(assertion.profile, "discovery");
  assert.equal(assertion.section, "server-description");
  assert.equal(assertion.requirement, "MUST");
  assert.equal(assertion.spec, "spec.bs#server-description");
});

test("parseAssertionYaml rejects unsupported lines", () => {
  assert.throws(
    () => parseAssertionYaml("id: AGGR-BAD-001\n", "bad.yml"),
    /before first list item/,
  );
});

test("assertKnownAssertionIds fails on emitted IDs that are not registered", async () => {
  const registry = await loadAssertionRegistry();

  assert.throws(
    () => assertKnownAssertionIds([{ id: "AGGR-TEST-999", status: "pass", message: "unknown" }], registry),
    /Unknown assertion ID emitted by profile code: AGGR-TEST-999/,
  );
});

test("enrichResultsWithAssertions adds report metadata", async () => {
  const registry = await loadAssertionRegistry();
  const [result] = enrichResultsWithAssertions(
    [{ id: "AGGR-SERVER-001", status: "pass", message: "loaded" }],
    registry,
  );

  assert.deepEqual(result.assertion, {
    id: "AGGR-SERVER-001",
    profile: "discovery",
    section: "server-description",
    requirement: "MUST",
    spec: "spec.bs#server-description",
    text: "The Aggregator Server Description is available at the server base URL.",
  });
});

test("JSON reports include assertion metadata when results are enriched", async () => {
  const registry = await loadAssertionRegistry();
  const results = enrichResultsWithAssertions(
    [{ id: "AGGR-SERVER-001", status: "pass", message: "loaded" }],
    registry,
  );
  const report = JSON.parse(renderJsonReport(results));

  assert.equal(report.results[0].assertion.requirement, "MUST");
  assert.equal(report.results[0].assertion.spec, "spec.bs#server-description");
});

test("listAssertions filters by profile and section", async () => {
  const registry = await loadAssertionRegistry();
  const assertions = listAssertions(registry, {
    profile: "discovery",
    section: "server-description",
  });

  assert.deepEqual(assertions.map((assertion) => assertion.id), [
    "AGGR-SERVER-001",
    "AGGR-SERVER-002",
    "AGGR-SERVER-003",
    "AGGR-SERVER-004",
    "AGGR-SERVER-005",
    "AGGR-SERVER-006",
  ]);
});

test("registered assertions and profile code stay in sync", async () => {
  const registry = await loadAssertionRegistry();
  const exercisedIds = new Set();
  const files = await readdir(new URL("../src/profiles/", import.meta.url));

  for (const file of files.filter((name) => name.endsWith(".js"))) {
    const body = await readFile(new URL(`../src/profiles/${file}`, import.meta.url), "utf8");
    for (const id of extractAssertionIds(body)) {
      exercisedIds.add(id);
    }
  }

  assertKnownAssertionIds([...exercisedIds].map((id) => ({ id })), registry);
  assert.deepEqual(findUnexercisedAssertions(exercisedIds, registry), []);
});
