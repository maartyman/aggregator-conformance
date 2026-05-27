import assert from "node:assert/strict";
import test from "node:test";
import { runManagementProfile } from "../src/profiles/management.js";

test("management profile runs safe negative checks for a none-only deployment", async () => {
  await withFetchSequence([
    jsonResponse({
      management_endpoint: "http://aggregator.example/registration",
      supported_management_flows: ["none"],
      supported_management_request_formats: ["application/json"],
      version: "1.0.0",
      client_identifier: "http://aggregator.example/client.jsonld",
      transformation_catalog: "http://aggregator.example/transformations",
    }),
    textResponse(415),
    textResponse(400),
    textResponse(400),
  ], async () => {
    const results = await runManagementProfile({
      baseUrl: "http://aggregator.example/",
      auth: { mode: "none" },
    });

    assert.deepEqual(statuses(results), {
      "AGGR-MGMT-001": "pass",
      "AGGR-MGMT-002": "pass",
      "AGGR-MGMT-003": "pass",
      "AGGR-MGMT-004": "skip",
    });
  });
});

test("management profile skips auth-dependent checks without credentials", async () => {
  await withFetchSequence([
    jsonResponse({
      management_endpoint: "http://aggregator.example/registration",
      supported_management_flows: ["provision"],
      supported_management_request_formats: ["application/json"],
      version: "1.0.0",
      client_identifier: "http://aggregator.example/client.jsonld",
      transformation_catalog: "http://aggregator.example/transformations",
    }),
    textResponse(401),
  ], async () => {
    const results = await runManagementProfile({
      baseUrl: "http://aggregator.example/",
      auth: { mode: "none" },
    });

    assert.deepEqual(statuses(results), {
      "AGGR-MGMT-001": "skip",
      "AGGR-MGMT-002": "skip",
      "AGGR-MGMT-003": "skip",
      "AGGR-MGMT-004": "skip",
    });
  });
});

test("management profile validates authenticated GET list response", async () => {
  await withFetchSequence([
    jsonResponse({
      management_endpoint: "http://aggregator.example/registration",
      supported_management_flows: ["provision"],
      supported_management_request_formats: ["application/json"],
      version: "1.0.0",
      client_identifier: "http://aggregator.example/client.jsonld",
      transformation_catalog: "http://aggregator.example/transformations",
    }),
    textResponse(415),
    textResponse(400),
    textResponse(400),
    jsonResponse(["http://aggregator.example/aggregators/agg-1/"]),
  ], async () => {
    const results = await runManagementProfile({
      baseUrl: "http://aggregator.example/",
      auth: { mode: "bearer", token: "token" },
    });

    assert.deepEqual(statuses(results), {
      "AGGR-MGMT-001": "pass",
      "AGGR-MGMT-002": "pass",
      "AGGR-MGMT-003": "pass",
      "AGGR-MGMT-004": "pass",
    });
  });
});

test("management profile runs none-flow lifecycle when configured", async () => {
  const aggregator = "http://aggregator.example/aggregators/agg-1/";

  await withFetchSequence([
    jsonResponse({
      management_endpoint: "http://aggregator.example/registration",
      supported_management_flows: ["none"],
      supported_management_request_formats: ["application/json"],
      version: "1.0.0",
      client_identifier: "http://aggregator.example/client.jsonld",
      transformation_catalog: "http://aggregator.example/transformations",
    }),
    textResponse(415),
    textResponse(400),
    textResponse(400),
    jsonResponse({ aggregator }, 201),
    jsonResponse([aggregator]),
    textResponse(204),
    jsonResponse([]),
  ], async () => {
    const results = await runManagementProfile({
      baseUrl: "http://aggregator.example/",
      auth: { mode: "none" },
      management: {
        lifecycleFlow: "none",
      },
    });

    assert.deepEqual(statuses(results), {
      "AGGR-MGMT-001": "pass",
      "AGGR-MGMT-002": "pass",
      "AGGR-MGMT-003": "pass",
      "AGGR-MGMT-004": "skip",
      "AGGR-MGMT-005": "pass",
      "AGGR-MGMT-006": "pass",
      "AGGR-MGMT-007": "pass",
      "AGGR-MGMT-008": "pass",
      "AGGR-MGMT-009": "pass",
      "AGGR-MGMT-010": "pass",
    });
  });
});

