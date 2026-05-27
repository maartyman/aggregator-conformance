import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { runProvenanceProfile } from "../src/profiles/provenance.js";

test("provenance profile skips without provenance configuration", async () => {
  const results = await runProvenanceProfile({
    auth: { mode: "none" },
  });

  assert.deepEqual(statuses(results), {
    "AGGR-PROV-001": "skip",
    "AGGR-PROV-002": "skip",
    "AGGR-PROV-003": "skip",
    "AGGR-PROV-004": "skip",
  });
});

test("provenance profile validates configured provenance log", async () => {
  const log = await readFile("fixtures/services/valid-provenance-log.ttl", "utf8");

  await withFetchSequence([
    response(200, log, { "content-type": "text/turtle" }),
  ], async () => {
    const results = await runProvenanceProfile({
      provenance: {
        logUrl: "http://aggregator.example/aggregators/agg-1/services/service-1/provenance",
      },
      auth: { mode: "none" },
    });

    assert.deepEqual(statuses(results), {
      "AGGR-PROV-001": "pass",
      "AGGR-PROV-002": "pass",
      "AGGR-PROV-003": "pass",
      "AGGR-PROV-004": "pass",
    });
  });
});

test("provenance profile discovers provenance log from service description", async () => {
  const service = await readFile("fixtures/services/service-with-provenance.ttl", "utf8");
  const log = await readFile("fixtures/services/valid-provenance-log.ttl", "utf8");

  await withFetchSequence([
    response(200, service, { "content-type": "text/turtle" }),
    response(200, log, { "content-type": "text/turtle" }),
  ], async () => {
    const results = await runProvenanceProfile({
      serviceDescriptionUrl: "http://aggregator.example/aggregators/agg-1/services/service-1",
      auth: { mode: "none" },
    });

    assert.deepEqual(statuses(results), {
      "AGGR-PROV-001": "pass",
      "AGGR-PROV-002": "pass",
      "AGGR-PROV-003": "pass",
      "AGGR-PROV-004": "pass",
    });
  });
});

test("provenance profile fails invalid provenance log", async () => {
  const log = await readFile("fixtures/services/invalid-provenance-log.ttl", "utf8");

  await withFetchSequence([
    response(200, log, { "content-type": "text/turtle" }),
  ], async () => {
    const results = await runProvenanceProfile({
      provenance: {
        logUrl: "http://aggregator.example/aggregators/agg-1/services/service-1/provenance",
      },
      auth: { mode: "none" },
    });

    assert.deepEqual(statuses(results), {
      "AGGR-PROV-001": "pass",
      "AGGR-PROV-002": "pass",
      "AGGR-PROV-003": "pass",
      "AGGR-PROV-004": "fail",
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
