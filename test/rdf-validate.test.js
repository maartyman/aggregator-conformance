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

test("service collection requires aggr:hasService values to be IRIs when present", async () => {
  const empty = await parseRdf(`
    @prefix : <https://example.org/services/> .
    @prefix aggr: <https://w3id.org/aggregator#> .

    :collection a aggr:ServiceCollection .
  `, {
    contentType: "text/turtle",
    baseUrl: "https://example.org/services/",
  });
  const valid = await parseRdf(`
    @prefix : <https://example.org/services/> .
    @prefix aggr: <https://w3id.org/aggregator#> .

    :collection
      a aggr:ServiceCollection ;
      aggr:hasService <https://example.org/services/service-1> .
  `, {
    contentType: "text/turtle",
    baseUrl: "https://example.org/services/",
  });
  const invalid = await parseRdf(`
    @prefix : <https://example.org/services/> .
    @prefix aggr: <https://w3id.org/aggregator#> .

    :collection
      a aggr:ServiceCollection ;
      aggr:hasService "https://example.org/services/service-1" .
  `, {
    contentType: "text/turtle",
    baseUrl: "https://example.org/services/",
  });

  assert.equal((await validateGraph("service-collection", empty)).conforms, true);
  assert.equal((await validateGraph("service-collection", valid)).conforms, true);

  const invalidResult = await validateGraph("service-collection", invalid);
  assert.equal(invalidResult.conforms, false);
  assert.equal(invalidResult.violationDetails.some((violation) => (
    violation.path === AGGR.hasService
      && violation.sourceConstraintComponent?.endsWith("NodeKindConstraintComponent")
  )), true);
});

test("service description requires aggr:performs to reference an IRI", async () => {
  const valid = await parseRdf(`
    @prefix : <https://example.org/services/> .
    @prefix aggr: <https://w3id.org/aggregator#> .
    @prefix dcat: <http://www.w3.org/ns/dcat#> .
    @prefix prov: <http://www.w3.org/ns/prov#> .

    :service
      a aggr:Service, dcat:DataService, prov:SoftwareAgent ;
      aggr:performs <https://example.org/transformation> ;
      dcat:servesDataset :dataset .

    :dataset
      a dcat:Dataset ;
      aggr:forOutput :output ;
      dcat:distribution :distribution .

    :distribution
      a dcat:Distribution ;
      dcat:accessURL <https://example.org/output> ;
      dcat:accessService :service .
  `, {
    contentType: "text/turtle",
    baseUrl: "https://example.org/services/",
  });
  const invalid = await parseRdf(`
    @prefix : <https://example.org/services/> .
    @prefix aggr: <https://w3id.org/aggregator#> .
    @prefix dcat: <http://www.w3.org/ns/dcat#> .
    @prefix prov: <http://www.w3.org/ns/prov#> .

    :service
      a aggr:Service, dcat:DataService, prov:SoftwareAgent ;
      aggr:performs "https://example.org/transformation" ;
      dcat:servesDataset :dataset .

    :dataset
      a dcat:Dataset ;
      aggr:forOutput :output ;
      dcat:distribution :distribution .

    :distribution
      a dcat:Distribution ;
      dcat:accessURL <https://example.org/output> ;
      dcat:accessService :service .
  `, {
    contentType: "text/turtle",
    baseUrl: "https://example.org/services/",
  });

  assert.equal((await validateGraph("service-description", valid)).conforms, true);

  const invalidResult = await validateGraph("service-description", invalid);
  assert.equal(invalidResult.conforms, false);
  assert.equal(invalidResult.violationDetails.some((violation) => (
    violation.path === AGGR.performs
      && violation.sourceConstraintComponent?.endsWith("NodeKindConstraintComponent")
  )), true);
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
