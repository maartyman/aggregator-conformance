import { fail, pass, skip } from "../assertions/result.js";
import { request } from "../http/client.js";
import { parseRdf } from "../rdf/parse.js";
import { AGGR } from "../rdf/vocab.js";
import { validateGraph } from "../validate/builtin-shapes.js";

export async function runProvenanceProfile(config) {
  const resolution = await resolveProvenanceLogUrl(config);
  if (resolution.result.status !== "pass") {
    return [
      resolution.result,
      skip("AGGR-PROV-002", "No provenance log URL is available."),
      skip("AGGR-PROV-003", "No provenance log URL is available."),
      skip("AGGR-PROV-004", "No provenance log URL is available."),
    ];
  }

  const response = await request(resolution.url, {
    auth: config.auth,
    headers: {
      accept: "text/turtle, application/ld+json;q=0.9, application/n-triples;q=0.8, */*;q=0.1",
    },
  });

  if (!response.ok) {
    return [
      resolution.result,
      fail("AGGR-PROV-002", `Expected provenance log to return 2xx, got ${response.status}.`),
      skip("AGGR-PROV-003", "Provenance log was unavailable."),
      skip("AGGR-PROV-004", "Provenance log was unavailable."),
    ];
  }

  let graph;
  try {
    graph = await parseRdf(response.text, {
      contentType: response.headers.get("content-type") ?? "",
      baseUrl: resolution.url,
    });
  } catch (error) {
    return [
      resolution.result,
      pass("AGGR-PROV-002", "Provenance log was retrieved."),
      fail("AGGR-PROV-003", "Provenance log could not be parsed as RDF.", { error: error.message }),
      skip("AGGR-PROV-004", "Provenance log was not parseable."),
    ];
  }

  const validation = await validateGraph("provenance-log", graph);

  return [
    resolution.result,
    pass("AGGR-PROV-002", "Provenance log was retrieved."),
    pass("AGGR-PROV-003", "Provenance log was parsed as RDF."),
    validation.conforms
      ? pass("AGGR-PROV-004", "Provenance log satisfies SHACL checks.")
      : fail("AGGR-PROV-004", "Provenance log violates SHACL checks.", {
        violations: validation.violations,
      }),
  ];
}

async function resolveProvenanceLogUrl(config) {
  const configured = config.provenance?.logUrl
    ?? config.service?.provenanceLogUrl
    ?? config.provenanceLogUrl;

  if (configured) {
    if (!isAbsoluteHttpUrl(configured)) {
      return {
        result: fail("AGGR-PROV-001", "Configured provenance log URL must be an absolute HTTP(S) URL.", {
          provenanceLogUrl: configured,
        }),
      };
    }

    return {
      url: configured,
      result: pass("AGGR-PROV-001", "Provenance log URL loaded from configuration."),
    };
  }

  const serviceDescriptionUrl = config.provenance?.serviceDescriptionUrl
    ?? config.service?.descriptionUrl
    ?? config.serviceDescriptionUrl;

  if (!serviceDescriptionUrl) {
    return {
      result: skip("AGGR-PROV-001", "No provenance log URL or service description URL configured."),
    };
  }

  if (!isAbsoluteHttpUrl(serviceDescriptionUrl)) {
    return {
      result: fail("AGGR-PROV-001", "Configured service description URL must be an absolute HTTP(S) URL.", {
        serviceDescriptionUrl,
      }),
    };
  }

  const response = await request(serviceDescriptionUrl, {
    auth: config.auth,
    headers: {
      accept: "text/turtle, application/ld+json;q=0.9, application/n-triples;q=0.8, */*;q=0.1",
    },
  });

  if (!response.ok) {
    return {
      result: fail("AGGR-PROV-001", `Could not fetch service description to discover provenance log, got ${response.status}.`),
    };
  }

  let graph;
  try {
    graph = await parseRdf(response.text, {
      contentType: response.headers.get("content-type") ?? "",
      baseUrl: serviceDescriptionUrl,
    });
  } catch (error) {
    return {
      result: fail("AGGR-PROV-001", "Could not parse service description to discover provenance log.", {
        error: error.message,
      }),
    };
  }

  const candidates = graph.match({ predicate: AGGR.provenanceLog }).map((triple) => triple.object);
  const provenanceLogUrl = candidates.find(isAbsoluteHttpUrl);

  if (!provenanceLogUrl) {
    return {
      result: skip("AGGR-PROV-001", "Service description does not advertise aggr:provenanceLog."),
    };
  }

  return {
    url: provenanceLogUrl,
    result: pass("AGGR-PROV-001", "Provenance log URL discovered from service description."),
  };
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
