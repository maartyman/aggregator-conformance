import { fail, pass, skip } from "../assertions/result.js";
import { parseUmaChallenge } from "../auth/uma.js";
import { request } from "../http/client.js";

export async function runSecurityProfile(config) {
  const resourceUrl = resolveProtectedResourceUrl(config);
  if (!resourceUrl) {
    return [
      skip("AGGR-SEC-001", "No protected resource URL configured for the security profile."),
      skip("AGGR-SEC-002", "No protected resource URL configured for the security profile."),
      skip("AGGR-SEC-003", "No protected resource URL configured for the security profile."),
      skip("AGGR-SEC-004", "No protected resource URL configured for the security profile."),
      skip("AGGR-SEC-005", "No protected resource URL configured for the security profile."),
      skip("AGGR-SEC-006", "No protected resource URL configured for the security profile."),
      skip("AGGR-SEC-007", "No protected resource URL configured for the security profile."),
      skip("AGGR-SEC-008", "No protected resource URL configured for the security profile."),
      skip("AGGR-SEC-009", "No protected resource URL configured for the security profile."),
      skip("AGGR-SEC-010", "No protected resource URL configured for the security profile."),
      skip("AGGR-SEC-011", "No protected resource URL configured for the security profile."),
      skip("AGGR-SEC-012", "No protected resource URL configured for the security profile."),
      skip("AGGR-SEC-013", "No protected resource URL configured for the security profile."),
      skip("AGGR-SEC-014", "No protected resource URL configured for the security profile."),
      skip("AGGR-SEC-015", "No protected resource URL configured for the security profile."),
      skip("AGGR-SEC-016", "No protected resource URL configured for the security profile."),
      skip("AGGR-SEC-017", "No protected resource URL configured for the security profile."),
      skip("AGGR-SEC-018", "No protected resource URL configured for the security profile."),
      skip("AGGR-SEC-019", "No protected resource URL configured for the security profile."),
      skip("AGGR-SEC-020", "No protected resource URL configured for the security profile."),
      skip("AGGR-SEC-021", "No protected resource URL configured for the security profile."),
      skip("AGGR-SEC-022", "No protected resource URL configured for the security profile."),
      skip("AGGR-SEC-023", "No protected resource URL configured for the security profile."),
      skip("AGGR-SEC-024", "No protected resource URL configured for the security profile."),
      skip("AGGR-SEC-025", "No protected resource URL configured for the security profile."),
    ];
  }

  if (!isAbsoluteHttpUrl(resourceUrl)) {
    return [
      fail("AGGR-SEC-001", "Configured protected resource URL must be an absolute HTTP(S) URL.", { resourceUrl }),
      skip("AGGR-SEC-002", "Protected resource URL is invalid."),
      skip("AGGR-SEC-003", "Protected resource URL is invalid."),
      skip("AGGR-SEC-004", "Protected resource URL is invalid."),
      skip("AGGR-SEC-005", "Protected resource URL is invalid."),
      skip("AGGR-SEC-006", "Protected resource URL is invalid."),
      skip("AGGR-SEC-007", "Protected resource URL is invalid."),
      skip("AGGR-SEC-008", "Protected resource URL is invalid."),
      skip("AGGR-SEC-009", "Protected resource URL is invalid."),
      skip("AGGR-SEC-010", "Protected resource URL is invalid."),
      skip("AGGR-SEC-011", "Protected resource URL is invalid."),
      skip("AGGR-SEC-012", "Protected resource URL is invalid."),
      skip("AGGR-SEC-013", "Protected resource URL is invalid."),
      skip("AGGR-SEC-014", "Protected resource URL is invalid."),
      skip("AGGR-SEC-015", "Protected resource URL is invalid."),
      skip("AGGR-SEC-016", "Protected resource URL is invalid."),
      skip("AGGR-SEC-017", "Protected resource URL is invalid."),
      skip("AGGR-SEC-018", "Protected resource URL is invalid."),
      skip("AGGR-SEC-019", "Protected resource URL is invalid."),
      skip("AGGR-SEC-020", "Protected resource URL is invalid."),
      skip("AGGR-SEC-021", "Protected resource URL is invalid."),
      skip("AGGR-SEC-022", "Protected resource URL is invalid."),
      skip("AGGR-SEC-023", "Protected resource URL is invalid."),
      skip("AGGR-SEC-024", "Protected resource URL is invalid."),
      skip("AGGR-SEC-025", "Protected resource URL is invalid."),
    ];
  }

  const missingRptResponse = await request(resourceUrl, {
    headers: {
      accept: "*/*",
    },
  });

  const challenge = parseUmaChallenge(missingRptResponse.headers.get("www-authenticate"));
  const results = [
    pass("AGGR-SEC-001", "Security profile has a protected resource URL to probe."),
    validateMissingRptStatus(missingRptResponse),
    validateUmaChallenge(missingRptResponse),
  ];

  results.push(await validateInvalidBearer(config, resourceUrl));
  results.push(await validateExpiredRpt(config, resourceUrl));
  results.push(await validateInsufficientRpt(config, resourceUrl));
  results.push(await validateValidRpt(config, resourceUrl));

  const authorizationServer = await validateAuthorizationServerMetadata(config, challenge);
  results.push(authorizationServer.result);
  results.push(await validateUmaTicketGrant(config, challenge, authorizationServer.metadata));
  results.push(await validateActiveIntrospection(config, authorizationServer.metadata));
  results.push(await validateInactiveIntrospection(config, authorizationServer.metadata));
  results.push(...await validateDerivationFlows(config, authorizationServer.metadata));
  results.push(...await validateScopeEnforcement(config));
  results.push(...await validateNegativeAuthLab(config, authorizationServer.metadata));

  return results;
}

