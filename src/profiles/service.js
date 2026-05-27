import { readFile } from "node:fs/promises";
import { fail, pass, skip } from "../assertions/result.js";
import { hasUsableBearerAuth, request, requestJson } from "../http/client.js";
import { parseRdf } from "../rdf/parse.js";
import { validateGraph } from "../validate/builtin-shapes.js";

const AGGR = {
  hasAppliedFunction: "https://spec.knows.idlab.ugent.be/aggregator-protocol/latest/#hasAppliedFunction",
  hasTransformation: "https://spec.knows.idlab.ugent.be/aggregator-protocol/latest/#hasTransformation",
  performs: "https://spec.knows.idlab.ugent.be/aggregator-protocol/latest/#performs",
};

export async function runServiceProfile(config) {
  const resolution = await resolveServiceCollectionUrl(config);
  if (resolution.result.status !== "pass") {
    return [
      resolution.result,
      skip("AGGR-SVC-002", "No service collection endpoint is available."),
      skip("AGGR-SVC-003", "No service collection endpoint is available."),
    ];
  }

  if (!hasUsableBearerAuth(config.auth) && !config.service?.allowUnauthenticated) {
    return [
      resolution.result,
      skip("AGGR-SVC-002", "No bearer token is configured for protected service collection access."),
      skip("AGGR-SVC-003", "No bearer token is configured for protected service collection access."),
    ];
  }

  const head = await request(resolution.url, {
    method: "HEAD",
    auth: config.auth,
    headers: { accept: "*/*" },
  });
  const headResult = validateHead(head);

  if (headResult.status !== "pass") {
    return [
      resolution.result,
      headResult,
      skip("AGGR-SVC-003", "Skipping GET ETag comparison because HEAD did not pass."),
    ];
  }

  const get = await request(resolution.url, {
    auth: config.auth,
    headers: {
      accept: "text/turtle, application/ld+json;q=0.9, application/json;q=0.8, */*;q=0.1",
    },
  });

  const results = [
    resolution.result,
    headResult,
    validateGet(get, head.headers.get("etag")),
    validateAcceptPost(head, config),
    await validateServiceCollectionBody(get, resolution.url),
  ];

  if (!serviceRequestPath(config)) {
    return results;
  }

  results.push(...await runServiceLifecycle(config, resolution.url, head.headers.get("etag")));
  results.push(...await runNegativeServiceDeploymentChecks(config, resolution.url));
  return results;
}

