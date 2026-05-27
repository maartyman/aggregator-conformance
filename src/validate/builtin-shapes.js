import { readFile } from "node:fs/promises";
import SHACLValidator from "rdf-validate-shacl";
import { parseRdfDataset } from "../rdf/parse.js";

const SHAPE_FILES = {
  "aggregator-server-description": "shapes/aggregator-server-description.shacl.ttl",
  "aggregator-description": "shapes/aggregator-description.shacl.ttl",
  "transformation-catalog": "shapes/transformation-catalog.shacl.ttl",
  "service-collection": "shapes/service-collection.shacl.ttl",
  "service-description": "shapes/service-description.shacl.ttl",
  "provenance-log": "shapes/provenance-log.shacl.ttl",
};

export function availableShapes() {
  return Object.keys(SHAPE_FILES);
}

export async function validateGraph(shape, graph) {
  const shapePath = SHAPE_FILES[shape];
  if (!shapePath) {
    throw new Error(`Unknown shape: ${shape}. Available shapes: ${availableShapes().join(", ")}`);
  }

  const shapesText = await readFile(shapePath, "utf8");
  const shapes = await parseRdfDataset(shapesText, {
    contentType: "text/turtle",
    baseUrl: pathToFileBase(shapePath),
  });
  const validator = new SHACLValidator(shapes);
  const report = await validator.validate(graph.dataset);
  const violations = report.results.map(formatShaclResult);

  return {
    conforms: report.conforms,
    violations,
  };
}

function formatShaclResult(result) {
  const message = result.message?.map?.((term) => term.value).join("; ") || "SHACL constraint violation";
  const focusNode = result.focusNode?.value;
  const path = result.path?.value;
  return [
    message,
    focusNode ? `focusNode=${focusNode}` : undefined,
    path ? `path=${path}` : undefined,
  ].filter(Boolean).join(" ");
}

function pathToFileBase(filePath) {
  return `file://${process.cwd()}/${filePath}`;
}
