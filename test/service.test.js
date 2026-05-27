import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { runServiceProfile } from "../src/profiles/service.js";

test("service profile skips protected collection checks without a token", async () => {
  const results = await runServiceProfile({
    serviceCollectionUrl: "http://aggregator.example/aggregators/agg-1/services",
    auth: { mode: "none" },
  });

  assert.deepEqual(statuses(results), {
    "AGGR-SVC-001": "pass",
    "AGGR-SVC-002": "skip",
    "AGGR-SVC-003": "skip",
  });
});

test("service profile validates HEAD and GET against configured collection URL", async () => {
  const serviceCollection = await readFile("fixtures/service-collections/valid-service-collection.ttl", "utf8");

  await withFetchSequence([
    response(200, "", { etag: '"v1"', "accept-post": "text/turtle" }),
    response(200, serviceCollection, { etag: '"v1"', "content-type": "text/turtle" }),
  ], async () => {
    const results = await runServiceProfile({
      serviceCollectionUrl: "http://aggregator.example/aggregators/agg-1/services",
      auth: { mode: "bearer", token: "token" },
    });

    assert.deepEqual(statuses(results), {
      "AGGR-SVC-001": "pass",
      "AGGR-SVC-002": "pass",
      "AGGR-SVC-003": "pass",
      "AGGR-SVC-012": "pass",
      "AGGR-SVC-013": "pass",
    });
  });
});

test("service profile discovers collection URL from Aggregator Description", async () => {
  const serviceCollection = await readFile("fixtures/service-collections/valid-service-collection.ttl", "utf8");

  await withFetchSequence([
    jsonResponse({
      service_collection_endpoint: "http://aggregator.example/aggregators/agg-1/services",
    }),
    response(200, "", { etag: '"v1"', "accept-post": "text/turtle" }),
    response(200, serviceCollection, { etag: '"v1"', "content-type": "text/turtle" }),
  ], async () => {
    const results = await runServiceProfile({
      aggregatorUrl: "http://aggregator.example/aggregators/agg-1/",
      auth: { mode: "bearer", token: "token" },
    });

    assert.deepEqual(statuses(results), {
      "AGGR-SVC-001": "pass",
      "AGGR-SVC-002": "pass",
      "AGGR-SVC-003": "pass",
      "AGGR-SVC-012": "pass",
      "AGGR-SVC-013": "pass",
    });
  });
});

test("service profile fails when GET ETag differs from HEAD ETag", async () => {
  const serviceCollection = await readFile("fixtures/service-collections/valid-service-collection.ttl", "utf8");

  await withFetchSequence([
    response(200, "", { etag: '"v1"', "accept-post": "text/turtle" }),
    response(200, serviceCollection, { etag: '"v2"', "content-type": "text/turtle" }),
  ], async () => {
    const results = await runServiceProfile({
      serviceCollectionUrl: "http://aggregator.example/aggregators/agg-1/services",
      auth: { mode: "bearer", token: "token" },
    });

    assert.deepEqual(statuses(results), {
      "AGGR-SVC-001": "pass",
      "AGGR-SVC-002": "pass",
      "AGGR-SVC-003": "fail",
      "AGGR-SVC-012": "pass",
      "AGGR-SVC-013": "pass",
    });
  });
});

test("service profile creates, validates, and deletes a configured service fixture", async () => {
  const serviceCollection = await readFile("fixtures/service-collections/valid-service-collection.ttl", "utf8");
  const serviceDescription = await readFile("fixtures/services/valid-service-description.ttl", "utf8");

  await withFetchSequence([
    response(200, "", { etag: '"v1"', "accept-post": "text/turtle" }),
    response(200, serviceCollection, { etag: '"v1"', "content-type": "text/turtle" }),
    response(201, serviceDescription, {
      location: "http://aggregator.example/aggregators/agg-1/services/service-1",
      "content-type": "text/turtle",
    }),
    response(200, "", { etag: '"v2"' }),
    response(200, serviceDescription, { "content-type": "text/turtle" }),
    response(200, "", {
      link: '<http://aggregator.example/aggregators/agg-1/services/service-1>; rel="https://spec.knows.idlab.ugent.be/aggregator-protocol/latest/#fromService"',
    }),
    response(204, ""),
    response(200, "", { etag: '"v3"' }),
    response(415, "unsupported"),
  ], async () => {
    const results = await runServiceProfile({
      serviceCollectionUrl: "http://aggregator.example/aggregators/agg-1/services",
      serviceFixtures: {
        validServiceRequest: "fixtures/service-requests/valid-service-request.ttl",
      },
      auth: { mode: "bearer", token: "token" },
    });

    assert.deepEqual(statuses(results), {
      "AGGR-SVC-001": "pass",
      "AGGR-SVC-002": "pass",
      "AGGR-SVC-003": "pass",
      "AGGR-SVC-012": "pass",
      "AGGR-SVC-013": "pass",
      "AGGR-SVC-004": "pass",
      "AGGR-SVC-005": "pass",
      "AGGR-SVC-006": "pass",
      "AGGR-SVC-014": "pass",
      "AGGR-SVC-015": "pass",
      "AGGR-SVC-007": "pass",
      "AGGR-SVC-008": "pass",
      "AGGR-SVC-009": "skip",
      "AGGR-SVC-010": "skip",
      "AGGR-SVC-011": "pass",
    });
  });
});