function validateMissingRptStatus(response) {
  if (response.status === 401) {
    return pass("AGGR-SEC-002", "Missing RPT request returned 401 Unauthorized.");
  }

  return fail("AGGR-SEC-002", `Expected missing RPT request to return 401 Unauthorized, got ${response.status}.`);
}

function validateUmaChallenge(response) {
  const header = response.headers.get("www-authenticate");
  const challenge = parseUmaChallenge(header);

  if (!challenge) {
    return fail("AGGR-SEC-003", "Missing RPT response did not include an UMA WWW-Authenticate challenge.", {
      wwwAuthenticate: header,
    });
  }

  const invalid = [];
  if (!isAbsoluteHttpUrl(challenge.asUri)) invalid.push("as_uri");
  if (!challenge.ticket) invalid.push("ticket");

  if (invalid.length > 0) {
    return fail("AGGR-SEC-003", "UMA WWW-Authenticate challenge is missing required values.", {
      invalid,
      params: challenge.params,
    });
  }

  return pass("AGGR-SEC-003", "Missing RPT response included a valid UMA challenge.");
}

async function validateInvalidBearer(config, resourceUrl) {
  const token = config.security?.invalidToken;
  if (!token) {
    return skip("AGGR-SEC-004", "No security.invalidToken configured.");
  }

  const response = await request(resourceUrl, {
    auth: { mode: "bearer", token },
    headers: { accept: "*/*" },
  });

  if (response.status === 401 || response.status === 403) {
    return pass("AGGR-SEC-004", "Explicitly invalid bearer token was rejected.");
  }

  return fail("AGGR-SEC-004", `Expected invalid bearer token to be rejected with 401 or 403, got ${response.status}.`);
}

async function validateExpiredRpt(config, resourceUrl) {
  const token = config.security?.expiredRpt;
  if (!token) {
    return skip("AGGR-SEC-008", "No security.expiredRpt configured.");
  }

  const response = await request(resourceUrl, {
    auth: { mode: "bearer", token },
    headers: { accept: "*/*" },
  });

  if (response.status === 401 || response.status === 403) {
    return pass("AGGR-SEC-008", "Expired RPT was rejected.");
  }

  return fail("AGGR-SEC-008", `Expected expired RPT to be rejected with 401 or 403, got ${response.status}.`);
}

async function validateInsufficientRpt(config, resourceUrl) {
  const token = config.security?.insufficientRpt;
  if (!token) {
    return skip("AGGR-SEC-009", "No security.insufficientRpt configured.");
  }

  const response = await request(resourceUrl, {
    auth: { mode: "bearer", token },
    headers: { accept: "*/*" },
  });

  if (response.status === 403) {
    return pass("AGGR-SEC-009", "Insufficient-scope RPT was rejected with 403 Forbidden.");
  }

  return fail("AGGR-SEC-009", `Expected insufficient-scope RPT to be rejected with 403, got ${response.status}.`);
}

async function validateValidRpt(config, resourceUrl) {
  const token = config.security?.validRpt ?? tokenFromEnv(config.security?.validRptEnv);
  if (!token) {
    return skip("AGGR-SEC-005", "No security.validRpt or security.validRptEnv configured.");
  }

  const response = await request(resourceUrl, {
    auth: { mode: "bearer", token },
    headers: { accept: "*/*" },
  });

  if (response.status >= 200 && response.status < 300) {
    return pass("AGGR-SEC-005", "Configured valid RPT accessed the protected resource.");
  }

  return fail("AGGR-SEC-005", `Expected configured valid RPT to return 2xx, got ${response.status}.`);
}

