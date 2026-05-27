import { fail, pass, skip } from "../assertions/result.js";
import { hasUsableBearerAuth, request, requestJson, requestJsonBody } from "../http/client.js";

export async function runManagementProfile(config) {
  const descriptionResponse = await requestJson(config.baseUrl, { auth: config.auth });
  if (!descriptionResponse.ok || !isObject(descriptionResponse.body)) {
    return [
      fail(
        "AGGR-MGMT-000",
        "Cannot run management profile because the server description could not be loaded as JSON.",
        { status: descriptionResponse.status },
      ),
    ];
  }

  const description = descriptionResponse.body;
  if (!isAbsoluteHttpUrl(description.management_endpoint)) {
    return [
      fail("AGGR-MGMT-000", "Cannot run management profile without an absolute management_endpoint."),
    ];
  }

  const formats = Array.isArray(description.supported_management_request_formats)
    ? description.supported_management_request_formats
    : [];
  const flows = Array.isArray(description.supported_management_flows)
    ? description.supported_management_flows
    : [];

  const results = [
    await checkUnsupportedMediaType(description.management_endpoint, formats, config),
    await checkMalformedJson(description.management_endpoint, formats, flows, config),
    await checkInvalidManagementFlow(description.management_endpoint, formats, flows, config),
    await checkManagementList(description.management_endpoint, config),
  ];

  if (config.management?.lifecycleFlow === "none") {
    results.push(...await runNoneLifecycle(description.management_endpoint, formats, flows, config));
  }
  if (config.management?.lifecycleFlow === "provision") {
    results.push(...await runProvisionLifecycle(description.management_endpoint, formats, flows, config));
  }
  if (config.management?.lifecycleFlow === "authorization_code") {
    results.push(...await runAuthorizationCodeStart(description.management_endpoint, formats, flows, config));
  }
  if (config.management?.lifecycleFlow === "device_code") {
    results.push(...await runDeviceCodeStart(description.management_endpoint, formats, flows, config));
  }
  results.push(...await runManagementNegatives(description.management_endpoint, formats, config));

  return results;
}

async function checkUnsupportedMediaType(endpoint, formats, config) {
  const unsupportedType = "application/octet-stream";
  if (formats.includes(unsupportedType)) {
    return skip("AGGR-MGMT-001", `${unsupportedType} is advertised as supported, so this negative check is not applicable.`);
  }

  const response = await request(endpoint, {
    method: "POST",
    auth: config.auth,
    headers: {
      accept: "application/json, */*;q=0.1",
      "content-type": unsupportedType,
    },
    body: "invalid",
  });

  if (response.status === 415) {
    return pass("AGGR-MGMT-001", "Unsupported request format returned 415 Unsupported Media Type.");
  }

  if (isAuthStatus(response.status) && !hasUsableBearerAuth(config.auth)) {
    return skip(
      "AGGR-MGMT-001",
      "Management endpoint requires authentication before content-type validation can be observed.",
      { status: response.status },
    );
  }

  return fail("AGGR-MGMT-001", `Expected 415 Unsupported Media Type, got ${response.status}.`);
}

async function checkMalformedJson(endpoint, formats, flows, config) {
  if (!formats.includes("application/json")) {
    return skip("AGGR-MGMT-002", "application/json is not advertised for management requests.");
  }

  if (!canProbeWithoutCreating(flows, config.auth)) {
    return skip("AGGR-MGMT-002", "No bearer token is configured for this protected management endpoint.");
  }

  const response = await request(endpoint, {
    method: "POST",
    auth: config.auth,
    headers: {
      accept: "application/json, */*;q=0.1",
      "content-type": "application/json",
    },
    body: "{",
  });

  if (response.status === 400) {
    return pass("AGGR-MGMT-002", "Malformed JSON returned 400 Bad Request.");
  }

  return fail("AGGR-MGMT-002", `Expected 400 Bad Request for malformed JSON, got ${response.status}.`);
}

async function checkInvalidManagementFlow(endpoint, formats, flows, config) {
  if (!formats.includes("application/json")) {
    return skip("AGGR-MGMT-003", "application/json is not advertised for management requests.");
  }

  if (!canProbeWithoutCreating(flows, config.auth)) {
    return skip("AGGR-MGMT-003", "No bearer token is configured for this protected management endpoint.");
  }

  const response = await requestJsonBody(endpoint, {
    auth: config.auth,
    body: { management_flow: "__aggregator_conformance_invalid__" },
  });

  if (response.status === 400) {
    return pass("AGGR-MGMT-003", "Unsupported management_flow returned 400 Bad Request.");
  }

  return fail("AGGR-MGMT-003", `Expected 400 Bad Request for unsupported management_flow, got ${response.status}.`);
}

async function checkManagementList(endpoint, config) {
  if (!hasUsableBearerAuth(config.auth)) {
    return skip("AGGR-MGMT-004", "No bearer token is configured for authenticated management listing.");
  }

  const response = await requestJson(endpoint, { auth: config.auth });

  if (response.status !== 200) {
    return fail("AGGR-MGMT-004", `Expected management GET to return 200 OK, got ${response.status}.`);
  }

  if (!Array.isArray(response.body)) {
    return fail("AGGR-MGMT-004", "Expected management GET response body to be a JSON array.");
  }

  const invalid = response.body.filter((item) => !isAbsoluteHttpUrl(item));
  if (invalid.length > 0) {
    return fail("AGGR-MGMT-004", "Management GET returned non-absolute Aggregator Description URLs.", { invalid });
  }

  return pass("AGGR-MGMT-004", "Management GET returned a JSON array of Aggregator Description URLs.");
}

