import assert from "node:assert/strict";
import test from "node:test";
import { request } from "../src/http/client.js";

test("request returns structured response for network errors", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => {
    throw new Error("connection refused");
  };

  try {
    const response = await request("http://aggregator.example/");
    assert.equal(response.ok, false);
    assert.equal(response.status, 0);
    assert.equal(response.networkError.message, "connection refused");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("request resolves bearer tokens from token commands", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, options) => new Response("{}", {
    status: 200,
    headers: {
      "content-type": "application/json",
      "x-request-authorization": options.headers.authorization,
    },
  });

  try {
    const auth = {
      mode: "bearer",
      tokenCommand: ["printf", "command-token"],
    };
    const response = await request("http://aggregator.example/", { auth });

    assert.equal(response.headers.get("x-request-authorization"), "Bearer command-token");
    assert.equal(auth.resolvedToken, "command-token");
  } finally {
    globalThis.fetch = originalFetch;
  }
});