async function validateAuthorizationServerMetadata(config, challenge) {
  const metadataUrl = resolveUmaMetadataUrl(config, challenge);
  const explicitMetadata = isAbsoluteHttpUrl(config.security?.umaMetadataUrl);
  if (!shouldRunAuthLab(config) && !explicitMetadata) {
    return {
      result: skip("AGGR-SEC-006", "No security.authLab.enabled or UMA metadata endpoint configured."),
    };
  }
  if (!metadataUrl) {
    return {
      result: skip("AGGR-SEC-006", "UMA challenge did not provide an as_uri and no UMA metadata endpoint is configured."),
    };
  }

  const response = await request(metadataUrl, {
    headers: { accept: "application/json, */*;q=0.1" },
  });

  if (response.status !== 200 || !isObject(response.body)) {
    return {
      result: fail("AGGR-SEC-006", `Expected UMA metadata to return a JSON object with 200 OK, got ${response.status}.`),
    };
  }

  const tokenEndpoint = response.body.token_endpoint ?? config.security?.tokenEndpoint;
  const introspectionEndpoint = response.body.introspection_endpoint ?? config.security?.introspectionEndpoint;
  const invalid = [];
  if (!isAbsoluteHttpUrl(tokenEndpoint)) invalid.push("token_endpoint");
  if (!isAbsoluteHttpUrl(introspectionEndpoint)) invalid.push("introspection_endpoint");

  if (invalid.length > 0) {
    return {
      result: fail("AGGR-SEC-006", "UMA metadata is missing usable endpoints.", { invalid }),
      metadata: response.body,
    };
  }

  return {
    result: pass("AGGR-SEC-006", "UMA Authorization Server metadata exposed token and introspection endpoints."),
    metadata: response.body,
  };
}

async function resolveUpstreamAuthorizationServerMetadata(config, fallbackMetadata) {
  const metadataUrl = config.security?.derivation?.upstreamUmaMetadataUrl;
  if (!isAbsoluteHttpUrl(metadataUrl)) return fallbackMetadata;

  const response = await request(metadataUrl, {
    headers: { accept: "application/json, */*;q=0.1" },
  });

  if (response.status !== 200 || !isObject(response.body)) return fallbackMetadata;
  return response.body;
}

async function validateUmaTicketGrant(config, challenge, metadata) {
  if (!shouldRunAuthLab(config)) {
    return skip("AGGR-SEC-007", "security.authLab.enabled is not set.");
  }
  if (!challenge?.ticket) {
    return skip("AGGR-SEC-007", "No UMA challenge ticket is available.");
  }

  const tokenEndpoint = config.security?.tokenEndpoint ?? metadata?.token_endpoint;
  if (!isAbsoluteHttpUrl(tokenEndpoint)) {
    return skip("AGGR-SEC-007", "No token endpoint is available for the UMA ticket grant.");
  }

  const response = await requestForm(tokenEndpoint, {
    grant_type: "urn:ietf:params:oauth:grant-type:uma-ticket",
    ticket: challenge.ticket,
    claim_token: config.security?.authLab?.claimToken ?? config.security?.managementAccessToken ?? "management-access-token",
  });

  if (response.status !== 200 || !isObject(response.body)) {
    return fail("AGGR-SEC-007", `Expected UMA ticket grant to return a JSON object with 200 OK, got ${response.status}.`);
  }

  if (typeof response.body.access_token !== "string" || response.body.access_token.length === 0) {
    return fail("AGGR-SEC-007", "UMA ticket grant response did not include an access_token.");
  }

  return pass("AGGR-SEC-007", "UMA ticket grant returned an RPT.");
}

async function validateActiveIntrospection(config, metadata) {
  const token = config.security?.validRpt ?? tokenFromEnv(config.security?.validRptEnv);
  if (!token) {
    return skip("AGGR-SEC-010", "No valid RPT configured for introspection.");
  }

  const introspectionEndpoint = config.security?.introspectionEndpoint ?? metadata?.introspection_endpoint;
  if (!isAbsoluteHttpUrl(introspectionEndpoint)) {
    return skip("AGGR-SEC-010", "No introspection endpoint is configured.");
  }

  const response = await requestForm(introspectionEndpoint, { token });
  if (response.status !== 200 || !isObject(response.body)) {
    return fail("AGGR-SEC-010", `Expected introspection to return a JSON object with 200 OK, got ${response.status}.`);
  }

  if (response.body.active === true) {
    return pass("AGGR-SEC-010", "Introspection reported the valid RPT as active.");
  }

  return fail("AGGR-SEC-010", "Introspection did not report the valid RPT as active.", {
    active: response.body.active,
  });
}

async function validateInactiveIntrospection(config, metadata) {
  const token = config.security?.expiredRpt ?? config.security?.invalidToken;
  if (!token) {
    return skip("AGGR-SEC-011", "No invalid or expired RPT configured for introspection.");
  }

  const introspectionEndpoint = config.security?.introspectionEndpoint ?? metadata?.introspection_endpoint;
  if (!isAbsoluteHttpUrl(introspectionEndpoint)) {
    return skip("AGGR-SEC-011", "No introspection endpoint is configured.");
  }

  const response = await requestForm(introspectionEndpoint, { token });
  if (response.status !== 200 || !isObject(response.body)) {
    return fail("AGGR-SEC-011", `Expected introspection to return a JSON object with 200 OK, got ${response.status}.`);
  }

  if (response.body.active === false) {
    return pass("AGGR-SEC-011", "Introspection reported the invalid or expired RPT as inactive.");
  }

  return fail("AGGR-SEC-011", "Introspection did not report the invalid or expired RPT as inactive.", {
    active: response.body.active,
  });
}

