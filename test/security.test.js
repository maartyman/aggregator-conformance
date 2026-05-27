import assert from "node:assert/strict";
import test from "node:test";
import { runSecurityProfile } from "../src/profiles/security.js";

test("security profile skips without a protected resource URL", async () => {
  const results = await runSecurityProfile({
    baseUrl: "http://aggregator.example/",
    auth: { mode: "none" },
  });

  assert.equal(results.length, 25);
  assert.equal(results.every((result) => result.status === "skip"), true);
});

test("security profile validates UMA challenge for missing RPT", async () => {
  await withFetchSequence([
    response(401, "", {
      "www-authenticate": 'UMA as_uri="https://as.example/", ticket="ticket-123"',
    }),
  ], async () => {
    const results = await runSecurityProfile({
      security: {
        protectedResourceUrl: "http://aggregator.example/aggregators/agg-1/services",
      },
      auth: { mode: "none" },
    });

    assert.deepEqual(statuses(results), {
      "AGGR-SEC-001": "pass",
      "AGGR-SEC-002": "pass",
      "AGGR-SEC-003": "pass",
      "AGGR-SEC-004": "skip",
      "AGGR-SEC-005": "skip",
      "AGGR-SEC-008": "skip",
      "AGGR-SEC-009": "skip",
      "AGGR-SEC-006": "skip",
      "AGGR-SEC-007": "skip",
      "AGGR-SEC-010": "skip",
      "AGGR-SEC-011": "skip",
      "AGGR-SEC-012": "skip",
      "AGGR-SEC-013": "skip",
      "AGGR-SEC-014": "skip",
      "AGGR-SEC-015": "skip",
      "AGGR-SEC-016": "skip",
      "AGGR-SEC-017": "skip",
      "AGGR-SEC-018": "skip",
      "AGGR-SEC-019": "skip",
      "AGGR-SEC-020": "skip",
      "AGGR-SEC-021": "skip",
      "AGGR-SEC-022": "skip",
      "AGGR-SEC-023": "skip",
      "AGGR-SEC-024": "skip",
      "AGGR-SEC-025": "skip",
    });
  });
});

test("security profile validates invalid and valid bearer probes when configured", async () => {
  await withFetchSequence([
    response(401, "", {
      "www-authenticate": 'UMA as_uri="https://as.example/", ticket="ticket-123"',
    }),
    response(403, "forbidden"),
    response(200, "ok"),
  ], async () => {
    const results = await runSecurityProfile({
      security: {
        protectedResourceUrl: "http://aggregator.example/aggregators/agg-1/services",
        invalidToken: "invalid",
        validRpt: "valid",
      },
      auth: { mode: "none" },
    });

    assert.deepEqual(statuses(results), {
      "AGGR-SEC-001": "pass",
      "AGGR-SEC-002": "pass",
      "AGGR-SEC-003": "pass",
      "AGGR-SEC-004": "pass",
      "AGGR-SEC-005": "pass",
      "AGGR-SEC-008": "skip",
      "AGGR-SEC-009": "skip",
      "AGGR-SEC-006": "skip",
      "AGGR-SEC-007": "skip",
      "AGGR-SEC-010": "skip",
      "AGGR-SEC-011": "skip",
      "AGGR-SEC-012": "skip",
      "AGGR-SEC-013": "skip",
      "AGGR-SEC-014": "skip",
      "AGGR-SEC-015": "skip",
      "AGGR-SEC-016": "skip",
      "AGGR-SEC-017": "skip",
      "AGGR-SEC-018": "skip",
      "AGGR-SEC-019": "skip",
      "AGGR-SEC-020": "skip",
      "AGGR-SEC-021": "skip",
      "AGGR-SEC-022": "skip",
      "AGGR-SEC-023": "skip",
      "AGGR-SEC-024": "skip",
      "AGGR-SEC-025": "skip",
    });
  });
});