async function runServiceLifecycle(config, collectionUrl, initialEtag) {
  let fixture;
  try {
    fixture = await loadServiceRequest(config);
  } catch (error) {
    return lifecycleSkipped(`Could not load service deployment fixture: ${error.message}`);
  }

  const catalogBefore = await loadTransformationCatalogForChecks(config);

  const create = await request(collectionUrl, {
    method: "POST",
    auth: config.auth,
    headers: {
      accept: "text/turtle, application/ld+json;q=0.9, application/json;q=0.8, */*;q=0.1",
      "content-type": fixture.contentType,
    },
    body: fixture.body,
  });

  const createResult = validateCreate(create);
  const descriptionResult = await validateCreatedServiceDescription(create);

  if (createResult.status !== "pass") {
    return [
      createResult,
      skip("AGGR-SVC-005", "Skipping Service Description validation because service creation failed."),
      skip("AGGR-SVC-006", "Skipping ETag add check because service creation failed."),
      skip("AGGR-SVC-007", "Skipping service deletion because service creation failed."),
      skip("AGGR-SVC-008", "Skipping ETag remove check because service creation failed."),
      skip("AGGR-SVC-014", "Skipping Service Description GET because service creation failed."),
      skip("AGGR-SVC-015", "Skipping service output Link check because service creation failed."),
    ];
  }

  const afterCreateHead = await request(collectionUrl, {
    method: "HEAD",
    auth: config.auth,
    headers: { accept: "*/*" },
  });
  const addEtagResult = validateEtagChanged("AGGR-SVC-006", afterCreateHead, initialEtag, "service is added");

  const serviceUrl = create.headers.get("location");
  const descriptionGet = await request(serviceUrl, {
    auth: config.auth,
    headers: {
      accept: "text/turtle, application/ld+json;q=0.9, application/json;q=0.8, */*;q=0.1",
    },
  });
  const descriptionGetResult = await validateServiceDescriptionGet(descriptionGet, serviceUrl);
  const outputLinkResult = await validateServiceOutputLink(config, create, descriptionGet, serviceUrl);
  const patchResults = await runPatchChecks(config, serviceUrl, descriptionGet);
  const putResults = await runPutChecks(config, serviceUrl);
  const catalogResults = await runCatalogChecks(config, catalogBefore, create, descriptionGet);

  const remove = await request(serviceUrl, {
    method: "DELETE",
    auth: config.auth,
    headers: { accept: "application/json, */*;q=0.1" },
  });
  const deleteResult = validateDelete(remove);

  if (deleteResult.status !== "pass") {
    return [
      createResult,
      descriptionResult,
      addEtagResult,
      descriptionGetResult,
      outputLinkResult,
      ...patchResults,
      ...putResults,
      ...catalogResults,
      deleteResult,
      skip("AGGR-SVC-008", "Skipping ETag remove check because service deletion failed."),
    ];
  }

  const afterDeleteHead = await request(collectionUrl, {
    method: "HEAD",
    auth: config.auth,
    headers: { accept: "*/*" },
  });

  return [
    createResult,
    descriptionResult,
    addEtagResult,
    descriptionGetResult,
    outputLinkResult,
    ...patchResults,
    ...putResults,
    ...catalogResults,
    deleteResult,
    validateEtagChanged("AGGR-SVC-008", afterDeleteHead, afterCreateHead.headers.get("etag"), "service is removed"),
  ];
}

async function runNegativeServiceDeploymentChecks(config, collectionUrl) {
  const results = [];
  const invalidPath = config.service?.invalidServiceRequest ?? config.serviceFixtures?.invalidServiceRequest;
  const duplicatePath = config.service?.duplicateServiceRequest ?? config.serviceFixtures?.duplicateServiceRequest;

  if (invalidPath) {
    results.push(await expectFixturePostStatus({
      id: "AGGR-SVC-009",
      config,
      collectionUrl,
      path: invalidPath,
      expectedStatus: 400,
      description: "invalid service deployment request",
    }));
  } else {
    results.push(skip("AGGR-SVC-009", "No invalid service deployment fixture configured."));
  }

  if (duplicatePath) {
    results.push(await expectFixturePostStatus({
      id: "AGGR-SVC-010",
      config,
      collectionUrl,
      path: duplicatePath,
      expectedStatus: 409,
      description: "duplicate requested service URI",
    }));
  } else {
    results.push(skip("AGGR-SVC-010", "No duplicate service deployment fixture configured."));
  }

  results.push(await checkUnsupportedServicePostContentType(config, collectionUrl));
  return results;
}

async function expectFixturePostStatus({ id, config, collectionUrl, path, expectedStatus, description }) {
  let fixture;
  try {
    fixture = await readServiceFixture(path, config.service?.contentType ?? config.serviceFixtures?.contentType);
  } catch (error) {
    return skip(id, `Could not load ${description} fixture: ${error.message}`);
  }

  const response = await request(collectionUrl, {
    method: "POST",
    auth: config.auth,
    headers: {
      accept: "application/json, text/turtle, */*;q=0.1",
      "content-type": fixture.contentType,
    },
    body: fixture.body,
  });

  if (response.status === expectedStatus) {
    return pass(id, `${description} returned ${expectedStatus}.`);
  }

  return fail(id, `Expected ${description} to return ${expectedStatus}, got ${response.status}.`);
}