async function validateDerivationFlows(config, metadata) {
  if (config.security?.derivation?.enabled !== true) {
    return [
      skip("AGGR-SEC-012", "security.derivation.enabled is not set."),
      skip("AGGR-SEC-013", "security.derivation.enabled is not set."),
      skip("AGGR-SEC-014", "security.derivation.enabled is not set."),
      skip("AGGR-SEC-015", "security.derivation.enabled is not set."),
      skip("AGGR-SEC-016", "security.derivation.enabled is not set."),
    ];
  }

  const upstreamMetadata = await resolveUpstreamAuthorizationServerMetadata(config, metadata);
  const tokenEndpoint = config.security?.derivation?.upstreamTokenEndpoint
    ?? upstreamMetadata?.token_endpoint
    ?? config.security?.tokenEndpoint
    ?? metadata?.token_endpoint;
  const derivedTokenEndpoint = config.security?.tokenEndpoint ?? metadata?.token_endpoint;
  if (!isAbsoluteHttpUrl(tokenEndpoint)) {
    return [
      skip("AGGR-SEC-012", "No token endpoint is available for derivation checks."),
      skip("AGGR-SEC-013", "No token endpoint is available for derivation checks."),
      skip("AGGR-SEC-014", "No token endpoint is available for derivation checks."),
      skip("AGGR-SEC-015", "No token endpoint is available for derivation checks."),
      skip("AGGR-SEC-016", "No token endpoint is available for derivation checks."),
    ];
  }
  if (!isAbsoluteHttpUrl(derivedTokenEndpoint)) {
    return [
      skip("AGGR-SEC-012", "No Aggregator Authorization Server token endpoint is available for derivation checks."),
      skip("AGGR-SEC-013", "No Aggregator Authorization Server token endpoint is available for derivation checks."),
      skip("AGGR-SEC-014", "No Aggregator Authorization Server token endpoint is available for derivation checks."),
      skip("AGGR-SEC-015", "No Aggregator Authorization Server token endpoint is available for derivation checks."),
      skip("AGGR-SEC-016", "No Aggregator Authorization Server token endpoint is available for derivation checks."),
    ];
  }

  const configDerivation = config.security.derivation;
  const upstreamNeedInfo = await requestForm(tokenEndpoint, {
    grant_type: "urn:ietf:params:oauth:grant-type:uma-ticket",
    ticket: configDerivation.upstreamTicket ?? "derivation-ticket",
    scope: "urn:knows:uma:scopes:derivation-creation",
    claim_token: configDerivation.managementAccessToken ?? config.security?.managementAccessToken ?? "management-access-token",
    claim_token_format: "http://openid.net/specs/openid-connect-core-1_0.html#IDToken",
  });
  const upstreamNeedInfoResult = validateTransformationNeedInfo(upstreamNeedInfo);

  const upstreamTicket = isObject(upstreamNeedInfo.body) && typeof upstreamNeedInfo.body.ticket === "string"
    ? upstreamNeedInfo.body.ticket
    : configDerivation.upstreamContinuationTicket ?? "derivation-ticket-2";
  const derivationResponse = await requestForm(tokenEndpoint, {
    grant_type: "urn:ietf:params:oauth:grant-type:uma-ticket",
    ticket: upstreamTicket,
    scope: "urn:knows:uma:scopes:derivation-creation",
    claim_token: configDerivation.transformationClaimToken ?? "@prefix aggr: <https://spec.knows.idlab.ugent.be/aggregator-protocol/latest/#> .",
    claim_token_format: configDerivation.transformationClaimFormat ?? "http://www.w3.org/ns/formats/Turtle",
    ...(configDerivation.derivationResourceId ? { derivation_resource_id: configDerivation.derivationResourceId } : {}),
  });
  const derivationResult = validateDerivationCreationResponse(derivationResponse);

  const managementResult = await validateManagementAccessToken(config, upstreamMetadata, derivationResponse);

  const derivedNeedInfo = await requestForm(derivedTokenEndpoint, {
    grant_type: "urn:ietf:params:oauth:grant-type:uma-ticket",
    ticket: configDerivation.derivedResourceTicket ?? "derived-resource-ticket",
    claim_token: configDerivation.clientClaimToken ?? "client-id-token",
    claim_token_format: "http://openid.net/specs/openid-connect-core-1_0.html#IDToken",
  });
  const derivedNeedInfoResult = validateDerivationAccessNeedInfo(derivedNeedInfo);

  const derivedTicket = isObject(derivedNeedInfo.body) && typeof derivedNeedInfo.body.ticket === "string"
    ? derivedNeedInfo.body.ticket
    : configDerivation.derivedResourceContinuationTicket ?? "derived-resource-ticket-2";
  const upstreamAccessToken = isObject(derivationResponse.body) && typeof derivationResponse.body.access_token === "string"
    ? derivationResponse.body.access_token
    : configDerivation.upstreamAccessToken ?? "upstream-access-token";
  const derivedRpt = await requestForm(derivedTokenEndpoint, {
    grant_type: "urn:ietf:params:oauth:grant-type:uma-ticket",
    ticket: derivedTicket,
    claim_token: upstreamAccessToken,
    claim_token_format: "urn:ietf:params:oauth:token-type:access_token",
  });
  const derivedRptResult = validateDerivedRptResponse(derivedRpt);

  return [
    upstreamNeedInfoResult,
    derivationResult,
    derivedNeedInfoResult,
    derivedRptResult,
    managementResult,
  ];
}