test("security profile fails missing UMA challenge", async () => {
  await withFetchSequence([
    response(401, "", {
      "www-authenticate": 'Bearer realm="example"',
    }),
  ], async () => {
    const results = await runSecurityProfile({
      security: {
        protectedResourceUrl: "http://aggregator.example/aggregators/agg-1/services",
      },
      auth: { mode: "none" },
    });

    assert.deepEqual(statuses(results), {
      "AGGR-SEC-001": "pass",
      "AGGR-SEC-002": "pass",
      "AGGR-SEC-003": "fail",
      "AGGR-SEC-004": "skip",
      "AGGR-SEC-005": "skip",
      "AGGR-SEC-008": "skip",
      "AGGR-SEC-009": "skip",
      "AGGR-SEC-006": "skip",
      "AGGR-SEC-007": "skip",
      "AGGR-SEC-010": "skip",
      "AGGR-SEC-011": "skip",
      "AGGR-SEC-012": "skip",
      "AGGR-SEC-013": "skip",
      "AGGR-SEC-014": "skip",
      "AGGR-SEC-015": "skip",
      "AGGR-SEC-016": "skip",
      "AGGR-SEC-017": "skip",
      "AGGR-SEC-018": "skip",
      "AGGR-SEC-019": "skip",
      "AGGR-SEC-020": "skip",
      "AGGR-SEC-021": "skip",
      "AGGR-SEC-022": "skip",
      "AGGR-SEC-023": "skip",
      "AGGR-SEC-024": "skip",
      "AGGR-SEC-025": "skip",
    });
  });
});

test("security profile validates auth lab metadata, ticket grant, and introspection", async () => {
  await withFetchSequence([
    response(401, "", {
      "www-authenticate": 'UMA as_uri="http://as.example/", ticket="mock-ticket"',
    }),
    response(403, "forbidden"),
    response(401, "expired"),
    response(403, "insufficient"),
    response(200, "ok"),
    jsonResponse({
      issuer: "http://as.example/",
      token_endpoint: "http://as.example/token",
      introspection_endpoint: "http://as.example/introspect",
      permission_endpoint: "http://as.example/permission",
    }),
    jsonResponse({
      access_token: "valid-rpt",
      token_type: "Bearer",
      expires_in: 300,
    }),
    jsonResponse({ active: true, scope: "read create update delete" }),
    jsonResponse({ active: false }),
  ], async () => {
    const results = await runSecurityProfile({
      security: {
        protectedResourceUrl: "http://aggregator.example/aggregators/agg-1/services",
        invalidToken: "invalid",
        expiredRpt: "expired-rpt",
        insufficientRpt: "insufficient-rpt",
        validRpt: "valid-rpt",
        authLab: {
          enabled: true,
        },
      },
      auth: { mode: "none" },
    });

    assert.deepEqual(statuses(results), {
      "AGGR-SEC-001": "pass",
      "AGGR-SEC-002": "pass",
      "AGGR-SEC-003": "pass",
      "AGGR-SEC-004": "pass",
      "AGGR-SEC-008": "pass",
      "AGGR-SEC-009": "pass",
      "AGGR-SEC-005": "pass",
      "AGGR-SEC-006": "pass",
      "AGGR-SEC-007": "pass",
      "AGGR-SEC-010": "pass",
      "AGGR-SEC-011": "pass",
      "AGGR-SEC-012": "skip",
      "AGGR-SEC-013": "skip",
      "AGGR-SEC-014": "skip",
      "AGGR-SEC-015": "skip",
      "AGGR-SEC-016": "skip",
      "AGGR-SEC-017": "skip",
      "AGGR-SEC-018": "skip",
      "AGGR-SEC-019": "skip",
      "AGGR-SEC-020": "skip",
      "AGGR-SEC-021": "skip",
      "AGGR-SEC-022": "skip",
      "AGGR-SEC-023": "skip",
      "AGGR-SEC-024": "skip",
      "AGGR-SEC-025": "skip",
    });
  });
});