test("management profile fails none lifecycle when none is not advertised", async () => {
  await withFetchSequence([
    jsonResponse({
      management_endpoint: "http://aggregator.example/registration",
      supported_management_flows: ["provision"],
      supported_management_request_formats: ["application/json"],
      version: "1.0.0",
      client_identifier: "http://aggregator.example/client.jsonld",
      transformation_catalog: "http://aggregator.example/transformations",
    }),
    textResponse(401),
  ], async () => {
    const results = await runManagementProfile({
      baseUrl: "http://aggregator.example/",
      auth: { mode: "none" },
      management: {
        lifecycleFlow: "none",
      },
    });

    assert.deepEqual(statuses(results), {
      "AGGR-MGMT-001": "skip",
      "AGGR-MGMT-002": "skip",
      "AGGR-MGMT-003": "skip",
      "AGGR-MGMT-004": "skip",
      "AGGR-MGMT-005": "fail",
      "AGGR-MGMT-006": "skip",
      "AGGR-MGMT-007": "skip",
      "AGGR-MGMT-008": "skip",
      "AGGR-MGMT-009": "skip",
      "AGGR-MGMT-010": "skip",
    });
  });
});

test("management lifecycle detects leaked tokens in successful responses", async () => {
  const aggregator = "http://aggregator.example/aggregators/agg-1/";

  await withFetchSequence([
    jsonResponse({
      management_endpoint: "http://aggregator.example/registration",
      supported_management_flows: ["none"],
      supported_management_request_formats: ["application/json"],
      version: "1.0.0",
      client_identifier: "http://aggregator.example/client.jsonld",
      transformation_catalog: "http://aggregator.example/transformations",
    }),
    textResponse(415),
    textResponse(400),
    textResponse(400),
    jsonResponse({ aggregator, access_token: "leaked" }, 201),
    jsonResponse([aggregator]),
    textResponse(204),
    jsonResponse([]),
  ], async () => {
    const results = await runManagementProfile({
      baseUrl: "http://aggregator.example/",
      auth: { mode: "none" },
      management: {
        lifecycleFlow: "none",
      },
    });

    assert.equal(statuses(results)["AGGR-MGMT-007"], "fail");
  });
});

test("management profile runs provision-flow lifecycle when configured", async () => {
  const aggregator = "http://aggregator.example/aggregators/agg-1/";

  await withFetchSequence([
    jsonResponse({
      management_endpoint: "http://aggregator.example/registration",
      supported_management_flows: ["provision"],
      supported_management_request_formats: ["application/json"],
      version: "1.0.0",
      client_identifier: "http://aggregator.example/client.jsonld",
      transformation_catalog: "http://aggregator.example/transformations",
    }),
    textResponse(415),
    textResponse(400),
    textResponse(400),
    jsonResponse([]),
    jsonResponse({ aggregator, subject: "https://aggregator.example/webid#me" }, 201),
    jsonResponse([aggregator]),
    textResponse(204),
    jsonResponse([]),
  ], async () => {
    const results = await runManagementProfile({
      baseUrl: "http://aggregator.example/",
      auth: { mode: "bearer", token: "token" },
      management: {
        lifecycleFlow: "provision",
      },
    });

    assert.deepEqual(statuses(results), {
      "AGGR-MGMT-001": "pass",
      "AGGR-MGMT-002": "pass",
      "AGGR-MGMT-003": "pass",
      "AGGR-MGMT-004": "pass",
      "AGGR-MGMT-011": "pass",
      "AGGR-MGMT-012": "pass",
      "AGGR-MGMT-013": "pass",
      "AGGR-MGMT-007": "pass",
      "AGGR-MGMT-014": "pass",
      "AGGR-MGMT-015": "pass",
      "AGGR-MGMT-016": "pass",
    });
  });
});

