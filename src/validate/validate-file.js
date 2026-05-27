import { readFile } from "node:fs/promises";
import { parseRdf } from "../rdf/parse.js";
import { validateGraph } from "./builtin-shapes.js";

export async function validateFile({ shape, filePath, contentType }) {
  const text = await readFile(filePath, "utf8");
  const graph = await parseRdf(text, {
    contentType: contentType ?? inferContentType(filePath),
    baseUrl: pathToFileBase(filePath),
  });

  return validateGraph(shape, graph);
}

function inferContentType(filePath) {
  if (filePath.endsWith(".json") || filePath.endsWith(".jsonld")) {
    return "application/ld+json";
  }
  if (filePath.endsWith(".nt")) {
    return "application/n-triples";
  }
  return "text/turtle";
}

function pathToFileBase(filePath) {
  return `file://${process.cwd()}/${filePath}`;
}
