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
  const violationDetails = report.results.map(formatShaclResult);

  return {
    conforms: report.conforms,
    violations: violationDetails.map(formatViolationMessage),
    violationDetails,
  };
}

function formatShaclResult(result) {
  return {
    message: result.message?.map?.((term) => term.value).join("; ") || "SHACL constraint violation",
    focusNode: result.focusNode?.value,
    path: result.path?.value,
    severity: result.severity?.value,
    sourceConstraintComponent: result.sourceConstraintComponent?.value,
    sourceShape: result.sourceShape?.value,
    value: result.value?.value,
  };
}

function formatViolationMessage(violation) {
  return [
    violation.message,
    violation.focusNode ? `focusNode=${violation.focusNode}` : undefined,
    violation.path ? `path=${violation.path}` : undefined,
    violation.severity ? `severity=${violation.severity}` : undefined,
  ].filter(Boolean).join(" ");
}

function pathToFileBase(filePath) {
  return `file://${process.cwd()}/${filePath}`;
}