async function validateManagementAccessToken(config, metadata, derivationResponse) {
  if (!isObject(derivationResponse.body)) {
    return skip("AGGR-SEC-016", "Skipping management_access_token check because derivation creation failed.");
  }

  const derivationResourceId = derivationResponse.body.derivation_resource_id;
  const managementToken = extractManagementAccessToken(derivationResponse.body.management_access_token);
  const registrationEndpoint = config.security?.derivation?.resourceRegistrationEndpoint
    ?? metadata?.resource_registration_endpoint;

  if (!isAbsoluteHttpUrl(registrationEndpoint)) {
    return skip("AGGR-SEC-016", "No resource registration endpoint is available.");
  }
  if (typeof derivationResourceId !== "string" || derivationResourceId.length === 0 || !managementToken) {
    return skip("AGGR-SEC-016", "No derivation_resource_id or management_access_token is available.");
  }

  const response = await request(new URL(encodeURIComponent(derivationResourceId), ensureTrailingSlash(registrationEndpoint)).href, {
    auth: { mode: "bearer", token: managementToken },
    headers: { accept: "application/json, */*;q=0.1" },
  });

  if (response.status !== 200 || !isObject(response.body)) {
    return fail("AGGR-SEC-016", `Expected derivation resource inspection to return JSON with 200 OK, got ${response.status}.`);
  }

  if (response.body.derivation_resource_id === derivationResourceId || response.body.resource_id === derivationResourceId) {
    return pass("AGGR-SEC-016", "management_access_token inspected the linked derivation_resource_id resource.");
  }

  return fail("AGGR-SEC-016", "Derivation resource inspection did not identify the linked derivation_resource_id.", {
    derivationResourceId,
    body: response.body,
  });
}