async function runNoneLifecycle(endpoint, formats, flows, config) {
  if (!flows.includes("none")) {
    return [
      fail("AGGR-MGMT-005", "management.lifecycleFlow is none, but none is not advertised in supported_management_flows."),
      skip("AGGR-MGMT-006", "none flow is not advertised."),
      skip("AGGR-MGMT-007", "none flow is not advertised."),
      skip("AGGR-MGMT-008", "none flow is not advertised."),
      skip("AGGR-MGMT-009", "none flow is not advertised."),
      skip("AGGR-MGMT-010", "none flow is not advertised."),
    ];
  }

  const requestFormat = selectLifecycleRequestFormat(formats);
  if (!requestFormat) {
    return [
      pass("AGGR-MGMT-005", "none flow is advertised."),
      skip("AGGR-MGMT-006", "No supported lifecycle request format is advertised."),
      skip("AGGR-MGMT-007", "No supported lifecycle request format is advertised."),
      skip("AGGR-MGMT-008", "No supported lifecycle request format is advertised."),
      skip("AGGR-MGMT-009", "No supported lifecycle request format is advertised."),
      skip("AGGR-MGMT-010", "No supported lifecycle request format is advertised."),
    ];
  }

  const create = await requestManagementBody(endpoint, {
    method: "POST",
    auth: config.auth,
    format: requestFormat,
    body: { management_flow: "none" },
  });
  const createResult = validateNoneCreate(create);
  const leakResults = [validateNoSecretLeak("AGGR-MGMT-007", create, "none-flow create response")];

  if (createResult.status !== "pass") {
    return [
      pass("AGGR-MGMT-005", "none flow is advertised."),
      createResult,
      firstFailureOrPass(leakResults, "AGGR-MGMT-007", "Management lifecycle responses did not leak tokens or credentials."),
      skip("AGGR-MGMT-008", "Skipping list check because creation failed."),
      skip("AGGR-MGMT-009", "Skipping delete check because creation failed."),
      skip("AGGR-MGMT-010", "Skipping post-delete list check because creation failed."),
    ];
  }

  const aggregator = create.body.aggregator;
  const listAfterCreate = await requestJson(endpoint, { auth: config.auth });
  const listAfterCreateResult = validateListContains("AGGR-MGMT-008", listAfterCreate, aggregator);
  leakResults.push(validateNoSecretLeak("AGGR-MGMT-007", listAfterCreate, "management list response"));

  const remove = await requestManagementBody(endpoint, {
    method: "DELETE",
    auth: config.auth,
    format: requestFormat,
    body: { aggregator },
  });
  const deleteResult = validateDelete(remove);
  leakResults.push(validateNoSecretLeak("AGGR-MGMT-007", remove, "management delete response"));

  if (deleteResult.status !== "pass") {
    return [
      pass("AGGR-MGMT-005", "none flow is advertised."),
      createResult,
      firstFailureOrPass(leakResults, "AGGR-MGMT-007", "Management lifecycle responses did not leak tokens or credentials."),
      listAfterCreateResult,
      deleteResult,
      skip("AGGR-MGMT-010", "Skipping post-delete list check because deletion failed."),
    ];
  }

  const listAfterDelete = await requestJson(endpoint, { auth: config.auth });
  leakResults.push(validateNoSecretLeak("AGGR-MGMT-007", listAfterDelete, "post-delete management list response"));

  return [
    pass("AGGR-MGMT-005", "none flow is advertised."),
    createResult,
    firstFailureOrPass(leakResults, "AGGR-MGMT-007", "Management lifecycle responses did not leak tokens or credentials."),
    listAfterCreateResult,
    deleteResult,
    validateListExcludes("AGGR-MGMT-010", listAfterDelete, aggregator),
  ];
}

async function runProvisionLifecycle(endpoint, formats, flows, config) {
  if (!flows.includes("provision")) {
    return [
      fail("AGGR-MGMT-011", "management.lifecycleFlow is provision, but provision is not advertised in supported_management_flows."),
      skip("AGGR-MGMT-012", "provision flow is not advertised."),
      skip("AGGR-MGMT-013", "provision flow is not advertised."),
      skip("AGGR-MGMT-007", "provision flow is not advertised."),
      skip("AGGR-MGMT-014", "provision flow is not advertised."),
      skip("AGGR-MGMT-015", "provision flow is not advertised."),
      skip("AGGR-MGMT-016", "provision flow is not advertised."),
    ];
  }

  const requestFormat = selectLifecycleRequestFormat(formats);
  if (!requestFormat) {
    return [
      pass("AGGR-MGMT-011", "provision flow is advertised."),
      skip("AGGR-MGMT-012", "No supported lifecycle request format is advertised."),
      skip("AGGR-MGMT-013", "No supported lifecycle request format is advertised."),
      skip("AGGR-MGMT-007", "No supported lifecycle request format is advertised."),
      skip("AGGR-MGMT-014", "No supported lifecycle request format is advertised."),
      skip("AGGR-MGMT-015", "No supported lifecycle request format is advertised."),
      skip("AGGR-MGMT-016", "No supported lifecycle request format is advertised."),
    ];
  }

  const create = await requestManagementBody(endpoint, {
    method: "POST",
    auth: config.auth,
    format: requestFormat,
    body: { management_flow: "provision" },
  });
  const createResult = validateProvisionCreate(create);
  const subjectResult = validateProvisionSubject(create);
  const leakResults = [validateNoSecretLeak("AGGR-MGMT-007", create, "provision-flow create response")];

  if (createResult.status !== "pass") {
    return [
      pass("AGGR-MGMT-011", "provision flow is advertised."),
      createResult,
      subjectResult.status === "pass" ? subjectResult : skip("AGGR-MGMT-013", "Skipping subject check because provision creation failed."),
      firstFailureOrPass(leakResults, "AGGR-MGMT-007", "Management lifecycle responses did not leak tokens or credentials."),
      skip("AGGR-MGMT-014", "Skipping list check because creation failed."),
      skip("AGGR-MGMT-015", "Skipping delete check because creation failed."),
      skip("AGGR-MGMT-016", "Skipping post-delete list check because creation failed."),
    ];
  }

  const aggregator = create.body.aggregator;
  const listAfterCreate = await requestJson(endpoint, { auth: config.auth });
  const listAfterCreateResult = validateListContains("AGGR-MGMT-014", listAfterCreate, aggregator);
  leakResults.push(validateNoSecretLeak("AGGR-MGMT-007", listAfterCreate, "management list response"));

  const remove = await requestManagementBody(endpoint, {
    method: "DELETE",
    auth: config.auth,
    format: requestFormat,
    body: { aggregator },
  });
  const deleteResult = validateProvisionDelete(remove);
  leakResults.push(validateNoSecretLeak("AGGR-MGMT-007", remove, "management delete response"));

  if (deleteResult.status !== "pass") {
    return [
      pass("AGGR-MGMT-011", "provision flow is advertised."),
      createResult,
      subjectResult,
      firstFailureOrPass(leakResults, "AGGR-MGMT-007", "Management lifecycle responses did not leak tokens or credentials."),
      listAfterCreateResult,
      deleteResult,
      skip("AGGR-MGMT-016", "Skipping post-delete list check because deletion failed."),
    ];
  }

  const listAfterDelete = await requestJson(endpoint, { auth: config.auth });
  leakResults.push(validateNoSecretLeak("AGGR-MGMT-007", listAfterDelete, "post-delete management list response"));

  return [
    pass("AGGR-MGMT-011", "provision flow is advertised."),
    createResult,
    subjectResult,
    firstFailureOrPass(leakResults, "AGGR-MGMT-007", "Management lifecycle responses did not leak tokens or credentials."),
    listAfterCreateResult,
    deleteResult,
    validateListExcludes("AGGR-MGMT-016", listAfterDelete, aggregator),
  ];
}

