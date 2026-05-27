import assert from "node:assert/strict";
import test from "node:test";
import { runDiscoveryProfile } from "../src/profiles/discovery.js";

test("discovery profile passes a valid server description", async () => {
  await withFetchResponse({
      management_endpoint: "http://127.0.0.1:0/registration",
      supported_management_flows: ["none", "authorization_code"],
      supported_management_request_formats: ["application/json"],
      version: "1.0.0",
      client_identifier: "http://127.0.0.1:0/client.jsonld",
      transformation_catalog: "http://127.0.0.1:0/transformations",
    },
    async () => {
      const results = await runDiscoveryProfile({ baseUrl: "http://aggregator.example/", auth: { mode: "none" } });
      assert.equal(results.length, 6);
      assert.equal(results.every((result) => result.status === "pass"), true);
    },
  );
});

test("discovery profile fails missing required members", async () => {
  await withFetchResponse({
      supported_management_flows: ["none"],
      supported_management_request_formats: ["application/json"],
      version: "1.0.0",
    },
    async () => {
      const results = await runDiscoveryProfile({ baseUrl: "http://aggregator.example/", auth: { mode: "none" } });
      const requiredMembers = results.find((result) => result.id === "AGGR-SERVER-002");
      assert.equal(requiredMembers.status, "fail");
      assert.deepEqual(requiredMembers.details.missing, [
        "management_endpoint",
        "client_identifier",
        "transformation_catalog",
      ]);
    },
  );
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
