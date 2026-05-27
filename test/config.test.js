import assert from "node:assert/strict";
import test from "node:test";
import { loadConfig, readConfigFile } from "../src/config/load-config.js";
import { normalizeConfig, validateConfig } from "../src/config/validate-config.js";

test("loadConfig validates and normalizes defaults", async () => {
  const config = await loadConfig({
    baseUrl: "http://aggregator.example/",
    profiles: ["discovery"],
    report: "junit",
  });

  assert.equal(config.baseUrl, "http://aggregator.example/");
  assert.deepEqual(config.auth, { mode: "none" });
  assert.equal(config.report, "junit");
});

test("validateConfig rejects mutating checks without explicit opt-in", () => {
  const validation = validateConfig({
    baseUrl: "http://aggregator.example/",
    profiles: ["management"],
    management: {
      lifecycleFlow: "none",
    },
  });

  assert.deepEqual(validation.errors, [
    "Mutating checks require allowMutating: true (management.lifecycleFlow=none).",
  ]);
});

test("validateConfig accepts per-profile auth and token commands", () => {
  const validation = validateConfig({
    baseUrl: "http://aggregator.example/",
    profiles: ["discovery", "service"],
    auth: { mode: "none" },
    profileAuth: {
      service: {
        mode: "bearer",
        tokenCommand: ["printf", "token"],
      },
    },
  });

  assert.equal(validation.valid, true);
});

test("normalizeConfig maps declared service capabilities to profile config", () => {
  const config = normalizeConfig({
    baseUrl: "http://aggregator.example/",
    capabilities: {
      service: {
        patch: true,
        put: false,
      },
    },
  });

  assert.equal(config.service.patch.enabled, true);
  assert.equal(config.service.put.enabled, false);
});

test("all example configs pass config validation", async () => {
  const examples = [
    "examples/aggregator-conformance.auth-lab-split.json",
    "examples/aggregator-conformance.auth-lab.json",
    "examples/aggregator-conformance.instance.json",
    "examples/aggregator-conformance.json",
    "examples/aggregator-conformance.management-authorization-code.json",
    "examples/aggregator-conformance.management-device-code-complete.json",
    "examples/aggregator-conformance.management-device-code.json",
    "examples/aggregator-conformance.management-negative.json",
    "examples/aggregator-conformance.management-none.json",
    "examples/aggregator-conformance.management-provision.json",
    "examples/aggregator-conformance.provenance.json",
    "examples/aggregator-conformance.security.json",
    "examples/aggregator-conformance.service-full.json",
    "examples/aggregator-conformance.yml",
  ];

  for (const example of examples) {
    const config = normalizeConfig(await readConfigFile(example));
    const validation = validateConfig(config);
    assert.deepEqual(validation.errors, [], example);
  }
});