test("service profile skips cleanup checks when service creation fails", async () => {
  const serviceCollection = await readFile("fixtures/service-collections/valid-service-collection.ttl", "utf8");

  await withFetchSequence([
    response(200, "", { etag: '"v1"', "accept-post": "text/turtle" }),
    response(200, serviceCollection, { etag: '"v1"', "content-type": "text/turtle" }),
    response(400, "bad request", { "content-type": "text/plain" }),
    response(415, "unsupported"),
  ], async () => {
    const results = await runServiceProfile({
      serviceCollectionUrl: "http://aggregator.example/aggregators/agg-1/services",
      serviceFixtures: {
        validServiceRequest: "fixtures/service-requests/valid-service-request.ttl",
      },
      auth: { mode: "bearer", token: "token" },
    });

    assert.deepEqual(statuses(results), {
      "AGGR-SVC-001": "pass",
      "AGGR-SVC-002": "pass",
      "AGGR-SVC-003": "pass",
      "AGGR-SVC-012": "pass",
      "AGGR-SVC-013": "pass",
      "AGGR-SVC-004": "fail",
      "AGGR-SVC-005": "skip",
      "AGGR-SVC-006": "skip",
      "AGGR-SVC-007": "skip",
      "AGGR-SVC-008": "skip",
      "AGGR-SVC-014": "skip",
      "AGGR-SVC-015": "skip",
      "AGGR-SVC-009": "skip",
      "AGGR-SVC-010": "skip",
      "AGGR-SVC-011": "pass",
    });
  });
});

test("service profile validates configured negative deployment fixtures", async () => {
  const serviceCollection = await readFile("fixtures/service-collections/valid-service-collection.ttl", "utf8");
  const serviceDescription = await readFile("fixtures/services/valid-service-description.ttl", "utf8");

  await withFetchSequence([
    response(200, "", { etag: '"v1"', "accept-post": "text/turtle" }),
    response(200, serviceCollection, { etag: '"v1"', "content-type": "text/turtle" }),
    response(201, serviceDescription, {
      location: "http://aggregator.example/aggregators/agg-1/services/service-1",
      "content-type": "text/turtle",
    }),
    response(200, "", { etag: '"v2"' }),
    response(200, serviceDescription, { "content-type": "text/turtle" }),
    response(200, "", {
      link: '<http://aggregator.example/aggregators/agg-1/services/service-1>; rel="https://spec.knows.idlab.ugent.be/aggregator-protocol/latest/#fromService"',
    }),
    response(204, ""),
    response(200, "", { etag: '"v3"' }),
    response(400, "bad request"),
    response(409, "conflict"),
    response(415, "unsupported"),
  ], async () => {
    const results = await runServiceProfile({
      serviceCollectionUrl: "http://aggregator.example/aggregators/agg-1/services",
      serviceFixtures: {
        validServiceRequest: "fixtures/service-requests/valid-service-request.ttl",
        invalidServiceRequest: "fixtures/service-requests/missing-performs.ttl",
        duplicateServiceRequest: "fixtures/service-requests/duplicate-service-request.ttl",
      },
      auth: { mode: "bearer", token: "token" },
    });

    assert.deepEqual(statuses(results), {
      "AGGR-SVC-001": "pass",
      "AGGR-SVC-002": "pass",
      "AGGR-SVC-003": "pass",
      "AGGR-SVC-012": "pass",
      "AGGR-SVC-013": "pass",
      "AGGR-SVC-004": "pass",
      "AGGR-SVC-005": "pass",
      "AGGR-SVC-006": "pass",
      "AGGR-SVC-014": "pass",
      "AGGR-SVC-015": "pass",
      "AGGR-SVC-007": "pass",
      "AGGR-SVC-008": "pass",
      "AGGR-SVC-009": "pass",
      "AGGR-SVC-010": "pass",
      "AGGR-SVC-011": "pass",
    });
  });
});