async function runAuthorizationCodeStart(endpoint, formats, flows, config) {
  if (!flows.includes("authorization_code")) {
    return [
      fail("AGGR-MGMT-017", "management.lifecycleFlow is authorization_code, but authorization_code is not advertised in supported_management_flows."),
      skip("AGGR-MGMT-018", "authorization_code flow is not advertised."),
      skip("AGGR-MGMT-019", "authorization_code flow is not advertised."),
      skip("AGGR-MGMT-020", "authorization_code flow is not advertised."),
    ];
  }

  const authorizationServer = config.management?.authorizationCode?.authorizationServer
    ?? config.management?.authorizationServer;
  if (!isAbsoluteHttpUrl(authorizationServer)) {
    return [
      pass("AGGR-MGMT-017", "authorization_code flow is advertised."),
      fail("AGGR-MGMT-018", "management.authorizationCode.authorizationServer must be an absolute HTTP(S) URL.", {
        authorizationServer,
      }),
      skip("AGGR-MGMT-019", "No valid authorization_server is configured."),
      skip("AGGR-MGMT-020", "No valid authorization_server is configured."),
    ];
  }

  const requestFormat = selectLifecycleRequestFormat(formats);
  if (!requestFormat) {
    return [
      pass("AGGR-MGMT-017", "authorization_code flow is advertised."),
      pass("AGGR-MGMT-018", "authorization_code authorization_server is configured."),
      skip("AGGR-MGMT-019", "No supported lifecycle request format is advertised."),
      skip("AGGR-MGMT-020", "No supported lifecycle request format is advertised."),
    ];
  }

  const start = await requestManagementBody(endpoint, {
    method: "POST",
    auth: config.auth,
    format: requestFormat,
    body: {
      management_flow: "authorization_code",
      authorization_server: authorizationServer,
    },
  });

  const results = [
    pass("AGGR-MGMT-017", "authorization_code flow is advertised."),
    pass("AGGR-MGMT-018", "authorization_code authorization_server is configured."),
    validateAuthorizationCodeStart(start),
    validateNoSecretLeak("AGGR-MGMT-020", start, "authorization_code start response"),
  ];

  if (config.management?.authorizationCode?.finish) {
    results.push(...await runAuthorizationCodeFinish(endpoint, requestFormat, config, start));
  }
  if (config.management?.authorizationCode?.update) {
    results.push(...await runAuthorizationCodeUpdate(endpoint, requestFormat, config, authorizationServer));
  }

  return results;
}

async function runAuthorizationCodeFinish(endpoint, requestFormat, config, start) {
  const finish = config.management.authorizationCode.finish;
  const code = finish.code ?? config.management.authorizationCode.code;
  const redirectUri = finish.redirectUri ?? finish.redirect_uri ?? config.management.authorizationCode.redirectUri;

  if (!isObject(start.body) || typeof start.body.state !== "string" || start.body.state.length === 0) {
    return [
      skip("AGGR-MGMT-026", "Skipping authorization_code finish because start response did not include state."),
      skip("AGGR-MGMT-027", "Skipping authorization_code finish because start response did not include state."),
      skip("AGGR-MGMT-031", "Skipping authorization_code finish because start response did not include state."),
      skip("AGGR-MGMT-028", "Skipping authorization_code finish because start response did not include state."),
      skip("AGGR-MGMT-029", "Skipping authorization_code finish because start response did not include state."),
      skip("AGGR-MGMT-030", "Skipping authorization_code finish because start response did not include state."),
    ];
  }

  if (typeof code !== "string" || code.length === 0 || !isAbsoluteHttpUrl(redirectUri)) {
    return [
      fail("AGGR-MGMT-026", "authorization_code finish requires non-empty code and absolute redirectUri configuration.", {
        codeConfigured: typeof code === "string" && code.length > 0,
        redirectUri,
      }),
      skip("AGGR-MGMT-027", "No valid authorization_code finish configuration is available."),
      skip("AGGR-MGMT-031", "No valid authorization_code finish configuration is available."),
      skip("AGGR-MGMT-028", "No valid authorization_code finish configuration is available."),
      skip("AGGR-MGMT-029", "No valid authorization_code finish configuration is available."),
      skip("AGGR-MGMT-030", "No valid authorization_code finish configuration is available."),
    ];
  }

  const response = await requestManagementBody(endpoint, {
    method: "POST",
    auth: config.auth,
    format: requestFormat,
    body: {
      management_flow: "authorization_code",
      code,
      redirect_uri: redirectUri,
      state: start.body.state,
    },
  });

  const finishResult = validateAuthorizationCodeFinish(response);
  const leakResults = [validateNoSecretLeak("AGGR-MGMT-031", response, "authorization_code finish response")];

  if (finishResult.status !== "pass") {
    return [
      pass("AGGR-MGMT-026", "authorization_code finish configuration is available."),
      finishResult,
      firstFailureOrPass(leakResults, "AGGR-MGMT-031", "authorization_code finish response did not leak tokens or credentials."),
      skip("AGGR-MGMT-028", "Skipping list check because authorization_code finish failed."),
      skip("AGGR-MGMT-029", "Skipping delete check because authorization_code finish failed."),
      skip("AGGR-MGMT-030", "Skipping post-delete list check because authorization_code finish failed."),
    ];
  }

  const aggregator = response.body.aggregator;
  const listAfterCreate = await requestJson(endpoint, { auth: config.auth });
  const listAfterCreateResult = validateListContains("AGGR-MGMT-028", listAfterCreate, aggregator);
  leakResults.push(validateNoSecretLeak("AGGR-MGMT-031", listAfterCreate, "management list response"));

  const remove = await requestManagementBody(endpoint, {
    method: "DELETE",
    auth: config.auth,
    format: requestFormat,
    body: { aggregator },
  });
  const deleteResult = validateAuthorizationCodeDelete(remove);
  leakResults.push(validateNoSecretLeak("AGGR-MGMT-031", remove, "management delete response"));

  if (deleteResult.status !== "pass") {
    return [
      pass("AGGR-MGMT-026", "authorization_code finish configuration is available."),
      finishResult,
      firstFailureOrPass(leakResults, "AGGR-MGMT-031", "authorization_code finish lifecycle responses did not leak tokens or credentials."),
      listAfterCreateResult,
      deleteResult,
      skip("AGGR-MGMT-030", "Skipping post-delete list check because deletion failed."),
    ];
  }

  const listAfterDelete = await requestJson(endpoint, { auth: config.auth });
  leakResults.push(validateNoSecretLeak("AGGR-MGMT-031", listAfterDelete, "post-delete management list response"));

  return [
    pass("AGGR-MGMT-026", "authorization_code finish configuration is available."),
    finishResult,
    firstFailureOrPass(leakResults, "AGGR-MGMT-031", "authorization_code finish lifecycle responses did not leak tokens or credentials."),
    listAfterCreateResult,
    deleteResult,
    validateListExcludes("AGGR-MGMT-030", listAfterDelete, aggregator),
  ];
}

