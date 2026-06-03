import assert from "node:assert/strict";
import test from "node:test";
import { parseArgs } from "../src/cli/args.js";

test("parseArgs defaults to help command", () => {
  assert.deepEqual(parseArgs([]), {
    command: "help",
    profiles: [],
  });
});

test("parseArgs rejects unknown arguments", () => {
  assert.throws(() => parseArgs(["plan", "--unknown"]), /Unknown argument/);
});

test("parseArgs accepts top-level help", () => {
  assert.deepEqual(parseArgs(["--help"]), {
    command: "help",
    profiles: [],
    help: true,
  });
});

test("parseArgs accepts assertions command filters", () => {
  assert.deepEqual(parseArgs(["assertions", "--profile", "discovery", "--section", "server-description", "--report", "json"]), {
    command: "assertions",
    profiles: ["discovery"],
    section: "server-description",
    report: "json",
  });
});

test("parseArgs accepts conformance evidence commands", () => {
  assert.deepEqual(parseArgs([
    "check",
    "--deployment",
    "deployment.yml",
    "--coverage",
    "coverage.yml",
    "--results",
    "results.json",
    "--results",
    "shape-result.json",
    "--report",
    "json",
  ]), {
    command: "check",
    profiles: [],
    deploymentPath: "deployment.yml",
    coveragePath: "coverage.yml",
    resultsPath: "shape-result.json",
    resultsPaths: ["results.json", "shape-result.json"],
    report: "json",
  });
});

test("parseArgs accepts results merge command", () => {
  assert.deepEqual(parseArgs([
    "results",
    "merge",
    "--results",
    "one.json",
    "--results",
    "two.json",
    "--implementation",
    "my-aggregator",
    "--version",
    "1.0.0",
    "--output",
    "merged.json",
  ]), {
    command: "results",
    profiles: [],
    subcommand: "merge",
    resultsPath: "two.json",
    resultsPaths: ["one.json", "two.json"],
    implementation: "my-aggregator",
    version: "1.0.0",
    outputPath: "merged.json",
  });
});

test("parseArgs accepts catalog utility commands", () => {
  assert.deepEqual(parseArgs(["assertions", "doctor", "--report", "json"]), {
    command: "assertions",
    profiles: [],
    subcommand: "doctor",
    report: "json",
  });
  assert.deepEqual(parseArgs(["capabilities", "list"]), {
    command: "capabilities",
    profiles: [],
    subcommand: "list",
  });
  assert.deepEqual(parseArgs(["catalog", "doctor"]), {
    command: "catalog",
    profiles: [],
    subcommand: "doctor",
  });
});

test("parseArgs accepts convert command", () => {
  assert.deepEqual(parseArgs([
    "convert",
    "junit",
    "--input",
    "junit.xml",
    "--implementation",
    "my-aggregator",
    "--version",
    "1.0.0",
    "--output",
    "results.json",
  ]), {
    command: "convert",
    profiles: [],
    subcommand: "junit",
    filePath: "junit.xml",
    implementation: "my-aggregator",
    version: "1.0.0",
    outputPath: "results.json",
  });
});

test("parseArgs accepts shapes validate command", () => {
  assert.deepEqual(parseArgs([
    "shapes",
    "validate",
    "--shape",
    "service-description",
    "--input",
    "service.ttl",
    "--assertion",
    "AGGR-SVC-014",
    "--result",
    "result.json",
  ]), {
    command: "shapes",
    profiles: [],
    subcommand: "validate",
    shape: "service-description",
    filePath: "service.ttl",
    assertion: "AGGR-SVC-014",
    resultPath: "result.json",
  });
});