async function checkUnsupportedServicePostContentType(config, collectionUrl) {
  const unsupportedContentType = config.service?.unsupportedContentType
    ?? config.serviceFixtures?.unsupportedContentType
    ?? "application/octet-stream";

  if (unsupportedContentType === (config.service?.contentType ?? config.serviceFixtures?.contentType)) {
    return skip("AGGR-SVC-011", `${unsupportedContentType} is configured as the supported fixture content type.`);
  }

  const response = await request(collectionUrl, {
    method: "POST",
    auth: config.auth,
    headers: {
      accept: "application/json, */*;q=0.1",
      "content-type": unsupportedContentType,
    },
    body: "not a supported service request",
  });

  if (response.status === 415) {
    return pass("AGGR-SVC-011", "Unsupported service deployment content type returned 415.");
  }

  return fail("AGGR-SVC-011", `Expected unsupported service deployment content type to return 415, got ${response.status}.`);
}

async function resolveServiceCollectionUrl(config) {
  const configured = config.service?.collectionUrl ?? config.serviceCollectionUrl;
  if (configured) {
    if (!isAbsoluteHttpUrl(configured)) {
      return {
        result: fail("AGGR-SVC-001", "Configured service collection endpoint must be an absolute HTTP(S) URL."),
      };
    }

    return {
      url: configured,
      result: pass("AGGR-SVC-001", "Service collection endpoint loaded from configuration."),
    };
  }

  const aggregatorUrl = config.instance?.aggregatorUrl ?? config.aggregatorUrl;
  if (!aggregatorUrl) {
    return {
      result: skip("AGGR-SVC-001", "No service collection endpoint or aggregatorUrl configured."),
    };
  }

  const response = await requestJson(aggregatorUrl, { auth: config.auth });
  if (!response.ok || !isObject(response.body)) {
    return {
      result: fail("AGGR-SVC-001", "Could not discover service collection endpoint from Aggregator Description.", {
        status: response.status,
      }),
    };
  }

  const endpoint = response.body.service_collection_endpoint;
  if (!isAbsoluteHttpUrl(endpoint)) {
    return {
      result: fail("AGGR-SVC-001", "Aggregator Description does not advertise an absolute service_collection_endpoint."),
    };
  }

  return {
    url: endpoint,
    result: pass("AGGR-SVC-001", "Service collection endpoint discovered from Aggregator Description."),
  };
}

function validateHead(response) {
  if (response.status !== 200) {
    return fail("AGGR-SVC-002", `Expected Service Collection HEAD to return 200 OK, got ${response.status}.`);
  }

  const etag = response.headers.get("etag");
  if (!etag) {
    return fail("AGGR-SVC-002", "Expected Service Collection HEAD to include an ETag header.");
  }

  return pass("AGGR-SVC-002", "Service Collection HEAD returned 200 OK and an ETag.");
}

function validateGet(response, expectedEtag) {
  if (response.status !== 200) {
    return fail("AGGR-SVC-003", `Expected Service Collection GET to return 200 OK, got ${response.status}.`);
  }

  const etag = response.headers.get("etag");
  if (etag !== expectedEtag) {
    return fail("AGGR-SVC-003", "Service Collection GET ETag must match HEAD ETag.", {
      expected: expectedEtag,
      actual: etag,
    });
  }

  if (!response.text.trim()) {
    return fail("AGGR-SVC-003", "Expected Service Collection GET to include a response body.");
  }

  return pass("AGGR-SVC-003", "Service Collection GET returned 200 OK with matching ETag and a response body.");
}

function validateAcceptPost(response, config) {
  const expected = config.service?.contentType ?? config.serviceFixtures?.contentType ?? "text/turtle";
  const header = response.headers.get("accept-post");
  if (!header) {
    return fail("AGGR-SVC-012", "Expected Service Collection HEAD to include Accept-Post.");
  }

  const formats = parseMediaTypeList(header);
  if (formats.includes(expected)) {
    return pass("AGGR-SVC-012", "Service Collection advertised the configured service request content type with Accept-Post.");
  }

  return fail("AGGR-SVC-012", "Service Collection Accept-Post did not include the configured service request content type.", {
    expected,
    acceptPost: header,
  });
}