async function runAuthorizationCodeUpdate(endpoint, requestFormat, config, authorizationServer) {
  const update = config.management.authorizationCode.update;
  const aggregator = update.aggregator ?? config.management.updateAggregator;
  const code = update.code;
  const redirectUri = update.redirectUri ?? update.redirect_uri;

  if (!isAbsoluteHttpUrl(aggregator) || typeof code !== "string" || code.length === 0 || !isAbsoluteHttpUrl(redirectUri)) {
    return [
      fail("AGGR-MGMT-037", "authorization_code update requires absolute aggregator and redirectUri values plus a non-empty code.", {
        aggregator,
        codeConfigured: typeof code === "string" && code.length > 0,
        redirectUri,
      }),
      skip("AGGR-MGMT-038", "No valid authorization_code update configuration is available."),
    ];
  }

  const start = await requestManagementBody(endpoint, {
    method: "POST",
    auth: config.auth,
    format: requestFormat,
    body: {
      management_flow: "authorization_code",
      authorization_server: authorizationServer,
      aggregator,
    },
  });
  const leakResults = [validateNoSecretLeak("AGGR-MGMT-038", start, "authorization_code update start response")];
  const startResult = validateAuthorizationCodeStart(start);
  if (startResult.status !== "pass" || !isObject(start.body) || typeof start.body.state !== "string") {
    return [
      fail("AGGR-MGMT-037", "authorization_code update start did not return a usable state.", {
        startStatus: start.status,
      }),
      firstFailureOrPass(leakResults, "AGGR-MGMT-038", "authorization_code update start response did not leak tokens or credentials."),
    ];
  }

  const finish = await requestManagementBody(endpoint, {
    method: "POST",
    auth: config.auth,
    format: requestFormat,
    body: {
      management_flow: "authorization_code",
      aggregator,
      code,
      redirect_uri: redirectUri,
      state: start.body.state,
    },
  });
  leakResults.push(validateNoSecretLeak("AGGR-MGMT-038", finish, "authorization_code update finish response"));

  return [
    validateAuthorizationCodeUpdate(finish, aggregator),
    firstFailureOrPass(leakResults, "AGGR-MGMT-038", "authorization_code update responses did not leak tokens or credentials."),
  ];
}

async function runDeviceCodeStart(endpoint, formats, flows, config) {
  if (!flows.includes("device_code")) {
    return [
      fail("AGGR-MGMT-021", "management.lifecycleFlow is device_code, but device_code is not advertised in supported_management_flows."),
      skip("AGGR-MGMT-022", "device_code flow is not advertised."),
      skip("AGGR-MGMT-023", "device_code flow is not advertised."),
      skip("AGGR-MGMT-024", "device_code flow is not advertised."),
      skip("AGGR-MGMT-025", "device_code flow is not advertised."),
    ];
  }

  const authorizationServer = config.management?.deviceCode?.authorizationServer
    ?? config.management?.authorizationServer;
  if (!isAbsoluteHttpUrl(authorizationServer)) {
    return [
      pass("AGGR-MGMT-021", "device_code flow is advertised."),
      fail("AGGR-MGMT-022", "management.deviceCode.authorizationServer must be an absolute HTTP(S) URL.", {
        authorizationServer,
      }),
      skip("AGGR-MGMT-023", "No valid authorization_server is configured."),
      skip("AGGR-MGMT-024", "No valid authorization_server is configured."),
      skip("AGGR-MGMT-025", "No valid authorization_server is configured."),
    ];
  }

  const requestFormat = selectLifecycleRequestFormat(formats);
  if (!requestFormat) {
    return [
      pass("AGGR-MGMT-021", "device_code flow is advertised."),
      pass("AGGR-MGMT-022", "device_code authorization_server is configured."),
      skip("AGGR-MGMT-023", "No supported lifecycle request format is advertised."),
      skip("AGGR-MGMT-024", "No supported lifecycle request format is advertised."),
      skip("AGGR-MGMT-025", "No supported lifecycle request format is advertised."),
    ];
  }

  const start = await requestManagementBody(endpoint, {
    method: "POST",
    auth: config.auth,
    format: requestFormat,
    body: {
      management_flow: "device_code",
      authorization_server: authorizationServer,
    },
  });

  const results = [
    pass("AGGR-MGMT-021", "device_code flow is advertised."),
    pass("AGGR-MGMT-022", "device_code authorization_server is configured."),
    validateDeviceCodeStart(start),
    validateNoSecretLeak("AGGR-MGMT-024", start, "device_code start response"),
  ];

  if (config.management?.deviceCode?.pollPending === true) {
    if (results[2].status !== "pass" || !isObject(start.body) || typeof start.body.state !== "string") {
      results.push(skip("AGGR-MGMT-025", "Skipping device_code poll because start response was invalid."));
    } else {
      const poll = await requestManagementBody(endpoint, {
        method: "POST",
        auth: config.auth,
        format: requestFormat,
        body: {
          management_flow: "device_code",
          state: start.body.state,
        },
      });
      results.push(validateDeviceCodePendingPoll(poll));
    }
  } else {
    results.push(skip("AGGR-MGMT-025", "deviceCode.pollPending is not enabled."));
  }

  if (config.management?.deviceCode?.complete === true) {
    results.push(...await runDeviceCodeCompletion(endpoint, requestFormat, config, start));
  }
  if (config.management?.deviceCode?.update) {
    results.push(...await runDeviceCodeUpdate(endpoint, requestFormat, config, authorizationServer));
  }

  return results;
}

