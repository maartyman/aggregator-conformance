import assert from "node:assert/strict";
import test from "node:test";
import { validateShapeFixtures } from "../src/shapes/fixtures.js";
import { listShapeMetadata, loadShapeManifest, shapeDoctor } from "../src/shapes/manifest.js";

test("loadShapeManifest loads shape metadata", async () => {
  const shapes = await loadShapeManifest();

  assert.equal(shapes["service-description"].path, "service-description.shacl.ttl");
  assert.equal(shapes["service-description"].spec, "spec.bs#service-description");
});

test("listShapeMetadata returns stable shape entries", async () => {
  const shapes = listShapeMetadata(await loadShapeManifest());
  const serviceDescription = shapes.find((shape) => shape.name === "service-description");

  assert.equal(serviceDescription.path, "service-description.shacl.ttl");
  assert.equal(serviceDescription.assertions.includes("AGGR-SVC-014"), true);
});

test("shapeDoctor validates built-in shape manifest", async () => {
  const report = await shapeDoctor();

  assert.equal(report.valid, true);
  assert.deepEqual(report.errors, []);
});

test("validateShapeFixtures checks bundled valid and invalid fixtures", async () => {
  const report = await validateShapeFixtures();

  assert.equal(report.valid, true);
  assert.equal(report.results.some((result) => result.expectedConforms === false && result.conforms === false), true);
  assert.equal(report.results.every((result) => typeof result.passed === "boolean"), true);
});
