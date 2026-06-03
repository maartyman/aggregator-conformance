import { access } from "node:fs/promises";
import { loadCapabilityManifest } from "../capabilities/manifest.js";
import { loadConformanceCatalog } from "./catalog.js";
import { shapeDoctor } from "../shapes/manifest.js";

export async function assertionsDoctor() {
  const catalog = await loadConformanceCatalog();
  const capabilityManifest = await loadCapabilityManifest();
  const capabilityNames = new Set(Object.keys(capabilityManifest.capabilities));
  const shapeReport = await shapeDoctor();
  const shapeNames = new Set(Object.keys(shapeReport.shapes));
  const errors = [...capabilityManifest.errors];
  const warnings = [];

  for (const assertion of catalog.assertions) {
    if (!assertion.description || assertion.description === assertion.text) {
      warnings.push(`${assertion.id} should have an implementer-facing description distinct from text.`);
    }
    for (const capability of assertion.requiresCapabilities) {
      if (!capabilityNames.has(capability)) {
        errors.push(`${assertion.id} references unknown capability ${capability}.`);
      }
    }
    if (assertion.shape && !shapeNames.has(assertion.shape)) {
      errors.push(`${assertion.id} references unknown shape ${assertion.shape}.`);
    }
    if (assertion.testKind === "rdf-shape" && !assertion.shape) {
      errors.push(`${assertion.id} has testKind=rdf-shape but no shape.`);
    }
    for (const example of assertion.examples ?? []) {
      try {
        await access(example);
      } catch {
        warnings.push(`${assertion.id} references missing example ${example}.`);
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    summary: {
      assertions: catalog.assertions.length,
      capabilities: capabilityNames.size,
      shapes: shapeNames.size,
    },
  };
}

export async function catalogDoctor() {
  const assertionReport = await assertionsDoctor();
  const shapeReport = await shapeDoctor();
  const errors = [
    ...assertionReport.errors.map((error) => `assertions: ${error}`),
    ...shapeReport.errors.map((error) => `shapes: ${error}`),
  ];
  const warnings = [
    ...assertionReport.warnings.map((warning) => `assertions: ${warning}`),
    ...shapeReport.warnings.map((warning) => `shapes: ${warning}`),
  ];

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    summary: {
      ...assertionReport.summary,
      shapeManifestEntries: Object.keys(shapeReport.shapes).length,
    },
  };
}