async function validateScopeEnforcement(config) {
  const scope = config.security?.scopeEnforcement;
  if (scope?.enabled !== true) {
    return [
      skip("AGGR-SEC-017", "security.scopeEnforcement.enabled is not set."),
      skip("AGGR-SEC-018", "security.scopeEnforcement.enabled is not set."),
      skip("AGGR-SEC-019", "security.scopeEnforcement.enabled is not set."),
      skip("AGGR-SEC-020", "security.scopeEnforcement.enabled is not set."),
    ];
  }

  const collectionUrl = scope.collectionUrl ?? config.serviceCollectionUrl;
  if (!isAbsoluteHttpUrl(collectionUrl)) {
    return [
      fail("AGGR-SEC-017", "Scope enforcement requires an absolute service collection URL.", { collectionUrl }),
      skip("AGGR-SEC-018", "No valid service collection URL is available."),
      skip("AGGR-SEC-019", "No valid service collection URL is available."),
      skip("AGGR-SEC-020", "No valid service collection URL is available."),
    ];
  }

  const noScopeRpt = scope.noScopeRpt ?? config.security?.insufficientRpt ?? "no-scope-rpt";
  const readRpt = scope.readRpt ?? "read-rpt";
  const createRpt = scope.createRpt ?? "create-rpt";
  const updateRpt = scope.updateRpt ?? "update-rpt";
  const deleteRpt = scope.deleteRpt ?? "delete-rpt";
  const body = scope.serviceRequestBody ?? "@prefix aggr: <https://spec.knows.idlab.ugent.be/aggregator-protocol/latest/#> .";
  const contentType = scope.contentType ?? "text/turtle";

  const readDenied = await request(collectionUrl, {
    auth: { mode: "bearer", token: noScopeRpt },
    headers: { accept: "text/turtle, application/json, */*;q=0.1" },
  });
  const readAllowed = await request(collectionUrl, {
    auth: { mode: "bearer", token: readRpt },
    headers: { accept: "text/turtle, application/json, */*;q=0.1" },
  });

  const createDenied = await request(collectionUrl, {
    method: "POST",
    auth: { mode: "bearer", token: readRpt },
    headers: {
      accept: "application/json, text/turtle, */*;q=0.1",
      "content-type": contentType,
    },
    body,
  });
  const createAllowed = await request(collectionUrl, {
    method: "POST",
    auth: { mode: "bearer", token: createRpt },
    headers: {
      accept: "application/json, text/turtle, */*;q=0.1",
      "content-type": contentType,
    },
    body,
  });

  const serviceUrl = absoluteLocationOrConfigured(createAllowed.headers.get("location"), scope.serviceUrl);
  if (!isAbsoluteHttpUrl(serviceUrl)) {
    return [
      validateScopedOperation("AGGR-SEC-017", readDenied, readAllowed, "read", 200),
      validateScopedOperation("AGGR-SEC-018", createDenied, createAllowed, "create", 201),
      skip("AGGR-SEC-019", "No service URL is available for update scope enforcement."),
      skip("AGGR-SEC-020", "No service URL is available for delete scope enforcement."),
    ];
  }

  const updateMethod = scope.updateMethod ?? "PATCH";
  const updateContentType = scope.updateContentType ?? "application/merge-patch+json";
  const updateBody = scope.updateBody ?? "{}";
  const updateDenied = await request(serviceUrl, {
    method: updateMethod,
    auth: { mode: "bearer", token: readRpt },
    headers: {
      accept: "application/json, text/turtle, */*;q=0.1",
      "content-type": updateContentType,
    },
    body: updateBody,
  });
  const updateAllowed = await request(serviceUrl, {
    method: updateMethod,
    auth: { mode: "bearer", token: updateRpt },
    headers: {
      accept: "application/json, text/turtle, */*;q=0.1",
      "content-type": updateContentType,
    },
    body: updateBody,
  });

  const deleteDenied = await request(serviceUrl, {
    method: "DELETE",
    auth: { mode: "bearer", token: readRpt },
    headers: { accept: "application/json, */*;q=0.1" },
  });
  const deleteAllowed = await request(serviceUrl, {
    method: "DELETE",
    auth: { mode: "bearer", token: deleteRpt },
    headers: { accept: "application/json, */*;q=0.1" },
  });

  return [
    validateScopedOperation("AGGR-SEC-017", readDenied, readAllowed, "read", 200),
    validateScopedOperation("AGGR-SEC-018", createDenied, createAllowed, "create", 201),
    validateScopedOperation("AGGR-SEC-019", updateDenied, updateAllowed, "update", 200),
    validateScopedOperation("AGGR-SEC-020", deleteDenied, deleteAllowed, "delete", 204),
  ];
}