test("security profile validates derivation need_info and claim exchange flows", async () => {
  await withFetchSequence([
    response(401, "", {
      "www-authenticate": 'UMA as_uri="http://as.example/", ticket="mock-ticket"',
    }),
    response(403, "forbidden"),
    response(401, "expired"),
    response(403, "insufficient"),
    response(200, "ok"),
    jsonResponse({
      issuer: "http://as.example/",
      token_endpoint: "http://as.example/token",
      introspection_endpoint: "http://as.example/introspect",
      permission_endpoint: "http://as.example/permission",
      resource_registration_endpoint: "http://as.example/resource-registration",
    }),
    jsonResponse({
      access_token: "valid-rpt",
      token_type: "Bearer",
      expires_in: 300,
    }),
    jsonResponse({ active: true, scope: "read create update delete" }),
    jsonResponse({ active: false }),
    jsonResponse({
      error: "need_info",
      ticket: "derivation-ticket-2",
      required_claims: [
        {
          claim_type: "https://spec.knows.idlab.ugent.be/aggregator-protocol/latest/#transformation-description",
          claim_token_format: ["http://www.w3.org/ns/formats/Turtle"],
        },
      ],
    }, 400),
    jsonResponse({
      access_token: "upstream-access-token",
      token_type: "Bearer",
      expires_in: 300,
      derivation_resource_id: "handle-id-1",
      management_access_token: {
        access_token: "management-access-token",
        token_type: "Bearer",
      },
    }),
    jsonResponse({
      derivation_resource_id: "handle-id-1",
      resource_scopes: ["urn:knows:uma:scopes:read"],
    }),
    jsonResponse({
      error: "need_info",
      ticket: "derived-resource-ticket-2",
      required_claims: [
        {
          claim_type: "https://spec.knows.idlab.ugent.be/aggregator-protocol/latest/#derivation-access",
          claim_token_format: "urn:ietf:params:oauth:token-type:access_token",
          issuer: "http://as.example/",
          derivation_resource_id: "handle-id-1",
          resource_scopes: ["urn:knows:uma:scopes:read"],
        },
      ],
    }, 400),
    jsonResponse({
      access_token: "derived-resource-rpt",
      token_type: "Bearer",
      expires_in: 300,
    }),
  ], async () => {
    const results = await runSecurityProfile({
      security: {
        protectedResourceUrl: "http://aggregator.example/aggregators/agg-1/services",
        invalidToken: "invalid",
        expiredRpt: "expired-rpt",
        insufficientRpt: "insufficient-rpt",
        validRpt: "valid-rpt",
        authLab: {
          enabled: true,
        },
        derivation: {
          enabled: true,
        },
      },
      auth: { mode: "none" },
    });

    assert.deepEqual(statuses(results), {
      "AGGR-SEC-001": "pass",
      "AGGR-SEC-002": "pass",
      "AGGR-SEC-003": "pass",
      "AGGR-SEC-004": "pass",
      "AGGR-SEC-008": "pass",
      "AGGR-SEC-009": "pass",
      "AGGR-SEC-005": "pass",
      "AGGR-SEC-006": "pass",
      "AGGR-SEC-007": "pass",
      "AGGR-SEC-010": "pass",
      "AGGR-SEC-011": "pass",
      "AGGR-SEC-012": "pass",
      "AGGR-SEC-013": "pass",
      "AGGR-SEC-014": "pass",
      "AGGR-SEC-015": "pass",
      "AGGR-SEC-016": "pass",
      "AGGR-SEC-017": "skip",
      "AGGR-SEC-018": "skip",
      "AGGR-SEC-019": "skip",
      "AGGR-SEC-020": "skip",
      "AGGR-SEC-021": "skip",
      "AGGR-SEC-022": "skip",
      "AGGR-SEC-023": "skip",
      "AGGR-SEC-024": "skip",
      "AGGR-SEC-025": "skip",
    });
  });
});

