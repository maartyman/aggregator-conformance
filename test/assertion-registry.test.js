import assert from "node:assert/strict";
import test from "node:test";
import {
  assertKnownAssertionIds,
  enrichResultsWithAssertions,
  extractAssertionIds,
  listAssertions,
  loadAssertionRegistry,
  parseAssertionYaml,
} from "../src/assertions/registry.js";

test("loadAssertionRegistry loads assertion metadata by ID", async () => {
  const registry = await loadAssertionRegistry();
  const assertion = registry.byId.get("AGGR-SERVER-001");

  assert.equal(assertion.profile, "discovery");
  assert.equal(assertion.section, "server-description");
  assert.equal(assertion.requirement, "MUST");
  assert.equal(assertion.spec, "spec.bs#server-description");
  assert.equal(assertion.level, "core");
  assert.deepEqual(assertion.requiresCapabilities, ["core.discovery"]);
  assert.deepEqual(assertion.requiresInputs, ["serverDescription"]);
  assert.equal(assertion.testKind, "rdf-shape");
  assert.equal(assertion.shape, "aggregator-server-description");
});

test("created service collection assertion is linked to the service collection shape", async () => {
  const registry = await loadAssertionRegistry();
  const assertion = registry.byId.get("AGGR-SVC-029");

  assert.equal(assertion.testKind, "behavioral");
  assert.equal(assertion.shape, "service-collection");
  assert.match(assertion.description, /validate the post-create Service Collection/);
});

test("parseAssertionYaml rejects unsupported lines", () => {
  assert.throws(
    () => parseAssertionYaml("id: AGGR-BAD-001\n", "bad.yml"),
    /before first list item/,
  );
});

test("parseAssertionYaml parses inline array metadata", () => {
  const [assertion] = parseAssertionYaml(`
- id: AGGR-TEST-001
  requiresCapabilities: ["service.collection", "service.delete"]
  examples: []
`, "inline.yml");

  assert.deepEqual(assertion.requiresCapabilities, ["service.collection", "service.delete"]);
  assert.deepEqual(assertion.examples, []);
});

test("assertKnownAssertionIds fails on emitted AGGR IDs that are not registered", async () => {
  const registry = await loadAssertionRegistry();

  assert.throws(
    () => assertKnownAssertionIds([{ id: "AGGR-TEST-999", status: "pass", message: "unknown" }], registry),
    /Unknown assertion ID emitted by conformance code: AGGR-TEST-999/,
  );
});

test("assertKnownAssertionIds ignores non-catalog IDs", async () => {
  const registry = await loadAssertionRegistry();

  assert.doesNotThrow(() => assertKnownAssertionIds([{ id: "LOCAL-001", status: "pass" }], registry));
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

test("extractAssertionIds only returns catalog assertion IDs", () => {
  assert.deepEqual(
    extractAssertionIds("AGGR-SERVER-001 LOCAL-001 AGGR-SVC-007"),
    ["AGGR-SERVER-001", "AGGR-SVC-007"],
  );
});
