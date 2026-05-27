import { fail, pass, skip } from "../assertions/result.js";
import { requestJson } from "../http/client.js";

const REQUIRED_MEMBERS = [
  "created_at",
  "login_status",
  "transformation_catalog",
  "service_collection_endpoint",
];

const URL_MEMBERS = [
  "id",
  "transformation_catalog",
  "service_collection_endpoint",
];

export async function runInstanceProfile(config) {
  const aggregatorUrl = config.instance?.aggregatorUrl ?? config.aggregatorUrl;
  if (!aggregatorUrl) {
    return [
      skip("AGGR-INST-001", "No aggregatorUrl configured for the instance profile."),
      skip("AGGR-INST-002", "No aggregatorUrl configured for the instance profile."),
      skip("AGGR-INST-003", "No aggregatorUrl configured for the instance profile."),
      skip("AGGR-INST-004", "No aggregatorUrl configured for the instance profile."),
      skip("AGGR-INST-005", "No aggregatorUrl configured for the instance profile."),
    ];
  }

  const response = await requestJson(aggregatorUrl, { auth: config.auth });
  if (!response.ok) {
    return [
      fail("AGGR-INST-001", `Expected Aggregator Description at ${aggregatorUrl} to return 2xx, got ${response.status}.`),
    ];
  }

  if (!isObject(response.body)) {
    return [
      pass("AGGR-INST-001", "Aggregator Description endpoint returned a successful response."),
      fail("AGGR-INST-002", "Expected Aggregator Description response body to be a JSON object."),
    ];
  }

  return [
    pass("AGGR-INST-001", "Aggregator Description endpoint returned a successful JSON response."),
    validateRequiredMembers(response.body),
    validateAbsoluteUrls(response.body),
    validateTimestamps(response.body),
    validateLoginStatus(response.body),
  ];
}

function validateRequiredMembers(description) {
  const missing = REQUIRED_MEMBERS.filter((member) => !(member in description));
  if (missing.length > 0) {
    return fail("AGGR-INST-002", "Aggregator Description is missing required members.", { missing });
  }
  return pass("AGGR-INST-002", "Aggregator Description contains all required members.");
}

function validateAbsoluteUrls(description) {
  const invalid = URL_MEMBERS
    .filter((member) => member in description)
    .filter((member) => !isAbsoluteHttpUrl(description[member]));

  if (invalid.length > 0) {
    return fail("AGGR-INST-003", "Instance endpoint members must be absolute HTTP(S) URLs.", { invalid });
  }

  return pass("AGGR-INST-003", "Instance endpoint members are absolute HTTP(S) URLs.");
}

function validateTimestamps(description) {
  const invalid = ["created_at", "token_expiry"]
    .filter((member) => member in description)
    .filter((member) => typeof description[member] !== "string" || Number.isNaN(Date.parse(description[member])));

  if (invalid.length > 0) {
    return fail("AGGR-INST-004", "Timestamp members must be valid date-time strings.", { invalid });
  }

  return pass("AGGR-INST-004", "Timestamp members are valid date-time strings.");
}

function validateLoginStatus(description) {
  if (typeof description.login_status !== "boolean") {
    return fail("AGGR-INST-005", "login_status must be a boolean.", { login_status: description.login_status });
  }

  return pass("AGGR-INST-005", "login_status is a boolean.");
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
