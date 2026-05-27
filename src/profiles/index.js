import { runDiscoveryProfile } from "./discovery.js";
import { runInstanceProfile } from "./instance.js";
import { runManagementProfile } from "./management.js";
import { runProvenanceProfile } from "./provenance.js";
import { runRdfProfile } from "./rdf.js";
import { runSecurityProfile } from "./security.js";
import { runServiceProfile } from "./service.js";

const PROFILES = {
  discovery: runDiscoveryProfile,
  instance: runInstanceProfile,
  management: runManagementProfile,
  provenance: runProvenanceProfile,
  rdf: runRdfProfile,
  security: runSecurityProfile,
  service: runServiceProfile,
};

export async function runProfiles(config) {
  const results = [];

  for (const profile of config.profiles) {
    const runner = PROFILES[profile];
    if (!runner) {
      results.push({
        id: `PROFILE-${profile}`,
        status: "fail",
        message: `Unknown profile: ${profile}`,
      });
      continue;
    }

    results.push(...await runner(configForProfile(config, profile)));
  }

  return results;
}

function configForProfile(config, profile) {
  return {
    ...config,
    auth: config.profileAuth?.[profile] ?? config.auth,
  };
}
