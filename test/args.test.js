import assert from "node:assert/strict";
import test from "node:test";
import { parseArgs } from "../src/cli/args.js";

test("parseArgs defaults to test command", () => {
  assert.deepEqual(parseArgs([]), {
    command: "test",
    profiles: [],
  });
});

test("parseArgs accepts base URL, profile, and report", () => {
  assert.deepEqual(parseArgs(["test", "--base-url", "http://localhost:3000/", "--profile", "discovery", "--report", "json"]), {
    command: "test",
    baseUrl: "http://localhost:3000/",
    profiles: ["discovery"],
    report: "json",
  });
});

test("parseArgs rejects unknown arguments", () => {
  assert.throws(() => parseArgs(["test", "--unknown"]), /Unknown argument/);
});

test("parseArgs accepts top-level help", () => {
  assert.deepEqual(parseArgs(["--help"]), {
    command: "help",
    profiles: [],
    help: true,
  });
});

test("parseArgs accepts validate command arguments", () => {
  assert.deepEqual(parseArgs(["validate", "--shape", "service-description", "service.ttl", "--report", "json"]), {
    command: "validate",
    profiles: [],
    shape: "service-description",
    filePath: "service.ttl",
    report: "json",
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

test("parseArgs accepts config doctor command", () => {
  assert.deepEqual(parseArgs(["config", "doctor", "--config", "aggregator.json", "--report", "json"]), {
    command: "config",
    profiles: [],
    subcommand: "doctor",
    configPath: "aggregator.json",
    report: "json",
  });
});