async function validateServiceCollectionBody(response, collectionUrl) {
  if (response.status !== 200 || !response.text.trim()) {
    return skip("AGGR-SVC-013", "Skipping Service Collection RDF validation because GET did not return a body.");
  }

  try {
    const graph = await parseRdf(response.text, {
      contentType: response.headers.get("content-type") ?? "",
      baseUrl: collectionUrl,
    });
    const validation = await validateGraph("service-collection", graph);
    if (!validation.conforms) {
      return fail("AGGR-SVC-013", "Service Collection violates SHACL checks.", {
        violations: validation.violations,
      });
    }
  } catch (error) {
    return fail("AGGR-SVC-013", "Service Collection could not be parsed as RDF.", {
      error: error.message,
    });
  }

  return pass("AGGR-SVC-013", "Service Collection satisfies SHACL checks.");
}

function validateCreate(response) {
  if (response.status !== 201) {
    return fail("AGGR-SVC-004", `Expected service deployment POST to return 201 Created, got ${response.status}.`);
  }

  const location = response.headers.get("location");
  if (!isAbsoluteHttpUrl(location)) {
    return fail("AGGR-SVC-004", "Expected service deployment POST to include an absolute Location header.", {
      location,
    });
  }

  return pass("AGGR-SVC-004", "Service deployment POST returned 201 Created and an absolute Location header.");
}

async function validateCreatedServiceDescription(response) {
  if (!response.text.trim()) {
    return fail("AGGR-SVC-005", "Expected service deployment response body to include a Service Description.");
  }

  try {
    const graph = await parseRdf(response.text, {
      contentType: response.headers.get("content-type") ?? "",
      baseUrl: response.headers.get("location") ?? response.url,
    });
    const validation = await validateGraph("service-description", graph);
    if (!validation.conforms) {
      return fail("AGGR-SVC-005", "Created Service Description violates SHACL checks.", {
        violations: validation.violations,
      });
    }
  } catch (error) {
    return fail("AGGR-SVC-005", "Created Service Description could not be parsed as RDF.", {
      error: error.message,
    });
  }

  return pass("AGGR-SVC-005", "Created Service Description satisfies SHACL checks.");
}

async function validateServiceDescriptionGet(response, serviceUrl) {
  if (response.status !== 200) {
    return fail("AGGR-SVC-014", `Expected Service Description GET to return 200 OK, got ${response.status}.`);
  }

  if (!response.text.trim()) {
    return fail("AGGR-SVC-014", "Expected Service Description GET to include a response body.");
  }

  try {
    const graph = await parseRdf(response.text, {
      contentType: response.headers.get("content-type") ?? "",
      baseUrl: serviceUrl,
    });
    const validation = await validateGraph("service-description", graph);
    if (!validation.conforms) {
      return fail("AGGR-SVC-014", "Fetched Service Description violates SHACL checks.", {
        violations: validation.violations,
      });
    }
  } catch (error) {
    return fail("AGGR-SVC-014", "Fetched Service Description could not be parsed as RDF.", {
      error: error.message,
    });
  }

  return pass("AGGR-SVC-014", "Fetched Service Description satisfies SHACL checks.");
}

async function validateServiceOutputLink(config, createResponse, descriptionResponse, serviceUrl) {
  const outputUrl = config.service?.outputUrl ?? findServiceOutputUrl(createResponse.text) ?? findServiceOutputUrl(descriptionResponse.text);
  if (!isAbsoluteHttpUrl(outputUrl)) {
    return skip("AGGR-SVC-015", "No service output URL is configured or discoverable from the Service Description.");
  }

  const response = await request(outputUrl, {
    method: "HEAD",
    auth: config.auth,
    headers: { accept: "*/*" },
  });

  const link = response.headers.get("link");
  if (response.status < 200 || response.status >= 400) {
    return fail("AGGR-SVC-015", `Expected service output HEAD to return a non-error status, got ${response.status}.`);
  }

  if (hasFromServiceLink(link, serviceUrl)) {
    return pass("AGGR-SVC-015", "Service output linked back to the Service Description with aggr:fromService.");
  }

  return fail("AGGR-SVC-015", "Service output Link header did not include aggr:fromService relation to the Service Description.", {
    link,
    serviceUrl,
  });
}