test("management provision lifecycle fails when subject is missing", async () => {
  const aggregator = "http://aggregator.example/aggregators/agg-1/";

  await withFetchSequence([
    jsonResponse({
      management_endpoint: "http://aggregator.example/registration",
      supported_management_flows: ["provision"],
      supported_management_request_formats: ["application/json"],
      version: "1.0.0",
      client_identifier: "http://aggregator.example/client.jsonld",
      transformation_catalog: "http://aggregator.example/transformations",
    }),
    textResponse(415),
    textResponse(400),
    textResponse(400),
    jsonResponse([]),
    jsonResponse({ aggregator }, 201),
    jsonResponse([aggregator]),
    textResponse(204),
    jsonResponse([]),
  ], async () => {
    const results = await runManagementProfile({
      baseUrl: "http://aggregator.example/",
      auth: { mode: "bearer", token: "token" },
      management: {
        lifecycleFlow: "provision",
      },
    });

    assert.equal(statuses(results)["AGGR-MGMT-013"], "fail");
  });
});

test("management profile fails provision lifecycle when provision is not advertised", async () => {
  await withFetchSequence([
    jsonResponse({
      management_endpoint: "http://aggregator.example/registration",
      supported_management_flows: ["none"],
      supported_management_request_formats: ["application/json"],
      version: "1.0.0",
      client_identifier: "http://aggregator.example/client.jsonld",
      transformation_catalog: "http://aggregator.example/transformations",
    }),
    textResponse(415),
    textResponse(400),
    textResponse(400),
  ], async () => {
    const results = await runManagementProfile({
      baseUrl: "http://aggregator.example/",
      auth: { mode: "none" },
      management: {
        lifecycleFlow: "provision",
      },
    });

    assert.deepEqual(statuses(results), {
      "AGGR-MGMT-001": "pass",
      "AGGR-MGMT-002": "pass",
      "AGGR-MGMT-003": "pass",
      "AGGR-MGMT-004": "skip",
      "AGGR-MGMT-011": "fail",
      "AGGR-MGMT-012": "skip",
      "AGGR-MGMT-013": "skip",
      "AGGR-MGMT-007": "skip",
      "AGGR-MGMT-014": "skip",
      "AGGR-MGMT-015": "skip",
      "AGGR-MGMT-016": "skip",
    });
  });
});

test("management profile validates authorization_code start when configured", async () => {
  await withFetchSequence([
    jsonResponse({
      management_endpoint: "http://aggregator.example/registration",
      supported_management_flows: ["authorization_code"],
      supported_management_request_formats: ["application/json"],
      version: "1.0.0",
      client_identifier: "http://aggregator.example/client.jsonld",
      transformation_catalog: "http://aggregator.example/transformations",
    }),
    textResponse(415),
    textResponse(400),
    textResponse(400),
    jsonResponse([]),
    jsonResponse({
      aggregator_client_id: "http://aggregator.example/client.jsonld",
      code_challenge: "challenge",
      code_challenge_method: "S256",
      state: "state-123",
    }, 201),
  ], async () => {
    const results = await runManagementProfile({
      baseUrl: "http://aggregator.example/",
      auth: { mode: "bearer", token: "token" },
      management: {
        lifecycleFlow: "authorization_code",
        authorizationCode: {
          authorizationServer: "http://as.example/",
        },
      },
    });

    assert.deepEqual(statuses(results), {
      "AGGR-MGMT-001": "pass",
      "AGGR-MGMT-002": "pass",
      "AGGR-MGMT-003": "pass",
      "AGGR-MGMT-004": "pass",
      "AGGR-MGMT-017": "pass",
      "AGGR-MGMT-018": "pass",
      "AGGR-MGMT-019": "pass",
      "AGGR-MGMT-020": "pass",
    });
  });
});

test("authorization_code start checks require authorization server config", async () => {
  await withFetchSequence([
    jsonResponse({
      management_endpoint: "http://aggregator.example/registration",
      supported_management_flows: ["authorization_code"],
      supported_management_request_formats: ["application/json"],
      version: "1.0.0",
      client_identifier: "http://aggregator.example/client.jsonld",
      transformation_catalog: "http://aggregator.example/transformations",
    }),
    textResponse(415),
    textResponse(400),
    textResponse(400),
    jsonResponse([]),
  ], async () => {
    const results = await runManagementProfile({
      baseUrl: "http://aggregator.example/",
      auth: { mode: "bearer", token: "token" },
      management: {
        lifecycleFlow: "authorization_code",
      },
    });

    assert.deepEqual(statuses(results), {
      "AGGR-MGMT-001": "pass",
      "AGGR-MGMT-002": "pass",
      "AGGR-MGMT-003": "pass",
      "AGGR-MGMT-004": "pass",
      "AGGR-MGMT-017": "pass",
      "AGGR-MGMT-018": "fail",
      "AGGR-MGMT-019": "skip",
      "AGGR-MGMT-020": "skip",
    });
  });
});

