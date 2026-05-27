const KNOWN_PROFILES = new Set(["discovery", "instance", "management", "provenance", "rdf", "security", "service"]);
const REPORT_FORMATS = new Set(["text", "json", "junit"]);
const AUTH_MODES = new Set(["none", "bearer"]);
const MANAGEMENT_FLOWS = new Set(["none", "provision", "authorization_code", "device_code"]);

export function validateConfig(config, { requireBaseUrl = true } = {}) {
  const errors = [];
  const warnings = [];
  const info = [];

  if (requireBaseUrl && !config.baseUrl) {
    errors.push("Missing baseUrl.");
  }

  validateUrl(errors, config.baseUrl, "baseUrl");
  validateUrl(warnings, config.aggregatorUrl, "aggregatorUrl", { optional: true });
  validateUrl(warnings, config.serviceCollectionUrl, "serviceCollectionUrl", { optional: true });
  validateUrl(warnings, config.transformationCatalogUrl, "transformationCatalogUrl", { optional: true });
  validateUrl(warnings, config.provenanceLogUrl, "provenanceLogUrl", { optional: true });
  validateUrl(warnings, config.serviceDescriptionUrl, "serviceDescriptionUrl", { optional: true });

  const profiles = config.profiles ?? ["discovery"];
  if (!Array.isArray(profiles) || profiles.some((profile) => typeof profile !== "string")) {
    errors.push("profiles must be an array of profile names.");
  } else {
    for (const profile of profiles) {
      if (!KNOWN_PROFILES.has(profile)) {
        errors.push(`Unknown profile: ${profile}.`);
      }
    }
  }

  if (config.report !== undefined && !REPORT_FORMATS.has(config.report)) {
    errors.push(`report must be one of: ${[...REPORT_FORMATS].join(", ")}.`);
  }

  validateAuth(errors, warnings, config.auth ?? { mode: "none" }, "auth");
  validateProfileAuth(errors, warnings, config.profileAuth);
  validateManagement(errors, warnings, info, config.management, config.capabilities?.managementFlows);
  validateService(errors, warnings, info, config);
  validateSecurity(warnings, config.security);
  validateProvenance(warnings, info, config);
  validateCapabilities(errors, warnings, config.capabilities);
  validateMutatingSafety(errors, config);

  return { valid: errors.length === 0, errors, warnings, info };
}

export function normalizeConfig(config) {
  const normalized = {
    ...config,
    profiles: config.profiles?.length ? config.profiles : ["discovery"],
    auth: config.auth ?? { mode: "none" },
    report: config.report ?? "text",
  };

  const serviceCapabilities = normalized.capabilities?.service;
  if (serviceCapabilities) {
    normalized.service = {
      ...normalized.service,
      ...(serviceCapabilities.patch === undefined ? {} : {
        patch: {
          ...normalized.service?.patch,
          enabled: serviceCapabilities.patch,
        },
      }),
      ...(serviceCapabilities.put === undefined ? {} : {
        put: {
          ...normalized.service?.put,
          enabled: serviceCapabilities.put,
        },
      }),
    };
  }

  return normalized;
}

export function mutatingReasons(config) {
  const reasons = [];
  if (config.management?.lifecycleFlow) {
    reasons.push(`management.lifecycleFlow=${config.management.lifecycleFlow}`);
  }
  if (config.management?.authorizationCode?.finish) {
    reasons.push("management.authorizationCode.finish");
  }
  if (config.management?.authorizationCode?.update) {
    reasons.push("management.authorizationCode.update");
  }
  if (config.management?.deviceCode?.complete === true) {
    reasons.push("management.deviceCode.complete");
  }
  if (config.management?.deviceCode?.update) {
    reasons.push("management.deviceCode.update");
  }
  if (config.management?.negative) {
    reasons.push("management.negative");
  }
  if (config.service?.validServiceRequest || config.serviceFixtures?.validServiceRequest) {
    reasons.push("service POST fixture");
  }
  if (config.service?.patch?.enabled === true) {
    reasons.push("service PATCH checks");
  }
  if (config.service?.put?.enabled === true) {
    reasons.push("service PUT checks");
  }
  return reasons;
}

function validateProfileAuth(errors, warnings, profileAuth) {
  if (profileAuth === undefined) return;
  if (!isObject(profileAuth)) {
    errors.push("profileAuth must be an object keyed by profile name.");
    return;
  }

  for (const [profile, auth] of Object.entries(profileAuth)) {
    if (!KNOWN_PROFILES.has(profile)) {
      warnings.push(`profileAuth.${profile} does not match a known profile.`);
    }
    validateAuth(errors, warnings, auth, `profileAuth.${profile}`);
  }
}

function validateAuth(errors, warnings, auth, path) {
  if (!isObject(auth)) {
    errors.push(`${path} must be an object.`);
    return;
  }

  const mode = auth.mode ?? "none";
  if (!AUTH_MODES.has(mode)) {
    errors.push(`${path}.mode must be one of: ${[...AUTH_MODES].join(", ")}.`);
  }

  if (mode === "bearer" && !auth.token && !auth.tokenEnv && !auth.tokenCommand) {
    warnings.push(`${path}.mode is bearer but no token, tokenEnv, or tokenCommand is configured.`);
  }

  if (auth.tokenEnv !== undefined && typeof auth.tokenEnv !== "string") {
    errors.push(`${path}.tokenEnv must be a string.`);
  }
  if (auth.tokenCommand !== undefined) {
    const validString = typeof auth.tokenCommand === "string" && auth.tokenCommand.trim();
    const validArray = Array.isArray(auth.tokenCommand)
      && auth.tokenCommand.length > 0
      && auth.tokenCommand.every((part) => typeof part === "string" && part.trim());
    if (!validString && !validArray) {
      errors.push(`${path}.tokenCommand must be a command string or an array of command arguments.`);
    }
  }
}

