import { loadAssertionRegistry } from "../assertions/registry.js";

export async function loadConformanceCatalog() {
  const registry = await loadAssertionRegistry();
  const assertions = registry.assertions;
  const byId = new Map(assertions.map((assertion) => [assertion.id, assertion]));
  return { assertions, byId };
}

export function selectApplicableAssertions(catalog, capabilities) {
  return catalog.assertions.map((assertion) => {
    const required = assertion.requiresCapabilities;
    const missing = required.filter((capability) => !capabilities[capability]);
    return {
      assertion,
      applicable: missing.length === 0,
      reason: missing.length > 0 ? `Missing capability: ${missing.join(", ")}` : "Applicable",
      missingCapabilities: missing,
    };
  });
}
