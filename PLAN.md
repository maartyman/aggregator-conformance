# Aggregator Conformance Plan

This repository holds platform-agnostic conformance tests for implementations of the Aggregator Protocol. Tests exercise a running Aggregator over public HTTP, RDF, OIDC, and UMA interfaces without depending on implementation language, framework, storage, or deployment platform.

The guiding principle is black-box conformance: implementations provide a base URL and test configuration, then the suite discovers advertised endpoints and validates observable behavior against `spec.bs`.

## Current State

The repository already contains the first working conformance runner:

- CLI runner with `test`, `validate`, `assertions`, and `config doctor` commands.
- Text, JSON, and JUnit XML reports.
- Config loading from JSON or simple YAML, backed by validation, a JSON schema, and doctor output.
- Token env vars, token commands, and per-profile auth overrides.
- Assertion inventories for the implemented profiles.
- Profiles: `discovery`, `rdf`, `management`, `instance`, `service`, `security`, and `provenance`.
- Opt-in Aggregator Management `none` and `provision` flow lifecycle checks.
- Opt-in Aggregator Management `authorization_code` start, finish, and update checks.
- Opt-in Aggregator Management `device_code` start, pending poll, completion, and update checks.
- Opt-in Aggregator Management negative checks for invalid state, missing or invalid code, invalid redirect URI, invalid device sessions, invalid aggregator members, unknown instances, unauthorized instances, and unsupported `none`/`provision` updates.
- Opt-in service lifecycle tests for create, validate, ETag changes, and delete.
- Opt-in negative service deployment fixtures.
- SHACL-backed RDF checks for transformation catalogs, service collections, service descriptions, and provenance logs.
- Basic UMA challenge parsing and security checks.
- A tiny mock UMA challenge server for local wiring.
- GitHub Actions CI plus local `npm run ci` checks.

## Goals

- Keep tests implementation-independent by using only public protocol interfaces.
- Make every test result traceable to a stable assertion ID and normative spec section.
- Support local development and CI usage.
- Clearly distinguish `pass`, `fail`, `skip`, and `warn`.
- Keep optional capabilities capability-aware instead of producing false failures.

## Non-Goals

- Testing private implementation internals.
- Providing production-grade IdP, UMA, or Resource Server components.
- Replacing implementation-specific unit or integration tests.
- Requiring implementations to use a particular language, runtime, or deployment model.

## Roadmap

### Milestone 1: Real RDF and SHACL Validation

Completed. The RDF layer uses RDF/JS parsing and SHACL validation, with built-in shapes and parser tests for the implemented protocol resources.

- Use RDF/JS packages for parsing and SHACL validation.
- Support full Turtle, JSON-LD, and N-Triples parsing through the parser layer.
- Add and maintain real SHACL shapes under `shapes/`.
- Keep the existing `validate --shape` CLI surface backed by SHACL validation.
- Add tests for parser errors, shape violations, and multiple RDF serializations.

### Milestone 2: Full Management Flow Coverage

Completed. The management profile covers safe endpoint checks, listing, form-encoded requests, opt-in `none` and `provision` lifecycles, `authorization_code` start/finish/update behavior, `device_code` start/pending/completion/update behavior, token leak checks, and explicit negative checks for malformed, invalid, unknown, or unauthorized management operations.

### Milestone 3: Auth and UMA Conformance Lab

Completed. The security profile validates visible UMA challenge behavior and has an opt-in deterministic auth lab for token, introspection, derivation-access, service-scope, and negative auth checks. The lab can run as one combined service or as split OIDC issuer, upstream AS, Aggregator AS, Aggregator RS, and upstream RS roles.

- Mock OIDC issuer endpoints are available in `docker/auth-lab`.
- Mock UMA Authorization Server metadata, permission, ticket grant, and introspection endpoints are available in `docker/auth-lab`.
- Mock upstream Resource Server behavior is available at `/upstream-resource`.
- Mock Aggregator Authorization Server derivation `need_info` and claim exchange behavior is available.
- Combined and split-role Compose files are available with health checks.
- Deterministic RPT issuance and active/inactive introspection are implemented.
- UMA ticket, authorization-code, and device-code token grants are implemented in the lab.
- Service-operation scope checks cover read, create, update, and delete.
- Missing, invalid, expired, insufficient, and valid RPT checks are implemented.
- Derivation-access `need_info` validation is implemented.
- Upstream access-token claim exchange is implemented.
- `derivation_resource_id` and `management_access_token` checks are implemented.
- Negative checks for bad tickets, invalid claims, and management-token misuse are implemented.
- Real-implementation wiring guidance is documented in `docs/auth-lab-integration.md`.

### Milestone 4: Service Protocol Completeness

Completed. The service profile covers collection discovery, `Accept-Post`, Service Collection RDF validation, create/delete, created Service Description `GET`, service output `Link`, ETags, optional PATCH/PUT checks, instance-level Transformation Catalog updates, Applied Function handling, composite transformation deployment, and negative deployment fixtures.

- Check `Accept-Post` when `POST` is supported.
- Validate Service Collection RDF body, not only response presence and ETag.
- Validate Service Description `GET` after creation.
- Validate service output endpoint `Link` header with `rel=aggr:fromService`.
- Add optional `PATCH` tests:
  - advertises `Accept-Patch`
  - unsupported patch content type returns `415`
  - malformed/invalid patch returns `400`
  - valid patch returns `200`
  - managed fields cannot be modified
- Add optional `PUT` tests:
  - malformed/invalid replacement returns `400`
  - valid replacement returns `200`
  - managed fields cannot be modified
- Validate instance-level transformation catalog changes after service creation.
- Test Applied Function creation in the instance-level catalog.
- Test Applied Function equivalence and duplicate avoidance.
- Add composite transformation deployment checks.

### Milestone 5: Assertion Registry as Source of Truth

Assertion YAML files are now loaded as the registry used by tests and reports.

- Decide whether `spec.bs` should carry machine-readable assertion annotations.
- If so, add a generator that creates assertion skeletons from annotated `spec.bs` sections.

### Milestone 6: CI Reporting and Package Hardening

Completed. The project now has JUnit XML output, CI, local lint/format checks, an MIT license file, versioning policy docs, and snapshot coverage for text, JSON, and JUnit report formats.

- Keep README implementation examples current as new profiles and fixtures are added.

### Milestone 7: Configuration and Fixture Ergonomics

Completed. Configuration now has validation, doctor output, per-profile auth, token commands, explicit optional capabilities, fixture templates, and an explicit mutating-check opt-in.

- Keep `schemas/config.schema.json` and `docs/configuration.md` synchronized with new profile options.

## Open Decisions

- Whether to use a native JavaScript SHACL validator or invoke an external validator.
- Whether to keep the suite dependency-light or adopt RDF/JS ecosystem packages now.
- How complete the first auth lab should be before testing against real implementations.
- Whether assertion YAML remains manually maintained or is generated from spec annotations.
- How conformance levels should be reported: core, optional, security, provenance, service lifecycle.

## Next Recommended Step

Resolve the remaining reporting and assertion-maintenance decisions before adding new profile surface area. The highest-leverage next step is deciding whether assertion YAML remains manually maintained or is generated from annotated `spec.bs` sections.
