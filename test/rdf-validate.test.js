import assert from "node:assert/strict";
import test from "node:test";
import { parseRdf } from "../src/rdf/parse.js";
import { AGGR, FNO, RDF } from "../src/rdf/vocab.js";
import { validateFile } from "../src/validate/validate-file.js";
import { validateGraph } from "../src/validate/builtin-shapes.js";

test("parseRdf parses a basic Turtle graph", async () => {
  const graph = await parseRdf(`
    @prefix aggr: <https://w3id.org/aggregator#> .
    @prefix fno: <https://w3id.org/function/ontology#> .

    <http://aggregator.example/transformations>
      a aggr:TransformationCatalog ;
      aggr:hasTransformation <http://aggregator.example/transformations#QueryView> .

    <http://aggregator.example/transformations#QueryView> a fno:Function .
  `, { contentType: "text/turtle" });

  assert.equal(graph.has({
    subject: "http://aggregator.example/transformations",
    predicate: RDF.type,
    object: AGGR.TransformationCatalog,
  }), true);
  assert.equal(graph.has({
    subject: "http://aggregator.example/transformations#QueryView",
    predicate: RDF.type,
    object: FNO.Function,
  }), true);
});

test("validateGraph validates a transformation catalog", async () => {
  const graph = await parseRdf(`
    @prefix aggr: <https://w3id.org/aggregator#> .
    @prefix fno: <https://w3id.org/function/ontology#> .

    <http://aggregator.example/transformations>
      a aggr:TransformationCatalog ;
      aggr:hasTransformation <http://aggregator.example/transformations#QueryView> .

    <http://aggregator.example/transformations#QueryView> a fno:Function .
  `, { contentType: "text/turtle" });

  assert.deepEqual(await validateGraph("transformation-catalog", graph), {
    conforms: true,
    violations: [],
    violationDetails: [],
  });
});

test("validateFile reports invalid transformation catalog", async () => {
  const result = await validateFile({
    shape: "transformation-catalog",
    filePath: "fixtures/catalogs/invalid-transformation-catalog.ttl",
  });

  assert.equal(result.conforms, false);
  assert.equal(result.violations.length, 1);
  assert.equal(result.violationDetails.length, 1);
  assert.equal(typeof result.violationDetails[0].message, "string");
  assert.equal(result.violationDetails[0].severity?.includes("Violation"), true);
});

test("validateFile validates service collection and service description fixtures", async () => {
  const server = await validateFile({
    shape: "aggregator-server-description",
    filePath: "fixtures/aggregator-server-description.ttl",
  });
  const aggregator = await validateFile({
    shape: "aggregator-description",
    filePath: "fixtures/aggregator-description.ttl",
  });
  const collection = await validateFile({
    shape: "service-collection",
    filePath: "fixtures/service-collections/valid-service-collection.ttl",
  });
  const service = await validateFile({
    shape: "service-description",
    filePath: "fixtures/services/valid-service-description.ttl",
  });

  assert.equal(server.conforms, true);
  assert.equal(aggregator.conforms, true);
  assert.equal(collection.conforms, true);
  assert.equal(service.conforms, true);
});

test("validateFile validates JSON-LD transformation catalog fixture", async () => {
  const catalog = await validateFile({
    shape: "transformation-catalog",
    filePath: "fixtures/catalogs/valid-transformation-catalog.jsonld",
  });

  assert.equal(catalog.conforms, true);
});

test("validateFile validates provenance log fixture", async () => {
  const provenance = await validateFile({
    shape: "provenance-log",
    filePath: "fixtures/services/valid-provenance-log.ttl",
  });

  assert.equal(provenance.conforms, true);
});