async function runDeviceCodeCompletion(endpoint, requestFormat, config, start) {
  if (!isObject(start.body) || typeof start.body.state !== "string" || start.body.state.length === 0) {
    return [
      skip("AGGR-MGMT-032", "Skipping device_code completion because start response did not include state."),
      skip("AGGR-MGMT-033", "Skipping device_code completion because start response did not include state."),
      skip("AGGR-MGMT-034", "Skipping device_code completion because start response did not include state."),
      skip("AGGR-MGMT-035", "Skipping device_code completion because start response did not include state."),
      skip("AGGR-MGMT-036", "Skipping device_code completion because start response did not include state."),
    ];
  }

  const response = await requestManagementBody(endpoint, {
    method: "POST",
    auth: config.auth,
    format: requestFormat,
    body: {
      management_flow: "device_code",
      state: start.body.state,
    },
  });

  const completionResult = validateDeviceCodeCompletion(response);
  const leakResults = [validateNoSecretLeak("AGGR-MGMT-033", response, "device_code completion response")];

  if (completionResult.status !== "pass") {
    return [
      completionResult,
      firstFailureOrPass(leakResults, "AGGR-MGMT-033", "device_code completion response did not leak tokens or credentials."),
      skip("AGGR-MGMT-034", "Skipping list check because device_code completion failed."),
      skip("AGGR-MGMT-035", "Skipping delete check because device_code completion failed."),
      skip("AGGR-MGMT-036", "Skipping post-delete list check because device_code completion failed."),
    ];
  }

  const aggregator = response.body.aggregator;
  const listAfterCreate = await requestJson(endpoint, { auth: config.auth });
  const listAfterCreateResult = validateListContains("AGGR-MGMT-034", listAfterCreate, aggregator);
  leakResults.push(validateNoSecretLeak("AGGR-MGMT-033", listAfterCreate, "management list response"));

  const remove = await requestManagementBody(endpoint, {
    method: "DELETE",
    auth: config.auth,
    format: requestFormat,
    body: { aggregator },
  });
  const deleteResult = validateDeviceCodeDelete(remove);
  leakResults.push(validateNoSecretLeak("AGGR-MGMT-033", remove, "management delete response"));

  if (deleteResult.status !== "pass") {
    return [
      completionResult,
      firstFailureOrPass(leakResults, "AGGR-MGMT-033", "device_code completion lifecycle responses did not leak tokens or credentials."),
      listAfterCreateResult,
      deleteResult,
      skip("AGGR-MGMT-036", "Skipping post-delete list check because deletion failed."),
    ];
  }

  const listAfterDelete = await requestJson(endpoint, { auth: config.auth });
  leakResults.push(validateNoSecretLeak("AGGR-MGMT-033", listAfterDelete, "post-delete management list response"));

  return [
    completionResult,
    firstFailureOrPass(leakResults, "AGGR-MGMT-033", "device_code completion lifecycle responses did not leak tokens or credentials."),
    listAfterCreateResult,
    deleteResult,
    validateListExcludes("AGGR-MGMT-036", listAfterDelete, aggregator),
  ];
}

async function runDeviceCodeUpdate(endpoint, requestFormat, config, authorizationServer) {
  const update = config.management.deviceCode.update;
  const aggregator = update.aggregator ?? config.management.updateAggregator;

  if (!isAbsoluteHttpUrl(aggregator)) {
    return [
      fail("AGGR-MGMT-039", "device_code update requires an absolute aggregator URL.", { aggregator }),
      skip("AGGR-MGMT-040", "No valid device_code update configuration is available."),
    ];
  }

  const start = await requestManagementBody(endpoint, {
    method: "POST",
    auth: config.auth,
    format: requestFormat,
    body: {
      management_flow: "device_code",
      authorization_server: authorizationServer,
      aggregator,
    },
  });
  const leakResults = [validateNoSecretLeak("AGGR-MGMT-040", start, "device_code update start response")];
  const startResult = validateDeviceCodeStart(start);
  if (startResult.status !== "pass" || !isObject(start.body) || typeof start.body.state !== "string") {
    return [
      fail("AGGR-MGMT-039", "device_code update start did not return a usable state.", {
        startStatus: start.status,
      }),
      firstFailureOrPass(leakResults, "AGGR-MGMT-040", "device_code update start response did not leak tokens or credentials."),
    ];
  }

  if (update.pollPending === true) {
    const pending = await requestManagementBody(endpoint, {
      method: "POST",
      auth: config.auth,
      format: requestFormat,
      body: {
        management_flow: "device_code",
        aggregator,
        state: start.body.state,
      },
    });
    leakResults.push(validateNoSecretLeak("AGGR-MGMT-040", pending, "device_code update pending response"));
    const pendingResult = validateDeviceCodePendingPoll(pending);
    if (pendingResult.status !== "pass") {
      return [
        fail("AGGR-MGMT-039", "device_code update pending poll did not return 202 Accepted.", {
          status: pending.status,
        }),
        firstFailureOrPass(leakResults, "AGGR-MGMT-040", "device_code update responses did not leak tokens or credentials."),
      ];
    }
  }

  const response = await requestManagementBody(endpoint, {
    method: "POST",
    auth: config.auth,
    format: requestFormat,
    body: {
      management_flow: "device_code",
      aggregator,
      state: start.body.state,
    },
  });
  leakResults.push(validateNoSecretLeak("AGGR-MGMT-040", response, "device_code update completion response"));

  return [
    validateDeviceCodeUpdate(response, aggregator),
    firstFailureOrPass(leakResults, "AGGR-MGMT-040", "device_code update responses did not leak tokens or credentials."),
  ];
}

