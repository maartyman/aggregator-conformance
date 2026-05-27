import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { runRdfProfile } from "../src/profiles/rdf.js";

test("rdf profile validates advertised transformation catalog", async () => {
  const catalog = await readFile("fixtures/catalogs/valid-transformation-catalog.ttl", "utf8");

  await withFetchSequence([
    jsonResponse({
      transformation_catalog: "http://aggregator.example/transformations",
    }),
    response(200, catalog, { "content-type": "text/turtle" }),
  ], async () => {
    const results = await runRdfProfile({
      baseUrl: "http://aggregator.example/",
      auth: { mode: "none" },
    });

    assert.deepEqual(statuses(results), {
      "AGGR-RDF-001": "pass",
      "AGGR-RDF-002": "pass",
      "AGGR-RDF-003": "pass",
    });
  });
});

test("rdf profile fails invalid transformation catalog", async () => {
  const catalog = await readFile("fixtures/catalogs/invalid-transformation-catalog.ttl", "utf8");

  await withFetchSequence([
    jsonResponse({
      transformation_catalog: "http://aggregator.example/transformations",
    }),
    response(200, catalog, { "content-type": "text/turtle" }),
  ], async () => {
    const results = await runRdfProfile({
      baseUrl: "http://aggregator.example/",
      auth: { mode: "none" },
    });

    assert.deepEqual(statuses(results), {
      "AGGR-RDF-001": "pass",
      "AGGR-RDF-002": "pass",
      "AGGR-RDF-003": "fail",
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
