import jsonld from "jsonld";
import { Parser } from "n3";
import { rdfFactory } from "./factory.js";
import { graphFromDataset } from "./graph.js";

export async function parseRdf(text, { contentType = "", baseUrl = "" } = {}) {
  const dataset = await parseRdfDataset(text, { contentType, baseUrl });
  return graphFromDataset(dataset);
}

export async function parseRdfDataset(text, { contentType = "", baseUrl = "" } = {}) {
  if (contentType.includes("json") || looksLikeJson(text)) {
    return parseJsonLdDataset(text, baseUrl);
  }

  return parseN3Dataset(text, { contentType, baseUrl });
}

async function parseJsonLdDataset(text, baseUrl) {
  const input = JSON.parse(text);
  const nQuads = await jsonld.toRDF(input, {
    base: baseUrl || undefined,
    format: "application/n-quads",
  });

  return parseN3Dataset(nQuads, {
    contentType: "application/n-quads",
    baseUrl,
  });
}

function parseN3Dataset(text, { contentType, baseUrl }) {
  const parser = new Parser({
    baseIRI: baseUrl || undefined,
    format: n3Format(contentType),
    factory: rdfFactory,
  });

  return rdfFactory.dataset(parser.parse(text));
}

function n3Format(contentType) {
  if (contentType.includes("n-triples")) return "N-Triples";
  if (contentType.includes("n-quads")) return "N-Quads";
  if (contentType.includes("trig")) return "TriG";
  return "Turtle";
}

function looksLikeJson(text) {
  return text.trim().startsWith("{") || text.trim().startsWith("[");
}