async function validateNegativeAuthLab(config, metadata) {
  if (config.security?.authLab?.negative !== true) {
    return [
      skip("AGGR-SEC-021", "security.authLab.negative is not set."),
      skip("AGGR-SEC-022", "security.authLab.negative is not set."),
      skip("AGGR-SEC-023", "security.authLab.negative is not set."),
      skip("AGGR-SEC-024", "security.authLab.negative is not set."),
      skip("AGGR-SEC-025", "security.authLab.negative is not set."),
    ];
  }

  const upstreamMetadata = await resolveUpstreamAuthorizationServerMetadata(config, metadata);
  const tokenEndpoint = config.security?.tokenEndpoint ?? metadata?.token_endpoint;
  const upstreamTokenEndpoint = config.security?.derivation?.upstreamTokenEndpoint
    ?? upstreamMetadata?.token_endpoint
    ?? tokenEndpoint;
  const registrationEndpoint = config.security?.derivation?.resourceRegistrationEndpoint
    ?? upstreamMetadata?.resource_registration_endpoint
    ?? metadata?.resource_registration_endpoint;

  const results = [];
  if (!isAbsoluteHttpUrl(tokenEndpoint)) {
    results.push(
      skip("AGGR-SEC-021", "No token endpoint is available for negative auth-lab checks."),
      skip("AGGR-SEC-022", "No token endpoint is available for negative auth-lab checks."),
      skip("AGGR-SEC-023", "No token endpoint is available for negative auth-lab checks."),
    );
  } else {
    const invalidTicket = await requestForm(tokenEndpoint, {
      grant_type: "urn:ietf:params:oauth:grant-type:uma-ticket",
      ticket: config.security?.authLab?.invalidTicket ?? "__aggregator_conformance_invalid_ticket__",
    });
    results.push(validateRejectedTokenRequest("AGGR-SEC-021", invalidTicket, "Invalid UMA ticket"));

    const badTransformationClaim = await requestForm(upstreamTokenEndpoint, {
      grant_type: "urn:ietf:params:oauth:grant-type:uma-ticket",
      ticket: config.security?.derivation?.upstreamContinuationTicket ?? "derivation-ticket-2",
      scope: "urn:knows:uma:scopes:derivation-creation",
      claim_token: "",
      claim_token_format: "http://www.w3.org/ns/formats/Turtle",
    });
    results.push(validateRejectedTokenRequest("AGGR-SEC-022", badTransformationClaim, "Invalid transformation-description claim"));

    const badDerivedClaim = await requestForm(tokenEndpoint, {
      grant_type: "urn:ietf:params:oauth:grant-type:uma-ticket",
      ticket: config.security?.derivation?.derivedResourceContinuationTicket ?? "derived-resource-ticket-2",
      claim_token: "__aggregator_conformance_invalid_upstream_access_token__",
      claim_token_format: "urn:ietf:params:oauth:token-type:access_token",
    });
    results.push(validateRejectedTokenRequest("AGGR-SEC-023", badDerivedClaim, "Invalid upstream access token claim"));
  }

  if (!isAbsoluteHttpUrl(registrationEndpoint)) {
    results.push(
      skip("AGGR-SEC-024", "No resource registration endpoint is available for negative auth-lab checks."),
      skip("AGGR-SEC-025", "No resource registration endpoint is available for negative auth-lab checks."),
    );
    return results;
  }

  const derivationResourceId = config.security?.derivation?.derivationResourceId ?? "handle-id-1";
  const invalidManagementAccess = await request(
    new URL(encodeURIComponent(derivationResourceId), ensureTrailingSlash(registrationEndpoint)).href,
    {
      auth: {
        mode: "bearer",
        token: config.security?.authLab?.invalidManagementAccessToken ?? "__aggregator_conformance_invalid_management_token__",
      },
      headers: { accept: "application/json, */*;q=0.1" },
    },
  );
  if (invalidManagementAccess.status === 401 || invalidManagementAccess.status === 403) {
    results.push(pass("AGGR-SEC-024", "Invalid management_access_token could not inspect the derivation resource."));
  } else {
    results.push(fail(
      "AGGR-SEC-024",
      `Expected invalid management_access_token to return 401 or 403, got ${invalidManagementAccess.status}.`,
    ));
  }

  const managementToken = config.security?.managementAccessToken
    ?? config.security?.derivation?.managementAccessToken
    ?? "management-access-token";
  const create = await request(registrationEndpoint, {
    method: "POST",
    auth: { mode: "bearer", token: managementToken },
    headers: {
      accept: "application/json, */*;q=0.1",
      "content-type": "application/json",
    },
    body: JSON.stringify({ resource_scopes: ["urn:knows:uma:scopes:read"] }),
  });
  if (create.status === 401 || create.status === 403) {
    results.push(pass("AGGR-SEC-025", "management_access_token could not create unrelated resource registrations."));
  } else {
    results.push(fail("AGGR-SEC-025", `Expected management_access_token resource creation to return 401 or 403, got ${create.status}.`));
  }

  return results;
}

function validateTransformationNeedInfo(response) {
  if (response.status !== 400 || !isObject(response.body) || response.body.error !== "need_info") {
    return fail("AGGR-SEC-012", `Expected upstream derivation request to return UMA need_info with 400, got ${response.status}.`);
  }

  const claim = findRequiredClaim(response.body, "https://spec.knows.idlab.ugent.be/aggregator-protocol/latest/#transformation-description");
  if (!claim) {
    return fail("AGGR-SEC-012", "need_info response did not request a transformation-description claim.", {
      required_claims: response.body.required_claims,
    });
  }

  if (!claimFormats(claim).includes("http://www.w3.org/ns/formats/Turtle")) {
    return fail("AGGR-SEC-012", "transformation-description claim did not allow Turtle claim_token_format.", {
      claim,
    });
  }

  return pass("AGGR-SEC-012", "Upstream Authorization Server requested a transformation-description claim.");
}

function validateDerivationCreationResponse(response) {
  if (response.status !== 200 || !isObject(response.body)) {
    return fail("AGGR-SEC-013", `Expected derivation-creation token response to return JSON with 200 OK, got ${response.status}.`);
  }

  const invalid = [];
  if (typeof response.body.access_token !== "string" || response.body.access_token.length === 0) invalid.push("access_token");
  if (typeof response.body.derivation_resource_id !== "string" || response.body.derivation_resource_id.length === 0) {
    invalid.push("derivation_resource_id");
  }
  if (!extractManagementAccessToken(response.body.management_access_token)) invalid.push("management_access_token");

  if (invalid.length > 0) {
    return fail("AGGR-SEC-013", "Derivation-creation token response is missing required members.", { invalid });
  }

  return pass("AGGR-SEC-013", "Derivation-creation token response included derivation_resource_id and management_access_token.");
}