async function runPatchChecks(config, serviceUrl, descriptionGet) {
  const patch = config.service?.patch;
  if (patch?.enabled !== true) return [];

  const contentType = patch.contentType ?? "application/merge-patch+json";
  const results = [validateAcceptPatch(descriptionGet, contentType)];

  const unsupported = await request(serviceUrl, {
    method: "PATCH",
    auth: config.auth,
    headers: {
      accept: "application/json, text/turtle, */*;q=0.1",
      "content-type": patch.unsupportedContentType ?? "application/octet-stream",
    },
    body: patch.unsupportedBody ?? "unsupported patch body",
  });
  results.push(validateStatus("AGGR-SVC-017", unsupported, 415, "unsupported PATCH content type"));

  const invalid = await request(serviceUrl, {
    method: "PATCH",
    auth: config.auth,
    headers: {
      accept: "application/json, text/turtle, */*;q=0.1",
      "content-type": contentType,
    },
    body: patch.invalidBody ?? "{",
  });
  results.push(validateStatus("AGGR-SVC-018", invalid, 400, "invalid PATCH request"));

  const valid = await request(serviceUrl, {
    method: "PATCH",
    auth: config.auth,
    headers: {
      accept: "text/turtle, application/ld+json;q=0.9, application/json;q=0.8, */*;q=0.1",
      "content-type": contentType,
    },
    body: patch.validBody ?? "{}",
  });
  results.push(await validateMutationDescription("AGGR-SVC-019", valid, serviceUrl, "PATCH"));

  const managed = await request(serviceUrl, {
    method: "PATCH",
    auth: config.auth,
    headers: {
      accept: "application/json, text/turtle, */*;q=0.1",
      "content-type": contentType,
    },
    body: patch.managedFieldBody ?? "{}",
  });
  results.push(validateStatus("AGGR-SVC-020", managed, 400, "PATCH request modifying Aggregator-managed fields"));

  return results;
}

async function runPutChecks(config, serviceUrl) {
  const put = config.service?.put;
  if (put?.enabled !== true) return [];

  const contentType = put.contentType ?? "text/turtle";
  const invalid = await request(serviceUrl, {
    method: "PUT",
    auth: config.auth,
    headers: {
      accept: "application/json, text/turtle, */*;q=0.1",
      "content-type": contentType,
    },
    body: put.invalidBody ?? "",
  });
  const results = [validateStatus("AGGR-SVC-021", invalid, 400, "invalid PUT request")];

  const valid = await request(serviceUrl, {
    method: "PUT",
    auth: config.auth,
    headers: {
      accept: "text/turtle, application/ld+json;q=0.9, application/json;q=0.8, */*;q=0.1",
      "content-type": contentType,
    },
    body: put.validBody ?? "",
  });
  results.push(await validateMutationDescription("AGGR-SVC-022", valid, serviceUrl, "PUT"));

  const managed = await request(serviceUrl, {
    method: "PUT",
    auth: config.auth,
    headers: {
      accept: "application/json, text/turtle, */*;q=0.1",
      "content-type": contentType,
    },
    body: put.managedFieldBody ?? put.validBody ?? "",
  });
  results.push(validateStatus("AGGR-SVC-023", managed, 400, "PUT request modifying Aggregator-managed fields"));

  return results;
}