async function runManagementNegatives(endpoint, formats, config) {
  const negative = config.management?.negative ?? {};
  const requestFormat = selectLifecycleRequestFormat(formats);
  const results = [];

  if (negative.noneUpdateAggregator) {
    results.push(...await runUnsupportedFlowUpdate(endpoint, requestFormat, config, "none", negative.noneUpdateAggregator, "AGGR-MGMT-041"));
  }
  if (negative.provisionUpdateAggregator) {
    results.push(...await runUnsupportedFlowUpdate(endpoint, requestFormat, config, "provision", negative.provisionUpdateAggregator, "AGGR-MGMT-042"));
  }
  if (negative.authorizationCodeInvalidState) {
    results.push(await runExpectedBadRequest(endpoint, requestFormat, config, "AGGR-MGMT-043", {
      management_flow: "authorization_code",
      code: negative.authorizationCodeInvalidState.code ?? "invalid-code",
      redirect_uri: negative.authorizationCodeInvalidState.redirectUri ?? "http://client.example/callback",
      state: negative.authorizationCodeInvalidState.state ?? "__aggregator_conformance_invalid_state__",
      ...(negative.authorizationCodeInvalidState.aggregator ? { aggregator: negative.authorizationCodeInvalidState.aggregator } : {}),
    }));
  }
  if (negative.authorizationCodeMissingCode) {
    results.push(await runExpectedBadRequest(endpoint, requestFormat, config, "AGGR-MGMT-044", {
      management_flow: "authorization_code",
      redirect_uri: negative.authorizationCodeMissingCode.redirectUri ?? "http://client.example/callback",
      state: negative.authorizationCodeMissingCode.state ?? "__aggregator_conformance_state__",
      ...(negative.authorizationCodeMissingCode.aggregator ? { aggregator: negative.authorizationCodeMissingCode.aggregator } : {}),
    }));
  }
  if (negative.authorizationCodeInvalidRedirectUri) {
    results.push(await runExpectedBadRequest(endpoint, requestFormat, config, "AGGR-MGMT-045", {
      management_flow: "authorization_code",
      code: negative.authorizationCodeInvalidRedirectUri.code ?? "invalid-code",
      redirect_uri: negative.authorizationCodeInvalidRedirectUri.redirectUri ?? "not-a-url",
      state: negative.authorizationCodeInvalidRedirectUri.state ?? "__aggregator_conformance_state__",
      ...(negative.authorizationCodeInvalidRedirectUri.aggregator ? { aggregator: negative.authorizationCodeInvalidRedirectUri.aggregator } : {}),
    }));
  }
  if (negative.authorizationCodeInvalidCode) {
    results.push(await runExpectedBadRequest(endpoint, requestFormat, config, "AGGR-MGMT-049", {
      management_flow: "authorization_code",
      code: negative.authorizationCodeInvalidCode.code ?? "__aggregator_conformance_invalid_code__",
      redirect_uri: negative.authorizationCodeInvalidCode.redirectUri ?? "http://client.example/callback",
      state: negative.authorizationCodeInvalidCode.state ?? "__aggregator_conformance_state__",
      ...(negative.authorizationCodeInvalidCode.aggregator ? { aggregator: negative.authorizationCodeInvalidCode.aggregator } : {}),
    }));
  }
  if (negative.deviceCodeInvalidState) {
    results.push(await runExpectedBadRequest(endpoint, requestFormat, config, "AGGR-MGMT-046", {
      management_flow: "device_code",
      state: negative.deviceCodeInvalidState.state ?? "__aggregator_conformance_invalid_state__",
      ...(negative.deviceCodeInvalidState.aggregator ? { aggregator: negative.deviceCodeInvalidState.aggregator } : {}),
    }));
  }
  if (negative.invalidAggregator) {
    const invalidAggregator = typeof negative.invalidAggregator === "string"
      ? negative.invalidAggregator
      : negative.invalidAggregator.aggregator;
    results.push(await runExpectedBadRequest(endpoint, requestFormat, config, "AGGR-MGMT-050", {
      management_flow: negative.invalidAggregator.managementFlow ?? "authorization_code",
      aggregator: invalidAggregator ?? "not-a-url",
      code: negative.invalidAggregator.code ?? "invalid-code",
      redirect_uri: negative.invalidAggregator.redirectUri ?? "http://client.example/callback",
      state: negative.invalidAggregator.state ?? "__aggregator_conformance_state__",
    }));
  }
  if (negative.unknownAggregator) {
    results.push(await runUnknownAggregatorCheck(endpoint, requestFormat, config, negative.unknownAggregator));
  }
  if (negative.unauthorizedAggregator) {
    results.push(await runUnauthorizedAggregatorCheck(endpoint, requestFormat, config, negative.unauthorizedAggregator));
  }

  return results;
}

async function runUnsupportedFlowUpdate(endpoint, requestFormat, config, managementFlow, aggregator, id) {
  if (!requestFormat) {
    return [skip(id, "No supported management request format is advertised.")];
  }
  if (!isAbsoluteHttpUrl(aggregator)) {
    return [fail(id, `${managementFlow} update negative check requires an absolute aggregator URL.`, { aggregator })];
  }

  const response = await requestManagementBody(endpoint, {
    method: "POST",
    auth: config.auth,
    format: requestFormat,
    body: {
      management_flow: managementFlow,
      aggregator,
    },
  });

  if (response.status === 400) {
    return [pass(id, `${managementFlow} update attempt returned 400 Bad Request.`)];
  }

  return [fail(id, `Expected ${managementFlow} update attempt to return 400 Bad Request, got ${response.status}.`)];
}

async function runExpectedBadRequest(endpoint, requestFormat, config, id, body) {
  if (!requestFormat) {
    return skip(id, "No supported management request format is advertised.");
  }

  const response = await requestManagementBody(endpoint, {
    method: "POST",
    auth: config.auth,
    format: requestFormat,
    body,
  });

  if (response.status === 400) {
    return pass(id, "Invalid management request returned 400 Bad Request.");
  }

  return fail(id, `Expected invalid management request to return 400 Bad Request, got ${response.status}.`);
}

async function runUnknownAggregatorCheck(endpoint, requestFormat, config, aggregator) {
  if (!requestFormat) {
    return skip("AGGR-MGMT-047", "No supported management request format is advertised.");
  }
  if (!isAbsoluteHttpUrl(aggregator)) {
    return fail("AGGR-MGMT-047", "Unknown aggregator negative check requires an absolute aggregator URL.", { aggregator });
  }

  const response = await requestManagementBody(endpoint, {
    method: "DELETE",
    auth: config.auth,
    format: requestFormat,
    body: { aggregator },
  });

  if (response.status === 404 || response.status === 403) {
    return pass("AGGR-MGMT-047", "Unknown Aggregator Instance returned 404 Not Found or 403 Forbidden.");
  }

  return fail("AGGR-MGMT-047", `Expected unknown Aggregator Instance to return 404 or 403, got ${response.status}.`);
}