test("authorization_code start detects leaked PKCE verifier", async () => {
  await withFetchSequence([
    jsonResponse({
      management_endpoint: "http://aggregator.example/registration",
      supported_management_flows: ["authorization_code"],
      supported_management_request_formats: ["application/json"],
      version: "1.0.0",
      client_identifier: "http://aggregator.example/client.jsonld",
      transformation_catalog: "http://aggregator.example/transformations",
    }),
    textResponse(415),
    textResponse(400),
    textResponse(400),
    jsonResponse([]),
    jsonResponse({
      aggregator_client_id: "http://aggregator.example/client.jsonld",
      code_challenge: "challenge",
      code_challenge_method: "S256",
      state: "state-123",
      code_verifier: "leaked",
    }, 201),
  ], async () => {
    const results = await runManagementProfile({
      baseUrl: "http://aggregator.example/",
      auth: { mode: "bearer", token: "token" },
      management: {
        lifecycleFlow: "authorization_code",
        authorizationServer: "http://as.example/",
      },
    });

    assert.equal(statuses(results)["AGGR-MGMT-020"], "fail");
  });
});

test("management profile validates authorization_code finish lifecycle when configured", async () => {
  const aggregator = "http://aggregator.example/aggregators/agg-1/";

  await withFetchSequence([
    jsonResponse({
      management_endpoint: "http://aggregator.example/registration",
      supported_management_flows: ["authorization_code"],
      supported_management_request_formats: ["application/json"],
      version: "1.0.0",
      client_identifier: "http://aggregator.example/client.jsonld",
      transformation_catalog: "http://aggregator.example/transformations",
    }),
    textResponse(415),
    textResponse(400),
    textResponse(400),
    jsonResponse([]),
    jsonResponse({
      aggregator_client_id: "http://aggregator.example/client.jsonld",
      code_challenge: "challenge",
      code_challenge_method: "S256",
      state: "state-123",
    }, 201),
    jsonResponse({ aggregator }, 201),
    jsonResponse([aggregator]),
    textResponse(204),
    jsonResponse([]),
  ], async () => {
    const results = await runManagementProfile({
      baseUrl: "http://aggregator.example/",
      auth: { mode: "bearer", token: "token" },
      management: {
        lifecycleFlow: "authorization_code",
        authorizationCode: {
          authorizationServer: "http://as.example/",
          finish: {
            code: "auth-code",
            redirectUri: "http://app.example/callback",
          },
        },
      },
    });

    assert.deepEqual(statuses(results), {
      "AGGR-MGMT-001": "pass",
      "AGGR-MGMT-002": "pass",
      "AGGR-MGMT-003": "pass",
      "AGGR-MGMT-004": "pass",
      "AGGR-MGMT-017": "pass",
      "AGGR-MGMT-018": "pass",
      "AGGR-MGMT-019": "pass",
      "AGGR-MGMT-020": "pass",
      "AGGR-MGMT-026": "pass",
      "AGGR-MGMT-027": "pass",
      "AGGR-MGMT-031": "pass",
      "AGGR-MGMT-028": "pass",
      "AGGR-MGMT-029": "pass",
      "AGGR-MGMT-030": "pass",
    });
  });
});

test("authorization_code finish checks require code and redirect URI", async () => {
  await withFetchSequence([
    jsonResponse({
      management_endpoint: "http://aggregator.example/registration",
      supported_management_flows: ["authorization_code"],
      supported_management_request_formats: ["application/json"],
      version: "1.0.0",
      client_identifier: "http://aggregator.example/client.jsonld",
      transformation_catalog: "http://aggregator.example/transformations",
    }),
    textResponse(415),
    textResponse(400),
    textResponse(400),
    jsonResponse([]),
    jsonResponse({
      aggregator_client_id: "http://aggregator.example/client.jsonld",
      code_challenge: "challenge",
      code_challenge_method: "S256",
      state: "state-123",
    }, 201),
  ], async () => {
    const results = await runManagementProfile({
      baseUrl: "http://aggregator.example/",
      auth: { mode: "bearer", token: "token" },
      management: {
        lifecycleFlow: "authorization_code",
        authorizationCode: {
          authorizationServer: "http://as.example/",
          finish: {},
        },
      },
    });

    assert.equal(statuses(results)["AGGR-MGMT-026"], "fail");
    assert.equal(statuses(results)["AGGR-MGMT-027"], "skip");
  });
});