async function runCatalogChecks(config, before, createResponse, descriptionResponse) {
  const catalogConfig = config.service?.catalog;
  if (catalogConfig?.enabled !== true) return [];

  if (!before) {
    return [
      skip("AGGR-SVC-024", "No instance-level Transformation Catalog URL is configured."),
      skip("AGGR-SVC-025", "No instance-level Transformation Catalog URL is configured."),
      skip("AGGR-SVC-026", "No instance-level Transformation Catalog URL is configured."),
      skip("AGGR-SVC-027", "No instance-level Transformation Catalog URL is configured."),
      skip("AGGR-SVC-028", "No instance-level Transformation Catalog URL is configured."),
    ];
  }

  const after = await fetchTransformationCatalog(before.url, config);
  const results = [validateCatalogChanged(before.response, after)];
  const afterGraph = await parseCatalogGraph(after);
  const beforeGraph = await parseCatalogGraph(before.response);

  results.push(validateAppliedFunctionAdvertised(beforeGraph, afterGraph, catalogConfig));
  results.push(validateNoDuplicateAppliedFunction(beforeGraph, afterGraph, catalogConfig));
  results.push(validateCompositeTransformationAdvertised(afterGraph, catalogConfig));
  results.push(validateCompositeServiceDescription(createResponse, descriptionResponse, catalogConfig));
  return results;
}

function validateEtagChanged(id, response, previousEtag, action) {
  if (response.status !== 200) {
    return fail(id, `Expected Service Collection HEAD after ${action} to return 200 OK, got ${response.status}.`);
  }

  const etag = response.headers.get("etag");
  if (!etag) {
    return fail(id, `Expected Service Collection HEAD after ${action} to include an ETag header.`);
  }

  if (etag === previousEtag) {
    return fail(id, `Expected Service Collection ETag to change after ${action}.`, {
      previous: previousEtag,
      actual: etag,
    });
  }

  return pass(id, `Service Collection ETag changed after ${action}.`);
}

function validateAcceptPatch(response, contentType) {
  const header = response.headers.get("accept-patch");
  if (!header) {
    return fail("AGGR-SVC-016", "Expected Service Description GET to include Accept-Patch.");
  }

  const formats = parseMediaTypeList(header);
  if (formats.includes(contentType)) {
    return pass("AGGR-SVC-016", "Service Description advertised the configured PATCH content type.");
  }

  return fail("AGGR-SVC-016", "Service Description Accept-Patch did not include the configured PATCH content type.", {
    expected: contentType,
    acceptPatch: header,
  });
}

function validateStatus(id, response, expected, label) {
  if (response.status === expected) {
    return pass(id, `${label} returned ${expected}.`);
  }

  return fail(id, `Expected ${label} to return ${expected}, got ${response.status}.`);
}

async function validateMutationDescription(id, response, serviceUrl, method) {
  if (response.status !== 200) {
    return fail(id, `Expected valid ${method} to return 200 OK, got ${response.status}.`);
  }

  if (!response.text.trim()) {
    return fail(id, `Expected valid ${method} response to include a Service Description body.`);
  }

  try {
    const graph = await parseRdf(response.text, {
      contentType: response.headers.get("content-type") ?? "",
      baseUrl: serviceUrl,
    });
    const validation = await validateGraph("service-description", graph);
    if (!validation.conforms) {
      return fail(id, `Valid ${method} response violates Service Description SHACL checks.`, {
        violations: validation.violations,
      });
    }
  } catch (error) {
    return fail(id, `Valid ${method} response could not be parsed as RDF.`, {
      error: error.message,
    });
  }

  return pass(id, `Valid ${method} returned 200 OK with a conforming Service Description.`);
}

function validateCatalogChanged(before, after) {
  if (!after || after.status !== 200 || !after.text.trim()) {
    return fail("AGGR-SVC-024", `Expected post-create Transformation Catalog GET to return 200 with a body, got ${after?.status ?? "no response"}.`);
  }

  const beforeEtag = before.headers.get("etag");
  const afterEtag = after.headers.get("etag");
  if (beforeEtag && afterEtag && beforeEtag !== afterEtag) {
    return pass("AGGR-SVC-024", "Instance-level Transformation Catalog ETag changed after service creation.");
  }

  if (before.text !== after.text) {
    return pass("AGGR-SVC-024", "Instance-level Transformation Catalog representation changed after service creation.");
  }

  return fail("AGGR-SVC-024", "Expected instance-level Transformation Catalog to change after service creation.");
}

