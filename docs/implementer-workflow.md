# Implementer Workflow

This repository defines the Aggregator conformance catalog. An implementation repository uses the catalog to decide which assertions apply, map those assertions to implementation-owned tests, and verify the resulting conformance evidence.

The implementation repository owns test execution. This repository owns the assertion catalog, capability selection, shape validators, and evidence accounting.

## Files In An Implementation Repository

A typical implementation keeps conformance evidence under `conformance/`:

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

## 1. Declare Capabilities

Create `conformance/deployment.yml` to describe which conformance capabilities the implementation claims.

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

Every capability from `capabilities/manifest.yml` must be declared explicitly as `true` or `false`. The descriptor selects applicable assertions. It does not claim that tests passed.

Preview the required assertions:

```bash
aggregator-conformance plan --deployment conformance/deployment.yml
```

Use JSON output for CI or dashboards:

```bash
aggregator-conformance plan --deployment conformance/deployment.yml --report json
```

## 2. Link Assertions To Local Tests

Create `conformance/coverage.yml` to map catalog assertion IDs to tests in the implementation repository.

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

Implementation tests should cite assertion IDs directly.

```js
test("AGGR-SVC-030: deleted service is removed from the Service Collection", async () => {
  // Start the implementation, create a service, delete it, fetch the collection,
  // and assert that aggr:hasService no longer references the deleted service.
});
```

Check coverage before relying on results:

```bash
aggregator-conformance coverage \
  --deployment conformance/deployment.yml \
  --coverage conformance/coverage.yml
```

This fails if an applicable assertion has no mapped implementation test.

## 3. Emit Standard Results

After running implementation-owned tests, emit `conformance/results.json`.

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

Allowed statuses are:

- `pass`
- `fail`
- `skip`
- `not-applicable`
- `error`

`skip` must include a `message` explaining why the test did not produce evidence.

## 4. Verify Evidence

Run the catalog accounting check:

```bash
aggregator-conformance check \
  --deployment conformance/deployment.yml \
  --coverage conformance/coverage.yml \
  --results conformance/results.json
```

The check fails when:

- an applicable assertion has no coverage entry
- an applicable assertion has no result
- an applicable assertion result is `fail` or `error`
- a skipped applicable result has no reason
- coverage or results reference unknown assertion IDs
- result evidence is not linked to coverage

Failure output includes assertion descriptions, spec links, and shape references where available.

## Shape Assertions

Shape-backed assertions can be implemented with any SHACL validator. This repository also provides a reusable validator:

```bash
aggregator-conformance shapes validate \
  --shape service-description \
  --input test-output/service-description.ttl \
  --assertion AGGR-SVC-014 \
  --result conformance/results/service-description.json
```

The generated result object can be merged into the implementation's final `results.json`.

Implementations may also pass multiple result files directly to `check`:

```bash
aggregator-conformance check \
  --deployment conformance/deployment.yml \
  --coverage conformance/coverage.yml \
  --results conformance/results/service-description.json \
  --results conformance/results/service-delete.json
```

Or merge fragments explicitly:

```bash
aggregator-conformance results merge \
  --implementation my-aggregator \
  --version 1.4.0 \
  --results conformance/results/service-description.json \
  --results conformance/results/service-delete.json \
  --output conformance/results.json
```

Available shape commands:

```bash
aggregator-conformance shapes list
aggregator-conformance shapes validate --shape service-description --input service.ttl
aggregator-conformance shapes doctor
aggregator-conformance shapes validate-fixtures
```

Use `--report json` to get structured SHACL violation details. The JSON report includes `violations` for compact human-readable messages and `violationDetails` for machine-readable fields such as focus node, path, severity, source shape, constraint component, and offending value when the SHACL engine provides them.

## CI Pattern

A CI job should usually run these steps:

```bash
aggregator-conformance plan --deployment conformance/deployment.yml
npm test
npm run conformance:results
aggregator-conformance check \
  --deployment conformance/deployment.yml \
  --coverage conformance/coverage.yml \
  --results conformance/results.json
```

For Go, Rust, Java, or other stacks, replace `npm test` and `npm run conformance:results` with the implementation's native test command and result exporter. The stable contract is the `results.json` schema, not a specific test framework.

If a test framework already emits a supported format, use a converter:

```bash
aggregator-conformance convert junit --input junit.xml --implementation my-aggregator --output conformance/results.json
aggregator-conformance convert go-test --input go-test.json --implementation my-aggregator --output conformance/results.json
aggregator-conformance convert jest --input jest.json --implementation my-aggregator --output conformance/results.json
```

Converters discover assertion IDs from test names such as `AGGR-SVC-030` or compact names such as `TestAGGRSVC030`.

## Catalog Maintenance Commands

The repository also exposes catalog integrity checks:

```bash
aggregator-conformance assertions doctor
aggregator-conformance capabilities list
aggregator-conformance catalog doctor
```

## Reference Files

- `assertions/*.yml`: assertion catalog
- `capabilities/manifest.yml`: supported capability names
- `shapes/manifest.yml`: shape-to-assertion metadata
- `schemas/deployment.schema.json`: deployment descriptor contract
- `schemas/coverage.schema.json`: coverage manifest contract
- `schemas/results.schema.json`: result manifest contract
- `schemas/result-fragment.schema.json`: single-assertion result fragment contract
- `examples/implementer/minimal-core/`: complete passing evidence for a minimal core-discovery implementation
- `examples/implementer/failing-core/`: intentional failing evidence showing missing coverage, missing results, and failed assertions