test("security profile can use a separate upstream UMA metadata endpoint for derivation", async () => {
  await withFetchSequence([
    response(401, "", {
      "www-authenticate": 'UMA as_uri="http://agg-as.example/", ticket="mock-ticket"',
    }),
    response(403, "forbidden"),
    response(401, "expired"),
    response(403, "insufficient"),
    response(200, "ok"),
    jsonResponse({
      issuer: "http://agg-as.example/",
      token_endpoint: "http://agg-as.example/token",
      introspection_endpoint: "http://agg-as.example/introspect",
      permission_endpoint: "http://agg-as.example/permission",
    }),
    jsonResponse({
      access_token: "valid-rpt",
      token_type: "Bearer",
      expires_in: 300,
    }),
    jsonResponse({ active: true, scope: "read create update delete" }),
    jsonResponse({ active: false }),
    jsonResponse({
      issuer: "http://upstream-as.example/",
      token_endpoint: "http://upstream-as.example/token",
      introspection_endpoint: "http://upstream-as.example/introspect",
      permission_endpoint: "http://upstream-as.example/permission",
      resource_registration_endpoint: "http://upstream-as.example/resource-registration",
    }),
    jsonResponse({
      error: "need_info",
      ticket: "derivation-ticket-2",
      required_claims: [
        {
          claim_type: "https://spec.knows.idlab.ugent.be/aggregator-protocol/latest/#transformation-description",
          claim_token_format: ["http://www.w3.org/ns/formats/Turtle"],
        },
      ],
    }, 400),
    jsonResponse({
      access_token: "upstream-access-token",
      token_type: "Bearer",
      expires_in: 300,
      derivation_resource_id: "handle-id-1",
      management_access_token: {
        access_token: "management-access-token",
        token_type: "Bearer",
      },
    }),
    jsonResponse({
      derivation_resource_id: "handle-id-1",
      resource_scopes: ["urn:knows:uma:scopes:read"],
    }),
    jsonResponse({
      error: "need_info",
      ticket: "derived-resource-ticket-2",
      required_claims: [
        {
          claim_type: "https://spec.knows.idlab.ugent.be/aggregator-protocol/latest/#derivation-access",
          claim_token_format: "urn:ietf:params:oauth:token-type:access_token",
          issuer: "http://upstream-as.example/",
          derivation_resource_id: "handle-id-1",
          resource_scopes: ["urn:knows:uma:scopes:read"],
        },
      ],
    }, 400),
    jsonResponse({
      access_token: "derived-resource-rpt",
      token_type: "Bearer",
      expires_in: 300,
    }),
  ], async () => {
    const results = await runSecurityProfile({
      security: {
        protectedResourceUrl: "http://aggregator.example/aggregators/agg-1/services",
        invalidToken: "invalid",
        expiredRpt: "expired-rpt",
        insufficientRpt: "insufficient-rpt",
        validRpt: "valid-rpt",
        authLab: {
          enabled: true,
        },
        derivation: {
          enabled: true,
          upstreamUmaMetadataUrl: "http://upstream-as.example/.well-known/uma2-configuration",
        },
      },
      auth: { mode: "none" },
    });

    assert.equal(statuses(results)["AGGR-SEC-012"], "pass");
    assert.equal(statuses(results)["AGGR-SEC-013"], "pass");
    assert.equal(statuses(results)["AGGR-SEC-014"], "pass");
    assert.equal(statuses(results)["AGGR-SEC-015"], "pass");
    assert.equal(statuses(results)["AGGR-SEC-016"], "pass");
  });
});

test("security profile validates service operation scope enforcement when configured", async () => {
  await withFetchSequence([
    response(401, "", {
      "www-authenticate": 'UMA as_uri="http://as.example/", ticket="mock-ticket"',
    }),
    response(403, "forbidden"),
    response(401, "expired"),
    response(403, "insufficient"),
    response(200, "ok"),
    jsonResponse({
      issuer: "http://as.example/",
      token_endpoint: "http://as.example/token",
      introspection_endpoint: "http://as.example/introspect",
      permission_endpoint: "http://as.example/permission",
    }),
    jsonResponse({
      access_token: "valid-rpt",
      token_type: "Bearer",
      expires_in: 300,
    }),
    jsonResponse({ active: true, scope: "read create update delete" }),
    jsonResponse({ active: false }),
    response(403, "read denied"),
    response(200, "<> a <ServiceCollection> ."),
    response(403, "create denied"),
    jsonResponse({ service: "http://aggregator.example/services/service-1" }, 201, {
      location: "http://aggregator.example/services/service-1",
    }),
    response(403, "update denied"),
    jsonResponse({ updated: true }),
    response(403, "delete denied"),
    response(204, ""),
  ], async () => {
    const results = await runSecurityProfile({
      security: {
        protectedResourceUrl: "http://aggregator.example/aggregators/agg-1/services",
        invalidToken: "invalid",
        expiredRpt: "expired-rpt",
        insufficientRpt: "insufficient-rpt",
        validRpt: "valid-rpt",
        authLab: {
          enabled: true,
        },
        scopeEnforcement: {
          enabled: true,
          collectionUrl: "http://aggregator.example/services",
        },
      },
      auth: { mode: "none" },
    });

    assert.deepEqual(statuses(results), {
      "AGGR-SEC-001": "pass",
      "AGGR-SEC-002": "pass",
      "AGGR-SEC-003": "pass",
      "AGGR-SEC-004": "pass",
      "AGGR-SEC-008": "pass",
      "AGGR-SEC-009": "pass",
      "AGGR-SEC-005": "pass",
      "AGGR-SEC-006": "pass",
      "AGGR-SEC-007": "pass",
      "AGGR-SEC-010": "pass",
      "AGGR-SEC-011": "pass",
      "AGGR-SEC-012": "skip",
      "AGGR-SEC-013": "skip",
      "AGGR-SEC-014": "skip",
      "AGGR-SEC-015": "skip",
      "AGGR-SEC-016": "skip",
      "AGGR-SEC-017": "pass",
      "AGGR-SEC-018": "pass",
      "AGGR-SEC-019": "pass",
      "AGGR-SEC-020": "pass",
      "AGGR-SEC-021": "skip",
      "AGGR-SEC-022": "skip",
      "AGGR-SEC-023": "skip",
      "AGGR-SEC-024": "skip",
      "AGGR-SEC-025": "skip",
    });
  });
});

