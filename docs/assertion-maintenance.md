# Assertion Maintenance

The assertion catalog is the source of truth for Aggregator conformance obligations.

Implementation repositories use assertion IDs to map their own tests to this catalog. The catalog must therefore be stable, explicit, and useful to someone writing a test outside this repository.

## ID Families

- `AGGR-...`: protocol conformance assertions for observable Aggregator behavior.

## Required Fields

Every assertion entry in `assertions/*.yml` must include:

- `id`: stable assertion ID.
- `title`: short label for reports and coverage plans.
- `description`: implementer-facing guidance explaining what evidence a local test should produce.
- `section`: local grouping.
- `requirement`: `MUST`, `SHOULD`, `MAY`, or `DIAGNOSTIC`.
- `spec`: closest `spec.bs#anchor`.
- `profile`: catalog grouping used by assertion filters and reports.
- `level`: conformance level such as `core`, `service`, `management`, `security`, `provenance`, or `rdf`.
- `requiresCapabilities`: capability names that make this assertion applicable.
- `requiresInputs`: implementation-provided inputs needed to test the assertion.
- `testKind`: evidence style, for example `behavioral`, `http-behavior`, `rdf-shape`, `security-flow`, or `diagnostic`.
- `shape`: optional shape name from `shapes/manifest.yml` when `testKind` is `rdf-shape`.
- `examples`: optional example files that help implementers write tests.
- `text`: stable one-line report text.

## Writing Descriptions

Descriptions should be implementation-facing. Avoid describing this repository's old profile runner.

Good descriptions answer:

- What artifact or endpoint does the implementer exercise?
- What action should their test perform?
- What observable result should pass or fail?
- What shape, status code, header, RDF relation, or security behavior is relevant?

Example:

```yaml
- id: AGGR-SVC-030
  title: "Service Collection stops referencing a deleted Service Description endpoint."
  description: "Delete a service, fetch the Service Collection, and verify that the deleted Service Description is no longer referenced with aggr:hasService."
  section: "service-endpoint"
  requirement: "MUST"
  spec: "spec.bs#service-endpoint"
  profile: "service"
  level: "service"
  requiresCapabilities: ["service.delete"]
  requiresInputs: ["serviceCollectionUrl"]
  testKind: "behavioral"
  examples: []
  text: "Service Collection stops referencing a deleted Service Description endpoint."
```

## Capability Rules

Use capability names from `capabilities/manifest.yml`.

- Core server metadata assertions usually require `core.discovery`.
- Service collection assertions require `service.collection`.
- Service creation assertions require `service.create`.
- Service deletion assertions require `service.delete`.
- Shape-backed service description assertions usually require `service.description`.
- Provenance assertions require `provenance.log`.
- Security assertions require the narrowest relevant security capability, such as `security.uma` for UMA/OIDC behavior or `security.cors` for browser CORS behavior.

If a new assertion needs a new capability, add it to `capabilities/manifest.yml` in the same change.

## Shape Rules

Shape-backed assertions must reference a shape from `shapes/manifest.yml`.

When adding or changing shape-backed assertions:

- add or update the SHACL file under `shapes/`
- update `shapes/manifest.yml`
- link the assertion ID from the shape manifest
- run `aggregator-conformance shapes doctor`

## Maintenance Rules

- Keep assertion IDs stable once published.
- Keep `text` stable unless the expected behavior changes.
- Improve `description` whenever it makes implementation evidence clearer.
- Link `AGGR-*` IDs to the most specific normative `spec.bs` anchor.
- Use `DIAGNOSTIC` only for non-normative catalog or tooling checks.
- Use `requiresCapabilities` as the source of truth for applicability.
- Run `npm run ci` after changing assertions.

## Useful Commands

Preview selected assertions for an implementation:

```bash
aggregator-conformance plan --deployment examples/implementer/minimal-core/deployment.yml
```

Validate coverage against the catalog:

```bash
aggregator-conformance coverage \
  --deployment examples/implementer/minimal-core/deployment.yml \
  --coverage examples/implementer/minimal-core/coverage.yml
```

Validate shape metadata:

```bash
aggregator-conformance shapes doctor
```
