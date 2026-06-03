import { readConfigFile } from "../config/load-config.js";

export async function loadResultEvidence(resultsPaths) {
  const paths = normalizeResultPaths(resultsPaths);
  const loaded = [];
  for (const path of paths) {
    const evidence = await readConfigFile(path);
    loaded.push({ path, evidence });
  }
  return mergeResultEvidence(loaded);
}

export function mergeResultEvidence(loadedEvidence) {
  if (loadedEvidence.length === 0) throw new Error("Missing --results.");

  const implementation = firstDefined(loadedEvidence.map(({ evidence }) => evidence.implementation));
  const version = firstDefined(loadedEvidence.map(({ evidence }) => evidence.version));
  const results = [];
  const sources = [];

  for (const { path, evidence } of loadedEvidence) {
    if (Array.isArray(evidence.results)) {
      for (const result of evidence.results) {
        results.push({ ...result, source: result.source ?? path });
      }
      sources.push({ path, kind: "manifest", results: evidence.results.length });
      continue;
    }

    if (evidence.assertion && evidence.status) {
      results.push({ ...evidence, source: evidence.source ?? path });
      sources.push({ path, kind: "single-result", results: 1 });
      continue;
    }

    throw new Error(`Results file ${path} must be a result manifest or a single assertion result.`);
  }

  return {
    ...(implementation ? { implementation } : {}),
    ...(version ? { version } : {}),
    results,
    sources,
  };
}

export function normalizeResultPaths(resultsPaths) {
  const paths = Array.isArray(resultsPaths) ? resultsPaths : [resultsPaths].filter(Boolean);
  if (paths.length === 0) throw new Error("Missing --results.");
  return paths;
}

function firstDefined(values) {
  return values.find((value) => value !== undefined && value !== null && value !== "");
}