async function runUnauthorizedAggregatorCheck(endpoint, requestFormat, config, aggregator) {
  if (!requestFormat) {
    return skip("AGGR-MGMT-048", "No supported management request format is advertised.");
  }
  if (!isAbsoluteHttpUrl(aggregator)) {
    return fail("AGGR-MGMT-048", "Unauthorized aggregator negative check requires an absolute aggregator URL.", { aggregator });
  }

  const response = await requestManagementBody(endpoint, {
    method: "DELETE",
    auth: config.auth,
    format: requestFormat,
    body: { aggregator },
  });

  if (response.status === 403) {
    return pass("AGGR-MGMT-048", "Unauthorized Aggregator Instance returned 403 Forbidden.");
  }

  return fail("AGGR-MGMT-048", `Expected unauthorized Aggregator Instance to return 403 Forbidden, got ${response.status}.`);
}

async function requestManagementBody(endpoint, { method, auth, format, body }) {
  if (format === "application/x-www-form-urlencoded") {
    return request(endpoint, {
      method,
      auth,
      headers: {
        accept: "application/json, */*;q=0.1",
        "content-type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams(body).toString(),
    });
  }

  return requestJsonBody(endpoint, {
    method,
    auth,
    body,
  });
}

function validateNoneCreate(response) {
  if (response.status !== 201) {
    return fail("AGGR-MGMT-006", `Expected none-flow create to return 201 Created, got ${response.status}.`);
  }

  if (!isObject(response.body)) {
    return fail("AGGR-MGMT-006", "Expected none-flow create response body to be a JSON object.");
  }

  if (!isAbsoluteHttpUrl(response.body.aggregator)) {
    return fail("AGGR-MGMT-006", "Expected none-flow create response to include an absolute aggregator URL.", {
      aggregator: response.body.aggregator,
    });
  }

  return pass("AGGR-MGMT-006", "none-flow create returned 201 Created and an Aggregator Description URL.");
}

function validateProvisionCreate(response) {
  if (response.status !== 201) {
    return fail("AGGR-MGMT-012", `Expected provision-flow create to return 201 Created, got ${response.status}.`);
  }

  if (!isObject(response.body)) {
    return fail("AGGR-MGMT-012", "Expected provision-flow create response body to be a JSON object.");
  }

  if (!isAbsoluteHttpUrl(response.body.aggregator)) {
    return fail("AGGR-MGMT-012", "Expected provision-flow create response to include an absolute aggregator URL.", {
      aggregator: response.body.aggregator,
    });
  }

  return pass("AGGR-MGMT-012", "provision-flow create returned 201 Created and an Aggregator Description URL.");
}

function validateProvisionSubject(response) {
  if (!isObject(response.body)) {
    return fail("AGGR-MGMT-013", "Expected provision-flow create response body to be a JSON object.");
  }

  if (typeof response.body.subject !== "string" || response.body.subject.length === 0) {
    return fail("AGGR-MGMT-013", "Expected provision-flow create response to include a non-empty subject string.", {
      subject: response.body.subject,
    });
  }

  if ("idp" in response.body && typeof response.body.idp !== "string") {
    return fail("AGGR-MGMT-013", "Expected provision-flow idp, when present, to be a string.", {
      idp: response.body.idp,
    });
  }

  return pass("AGGR-MGMT-013", "provision-flow create response included provision-specific subject metadata.");
}

function validateAuthorizationCodeStart(response) {
  if (response.status !== 201) {
    return fail("AGGR-MGMT-019", `Expected authorization_code start to return 201 Created, got ${response.status}.`);
  }

  if (!isObject(response.body)) {
    return fail("AGGR-MGMT-019", "Expected authorization_code start response body to be a JSON object.");
  }

  const missing = [];
  if (!isAbsoluteHttpUrl(response.body.aggregator_client_id)) missing.push("aggregator_client_id");
  if (typeof response.body.code_challenge !== "string" || response.body.code_challenge.length === 0) missing.push("code_challenge");
  if (typeof response.body.code_challenge_method !== "string" || response.body.code_challenge_method.length === 0) missing.push("code_challenge_method");
  if (typeof response.body.state !== "string" || response.body.state.length === 0) missing.push("state");

  if (missing.length > 0) {
    return fail("AGGR-MGMT-019", "authorization_code start response is missing required PKCE bootstrap fields.", {
      missing,
    });
  }

  return pass("AGGR-MGMT-019", "authorization_code start returned the required PKCE bootstrap fields.");
}

function validateAuthorizationCodeFinish(response) {
  if (response.status !== 201) {
    return fail("AGGR-MGMT-027", `Expected authorization_code finish to return 201 Created, got ${response.status}.`);
  }

  if (!isObject(response.body)) {
    return fail("AGGR-MGMT-027", "Expected authorization_code finish response body to be a JSON object.");
  }

  if (!isAbsoluteHttpUrl(response.body.aggregator)) {
    return fail("AGGR-MGMT-027", "Expected authorization_code finish response to include an absolute aggregator URL.", {
      aggregator: response.body.aggregator,
    });
  }

  return pass("AGGR-MGMT-027", "authorization_code finish created an Aggregator Instance.");
}

function validateAuthorizationCodeUpdate(response, expectedAggregator) {
  if (response.status !== 200) {
    return fail("AGGR-MGMT-037", `Expected authorization_code update to return 200 OK, got ${response.status}.`);
  }

  if (!isObject(response.body)) {
    return fail("AGGR-MGMT-037", "Expected authorization_code update response body to be a JSON object.");
  }

  if (response.body.aggregator !== expectedAggregator) {
    return fail("AGGR-MGMT-037", "Expected authorization_code update response to identify the updated Aggregator Instance.", {
      expectedAggregator,
      aggregator: response.body.aggregator,
    });
  }

  return pass("AGGR-MGMT-037", "authorization_code update replaced the existing Aggregator Instance token set.");
}

function validateDeviceCodeStart(response) {
  if (response.status !== 201) {
    return fail("AGGR-MGMT-023", `Expected device_code start to return 201 Created, got ${response.status}.`);
  }

  if (!isObject(response.body)) {
    return fail("AGGR-MGMT-023", "Expected device_code start response body to be a JSON object.");
  }

  const missing = [];
  if (typeof response.body.state !== "string" || response.body.state.length === 0) missing.push("state");
  if (typeof response.body.user_code !== "string" || response.body.user_code.length === 0) missing.push("user_code");
  if (!isAbsoluteHttpUrl(response.body.verification_uri)) missing.push("verification_uri");
  if (typeof response.body.expires_in !== "number") missing.push("expires_in");
  if ("verification_uri_complete" in response.body && !isAbsoluteHttpUrl(response.body.verification_uri_complete)) {
    missing.push("verification_uri_complete");
  }
  if ("interval" in response.body && typeof response.body.interval !== "number") {
    missing.push("interval");
  }

  if (missing.length > 0) {
    return fail("AGGR-MGMT-023", "device_code start response is missing required device authorization fields.", {
      missing,
    });
  }

  return pass("AGGR-MGMT-023", "device_code start returned the required device authorization fields.");
}

function validateDeviceCodePendingPoll(response) {
  if (response.status === 202) {
    return pass("AGGR-MGMT-025", "device_code pending poll returned 202 Accepted.");
  }

  return fail("AGGR-MGMT-025", `Expected pending device_code poll to return 202 Accepted, got ${response.status}.`);
}

function validateDeviceCodeCompletion(response) {
  if (response.status !== 201) {
    return fail("AGGR-MGMT-032", `Expected device_code completion to return 201 Created, got ${response.status}.`);
  }

  if (!isObject(response.body)) {
    return fail("AGGR-MGMT-032", "Expected device_code completion response body to be a JSON object.");
  }

  if (!isAbsoluteHttpUrl(response.body.aggregator)) {
    return fail("AGGR-MGMT-032", "Expected device_code completion response to include an absolute aggregator URL.", {
      aggregator: response.body.aggregator,
    });
  }

  return pass("AGGR-MGMT-032", "device_code completion created an Aggregator Instance.");
}

function validateDeviceCodeUpdate(response, expectedAggregator) {
  if (response.status !== 200) {
    return fail("AGGR-MGMT-039", `Expected device_code update to return 200 OK, got ${response.status}.`);
  }

  if (!isObject(response.body)) {
    return fail("AGGR-MGMT-039", "Expected device_code update response body to be a JSON object.");
  }

  if (response.body.aggregator !== expectedAggregator) {
    return fail("AGGR-MGMT-039", "Expected device_code update response to identify the updated Aggregator Instance.", {
      expectedAggregator,
      aggregator: response.body.aggregator,
    });
  }

  return pass("AGGR-MGMT-039", "device_code update replaced the existing Aggregator Instance token set.");
}

function validateNoSecretLeak(id, response, label) {
  const leaked = findSecretKeys(response.body);
  if (leaked.length > 0) {
    return fail(id, `${label} leaked token or credential fields.`, { leaked });
  }

  return pass(id, `${label} did not leak token or credential fields.`);
}

function validateListContains(id, response, aggregator) {
  const list = validateListResponse(id, response);
  if (list.status !== "pass") return list;

  if (!response.body.includes(aggregator)) {
    return fail(id, "Management GET did not list the created Aggregator Instance.", { aggregator });
  }

  return pass(id, "Management GET listed the created Aggregator Instance.");
}

function validateListExcludes(id, response, aggregator) {
  const list = validateListResponse(id, response);
  if (list.status !== "pass") return list;

  if (response.body.includes(aggregator)) {
    return fail(id, "Management GET still listed the deleted Aggregator Instance.", { aggregator });
  }

  return pass(id, "Management GET no longer listed the deleted Aggregator Instance.");
}

function validateListResponse(id, response) {
  if (response.status !== 200) {
    return fail(id, `Expected management GET to return 200 OK, got ${response.status}.`);
  }

  if (!Array.isArray(response.body)) {
    return fail(id, "Expected management GET response body to be a JSON array.");
  }

  const invalid = response.body.filter((item) => !isAbsoluteHttpUrl(item));
  if (invalid.length > 0) {
    return fail(id, "Management GET returned non-absolute Aggregator Description URLs.", { invalid });
  }

  return pass(id, "Management GET returned a JSON array of Aggregator Description URLs.");
}

function validateDelete(response) {
  if (response.status === 204) {
    return pass("AGGR-MGMT-009", "Management DELETE removed the created Aggregator Instance.");
  }

  return fail("AGGR-MGMT-009", `Expected management DELETE to return 204 No Content, got ${response.status}.`);
}

function validateProvisionDelete(response) {
  if (response.status === 204) {
    return pass("AGGR-MGMT-015", "Management DELETE removed the provisioned Aggregator Instance.");
  }

  return fail("AGGR-MGMT-015", `Expected management DELETE to return 204 No Content, got ${response.status}.`);
}

function validateAuthorizationCodeDelete(response) {
  if (response.status === 204) {
    return pass("AGGR-MGMT-029", "Management DELETE removed the authorization_code-created Aggregator Instance.");
  }

  return fail("AGGR-MGMT-029", `Expected management DELETE to return 204 No Content, got ${response.status}.`);
}

function validateDeviceCodeDelete(response) {
  if (response.status === 204) {
    return pass("AGGR-MGMT-035", "Management DELETE removed the device_code-created Aggregator Instance.");
  }

  return fail("AGGR-MGMT-035", `Expected management DELETE to return 204 No Content, got ${response.status}.`);
}

function firstFailureOrPass(results, id, message) {
  return results.find((result) => result.status === "fail") ?? pass(id, message);
}

function selectLifecycleRequestFormat(formats) {
  if (formats.includes("application/json")) return "application/json";
  if (formats.includes("application/x-www-form-urlencoded")) return "application/x-www-form-urlencoded";
  return undefined;
}

function findSecretKeys(value, path = []) {
  if (!value || typeof value !== "object") return [];

  const secretPattern = /(access_token|refresh_token|id_token|password|credential|device_code|client_secret|code_verifier)/i;
  const leaked = [];

  for (const [key, child] of Object.entries(value)) {
    const childPath = [...path, key];
    if (secretPattern.test(key)) {
      leaked.push(childPath.join("."));
    }
    if (child && typeof child === "object") {
      leaked.push(...findSecretKeys(child, childPath));
    }
  }

  return leaked;
}

function canProbeWithoutCreating(flows, auth) {
  return hasUsableBearerAuth(auth) || flows.length === 1 && flows[0] === "none";
}

function isAuthStatus(status) {
  return status === 401 || status === 403;
}

function isObject(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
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