function validateAppliedFunctionAdvertised(_beforeGraph, afterGraph, config) {
  if (config.appliedFunction?.enabled !== true) {
    return skip("AGGR-SVC-025", "service.catalog.appliedFunction.enabled is not set.");
  }
  if (!afterGraph) {
    return fail("AGGR-SVC-025", "Post-create Transformation Catalog could not be parsed.");
  }

  const applied = config.appliedFunction.uri;
  if (applied && afterGraph.has({ predicate: AGGR.hasAppliedFunction, object: applied })) {
    return pass("AGGR-SVC-025", "Transformation Catalog advertised the configured Applied Function.");
  }

  const appliedFunctionCount = countAppliedFunctionLinks(afterGraph);
  if (!applied && appliedFunctionCount > 0) {
    return pass("AGGR-SVC-025", "Transformation Catalog advertised at least one Applied Function.");
  }

  return fail("AGGR-SVC-025", "Expected Transformation Catalog to advertise an Applied Function.");
}

function validateNoDuplicateAppliedFunction(beforeGraph, afterGraph, config) {
  if (config.equivalentAppliedFunction?.enabled !== true) {
    return skip("AGGR-SVC-026", "service.catalog.equivalentAppliedFunction.enabled is not set.");
  }
  if (!beforeGraph || !afterGraph) {
    return fail("AGGR-SVC-026", "Transformation Catalog could not be parsed before and after service creation.");
  }

  const beforeCount = countAppliedFunctionLinks(beforeGraph);
  const afterCount = countAppliedFunctionLinks(afterGraph);
  if (afterCount === beforeCount) {
    return pass("AGGR-SVC-026", "Equivalent Applied Function did not create a duplicate catalog entry.");
  }

  return fail("AGGR-SVC-026", "Equivalent Applied Function changed the number of catalog entries.", {
    beforeCount,
    afterCount,
  });
}

function validateCompositeTransformationAdvertised(afterGraph, config) {
  if (config.composite?.enabled !== true) {
    return skip("AGGR-SVC-027", "service.catalog.composite.enabled is not set.");
  }
  if (!afterGraph) {
    return fail("AGGR-SVC-027", "Post-create Transformation Catalog could not be parsed.");
  }

  const transformation = config.composite.transformation;
  if (!isAbsoluteHttpUrl(transformation)) {
    return fail("AGGR-SVC-027", "Composite catalog check requires service.catalog.composite.transformation to be an absolute URL.");
  }

  if (afterGraph.has({ predicate: AGGR.hasTransformation, object: transformation })) {
    return pass("AGGR-SVC-027", "Transformation Catalog advertised the composite transformation.");
  }

  return fail("AGGR-SVC-027", "Transformation Catalog did not advertise the configured composite transformation.", {
    transformation,
  });
}

function validateCompositeServiceDescription(createResponse, descriptionResponse, config) {
  if (config.composite?.enabled !== true) {
    return skip("AGGR-SVC-028", "service.catalog.composite.enabled is not set.");
  }

  const transformation = config.composite.transformation;
  if (!isAbsoluteHttpUrl(transformation)) {
    return fail("AGGR-SVC-028", "Composite Service Description check requires an absolute composite transformation URL.");
  }

  if (descriptionIncludesPerforms(descriptionResponse.text, transformation) || descriptionIncludesPerforms(createResponse.text, transformation)) {
    return pass("AGGR-SVC-028", "Composite Service Description performs the configured composite transformation.");
  }

  return fail("AGGR-SVC-028", "Composite Service Description did not perform the configured composite transformation.", {
    transformation,
  });
}

function validateDelete(response) {
  if (response.status === 200 || response.status === 204) {
    return pass("AGGR-SVC-007", "Created service DELETE returned a successful deletion status.");
  }

  return fail("AGGR-SVC-007", `Expected created service DELETE to return 200 OK or 204 No Content, got ${response.status}.`);
}

async function loadServiceRequest(config) {
  const path = serviceRequestPath(config);
  return readServiceFixture(path, config.service?.contentType ?? config.serviceFixtures?.contentType);
}