test("service profile validates optional PATCH, PUT, catalog, applied function, and composite checks", async () => {
  const serviceCollection = await readFile("fixtures/service-collections/valid-service-collection.ttl", "utf8");
  const serviceDescription = await readFile("fixtures/services/valid-service-description.ttl", "utf8");
  const catalogBefore = `
    @prefix aggr: <https://spec.knows.idlab.ugent.be/aggregator-protocol/latest/#> .
    @prefix fno: <https://w3id.org/function/ontology#> .

    <http://aggregator.example/aggregators/agg-1/transformations>
      a aggr:TransformationCatalog ;
      aggr:hasAppliedFunction <http://aggregator.example/aggregators/agg-1/transformations#AppliedQueryView> .

    <http://aggregator.example/aggregators/agg-1/transformations#AppliedQueryView>
      a fno:AppliedFunction .
  `;
  const catalogAfter = `
    @prefix aggr: <https://spec.knows.idlab.ugent.be/aggregator-protocol/latest/#> .
    @prefix fno: <https://w3id.org/function/ontology#> .

    <http://aggregator.example/aggregators/agg-1/transformations>
      a aggr:TransformationCatalog ;
      aggr:hasTransformation <http://aggregator.example/transformations#QueryView> ;
      aggr:hasAppliedFunction <http://aggregator.example/aggregators/agg-1/transformations#AppliedQueryView> .

    <http://aggregator.example/transformations#QueryView>
      a fno:Function .

    <http://aggregator.example/aggregators/agg-1/transformations#AppliedQueryView>
      a fno:AppliedFunction .
  `;

  await withFetchSequence([
    response(200, "", { etag: '"v1"', "accept-post": "text/turtle" }),
    response(200, serviceCollection, { etag: '"v1"', "content-type": "text/turtle" }),
    response(200, catalogBefore, { etag: '"catalog-v1"', "content-type": "text/turtle" }),
    response(201, serviceDescription, {
      location: "http://aggregator.example/aggregators/agg-1/services/service-1",
      "content-type": "text/turtle",
    }),
    response(200, "", { etag: '"v2"' }),
    response(200, serviceDescription, {
      "content-type": "text/turtle",
      "accept-patch": "application/merge-patch+json",
    }),
    response(200, "", {
      link: '<http://aggregator.example/aggregators/agg-1/services/service-1>; rel="https://spec.knows.idlab.ugent.be/aggregator-protocol/latest/#fromService"',
    }),
    response(415, "unsupported"),
    response(400, "bad patch"),
    response(200, serviceDescription, { "content-type": "text/turtle" }),
    response(400, "managed patch"),
    response(400, "bad put"),
    response(200, serviceDescription, { "content-type": "text/turtle" }),
    response(400, "managed put"),
    response(200, catalogAfter, { etag: '"catalog-v2"', "content-type": "text/turtle" }),
    response(204, ""),
    response(200, "", { etag: '"v3"' }),
    response(415, "unsupported"),
  ], async () => {
    const results = await runServiceProfile({
      serviceCollectionUrl: "http://aggregator.example/aggregators/agg-1/services",
      serviceFixtures: {
        validServiceRequest: "fixtures/service-requests/valid-service-request.ttl",
      },
      service: {
        patch: {
          enabled: true,
          validBody: "{}",
          managedFieldBody: "{}",
        },
        put: {
          enabled: true,
          validBody: serviceDescription,
          managedFieldBody: serviceDescription,
        },
        catalog: {
          enabled: true,
          url: "http://aggregator.example/aggregators/agg-1/transformations",
          appliedFunction: {
            enabled: true,
            uri: "http://aggregator.example/aggregators/agg-1/transformations#AppliedQueryView",
          },
          equivalentAppliedFunction: {
            enabled: true,
          },
          composite: {
            enabled: true,
            transformation: "http://aggregator.example/transformations#QueryView",
          },
        },
      },
      auth: { mode: "bearer", token: "token" },
    });

    assert.deepEqual(statuses(results), {
      "AGGR-SVC-001": "pass",
      "AGGR-SVC-002": "pass",
      "AGGR-SVC-003": "pass",
      "AGGR-SVC-012": "pass",
      "AGGR-SVC-013": "pass",
      "AGGR-SVC-004": "pass",
      "AGGR-SVC-005": "pass",
      "AGGR-SVC-006": "pass",
      "AGGR-SVC-014": "pass",
      "AGGR-SVC-015": "pass",
      "AGGR-SVC-016": "pass",
      "AGGR-SVC-017": "pass",
      "AGGR-SVC-018": "pass",
      "AGGR-SVC-019": "pass",
      "AGGR-SVC-020": "pass",
      "AGGR-SVC-021": "pass",
      "AGGR-SVC-022": "pass",
      "AGGR-SVC-023": "pass",
      "AGGR-SVC-024": "pass",
      "AGGR-SVC-025": "pass",
      "AGGR-SVC-026": "pass",
      "AGGR-SVC-027": "pass",
      "AGGR-SVC-028": "pass",
      "AGGR-SVC-007": "pass",
      "AGGR-SVC-008": "pass",
      "AGGR-SVC-009": "skip",
      "AGGR-SVC-010": "skip",
      "AGGR-SVC-011": "pass",
    });
  });
});

async function withFetchSequence(responses, callback) {
  const originalFetch = globalThis.fetch;
  const remaining = [...responses];
  globalThis.fetch = async () => {
    const next = remaining.shift();
    if (!next) {
      throw new Error("Unexpected fetch call");
    }
    return next;
  };

  try {
    await callback();
    assert.equal(remaining.length, 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
}

function jsonResponse(body, status = 200) {
  return response(status, JSON.stringify(body), { "content-type": "application/json" });
}

function response(status, body, headers = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: new Headers(headers),
    text: async () => body,
  };
}

function statuses(results) {
  return Object.fromEntries(results.map((result) => [result.id, result.status]));
}
