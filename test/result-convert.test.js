import assert from "node:assert/strict";
import test from "node:test";
import { convertResultText } from "../src/conformance/convert.js";

test("convertResultText converts JUnit XML testcases to conformance results", () => {
  const results = convertResultText("junit", `
    <testsuite>
      <testcase classname="conformance" name="AGGR-SERVER-001 loads" />
      <testcase classname="conformance" name="AGGR-SERVER-002 required members"><failure message="missing" /></testcase>
      <testcase classname="conformance" name="AGGR-SERVER-003 endpoints"><skipped message="not run" /></testcase>
    </testsuite>
  `);

  assert.deepEqual(results.map((result) => [result.assertion, result.status]), [
    ["AGGR-SERVER-001", "pass"],
    ["AGGR-SERVER-002", "fail"],
    ["AGGR-SERVER-003", "skip"],
  ]);
  assert.equal(results[1].message, "missing");
});

test("convertResultText converts go test JSON lines to conformance results", () => {
  const results = convertResultText("go-test", [
    JSON.stringify({ Action: "run", Test: "TestAGGRSERVER001" }),
    JSON.stringify({ Action: "pass", Test: "TestAGGRSERVER001" }),
    JSON.stringify({ Action: "fail", Test: "TestAGGRSERVER002", Output: "missing members" }),
  ].join("\n"));

  assert.deepEqual(results.map((result) => [result.assertion, result.status]), [
    ["AGGR-SERVER-001", "pass"],
    ["AGGR-SERVER-002", "fail"],
  ]);
});

test("convertResultText converts Jest JSON assertion results", () => {
  const results = convertResultText("jest", JSON.stringify({
    testResults: [{
      assertionResults: [
        { fullName: "AGGR-SERVER-001 loads", status: "passed" },
        { fullName: "AGGR-SERVER-002 required", status: "failed", failureMessages: ["missing"] },
      ],
    }],
  }));

  assert.deepEqual(results.map((result) => [result.assertion, result.status]), [
    ["AGGR-SERVER-001", "pass"],
    ["AGGR-SERVER-002", "fail"],
  ]);
  assert.equal(results[1].message, "missing");
});
