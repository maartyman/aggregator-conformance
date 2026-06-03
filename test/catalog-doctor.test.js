import assert from "node:assert/strict";
import test from "node:test";
import { assertionsDoctor, catalogDoctor } from "../src/conformance/doctor.js";
import { loadCapabilityManifest } from "../src/capabilities/manifest.js";

test("assertionsDoctor validates assertion capability and shape references", async () => {
  const report = await assertionsDoctor();

  assert.equal(report.valid, true);
  assert.deepEqual(report.errors, []);
  assert.equal(report.summary.assertions > 0, true);
});

test("catalogDoctor validates combined catalog metadata", async () => {
  const report = await catalogDoctor();

  assert.equal(report.valid, true);
  assert.deepEqual(report.errors, []);
  assert.equal(report.summary.capabilities > 0, true);
  assert.equal(report.summary.shapes > 0, true);
});

test("loadCapabilityManifest loads listable capability metadata", async () => {
  const manifest = await loadCapabilityManifest();

  assert.equal(manifest.errors.length, 0);
  assert.equal(manifest.capabilities["core.discovery"].default, true);
});
