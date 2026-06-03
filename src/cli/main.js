#!/usr/bin/env node

import { writeFile } from "node:fs/promises";
import { parseArgs } from "./args.js";
import { listAssertions, loadAssertionRegistry } from "../assertions/registry.js";
import { buildConformancePlan, verifyConformance, verifyCoverage } from "../conformance/evidence.js";
import { assertionsDoctor, catalogDoctor } from "../conformance/doctor.js";
import { convertResults } from "../conformance/convert.js";
import {
  renderCheckJson,
  renderCheckText,
  renderCoverageJson,
  renderCoverageText,
  renderPlanJson,
  renderPlanText,
} from "../conformance/report.js";
import { loadResultEvidence } from "../conformance/results.js";
import { loadCapabilityManifest } from "../capabilities/manifest.js";
import { availableShapes } from "../validate/builtin-shapes.js";
import { validateFile } from "../validate/validate-file.js";
import { validateShapeFixtures } from "../shapes/fixtures.js";
import { listShapeMetadata, loadShapeManifest, shapeDoctor } from "../shapes/manifest.js";

async function main() {
  const options = parseArgs(process.argv.slice(2));

  if (options.help || options.command === "help") {
    console.log(helpText());
    return;
  }

  if (options.command === "plan") {
    await planCommand(options);
    return;
  }

  if (options.command === "coverage") {
    await coverageCommand(options);
    return;
  }

  if (options.command === "check") {
    await checkCommand(options);
    return;
  }

  if (options.command === "results") {
    await resultsCommand(options);
    return;
  }

  if (options.command === "convert") {
    await convertCommand(options);
    return;
  }

  if (options.command === "shapes") {
    await shapesCommand(options);
    return;
  }

  if (options.command === "assertions") {
    await assertionsCommand(options);
    return;
  }

  if (options.command === "capabilities") {
    await capabilitiesCommand(options);
    return;
  }

  if (options.command === "catalog") {
    await catalogCommand(options);
    return;
  }

  throw new Error(`Unknown command: ${options.command}`);
}

async function planCommand(options) {
  const plan = await buildConformancePlan(options.deploymentPath);
  const output = options.report === "json" ? renderPlanJson(plan) : renderPlanText(plan);
  console.log(output);

  if (plan.capabilityErrors.length > 0) {
    process.exitCode = 1;
  }
}

async function coverageCommand(options) {
  const check = await verifyCoverage({
    deploymentPath: options.deploymentPath,
    coveragePath: options.coveragePath,
  });
  const output = options.report === "json" ? renderCoverageJson(check) : renderCoverageText(check);
  console.log(output);

  if (check.issues.length > 0) {
    process.exitCode = 1;
  }
}

async function checkCommand(options) {
  const check = await verifyConformance({
    deploymentPath: options.deploymentPath,
    coveragePath: options.coveragePath,
    resultsPaths: options.resultsPaths ?? options.resultsPath,
  });
  const output = options.report === "json" ? renderCheckJson(check) : renderCheckText(check);
  console.log(output);

  if (check.issues.length > 0) {
    process.exitCode = 1;
  }
}

async function resultsCommand(options) {
  if (options.subcommand !== "merge") {
    throw new Error(`Unknown results command: ${options.subcommand ?? "(missing)"}`);
  }

  const merged = await loadResultEvidence(options.resultsPaths ?? options.resultsPath);
  if (options.implementation) merged.implementation = options.implementation;
  if (options.version) merged.version = options.version;
  const output = `${JSON.stringify(merged, null, 2)}\n`;
  if (options.outputPath) {
    await writeFile(options.outputPath, output);
  } else {
    console.log(output.trimEnd());
  }
}

async function convertCommand(options) {
  if (!options.subcommand) {
    throw new Error("Missing convert format. Supported formats: junit, go-test, jest.");
  }
  const converted = await convertResults({
    format: options.subcommand,
    inputPath: options.filePath,
    implementation: options.implementation,
    version: options.version,
  });
  const output = `${JSON.stringify(converted, null, 2)}\n`;
  if (options.outputPath) {
    await writeFile(options.outputPath, output);
  } else {
    console.log(output.trimEnd());
  }
}

