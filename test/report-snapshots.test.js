import assert from "node:assert/strict";
import test from "node:test";
import { renderJsonReport } from "../src/report/json.js";
import { renderJunitReport } from "../src/report/junit.js";
import { renderTextReport } from "../src/report/text.js";

const SNAPSHOT_RESULTS = [
  {
    id: "AGGR-SERVER-001",
    status: "pass",
    message: "Server description loaded.",
    assertion: {
      id: "AGGR-SERVER-001",
      profile: "discovery",
      section: "server-description",
      requirement: "MUST",
      spec: "spec.bs#server-description",
      text: "The Aggregator Server Description is available at the server base URL.",
    },
  },
  {
    id: "AGGR-SERVER-002",
    status: "fail",
    message: "Missing required members.",
    details: {
      missing: ["version"],
    },
    assertion: {
      id: "AGGR-SERVER-002",
      profile: "discovery",
      section: "server-description",
      requirement: "MUST",
      spec: "spec.bs#server-description",
      text: "The server description contains all required members.",
    },
  },
  {
    id: "AGGR-SVC-001",
    status: "skip",
    message: "No service collection URL configured.",
    assertion: {
      id: "AGGR-SVC-001",
      profile: "service",
      section: "service-collection",
      requirement: "MUST",
      spec: "spec.bs#service-collection",
      text: "The Service Collection endpoint is discoverable.",
    },
  },
];

test("text report snapshot", () => {
  assert.equal(renderTextReport(SNAPSHOT_RESULTS), `PASS AGGR-SERVER-001 Server description loaded.
FAIL AGGR-SERVER-002 Missing required members.
  {"missing":["version"]}
SKIP AGGR-SVC-001 No service collection URL configured.

Summary: 1 passed, 1 failed, 0 warnings, 1 skipped`);
});

test("JSON report snapshot", () => {
  assert.equal(renderJsonReport(SNAPSHOT_RESULTS), `{
  "summary": {
    "pass": 1,
    "fail": 1,
    "warn": 0,
    "skip": 1
  },
  "results": [
    {
      "id": "AGGR-SERVER-001",
      "status": "pass",
      "message": "Server description loaded.",
      "assertion": {
        "id": "AGGR-SERVER-001",
        "profile": "discovery",
        "section": "server-description",
        "requirement": "MUST",
        "spec": "spec.bs#server-description",
        "text": "The Aggregator Server Description is available at the server base URL."
      }
    },
    {
      "id": "AGGR-SERVER-002",
      "status": "fail",
      "message": "Missing required members.",
      "details": {
        "missing": [
          "version"
        ]
      },
      "assertion": {
        "id": "AGGR-SERVER-002",
        "profile": "discovery",
        "section": "server-description",
        "requirement": "MUST",
        "spec": "spec.bs#server-description",
        "text": "The server description contains all required members."
      }
    },
    {
      "id": "AGGR-SVC-001",
      "status": "skip",
      "message": "No service collection URL configured.",
      "assertion": {
        "id": "AGGR-SVC-001",
        "profile": "service",
        "section": "service-collection",
        "requirement": "MUST",
        "spec": "spec.bs#service-collection",
        "text": "The Service Collection endpoint is discoverable."
      }
    }
  ]
}`);
});

test("JUnit report snapshot", () => {
  assert.equal(renderJunitReport(SNAPSHOT_RESULTS), `<?xml version="1.0" encoding="UTF-8"?>
<testsuites tests="3" failures="1" skipped="1" time="0">
  <testsuite name="aggregator-conformance" tests="3" failures="1" skipped="1" time="0">
    <testcase classname="discovery.server-description" name="AGGR-SERVER-001" time="0"><system-out>MUST spec.bs#server-description
The Aggregator Server Description is available at the server base URL.</system-out></testcase>
    <testcase classname="discovery.server-description" name="AGGR-SERVER-002" time="0">
      <failure message="Missing required members.">Missing required members.
{
  "missing": [
    "version"
  ]
}</failure>
      <system-out>MUST spec.bs#server-description
The server description contains all required members.</system-out>
    </testcase>
    <testcase classname="service.service-collection" name="AGGR-SVC-001" time="0">
      <skipped message="No service collection URL configured." />
      <system-out>MUST spec.bs#service-collection
The Service Collection endpoint is discoverable.</system-out>
    </testcase>
  </testsuite>
</testsuites>`);
});
