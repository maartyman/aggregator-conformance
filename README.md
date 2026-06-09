# Aggregator Conformance

Language-neutral conformance catalog and validation assets for Aggregator Protocol implementations.

This repository defines what an Aggregator implementation needs to prove. It does not try to be a universal live runner that can start and test every possible deployment. Implementation repositories run their own tests, link those tests to assertion IDs from this catalog, emit standard conformance results, and use this repository's tools to verify coverage and evidence.

## What This Repository Provides

- `assertions/*.yml`: machine-readable conformance assertions with capability gates, implementation-facing descriptions, spec links, and shape links.
- `capabilities/manifest.yml`: capability names used to select applicable assertions.
- `shapes/*.shacl.ttl`: reusable SHACL shapes for RDF/protocol artifacts.
- `shapes/manifest.yml`: shape metadata that links shapes to assertions and spec sections.
- `schemas/*.schema.json`: contracts for deployment descriptors, coverage manifests, result manifests/fragments, assertions, capabilities, and shape metadata.
- `examples/implementer/`: implementer-facing sample evidence, including a complete passing minimal-core example and an intentional failing example used to demonstrate coverage and result reporting.
- `fixtures/`: RDF sample documents used by the built-in SHACL validation checks and shape fixture tests.
- `scripts/`: repository maintenance scripts used by npm commands such as `lint`, `format:check`, and `ci`.
- `src/`: the executable CLI and supporting library code for loading the catalog, selecting assertions, validating RDF shapes, checking coverage, merging results, and rendering reports.
- CLI accounting tools: `plan`, `coverage`, `check`, and `shapes`.

## Primary Workflow

An Aggregator implementation repository typically contains:

```text
my-aggregator/
  conformance/
    deployment.yml
    coverage.yml
    results.json
  tests/
    service-delete.test.ts
    service-description.test.ts
```

The implementation owns test execution. This repository owns catalog selection and evidence verification.

### 1. Declare Capabilities

Create `conformance/deployment.yml` in the implementation repo:

```yaml
implementation: my-aggregator
version: 1.4.0
capabilities:
  core.discovery: true
  rdf.catalog: false
  management.endpoint: false
  management.none: false
  management.provision: false
  management.authorization_code: false
  management.device_code: false
  instance.description: false
  service.collection: true
  service.description: true
  service.create: true
  service.delete: true
  service.patch: false
  service.put: false
  provenance.log: true
  security.uma: false
  security.cors: true
inputs:
  baseUrl: http://localhost:3000/
  serviceCollectionUrl: http://localhost:3000/services
```

Every capability from `capabilities/manifest.yml` must be declared explicitly as `true` or `false`. This prevents newly added optional checks, such as `security.cors`, from being skipped silently by older deployment descriptors.

Preview which catalog assertions apply:

```bash
aggregator-conformance plan --deployment conformance/deployment.yml
```

### 2. Map Assertions To Implementation Tests

Create `conformance/coverage.yml`:

```yaml
implementation: my-aggregator
covers:
  AGGR-SVC-030:
    tests: [service-delete-removes-from-collection]
    file: tests/service-delete.test.ts
  AGGR-SVC-014:
    tests: [service-description-shacl]
    file: tests/service-description.test.ts
```

Implementation tests should cite assertion IDs directly:

```js
test("AGGR-SVC-030: deleted service is removed from the Service Collection", async () => {
  // Implementation-specific setup and assertions.
});
```

Verify that every applicable assertion has a mapped test:

```bash
aggregator-conformance coverage \
  --deployment conformance/deployment.yml \
  --coverage conformance/coverage.yml
```

### 3. Emit Results

After running implementation-owned tests, emit `conformance/results.json`:

```json
{
  "implementation": "my-aggregator",
  "version": "1.4.0",
  "results": [
    {
      "assertion": "AGGR-SVC-030",
      "status": "pass",
      "test": "service-delete-removes-from-collection"
    },
    {
      "assertion": "AGGR-SVC-014",
      "status": "fail",
      "test": "service-description-shacl",
      "message": "Missing required aggr:output property"
    }
  ]
}
```

Allowed statuses are `pass`, `fail`, `skip`, `not-applicable`, and `error`.

### 4. Check Conformance Evidence

```bash
aggregator-conformance check \
  --deployment conformance/deployment.yml \
  --coverage conformance/coverage.yml \
  --results conformance/results.json
```