async function shapesCommand(options) {
  if (options.subcommand === "list") {
    const shapes = listShapeMetadata(await loadShapeManifest());
    if (options.report === "json") {
      console.log(JSON.stringify({ shapes }, null, 2));
      return;
    }
    for (const shape of shapes) {
      console.log(`${shape.name} ${shape.path} ${shape.spec}`);
      if (shape.assertions.length > 0) console.log(`  Assertions: ${shape.assertions.join(", ")}`);
    }
    return;
  }

  if (options.subcommand === "doctor") {
    const report = await shapeDoctor();
    if (options.report === "json") {
      console.log(JSON.stringify(report, null, 2));
    } else {
      console.log(renderShapeDoctorText(report));
    }
    if (!report.valid) process.exitCode = 1;
    return;
  }

  if (options.subcommand === "validate-fixtures") {
    const report = await validateShapeFixtures();
    if (options.report === "json") {
      console.log(JSON.stringify(report, null, 2));
    } else {
      console.log(renderShapeFixtureText(report));
    }
    if (!report.valid) process.exitCode = 1;
    return;
  }

  if (options.subcommand === "validate") {
    await shapeValidateCommand(options);
    return;
  }

  throw new Error(`Unknown shapes command: ${options.subcommand ?? "(missing)"}`);
}

async function shapeValidateCommand(options) {
  if (!options.shape) {
    throw new Error(`Missing --shape. Available shapes: ${availableShapes().join(", ")}`);
  }
  if (!options.filePath) {
    throw new Error("Missing --input for shapes validate.");
  }

  const result = await validateFile(options);
  if (options.resultPath) {
    if (!options.assertion) {
      throw new Error("--result requires --assertion so the emitted evidence can be linked to the catalog.");
    }
    await writeFile(options.resultPath, `${JSON.stringify({
      assertion: options.assertion,
      status: result.conforms ? "pass" : "fail",
      message: result.conforms ? undefined : result.violations.join("; "),
    }, null, 2)}\n`);
  }

  const output = options.report === "json"
    ? JSON.stringify(result, null, 2)
    : renderValidationText(result);

  console.log(output);

  if (!result.conforms) {
    process.exitCode = 1;
  }
}

async function assertionsCommand(options) {
  if (options.subcommand === "doctor") {
    const report = await assertionsDoctor();
    if (options.report === "json") {
      console.log(JSON.stringify(report, null, 2));
    } else {
      console.log(renderDoctorText("Assertion catalog", report));
    }
    if (!report.valid) process.exitCode = 1;
    return;
  }

  const registry = await loadAssertionRegistry();
  const assertions = listAssertions(registry, {
    profile: options.profiles[0],
    section: options.section,
  });

  if (options.report === "json") {
    console.log(JSON.stringify({ assertions }, null, 2));
    return;
  }

  for (const assertion of assertions) {
    console.log(`${assertion.id} ${assertion.profile}/${assertion.section} ${assertion.requirement} ${assertion.spec}`);
    console.log(`  ${assertion.text}`);
  }
}

async function capabilitiesCommand(options) {
  if (options.subcommand !== "list") {
    throw new Error(`Unknown capabilities command: ${options.subcommand ?? "(missing)"}`);
  }
  const manifest = await loadCapabilityManifest();
  if (options.report === "json") {
    console.log(JSON.stringify(manifest, null, 2));
    return;
  }
  for (const [name, capability] of Object.entries(manifest.capabilities)) {
    console.log(`${name} default=${capability.default}`);
    console.log(`  ${capability.description}`);
    if (capability.dependsOn?.length) console.log(`  Depends on: ${capability.dependsOn.join(", ")}`);
  }
}