test("management profile validates device_code start when configured", async () => {
  await withFetchSequence([
    jsonResponse({
      management_endpoint: "http://aggregator.example/registration",
      supported_management_flows: ["device_code"],
      supported_management_request_formats: ["application/json"],
      version: "1.0.0",
      client_identifier: "http://aggregator.example/client.jsonld",
      transformation_catalog: "http://aggregator.example/transformations",
    }),
    textResponse(415),
    textResponse(400),
    textResponse(400),
    jsonResponse([]),
    jsonResponse({
      state: "state-123",
      user_code: "ABCD-EFGH",
      verification_uri: "http://idp.example/device",
      verification_uri_complete: "http://idp.example/device?user_code=ABCD-EFGH",
      expires_in: 600,
      interval: 5,
    }, 201),
  ], async () => {
    const results = await runManagementProfile({
      baseUrl: "http://aggregator.example/",
      auth: { mode: "bearer", token: "token" },
      management: {
        lifecycleFlow: "device_code",
        deviceCode: {
          authorizationServer: "http://as.example/",
        },
      },
    });

    assert.deepEqual(statuses(results), {
      "AGGR-MGMT-001": "pass",
      "AGGR-MGMT-002": "pass",
      "AGGR-MGMT-003": "pass",
      "AGGR-MGMT-004": "pass",
      "AGGR-MGMT-021": "pass",
      "AGGR-MGMT-022": "pass",
      "AGGR-MGMT-023": "pass",
      "AGGR-MGMT-024": "pass",
      "AGGR-MGMT-025": "skip",
    });
  });
});

test("management profile validates pending device_code poll when enabled", async () => {
  await withFetchSequence([
    jsonResponse({
      management_endpoint: "http://aggregator.example/registration",
      supported_management_flows: ["device_code"],
      supported_management_request_formats: ["application/json"],
      version: "1.0.0",
      client_identifier: "http://aggregator.example/client.jsonld",
      transformation_catalog: "http://aggregator.example/transformations",
    }),
    textResponse(415),
    textResponse(400),
    textResponse(400),
    jsonResponse([]),
    jsonResponse({
      state: "state-123",
      user_code: "ABCD-EFGH",
      verification_uri: "http://idp.example/device",
      expires_in: 600,
    }, 201),
    textResponse(202),
  ], async () => {
    const results = await runManagementProfile({
      baseUrl: "http://aggregator.example/",
      auth: { mode: "bearer", token: "token" },
      management: {
        lifecycleFlow: "device_code",
        deviceCode: {
          authorizationServer: "http://as.example/",
          pollPending: true,
        },
      },
    });

    assert.equal(statuses(results)["AGGR-MGMT-025"], "pass");
  });
});

test("management profile validates successful device_code completion lifecycle when configured", async () => {
  const aggregator = "http://aggregator.example/aggregators/device-1/";

  await withFetchSequence([
    jsonResponse({
      management_endpoint: "http://aggregator.example/registration",
      supported_management_flows: ["device_code"],
      supported_management_request_formats: ["application/json"],
      version: "1.0.0",
      client_identifier: "http://aggregator.example/client.jsonld",
      transformation_catalog: "http://aggregator.example/transformations",
    }),
    textResponse(415),
    textResponse(400),
    textResponse(400),
    jsonResponse([]),
    jsonResponse({
      state: "state-123",
      user_code: "ABCD-EFGH",
      verification_uri: "http://idp.example/device",
      expires_in: 600,
    }, 201),
    textResponse(202),
    jsonResponse({ aggregator }, 201),
    jsonResponse([aggregator]),
    textResponse(204),
    jsonResponse([]),
  ], async () => {
    const results = await runManagementProfile({
      baseUrl: "http://aggregator.example/",
      auth: { mode: "bearer", token: "token" },
      management: {
        lifecycleFlow: "device_code",
        deviceCode: {
          authorizationServer: "http://as.example/",
          pollPending: true,
          complete: true,
        },
      },
    });

    assert.deepEqual(statuses(results), {
      "AGGR-MGMT-001": "pass",
      "AGGR-MGMT-002": "pass",
      "AGGR-MGMT-003": "pass",
      "AGGR-MGMT-004": "pass",
      "AGGR-MGMT-021": "pass",
      "AGGR-MGMT-022": "pass",
      "AGGR-MGMT-023": "pass",
      "AGGR-MGMT-024": "pass",
      "AGGR-MGMT-025": "pass",
      "AGGR-MGMT-032": "pass",
      "AGGR-MGMT-033": "pass",
      "AGGR-MGMT-034": "pass",
      "AGGR-MGMT-035": "pass",
      "AGGR-MGMT-036": "pass",
    });
  });
});