async function loadTransformationCatalogForChecks(config) {
  if (config.service?.catalog?.enabled !== true) return undefined;

  const url = config.service.catalog.url
    ?? config.service.transformationCatalogUrl
    ?? config.transformationCatalogUrl
    ?? config.instance?.transformationCatalogUrl;

  if (!isAbsoluteHttpUrl(url)) return undefined;
  return {
    url,
    response: await fetchTransformationCatalog(url, config),
  };
}

function fetchTransformationCatalog(url, config) {
  return request(url, {
    auth: config.auth,
    headers: {
      accept: "text/turtle, application/ld+json;q=0.9, application/json;q=0.8, */*;q=0.1",
    },
  });
}

async function parseCatalogGraph(response) {
  if (!response || response.status !== 200 || !response.text.trim()) return undefined;
  try {
    return await parseRdf(response.text, {
      contentType: response.headers.get("content-type") ?? "",
      baseUrl: response.url,
    });
  } catch {
    return undefined;
  }
}

async function readServiceFixture(path, contentType) {
  return {
    body: await readFile(path, "utf8"),
    contentType: contentType ?? inferContentType(path),
  };
}

function serviceRequestPath(config) {
  return config.service?.validServiceRequest ?? config.serviceFixtures?.validServiceRequest;
}

function parseMediaTypeList(value) {
  return value
    .split(",")
    .map((item) => item.trim().split(";")[0].trim().toLowerCase())
    .filter(Boolean);
}

function findServiceOutputUrl(text) {
  if (typeof text !== "string") return undefined;
  const dcatAccessUrl = /dcat:accessURL\s+<([^>]+)>/.exec(text);
  if (dcatAccessUrl) return dcatAccessUrl[1];

  const jsonAccessUrl = /"accessURL"\s*:\s*"([^"]+)"/.exec(text)
    ?? /"dcat:accessURL"\s*:\s*"([^"]+)"/.exec(text);
  return jsonAccessUrl?.[1];
}

function countAppliedFunctionLinks(graph) {
  return graph.match({ predicate: AGGR.hasAppliedFunction }).length;
}

function descriptionIncludesPerforms(text, transformation) {
  if (typeof text !== "string" || !text.trim()) return false;
  return text.includes(`aggr:performs <${transformation}>`)
    || text.includes(`<${AGGR.performs}> <${transformation}>`)
    || text.includes(`"performs": "${transformation}"`)
    || text.includes(`"aggr:performs": "${transformation}"`);
}

function hasFromServiceLink(header, serviceUrl) {
  if (!header) return false;
  const relation = "https://spec.knows.idlab.ugent.be/aggregator-protocol/latest/#fromService";
  return splitLinkHeader(header).some((link) => {
    const targetMatch = /^<([^>]+)>/.exec(link);
    const relMatch = /(?:^|;)\s*rel="?([^";]+)"?/i.exec(link);
    return targetMatch?.[1] === serviceUrl && relMatch?.[1] === relation;
  });
}

function splitLinkHeader(header) {
  const links = [];
  let current = "";
  let inAngle = false;
  let inQuote = false;

  for (const char of header) {
    if (char === "<" && !inQuote) inAngle = true;
    if (char === ">" && !inQuote) inAngle = false;
    if (char === "\"") inQuote = !inQuote;
    if (char === "," && !inAngle && !inQuote) {
      links.push(current.trim());
      current = "";
    } else {
      current += char;
    }
  }

  if (current.trim()) links.push(current.trim());
  return links;
}

function inferContentType(path) {
  if (path.endsWith(".json") || path.endsWith(".jsonld")) {
    return "application/ld+json";
  }
  return "text/turtle";
}

function lifecycleSkipped(reason) {
  return [
    skip("AGGR-SVC-004", reason),
    skip("AGGR-SVC-005", reason),
    skip("AGGR-SVC-006", reason),
    skip("AGGR-SVC-007", reason),
    skip("AGGR-SVC-008", reason),
  ];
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