async function catalogCommand(options) {
  if (options.subcommand !== "doctor") {
    throw new Error(`Unknown catalog command: ${options.subcommand ?? "(missing)"}`);
  }
  const report = await catalogDoctor();
  if (options.report === "json") {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log(renderDoctorText("Catalog", report));
  }
  if (!report.valid) process.exitCode = 1;
}

function renderDoctorText(name, report) {
  const lines = [report.valid ? `PASS ${name} is valid.` : `FAIL ${name} is invalid.`];
  if (report.summary) {
    for (const [key, value] of Object.entries(report.summary)) {
      lines.push(`INFO ${key}: ${value}`);
    }
  }
  for (const error of report.errors) lines.push(`ERROR ${error}`);
  for (const warning of report.warnings) lines.push(`WARN ${warning}`);
  return lines.join("\n");
}

function renderValidationText(result) {
  if (result.conforms) {
    return "PASS RDF document conforms.";
  }

  return [
    "FAIL RDF document does not conform.",
    ...result.violations.map((violation) => `- ${violation}`),
  ].join("\n");
}

function renderShapeDoctorText(report) {
  const lines = [report.valid ? "PASS Shape manifest is valid." : "FAIL Shape manifest is invalid."];
  for (const error of report.errors) lines.push(`ERROR ${error}`);
  for (const warning of report.warnings) lines.push(`WARN ${warning}`);
  return lines.join("\n");
}

function renderShapeFixtureText(report) {
  const lines = [report.valid ? "PASS Bundled shape fixtures match expectations." : "FAIL Bundled shape fixtures did not match expectations."];
  for (const result of report.results) {
    lines.push(`${result.passed ? "PASS" : "FAIL"} ${result.shape} ${result.filePath} expected=${result.expectedConforms} actual=${result.conforms}`);
    for (const violation of result.violations ?? []) {
      lines.push(`  ${violation}`);
    }
  }
  return lines.join("\n");
}

function helpText() {
  return `aggregator-conformance

Usage:
  aggregator-conformance plan --deployment <path> [--report text|json]
  aggregator-conformance coverage --deployment <path> --coverage <path> [--report text|json]
  aggregator-conformance check --deployment <path> --coverage <path> --results <path> [--results <path> ...] [--report text|json]
  aggregator-conformance results merge --results <path> [--results <path> ...] [--implementation <name>] [--version <version>] [--output <path>]
  aggregator-conformance convert junit|go-test|jest --input <path> [--implementation <name>] [--version <version>] [--output <path>]
  aggregator-conformance shapes list [--report text|json]
  aggregator-conformance shapes validate --shape <shape> --input <file> [--assertion <id> --result <path>] [--report text|json]
  aggregator-conformance shapes doctor [--report text|json]
  aggregator-conformance shapes validate-fixtures [--report text|json]
  aggregator-conformance assertions [--profile discovery] [--section server-description] [--report text|json]
  aggregator-conformance assertions doctor [--report text|json]
  aggregator-conformance capabilities list [--report text|json]
  aggregator-conformance catalog doctor [--report text|json]

Options:
  --deployment <path>      Deployment descriptor for catalog planning and evidence checks.
  --coverage <path>        Coverage manifest mapping assertion IDs to implementation tests.
  --results <path>         Standard conformance results JSON/YAML. May be repeated.
  --output <path>          Output file for results merge or result conversion.
  --implementation <name>  Implementation name for results merge/conversion output.
  --version <version>      Implementation version for results merge/conversion output.
  --profile <name>         Assertion profile filter for the assertions command.
  --section <anchor>       Assertion section filter for the assertions command.
  --report <format>        text or json. Default: text.
  --shape <name>           Built-in RDF shape: ${availableShapes().join(", ")}.
  --content-type <mt>      RDF content type override for shapes validate.
  --input <path>           Input file for shapes validate or result conversion.
  --assertion <id>         Assertion ID when emitting shape validation evidence.
  --result <path>          Write a standard single-assertion result object.
  --help                   Show this help.
`;
}

try {
  await main();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
