import { validateFile } from "../validate/validate-file.js";

export const SHAPE_FIXTURES = [
  {
    shape: "aggregator-server-description",
    filePath: "fixtures/aggregator-server-description.ttl",
    expectedConforms: true,
  },
  {
    shape: "aggregator-description",
    filePath: "fixtures/aggregator-description.ttl",
    expectedConforms: true,
  },
  {
    shape: "transformation-catalog",
    filePath: "fixtures/catalogs/valid-transformation-catalog.ttl",
    expectedConforms: true,
  },
  {
    shape: "transformation-catalog",
    filePath: "fixtures/catalogs/valid-transformation-catalog.jsonld",
    expectedConforms: true,
  },
  {
    shape: "transformation-catalog",
    filePath: "fixtures/catalogs/invalid-transformation-catalog.ttl",
    expectedConforms: false,
  },
  {
    shape: "service-collection",
    filePath: "fixtures/service-collections/valid-service-collection.ttl",
    expectedConforms: true,
  },
  {
    shape: "service-description",
    filePath: "fixtures/services/valid-service-description.ttl",
    expectedConforms: true,
  },
  {
    shape: "service-description",
    filePath: "fixtures/services/service-with-provenance.ttl",
    expectedConforms: true,
  },
  {
    shape: "provenance-log",
    filePath: "fixtures/services/valid-provenance-log.ttl",
    expectedConforms: true,
  },
  {
    shape: "provenance-log",
    filePath: "fixtures/services/invalid-provenance-log.ttl",
    expectedConforms: false,
  },
];

export async function validateShapeFixtures(fixtures = SHAPE_FIXTURES) {
  const results = [];

  for (const fixture of fixtures) {
    const validation = await validateFile({
      shape: fixture.shape,
      filePath: fixture.filePath,
      contentType: fixture.contentType,
    });
    const passed = validation.conforms === fixture.expectedConforms;
    results.push({
      ...fixture,
      passed,
      conforms: validation.conforms,
      violations: validation.violations,
      violationDetails: validation.violationDetails,
    });
  }

  return {
    valid: results.every((result) => result.passed),
    results,
  };
}
