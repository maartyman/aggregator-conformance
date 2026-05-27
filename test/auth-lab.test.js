import assert from "node:assert/strict";
import test from "node:test";
import { createAuthLabServer } from "../docker/auth-lab/server.js";

test("auth lab exposes UMA challenge, ticket grant, and introspection", async (t) => {
  const server = createAuthLabServer({ port: 0, publicBaseUrl: "http://127.0.0.1" });
  try {
    await listen(server);
  } catch (error) {
    if (error.code === "EPERM") {
      t.skip("Sandbox does not permit binding a local HTTP server.");
      return;
    }
    throw error;
  }
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const missing = await fetch(`${baseUrl}/resource`);
    assert.equal(missing.status, 401);
    assert.match(missing.headers.get("www-authenticate"), /^UMA /);

    const metadata = await fetchJson(`${baseUrl}/.well-known/uma2-configuration`);
    assert.equal(metadata.token_endpoint, "http://127.0.0.1/token");
    assert.equal(metadata.introspection_endpoint, "http://127.0.0.1/introspect");

    const token = await postForm(`${baseUrl}/token`, {
      grant_type: "urn:ietf:params:oauth:grant-type:uma-ticket",
      ticket: "mock-ticket",
    });
    assert.equal(token.access_token, "valid-rpt");

    const introspection = await postForm(`${baseUrl}/introspect`, { token: "valid-rpt" });
    assert.equal(introspection.active, true);

    const protectedResponse = await fetch(`${baseUrl}/resource`, {
      headers: { authorization: "Bearer valid-rpt" },
    });
    assert.equal(protectedResponse.status, 200);

    const readDenied = await fetch(`${baseUrl}/services`, {
      headers: { authorization: "Bearer no-scope-rpt" },
    });
    assert.equal(readDenied.status, 403);

    const readAllowed = await fetch(`${baseUrl}/services`, {
      headers: { authorization: "Bearer read-rpt" },
    });
    assert.equal(readAllowed.status, 200);

    const createDenied = await fetch(`${baseUrl}/services`, {
      method: "POST",
      headers: {
        authorization: "Bearer read-rpt",
        "content-type": "text/turtle",
      },
      body: "<> a <ServiceRequest> .",
    });
    assert.equal(createDenied.status, 403);

    const createAllowed = await fetch(`${baseUrl}/services`, {
      method: "POST",
      headers: {
        authorization: "Bearer create-rpt",
        "content-type": "text/turtle",
      },
      body: "<> a <ServiceRequest> .",
    });
    assert.equal(createAllowed.status, 201);

    const updateDenied = await fetch(`${baseUrl}/services/service-1`, {
      method: "PATCH",
      headers: {
        authorization: "Bearer read-rpt",
        "content-type": "application/merge-patch+json",
      },
      body: "{}",
    });
    assert.equal(updateDenied.status, 403);

    const updateAllowed = await fetch(`${baseUrl}/services/service-1`, {
      method: "PATCH",
      headers: {
        authorization: "Bearer update-rpt",
        "content-type": "application/merge-patch+json",
      },
      body: "{}",
    });
    assert.equal(updateAllowed.status, 200);

    const deleteDenied = await fetch(`${baseUrl}/services/service-1`, {
      method: "DELETE",
      headers: { authorization: "Bearer read-rpt" },
    });
    assert.equal(deleteDenied.status, 403);

    const deleteAllowed = await fetch(`${baseUrl}/services/service-1`, {
      method: "DELETE",
      headers: { authorization: "Bearer delete-rpt" },
    });
    assert.equal(deleteAllowed.status, 204);

    const invalidTicket = await postFormResponse(`${baseUrl}/token`, {
      grant_type: "urn:ietf:params:oauth:grant-type:uma-ticket",
      ticket: "invalid-ticket",
    });
    assert.equal(invalidTicket.status, 400);

    const missingTransformationClaim = await postFormResponse(`${baseUrl}/token`, {
      grant_type: "urn:ietf:params:oauth:grant-type:uma-ticket",
      ticket: "derivation-ticket-2",
      claim_token: "",
      claim_token_format: "http://www.w3.org/ns/formats/Turtle",
    });
    assert.equal(missingTransformationClaim.status, 400);

    const invalidManagementToken = await fetch(`${baseUrl}/resource-registration/handle-id-1`, {
      headers: { authorization: "Bearer invalid-management-token" },
    });
    assert.equal(invalidManagementToken.status, 403);

    const managementCreate = await fetch(`${baseUrl}/resource-registration`, {
      method: "POST",
      headers: {
        authorization: "Bearer management-access-token",
        "content-type": "application/json",
      },
      body: JSON.stringify({ resource_scopes: ["urn:knows:uma:scopes:read"] }),
    });
    assert.equal(managementCreate.status, 403);
  } finally {
    await close(server);
  }
});

function listen(server) {
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
}

function close(server) {
  return new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  });
}

async function fetchJson(url) {
  const response = await fetch(url);
  assert.equal(response.status, 200);
  return response.json();
}

async function postForm(url, body) {
  const response = await postFormResponse(url, body);
  assert.equal(response.status, 200);
  return response.json();
}

function postFormResponse(url, body) {
  return fetch(url, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(body).toString(),
  });
}
