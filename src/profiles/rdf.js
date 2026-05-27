import { fail, pass, skip } from "../assertions/result.js";
import { request, requestJson } from "../http/client.js";
import { parseRdf } from "../rdf/parse.js";
import { validateGraph } from "../validate/builtin-shapes.js";

export async function runRdfProfile(config) {
  const descriptionResponse = await requestJson(config.baseUrl, { auth: config.auth });
  if (!descriptionResponse.ok || !isObject(descriptionResponse.body)) {
    return [
      fail("AGGR-RDF-001", "Cannot run RDF profile because the server description could not be loaded as JSON.", {
        status: descriptionResponse.status,
      }),
      skip("AGGR-RDF-002", "Server description was unavailable."),
      skip("AGGR-RDF-003", "Server description was unavailable."),
    ];
  }

  const catalogUrl = descriptionResponse.body.transformation_catalog;
  if (!isAbsoluteHttpUrl(catalogUrl)) {
    return [
      fail("AGGR-RDF-001", "Server description does not advertise an absolute transformation_catalog URL."),
      skip("AGGR-RDF-002", "No transformation catalog URL is available."),
      skip("AGGR-RDF-003", "No transformation catalog URL is available."),
    ];
  }

  const catalogResponse = await request(catalogUrl, {
    auth: config.auth,
    headers: {
      accept: "text/turtle, application/ld+json;q=0.9, application/n-triples;q=0.8, */*;q=0.1",
    },
  });

  if (!catalogResponse.ok) {
    return [
      fail("AGGR-RDF-001", `Expected Transformation Catalog to return 2xx, got ${catalogResponse.status}.`),
      skip("AGGR-RDF-002", "Transformation Catalog was unavailable."),
      skip("AGGR-RDF-003", "Transformation Catalog was unavailable."),
    ];
  }

  let graph;
  try {
    graph = await parseRdf(catalogResponse.text, {
      contentType: catalogResponse.headers.get("content-type") ?? "",
      baseUrl: catalogUrl,
    });
  } catch (error) {
    return [
      pass("AGGR-RDF-001", "Transformation Catalog was retrieved."),
      fail("AGGR-RDF-002", "Transformation Catalog could not be parsed as RDF.", { error: error.message }),
      skip("AGGR-RDF-003", "Transformation Catalog was not parseable."),
    ];
  }

  const validation = await validateGraph("transformation-catalog", graph);

  return [
    pass("AGGR-RDF-001", "Transformation Catalog was retrieved."),
    pass("AGGR-RDF-002", "Transformation Catalog was parsed as RDF."),
    validation.conforms
      ? pass("AGGR-RDF-003", "Transformation Catalog satisfies SHACL checks.")
      : fail("AGGR-RDF-003", "Transformation Catalog violates SHACL checks.", {
        violations: validation.violations,
      }),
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