test("device_code completion detects leaked device material", async () => {
  const aggregator = "http://aggregator.example/aggregators/device-1/";

  await withFetchSequence([
    jsonResponse({
      management_endpoint: "http://aggregator.example/registration",
      supported_management_flows: ["device_code"],
      supported_management_request_formats: ["application/json"],
      version: "1.0.0",
      client_identifier: "http://aggregator.example/client.jsonld",
      transformation_catalog: "http://aggregator.example/transformations",
    }),
    textResponse(415),
    textResponse(400),
    textResponse(400),
    jsonResponse([]),
    jsonResponse({
      state: "state-123",
      user_code: "ABCD-EFGH",
      verification_uri: "http://idp.example/device",
      expires_in: 600,
    }, 201),
    jsonResponse({ aggregator, device_code: "leaked" }, 201),
    jsonResponse([aggregator]),
    textResponse(204),
    jsonResponse([]),
  ], async () => {
    const results = await runManagementProfile({
      baseUrl: "http://aggregator.example/",
      auth: { mode: "bearer", token: "token" },
      management: {
        lifecycleFlow: "device_code",
        deviceCode: {
          authorizationServer: "http://as.example/",
          complete: true,
        },
      },
    });

    assert.equal(statuses(results)["AGGR-MGMT-033"], "fail");
  });
});

test("management profile validates authorization_code update when configured", async () => {
  const aggregator = "http://aggregator.example/aggregators/agg-1/";

  await withFetchSequence([
    jsonResponse({
      management_endpoint: "http://aggregator.example/registration",
      supported_management_flows: ["authorization_code"],
      supported_management_request_formats: ["application/json"],
      version: "1.0.0",
      client_identifier: "http://aggregator.example/client.jsonld",
      transformation_catalog: "http://aggregator.example/transformations",
    }),
    textResponse(415),
    textResponse(400),
    textResponse(400),
    jsonResponse([aggregator]),
    jsonResponse({
      aggregator_client_id: "http://aggregator.example/client.jsonld",
      code_challenge: "challenge",
      code_challenge_method: "S256",
      state: "state-123",
    }, 201),
    jsonResponse({
      aggregator_client_id: "http://aggregator.example/client.jsonld",
      code_challenge: "update-challenge",
      code_challenge_method: "S256",
      state: "update-state",
    }, 201),
    jsonResponse({ aggregator }, 200),
  ], async () => {
    const results = await runManagementProfile({
      baseUrl: "http://aggregator.example/",
      auth: { mode: "bearer", token: "token" },
      management: {
        lifecycleFlow: "authorization_code",
        authorizationCode: {
          authorizationServer: "http://as.example/",
          update: {
            aggregator,
            code: "replacement-code",
            redirectUri: "http://app.example/callback",
          },
        },
      },
    });

    assert.equal(statuses(results)["AGGR-MGMT-037"], "pass");
    assert.equal(statuses(results)["AGGR-MGMT-038"], "pass");
  });
});