function validateManagement(errors, warnings, info, management, advertisedFlows) {
  if (!management) return;
  if (!isObject(management)) {
    errors.push("management must be an object.");
    return;
  }

  if (management.lifecycleFlow && !MANAGEMENT_FLOWS.has(management.lifecycleFlow)) {
    errors.push(`management.lifecycleFlow must be one of: ${[...MANAGEMENT_FLOWS].join(", ")}.`);
  }

  if (Array.isArray(advertisedFlows) && management.lifecycleFlow && !advertisedFlows.includes(management.lifecycleFlow)) {
    warnings.push(`management.lifecycleFlow is ${management.lifecycleFlow}, but capabilities.managementFlows does not include it.`);
  }

  if (management.lifecycleFlow) {
    info.push(`Management lifecycle checks are enabled for ${management.lifecycleFlow}.`);
  }
}

function validateService(errors, warnings, info, config) {
  const service = config.service;
  if (service !== undefined && !isObject(service)) {
    errors.push("service must be an object.");
    return;
  }

  if (service?.collectionUrl) {
    validateUrl(warnings, service.collectionUrl, "service.collectionUrl");
  }
  if (service?.contentType && typeof service.contentType !== "string") {
    errors.push("service.contentType must be a string.");
  }
  if (service?.patch?.enabled === true) info.push("Service PATCH checks are enabled.");
  if (service?.put?.enabled === true) info.push("Service PUT checks are enabled.");
  if (config.serviceFixtures?.validServiceRequest || service?.validServiceRequest) {
    info.push("Service POST lifecycle checks are enabled.");
  }
}

function validateSecurity(warnings, security) {
  if (!security) return;
  validateUrl(warnings, security.protectedResourceUrl, "security.protectedResourceUrl", { optional: true });
  validateUrl(warnings, security.resourceUrl, "security.resourceUrl", { optional: true });
  validateUrl(warnings, security.umaMetadataUrl, "security.umaMetadataUrl", { optional: true });
  validateUrl(warnings, security.tokenEndpoint, "security.tokenEndpoint", { optional: true });
  validateUrl(warnings, security.introspectionEndpoint, "security.introspectionEndpoint", { optional: true });
}

function validateProvenance(warnings, info, config) {
  const provenance = config.provenance;
  if (config.capabilities?.provenance === true || provenance?.logUrl || provenance?.serviceDescriptionUrl) {
    info.push("Provenance checks are configured.");
  }
  validateUrl(warnings, provenance?.logUrl, "provenance.logUrl", { optional: true });
  validateUrl(warnings, provenance?.serviceDescriptionUrl, "provenance.serviceDescriptionUrl", { optional: true });
}

function validateCapabilities(errors, warnings, capabilities) {
  if (capabilities === undefined) return;
  if (!isObject(capabilities)) {
    errors.push("capabilities must be an object.");
    return;
  }

  validateBoolean(errors, capabilities.provenance, "capabilities.provenance");
  validateStringArray(errors, capabilities.managementFlows, "capabilities.managementFlows", MANAGEMENT_FLOWS);
  validateStringArray(errors, capabilities.rdfSerializations, "capabilities.rdfSerializations");

  if (capabilities.service !== undefined) {
    if (!isObject(capabilities.service)) {
      errors.push("capabilities.service must be an object.");
    } else {
      validateBoolean(errors, capabilities.service.post, "capabilities.service.post");
      validateBoolean(errors, capabilities.service.patch, "capabilities.service.patch");
      validateBoolean(errors, capabilities.service.put, "capabilities.service.put");
    }
  }

  if (capabilities.service?.post === false) {
    warnings.push("capabilities.service.post is false; service POST lifecycle fixtures will be treated as inconsistent config.");
  }
}

function validateMutatingSafety(errors, config) {
  const reasons = mutatingReasons(config);
  if (reasons.length > 0 && config.allowMutating !== true) {
    errors.push(`Mutating checks require allowMutating: true (${reasons.join(", ")}).`);
  }
  if (config.capabilities?.service?.post === false && (config.serviceFixtures?.validServiceRequest || config.service?.validServiceRequest)) {
    errors.push("capabilities.service.post is false but a service POST fixture is configured.");
  }
}

function validateBoolean(errors, value, path) {
  if (value !== undefined && typeof value !== "boolean") {
    errors.push(`${path} must be a boolean.`);
  }
}

function validateStringArray(errors, value, path, allowedValues) {
  if (value === undefined) return;
  if (!Array.isArray(value) || value.some((item) => typeof item !== "string")) {
    errors.push(`${path} must be an array of strings.`);
    return;
  }
  if (allowedValues) {
    for (const item of value) {
      if (!allowedValues.has(item)) {
        errors.push(`${path} contains unsupported value: ${item}.`);
      }
    }
  }
}

function validateUrl(messages, value, path, { optional = false } = {}) {
  if (value === undefined || value === null || value === "") {
    if (!optional && value !== undefined) messages.push(`${path} must be an absolute http(s) URL.`);
    return;
  }
  try {
    const url = new URL(value);
    if (url.protocol !== "http:" && url.protocol !== "https:") {
      messages.push(`${path} must use http or https: ${value}.`);
    }
  } catch {
    messages.push(`${path} must be an absolute http(s) URL: ${value}.`);
  }
}

function isObject(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
