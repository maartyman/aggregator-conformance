import { fail, pass } from "../assertions/result.js";
import { requestJson } from "../http/client.js";

const REQUIRED_MEMBERS = [
  "management_endpoint",
  "supported_management_flows",
  "supported_management_request_formats",
  "version",
  "client_identifier",
  "transformation_catalog",
];

const URL_MEMBERS = [
  "management_endpoint",
  "client_identifier",
  "transformation_catalog",
];

const MANAGEMENT_FLOWS = new Set([
  "none",
  "provision",
  "authorization_code",
  "device_code",
]);

const REQUIRED_REQUEST_FORMATS = new Set([
  "application/json",
  "application/x-www-form-urlencoded",
]);

export async function runDiscoveryProfile(config) {
  const results = [];
  const response = await requestJson(config.baseUrl, { auth: config.auth });

  if (!response.ok) {
    return [
      fail("AGGR-SERVER-001", `Expected server description at ${config.baseUrl} to return 2xx, got ${response.status}`),
    ];
  }

  if (!isObject(response.body)) {
    return [
      pass("AGGR-SERVER-001", "Server description endpoint returned a successful response."),
      fail("AGGR-SERVER-002", "Expected server description response body to be a JSON object."),
    ];
  }

  results.push(pass("AGGR-SERVER-001", "Server description endpoint returned a successful JSON response."));
  results.push(validateRequiredMembers(response.body));
  results.push(validateAbsoluteUrls(response.body));
  results.push(validateManagementFlows(response.body));
  results.push(validateRequestFormats(response.body));
  results.push(validateVersion(response.body));

  return results;
}

function validateRequiredMembers(description) {
  const missing = REQUIRED_MEMBERS.filter((member) => !(member in description));
  if (missing.length > 0) {
    return fail("AGGR-SERVER-002", "Server description is missing required members.", { missing });
  }
  return pass("AGGR-SERVER-002", "Server description contains all required members.");
}

function validateAbsoluteUrls(description) {
  const invalid = URL_MEMBERS.filter((member) => !isAbsoluteHttpUrl(description[member]));
  if (invalid.length > 0) {
    return fail("AGGR-SERVER-003", "Endpoint members must be absolute HTTP(S) URLs.", { invalid });
  }
  return pass("AGGR-SERVER-003", "Endpoint members are absolute HTTP(S) URLs.");
}

function validateManagementFlows(description) {
  const flows = description.supported_management_flows;
  if (!Array.isArray(flows)) {
    return fail("AGGR-SERVER-004", "supported_management_flows must be an array.");
  }

  const invalid = flows.filter((flow) => !MANAGEMENT_FLOWS.has(flow));
  if (invalid.length > 0) {
    return fail("AGGR-SERVER-004", "supported_management_flows contains undefined flow tokens.", { invalid });
  }

  return pass("AGGR-SERVER-004", "supported_management_flows only contains defined flow tokens.");
}

function validateRequestFormats(description) {
  const formats = description.supported_management_request_formats;
  if (!Array.isArray(formats)) {
    return fail("AGGR-SERVER-005", "supported_management_request_formats must be an array.");
  }

  const hasRequiredFormat = formats.some((format) => REQUIRED_REQUEST_FORMATS.has(format));
  if (!hasRequiredFormat) {
    return fail(
      "AGGR-SERVER-005",
      "supported_management_request_formats must include application/json, application/x-www-form-urlencoded, or both.",
      { formats },
    );
  }

  const invalidMediaTypes = formats.filter((format) => !isMediaType(format));
  if (invalidMediaTypes.length > 0) {
    return fail("AGGR-SERVER-005", "supported_management_request_formats contains invalid media types.", {
      invalid: invalidMediaTypes,
    });
  }

  return pass("AGGR-SERVER-005", "supported_management_request_formats includes a required request format.");
}

function validateVersion(description) {
  if (typeof description.version !== "string" || !isSemver(description.version)) {
    return fail("AGGR-SERVER-006", "version must be a semantic version string.", { version: description.version });
  }
  return pass("AGGR-SERVER-006", "version is a semantic version string.");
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

function isMediaType(value) {
  return typeof value === "string" && /^[\w!#$&^.+-]+\/[\w!#$&^.+-]+$/.test(value);
}

function isSemver(value) {
  return /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/.test(value);
}