test("management profile validates device_code update when configured", async () => {
  const aggregator = "http://aggregator.example/aggregators/agg-1/";

  await withFetchSequence([
    jsonResponse({
      management_endpoint: "http://aggregator.example/registration",
      supported_management_flows: ["device_code"],
      supported_management_request_formats: ["application/json"],
      version: "1.0.0",
      client_identifier: "http://aggregator.example/client.jsonld",
      transformation_catalog: "http://aggregator.example/transformations",
    }),
    textResponse(415),
    textResponse(400),
    textResponse(400),
    jsonResponse([aggregator]),
    jsonResponse({
      state: "state-123",
      user_code: "ABCD-EFGH",
      verification_uri: "http://idp.example/device",
      expires_in: 600,
    }, 201),
    jsonResponse({
      state: "update-state",
      user_code: "WXYZ-1234",
      verification_uri: "http://idp.example/device",
      expires_in: 600,
    }, 201),
    textResponse(202),
    jsonResponse({ aggregator }, 200),
  ], async () => {
    const results = await runManagementProfile({
      baseUrl: "http://aggregator.example/",
      auth: { mode: "bearer", token: "token" },
      management: {
        lifecycleFlow: "device_code",
        deviceCode: {
          authorizationServer: "http://as.example/",
          update: {
            aggregator,
            pollPending: true,
          },
        },
      },
    });

    assert.equal(statuses(results)["AGGR-MGMT-039"], "pass");
    assert.equal(statuses(results)["AGGR-MGMT-040"], "pass");
  });
});

test("device_code start checks require authorization server config", async () => {
  await withFetchSequence([
    jsonResponse({
      management_endpoint: "http://aggregator.example/registration",
      supported_management_flows: ["device_code"],
      supported_management_request_formats: ["application/json"],
      version: "1.0.0",
      client_identifier: "http://aggregator.example/client.jsonld",
      transformation_catalog: "http://aggregator.example/transformations",
    }),
    textResponse(415),
    textResponse(400),
    textResponse(400),
    jsonResponse([]),
  ], async () => {
    const results = await runManagementProfile({
      baseUrl: "http://aggregator.example/",
      auth: { mode: "bearer", token: "token" },
      management: {
        lifecycleFlow: "device_code",
      },
    });

    assert.deepEqual(statuses(results), {
      "AGGR-MGMT-001": "pass",
      "AGGR-MGMT-002": "pass",
      "AGGR-MGMT-003": "pass",
      "AGGR-MGMT-004": "pass",
      "AGGR-MGMT-021": "pass",
      "AGGR-MGMT-022": "fail",
      "AGGR-MGMT-023": "skip",
      "AGGR-MGMT-024": "skip",
      "AGGR-MGMT-025": "skip",
    });
  });
});

test("device_code start detects leaked device_code", async () => {
  await withFetchSequence([
    jsonResponse({
      management_endpoint: "http://aggregator.example/registration",
      supported_management_flows: ["device_code"],
      supported_management_request_formats: ["application/json"],
      version: "1.0.0",
      client_identifier: "http://aggregator.example/client.jsonld",
      transformation_catalog: "http://aggregator.example/transformations",
    }),
    textResponse(415),
    textResponse(400),
    textResponse(400),
    jsonResponse([]),
    jsonResponse({
      state: "state-123",
      user_code: "ABCD-EFGH",
      verification_uri: "http://idp.example/device",
      expires_in: 600,
      device_code: "leaked",
    }, 201),
  ], async () => {
    const results = await runManagementProfile({
      baseUrl: "http://aggregator.example/",
      auth: { mode: "bearer", token: "token" },
      management: {
        lifecycleFlow: "device_code",
        authorizationServer: "http://as.example/",
      },
    });

    assert.equal(statuses(results)["AGGR-MGMT-024"], "fail");
  });
});

