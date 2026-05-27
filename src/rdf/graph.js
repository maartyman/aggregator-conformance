export class Graph {
  constructor(triples = [], dataset = undefined) {
    this.triples = triples;
    this.dataset = dataset;
  }

  match({ subject, predicate, object } = {}) {
    return this.triples.filter((triple) => {
      if (subject !== undefined && triple.subject !== subject) return false;
      if (predicate !== undefined && triple.predicate !== predicate) return false;
      if (object !== undefined && triple.object !== object) return false;
      return true;
    });
  }

  has(match) {
    return this.match(match).length > 0;
  }

  subjects(predicate, object) {
    return unique(this.match({ predicate, object }).map((triple) => triple.subject));
  }

  objects(subject, predicate) {
    return unique(this.match({ subject, predicate }).map((triple) => triple.object));
  }
}

export function graphFromDataset(dataset) {
  return new Graph([...dataset].map(quadToTriple), dataset);
}

function quadToTriple(quad) {
  return {
    subject: termToValue(quad.subject),
    predicate: termToValue(quad.predicate),
    object: termToValue(quad.object),
  };
}

function termToValue(term) {
  if (term.termType === "Literal") {
    return JSON.stringify(term.value);
  }
  return term.value;
}

function unique(values) {
  return [...new Set(values)];
}
