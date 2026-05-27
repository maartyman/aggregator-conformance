import dataFactory from "@rdfjs/data-model";
import datasetFactory from "@rdfjs/dataset";

export const rdfFactory = {
  blankNode: dataFactory.blankNode.bind(dataFactory),
  defaultGraph: dataFactory.defaultGraph.bind(dataFactory),
  literal: dataFactory.literal.bind(dataFactory),
  namedNode: dataFactory.namedNode.bind(dataFactory),
  quad: dataFactory.quad.bind(dataFactory),
  variable: dataFactory.variable.bind(dataFactory),
  dataset: datasetFactory.dataset.bind(datasetFactory),
};