test("management profile runs configured negative management cases", async () => {
  await withFetchSequence([
    jsonResponse({
      management_endpoint: "http://aggregator.example/registration",
      supported_management_flows: ["none", "provision", "authorization_code", "device_code"],
      supported_management_request_formats: ["application/json"],
      version: "1.0.0",
      client_identifier: "http://aggregator.example/client.jsonld",
      transformation_catalog: "http://aggregator.example/transformations",
    }),
    textResponse(415),
    textResponse(400),
    textResponse(400),
    jsonResponse([]),
    textResponse(400),
    textResponse(400),
    textResponse(400),
    textResponse(400),
    textResponse(400),
    textResponse(400),
    textResponse(400),
    textResponse(400),
    textResponse(404),
    textResponse(403),
  ], async () => {
    const results = await runManagementProfile({
      baseUrl: "http://aggregator.example/",
      auth: { mode: "bearer", token: "token" },
      management: {
        negative: {
          noneUpdateAggregator: "http://aggregator.example/aggregators/agg-1/",
          provisionUpdateAggregator: "http://aggregator.example/aggregators/agg-1/",
          authorizationCodeInvalidState: {},
          authorizationCodeMissingCode: {},
          authorizationCodeInvalidRedirectUri: {},
          authorizationCodeInvalidCode: {},
          deviceCodeInvalidState: {},
          invalidAggregator: "not-a-url",
          unknownAggregator: "http://aggregator.example/aggregators/unknown/",
          unauthorizedAggregator: "http://aggregator.example/aggregators/other-user/",
        },
      },
    });

    assert.deepEqual(statuses(results), {
      "AGGR-MGMT-001": "pass",
      "AGGR-MGMT-002": "pass",
      "AGGR-MGMT-003": "pass",
      "AGGR-MGMT-004": "pass",
      "AGGR-MGMT-041": "pass",
      "AGGR-MGMT-042": "pass",
      "AGGR-MGMT-043": "pass",
      "AGGR-MGMT-044": "pass",
      "AGGR-MGMT-045": "pass",
      "AGGR-MGMT-046": "pass",
      "AGGR-MGMT-047": "pass",
      "AGGR-MGMT-048": "pass",
      "AGGR-MGMT-049": "pass",
      "AGGR-MGMT-050": "pass",
    });
  });
});

test("management lifecycle supports form-encoded request bodies", async () => {
  const aggregator = "http://aggregator.example/aggregators/form-1/";
  const seenBodies = [];
  let descriptionSent = false;
  let listCount = 0;

  await withFetchHandler(async (_url, init = {}) => {
    if (!descriptionSent) {
      descriptionSent = true;
      return jsonResponse({
        management_endpoint: "http://aggregator.example/registration",
        supported_management_flows: ["none"],
        supported_management_request_formats: ["application/x-www-form-urlencoded"],
        version: "1.0.0",
        client_identifier: "http://aggregator.example/client.jsonld",
        transformation_catalog: "http://aggregator.example/transformations",
      });
    }

    if (init.method === "POST" || init.method === "DELETE") {
      seenBodies.push({
        contentType: init.headers["content-type"],
        body: init.body,
      });
    }

    if (init.method === "GET") {
      listCount += 1;
      if (listCount === 1) return jsonResponse([]);
      if (listCount === 2) return jsonResponse([aggregator]);
      return jsonResponse([]);
    }
    if (seenBodies.length === 1) return textResponse(415);
    if (seenBodies.length === 2) return jsonResponse({ aggregator }, 201);
    if (seenBodies.length === 3) return textResponse(204);
    return jsonResponse([]);
  }, async () => {
    const results = await runManagementProfile({
      baseUrl: "http://aggregator.example/",
      auth: { mode: "none" },
      management: {
        lifecycleFlow: "none",
      },
    });

    assert.equal(statuses(results)["AGGR-MGMT-006"], "pass");
    assert.equal(seenBodies[1].contentType, "application/x-www-form-urlencoded");
    assert.equal(seenBodies[1].body, "management_flow=none");
    assert.equal(seenBodies[2].contentType, "application/x-www-form-urlencoded");
    assert.equal(seenBodies[2].body, `aggregator=${encodeURIComponent(aggregator)}`);
  });
});

async function withFetchSequence(responses, callback) {
  const originalFetch = globalThis.fetch;
  const remaining = [...responses];
  globalThis.fetch = async () => {
    const response = remaining.shift();
    if (!response) {
      throw new Error("Unexpected fetch call");
    }
    return response;
  };

  try {
    await callback();
    assert.equal(remaining.length, 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
}

async function withFetchHandler(handler, callback) {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = handler;

  try {
    await callback();
  } finally {
    globalThis.fetch = originalFetch;
  }
}

function jsonResponse(body, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: new Headers({ "content-type": "application/json" }),
    text: async () => JSON.stringify(body),
  };
}

function textResponse(status, body = "") {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: new Headers({ "content-type": "text/plain" }),
    text: async () => body,
  };
}

function statuses(results) {
  return Object.fromEntries(results.map((result) => [result.id, result.status]));
}