function validateDerivationAccessNeedInfo(response) {
  if (response.status !== 400 || !isObject(response.body) || response.body.error !== "need_info") {
    return fail("AGGR-SEC-014", `Expected derived-resource request to return UMA need_info with 400, got ${response.status}.`);
  }

  const claim = findRequiredClaim(response.body, "https://spec.knows.idlab.ugent.be/aggregator-protocol/latest/#derivation-access");
  if (!claim) {
    return fail("AGGR-SEC-014", "need_info response did not request a derivation-access claim.", {
      required_claims: response.body.required_claims,
    });
  }

  const invalid = [];
  if (!claimFormats(claim).includes("urn:ietf:params:oauth:token-type:access_token")) invalid.push("claim_token_format");
  if (!isAbsoluteHttpUrl(claim.issuer)) invalid.push("issuer");
  if (typeof claim.derivation_resource_id !== "string" || claim.derivation_resource_id.length === 0) {
    invalid.push("derivation_resource_id");
  }
  if (!Array.isArray(claim.resource_scopes) || claim.resource_scopes.length === 0) invalid.push("resource_scopes");

  if (invalid.length > 0) {
    return fail("AGGR-SEC-014", "derivation-access claim request is missing required metadata.", { invalid, claim });
  }

  return pass("AGGR-SEC-014", "Aggregator Authorization Server requested derivation-access claims.");
}

function validateDerivedRptResponse(response) {
  if (response.status !== 200 || !isObject(response.body)) {
    return fail("AGGR-SEC-015", `Expected upstream access token claim exchange to return JSON with 200 OK, got ${response.status}.`);
  }

  if (typeof response.body.access_token !== "string" || response.body.access_token.length === 0) {
    return fail("AGGR-SEC-015", "Upstream access token claim exchange did not return an access_token.");
  }

  return pass("AGGR-SEC-015", "Upstream access token claim exchanged for a derived-resource RPT.");
}

function validateScopedOperation(id, denied, allowed, scope, expectedAllowedStatus) {
  if (denied.status !== 401 && denied.status !== 403) {
    return fail(id, `Expected ${scope} operation without ${scope} scope to return 401 or 403, got ${denied.status}.`);
  }

  if (expectedAllowedStatus === 204) {
    if (allowed.status === 200 || allowed.status === 204) {
      return pass(id, `${scope} operation enforced scope and allowed the ${scope}-scoped RPT.`);
    }
    return fail(id, `Expected ${scope}-scoped RPT to return 200 or 204, got ${allowed.status}.`);
  }

  if (allowed.status === expectedAllowedStatus) {
    return pass(id, `${scope} operation enforced scope and allowed the ${scope}-scoped RPT.`);
  }

  return fail(id, `Expected ${scope}-scoped RPT to return ${expectedAllowedStatus}, got ${allowed.status}.`);
}

function validateRejectedTokenRequest(id, response, label) {
  if (response.status === 400 || response.status === 401 || response.status === 403) {
    return pass(id, `${label} was rejected by the token endpoint.`);
  }

  return fail(id, `Expected ${label} to be rejected with 400, 401, or 403, got ${response.status}.`);
}

function absoluteLocationOrConfigured(location, configured) {
  if (isAbsoluteHttpUrl(location)) return location;
  return configured;
}

function resolveProtectedResourceUrl(config) {
  return config.security?.protectedResourceUrl
    ?? config.security?.resourceUrl
    ?? config.serviceOutputUrl
    ?? config.serviceCollectionUrl
    ?? config.aggregatorUrl
    ?? config.instance?.aggregatorUrl;
}

function resolveUmaMetadataUrl(config, challenge) {
  if (isAbsoluteHttpUrl(config.security?.umaMetadataUrl)) return config.security.umaMetadataUrl;
  if (!isAbsoluteHttpUrl(challenge?.asUri)) return undefined;
  return new URL("/.well-known/uma2-configuration", challenge.asUri).href;
}

function shouldRunAuthLab(config) {
  return config.security?.authLab?.enabled === true || config.security?.validateAuthorizationServer === true;
}

function requestForm(url, body) {
  return request(url, {
    method: "POST",
    headers: {
      accept: "application/json, */*;q=0.1",
      "content-type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams(body).toString(),
  });
}

function findRequiredClaim(body, claimType) {
  if (!Array.isArray(body.required_claims)) return undefined;
  return body.required_claims.find((claim) => isObject(claim) && claim.claim_type === claimType);
}

function claimFormats(claim) {
  if (Array.isArray(claim.claim_token_format)) return claim.claim_token_format;
  if (typeof claim.claim_token_format === "string") return [claim.claim_token_format];
  return [];
}

function extractManagementAccessToken(value) {
  if (typeof value === "string" && value.length > 0) return value;
  if (isObject(value) && typeof value.access_token === "string" && value.access_token.length > 0) {
    return value.access_token;
  }
  return undefined;
}

function ensureTrailingSlash(value) {
  return value.endsWith("/") ? value : `${value}/`;
}

function tokenFromEnv(envName) {
  return envName ? process.env[envName] : undefined;
}

function isAbsoluteHttpUrl(value) {
  if (typeof value !== "string") return false;
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

function isObject(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
