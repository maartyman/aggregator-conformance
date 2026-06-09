import { readConfigFile } from "../config/load-config.js";

const DEFAULT_CAPABILITY_MANIFEST = new URL("../../capabilities/manifest.yml", import.meta.url);

export async function loadCapabilityManifest(manifestPath = DEFAULT_CAPABILITY_MANIFEST.pathname) {
  const manifest = await readConfigFile(manifestPath);
  const capabilities = manifest.capabilities ?? {};
  const errors = [];

  if (!isObject(capabilities)) {
    errors.push("capabilities must be an object.");
    return { capabilities: {}, errors };
  }

  for (const [name, capability] of Object.entries(capabilities)) {
    if (!isObject(capability)) {
      errors.push(`capabilities.${name} must be an object.`);
      continue;
    }
    if (typeof capability.description !== "string" || !capability.description.trim()) {
      errors.push(`capabilities.${name}.description is required.`);
    }
    if (typeof capability.default !== "boolean") {
      errors.push(`capabilities.${name}.default must be a boolean.`);
    }
    if (capability.dependsOn !== undefined && !isStringArray(capability.dependsOn)) {
      errors.push(`capabilities.${name}.dependsOn must be an array of capability names.`);
    }
  }

  return { capabilities, errors };
}

export function resolveCapabilities(deployment, manifest) {
  const claimed = deployment.capabilities ?? {};
  const resolved = {};
  const warnings = [];
  const missing = [];

  for (const [name, capability] of Object.entries(manifest.capabilities)) {
    if (!Object.hasOwn(claimed, name)) {
      missing.push(name);
      warnings.push(`Missing capability declaration in deployment descriptor: ${name}`);
    }
    resolved[name] = claimed[name] ?? capability.default;
  }

  for (const [name, value] of Object.entries(claimed)) {
    if (!Object.hasOwn(manifest.capabilities, name)) {
      warnings.push(`Unknown capability in deployment descriptor: ${name}`);
    }
    if (typeof value !== "boolean") {
      warnings.push(`Capability ${name} should be true or false.`);
    }
    resolved[name] = value === true;
  }

  for (const [name, capability] of Object.entries(manifest.capabilities)) {
    if (!resolved[name]) continue;
    for (const dependency of capability.dependsOn ?? []) {
      if (!resolved[dependency]) {
        warnings.push(`Capability ${name} is true but dependency ${dependency} is false.`);
      }
    }
  }

  return { capabilities: resolved, warnings, missing };
}

function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isStringArray(value) {
  return Array.isArray(value) && value.every((item) => typeof item === "string" && item.trim());
}
