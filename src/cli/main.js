#!/usr/bin/env node

import { parseArgs } from "./args.js";
import { assertKnownAssertionIds, enrichResultsWithAssertions, listAssertions, loadAssertionRegistry } from "../assertions/registry.js";
import { loadConfig, readConfigFile } from "../config/load-config.js";
import { normalizeConfig, validateConfig } from "../config/validate-config.js";
import { runProfiles } from "../profiles/index.js";
import { renderJsonReport } from "../report/json.js";
import { renderJunitReport } from "../report/junit.js";
import { renderTextReport } from "../report/text.js";
import { availableShapes } from "../validate/builtin-shapes.js";
import { validateFile } from "../validate/validate-file.js";

async function main() {
  const options = parseArgs(process.argv.slice(2));

  if (options.help || options.command === "help") {
    console.log(helpText());
    return;
  }

  if (options.command === "validate") {
    await validateCommand(options);
    return;
  }

  if (options.command === "assertions") {
    await assertionsCommand(options);
    return;
  }

  if (options.command === "config") {
    await configCommand(options);
    return;
  }

  if (options.command !== "test") {
    throw new Error(`Unknown command: ${options.command}`);
  }

  const config = await loadConfig(options);
  const results = await runProfiles(config);
  const registry = await loadAssertionRegistry();
  assertKnownAssertionIds(results, registry);
  const enrichedResults = enrichResultsWithAssertions(results, registry);
  const output = renderConformanceReport(enrichedResults, config.report);

  console.log(output);

  if (enrichedResults.some((result) => result.status === "fail")) {
    process.exitCode = 1;
  }
}

async function validateCommand(options) {
  if (!options.shape) {
    throw new Error(`Missing --shape. Available shapes: ${availableShapes().join(", ")}`);
  }
  if (!options.filePath) {
    throw new Error("Missing RDF file path.");
  }

  const result = await validateFile(options);
  const output = options.report === "json"
    ? JSON.stringify(result, null, 2)
    : renderValidationText(result);

  console.log(output);

  if (!result.conforms) {
    process.exitCode = 1;
  }
}

function renderConformanceReport(results, report) {
  if (report === "json") return renderJsonReport(results);
  if (report === "junit") return renderJunitReport(results);
  if (!report || report === "text") return renderTextReport(results);
  throw new Error(`Unsupported report format: ${report}`);
}

async function assertionsCommand(options) {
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

async function configCommand(options) {
  if (options.subcommand !== "doctor") {
    throw new Error(`Unknown config command: ${options.subcommand ?? "(missing)"}`);
  }
  if (!options.configPath) {
    throw new Error("Missing --config for config doctor.");
  }

  const config = normalizeConfig(await readConfigFile(options.configPath));
  const validation = validateConfig(config);
  const report = {
    valid: validation.valid,
    errors: validation.errors,
    warnings: validation.warnings,
    info: validation.info,
  };

  if (options.report === "json") {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log(renderConfigDoctorText(report));
  }

  if (!validation.valid) {
    process.exitCode = 1;
  }
}

function renderConfigDoctorText(report) {
  const lines = [report.valid ? "PASS Config is valid." : "FAIL Config is invalid."];
  for (const error of report.errors) lines.push(`ERROR ${error}`);
  for (const warning of report.warnings) lines.push(`WARN ${warning}`);
  for (const info of report.info) lines.push(`INFO ${info}`);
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

function helpText() {
  return `aggregator-conformance

Usage:
  aggregator-conformance test --base-url <url> [--profile discovery] [--report text|json|junit]
  aggregator-conformance test --config <path> [--report text|json|junit]
  aggregator-conformance validate --shape <shape> <file> [--report text|json]
  aggregator-conformance assertions [--profile discovery] [--section server-description] [--report text|json]
  aggregator-conformance config doctor --config <path> [--report text|json]

Options:
  --base-url <url>    Aggregator server base URL.
  --config <path>     JSON or simple YAML config file.
  --profile <name>    Profile to run. May be provided multiple times. Default: discovery.
  --report <format>   text, json, or junit. Default: text.
  --shape <name>      Built-in RDF shape: ${availableShapes().join(", ")}.
  --section <anchor>   Assertion section filter for the assertions command.
  --content-type <mt> RDF content type override for validate.
  --help              Show this help.
`;
}

try {
  await main();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
