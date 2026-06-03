import { access } from "node:fs/promises";
import { readConfigFile } from "../config/load-config.js";
import { loadConformanceCatalog } from "../conformance/catalog.js";
import { availableShapes } from "../validate/builtin-shapes.js";

const DEFAULT_SHAPE_MANIFEST = new URL("../../shapes/manifest.yml", import.meta.url);
const SHAPES_DIR = new URL("../../shapes/", import.meta.url);

export async function loadShapeManifest(manifestPath = DEFAULT_SHAPE_MANIFEST.pathname) {
  const manifest = await readConfigFile(manifestPath);
  return manifest.shapes ?? {};
}

export async function shapeDoctor() {
  const shapes = await loadShapeManifest();
  const catalog = await loadConformanceCatalog();
  const builtInShapes = new Set(availableShapes());
  const assertionIds = new Set(catalog.assertions.map((assertion) => assertion.id));
  const errors = [];
  const warnings = [];

  for (const [name, shape] of Object.entries(shapes)) {
    if (!shape.path) {
      errors.push(`Shape ${name} is missing path.`);
    } else {
      try {
        await access(new URL(shape.path, SHAPES_DIR));
      } catch {
        errors.push(`Shape ${name} path does not exist: ${shape.path}`);
      }
    }

    if (!shape.spec) errors.push(`Shape ${name} is missing spec.`);
    if (!builtInShapes.has(name)) warnings.push(`Shape ${name} is not exposed as a built-in validator shape.`);

    for (const assertion of shape.assertions ?? []) {
      if (!assertionIds.has(assertion)) {
        errors.push(`Shape ${name} references unknown assertion ${assertion}.`);
      }
    }
  }

  for (const builtInShape of builtInShapes) {
    if (!Object.hasOwn(shapes, builtInShape)) {
      warnings.push(`Built-in shape ${builtInShape} is missing from shapes/manifest.yml.`);
    }
  }

  return { valid: errors.length === 0, errors, warnings, shapes };
}

export function listShapeMetadata(shapes) {
  return Object.entries(shapes).map(([name, shape]) => ({
    name,
    path: shape.path,
    spec: shape.spec,
    assertions: shape.assertions ?? [],
    contentTypes: shape.contentTypes ?? [],
  }));
}