test("security profile validates negative auth lab behavior when configured", async () => {
  await withFetchSequence([
    response(401, "", {
      "www-authenticate": 'UMA as_uri="http://as.example/", ticket="mock-ticket"',
    }),
    response(403, "forbidden"),
    response(401, "expired"),
    response(403, "insufficient"),
    response(200, "ok"),
    jsonResponse({
      issuer: "http://as.example/",
      token_endpoint: "http://as.example/token",
      introspection_endpoint: "http://as.example/introspect",
      permission_endpoint: "http://as.example/permission",
      resource_registration_endpoint: "http://as.example/resource-registration",
    }),
    jsonResponse({
      access_token: "valid-rpt",
      token_type: "Bearer",
      expires_in: 300,
    }),
    jsonResponse({ active: true, scope: "read create update delete" }),
    jsonResponse({ active: false }),
    jsonResponse({ error: "invalid_grant" }, 400),
    jsonResponse({ error: "invalid_claims" }, 400),
    jsonResponse({ error: "invalid_claims" }, 400),
    jsonResponse({ error: "forbidden" }, 403),
    jsonResponse({ error: "management_token_cannot_create_resources" }, 403),
  ], async () => {
    const results = await runSecurityProfile({
      security: {
        protectedResourceUrl: "http://aggregator.example/aggregators/agg-1/services",
        invalidToken: "invalid",
        expiredRpt: "expired-rpt",
        insufficientRpt: "insufficient-rpt",
        validRpt: "valid-rpt",
        authLab: {
          enabled: true,
          negative: true,
        },
      },
      auth: { mode: "none" },
    });

    assert.deepEqual(statuses(results), {
      "AGGR-SEC-001": "pass",
      "AGGR-SEC-002": "pass",
      "AGGR-SEC-003": "pass",
      "AGGR-SEC-004": "pass",
      "AGGR-SEC-008": "pass",
      "AGGR-SEC-009": "pass",
      "AGGR-SEC-005": "pass",
      "AGGR-SEC-006": "pass",
      "AGGR-SEC-007": "pass",
      "AGGR-SEC-010": "pass",
      "AGGR-SEC-011": "pass",
      "AGGR-SEC-012": "skip",
      "AGGR-SEC-013": "skip",
      "AGGR-SEC-014": "skip",
      "AGGR-SEC-015": "skip",
      "AGGR-SEC-016": "skip",
      "AGGR-SEC-017": "skip",
      "AGGR-SEC-018": "skip",
      "AGGR-SEC-019": "skip",
      "AGGR-SEC-020": "skip",
      "AGGR-SEC-021": "pass",
      "AGGR-SEC-022": "pass",
      "AGGR-SEC-023": "pass",
      "AGGR-SEC-024": "pass",
      "AGGR-SEC-025": "pass",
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

function jsonResponse(body, status = 200, headers = {}) {
  return response(status, JSON.stringify(body), { "content-type": "application/json", ...headers });
}

function statuses(results) {
  return Object.fromEntries(results.map((result) => [result.id, result.status]));
}