The check fails for missing coverage, missing results, failed applicable assertions, invalid result records, and unknown assertion IDs. Failure output includes assertion descriptions, spec links, and shape links where available.

See [docs/implementer-workflow.md](docs/implementer-workflow.md) for the full implementer workflow.

## Shape Validation

Shape-backed assertions can be implemented with any SHACL validator. This repository also provides artifact-oriented validation commands:

```bash
aggregator-conformance shapes list
aggregator-conformance shapes validate --shape service-description --input service-description.ttl
aggregator-conformance shapes doctor
aggregator-conformance shapes validate-fixtures
```

Shape validation can emit standard single-assertion evidence:

```bash
aggregator-conformance shapes validate \
  --shape service-description \
  --input service-description.ttl \
  --assertion AGGR-SVC-014 \
  --result service-description-result.json
```

JSON shape validation reports include both compatibility strings in `violations` and structured `violationDetails` with SHACL fields such as `message`, `focusNode`, `path`, `severity`, `sourceConstraintComponent`, `sourceShape`, and `value` when available.

Multiple result files can be passed directly to `check`:

```bash
aggregator-conformance check \
  --deployment conformance/deployment.yml \
  --coverage conformance/coverage.yml \
  --results conformance/results/service-description-result.json \
  --results conformance/results/service-delete-result.json
```

Or merged first:

```bash
aggregator-conformance results merge \
  --implementation my-aggregator \
  --version 1.4.0 \
  --results conformance/results/service-description-result.json \
  --results conformance/results/service-delete-result.json \
  --output conformance/results.json
```

Convert common test-runner outputs into the standard result manifest:

```bash
aggregator-conformance convert junit --input junit.xml --implementation my-aggregator --version 1.4.0 --output conformance/results.json
aggregator-conformance convert go-test --input go-test.json --implementation my-aggregator --output conformance/results.json
aggregator-conformance convert jest --input jest.json --implementation my-aggregator --output conformance/results.json
```

Converters identify assertions from test names containing IDs such as `AGGR-SVC-030` or compact names such as `TestAGGRSVC030`.

## Catalog Commands

List assertions:

```bash
aggregator-conformance assertions --profile service --section service-endpoint
```

Validate catalog integrity:

```bash
aggregator-conformance assertions doctor
aggregator-conformance capabilities list
aggregator-conformance catalog doctor
```

Generate a machine-readable plan:

```bash
aggregator-conformance plan --deployment conformance/deployment.yml --report json
```

Verify coverage only:

```bash
aggregator-conformance coverage \
  --deployment conformance/deployment.yml \
  --coverage conformance/coverage.yml \
  --report json
```

Verify coverage and results:

```bash
aggregator-conformance check \
  --deployment conformance/deployment.yml \
  --coverage conformance/coverage.yml \
  --results conformance/results.json \
  --report json
```

## Installation And Local Development

Install dependencies:

```bash
npm install
```

Run tests:

```bash
npm test
```

Run all repository checks:

```bash
npm run ci
```

Run the CLI from a checkout:

```bash
node ./src/cli/main.js plan --deployment ./examples/implementer/minimal-core/deployment.yml
```

Run a complete passing example:

```bash
node ./src/cli/main.js check \
  --deployment ./examples/implementer/minimal-core/deployment.yml \
  --coverage ./examples/implementer/minimal-core/coverage.yml \
  --results ./examples/implementer/minimal-core/results.pass.json
```

Run the same passing example from split result fragments:

```bash
node ./src/cli/main.js check \
  --deployment ./examples/implementer/minimal-core/deployment.yml \
  --coverage ./examples/implementer/minimal-core/coverage.yml \
  --results ./examples/implementer/minimal-core/results/server-description-shape.json \
  --results ./examples/implementer/minimal-core/results/server-description-required-members.json \
  --results ./examples/implementer/minimal-core/results/server-description-endpoints.json \
  --results ./examples/implementer/minimal-core/results/server-description-flows.json \
  --results ./examples/implementer/minimal-core/results/server-description-formats.json \
  --results ./examples/implementer/minimal-core/results/server-description-version.json
```

Run an intentional failing example:

```bash
node ./src/cli/main.js check \
  --deployment ./examples/implementer/failing-core/deployment.yml \
  --coverage ./examples/implementer/failing-core/coverage.yml \
  --results ./examples/implementer/failing-core/results.fail.json
```


## Versioning

See [docs/versioning.md](docs/versioning.md). Implementations should pin this package or repository revision in CI so catalog changes are reviewed deliberately.
