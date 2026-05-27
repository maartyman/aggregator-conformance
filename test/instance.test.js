import assert from "node:assert/strict";
import test from "node:test";
import { runInstanceProfile } from "../src/profiles/instance.js";

test("instance profile skips when no aggregator URL is configured", async () => {
  const results = await runInstanceProfile({
    baseUrl: "http://aggregator.example/",
    auth: { mode: "none" },
  });

  assert.equal(results.length, 5);
  assert.equal(results.every((result) => result.status === "skip"), true);
});

test("instance profile passes a valid Aggregator Description", async () => {
  await withFetchResponse({
    id: "http://aggregator.example/aggregators/agg-1/",
    created_at: "2026-05-25T12:00:00Z",
    login_status: true,
    token_expiry: "2026-05-25T13:00:00Z",
    transformation_catalog: "http://aggregator.example/aggregators/agg-1/transformations",
    service_collection_endpoint: "http://aggregator.example/aggregators/agg-1/services",
  }, async () => {
    const results = await runInstanceProfile({
      aggregatorUrl: "http://aggregator.example/aggregators/agg-1/",
      auth: { mode: "none" },
    });

    assert.equal(results.length, 5);
    assert.equal(results.every((result) => result.status === "pass"), true);
  });
});

test("instance profile reports invalid Aggregator Description fields", async () => {
  await withFetchResponse({
    created_at: "not-a-date",
    login_status: "true",
    transformation_catalog: "/relative/transformations",
    service_collection_endpoint: "http://aggregator.example/aggregators/agg-1/services",
  }, async () => {
    const results = await runInstanceProfile({
      aggregatorUrl: "http://aggregator.example/aggregators/agg-1/",
      auth: { mode: "none" },
    });

    assert.deepEqual(statuses(results), {
      "AGGR-INST-001": "pass",
      "AGGR-INST-002": "pass",
      "AGGR-INST-003": "fail",
      "AGGR-INST-004": "fail",
      "AGGR-INST-005": "fail",
    });
  });
});

async function withFetchResponse(body, callback) {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => ({
    ok: true,
    status: 200,
    headers: new Headers({ "content-type": "application/json" }),
    text: async () => JSON.stringify(body),
  });
  try {
    await callback();
  } finally {
    globalThis.fetch = originalFetch;
  }
}

function statuses(results) {
  return Object.fromEntries(results.map((result) => [result.id, result.status]));
}
