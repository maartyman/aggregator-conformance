# Aggregator Conformance

Platform-agnostic conformance tests for implementations of the Aggregator Protocol.

The suite treats an Aggregator implementation as a black box. Tests talk to a running server over protocol interfaces and discover implementation-specific URLs from advertised metadata.

## Current Status

The implementation includes a Node.js CLI and these conformance profiles:

- `discovery`: validates the Aggregator Server Description at the configured base URL.
- `management`: runs safe endpoint checks plus opt-in lifecycle and negative checks against the advertised management endpoint.
- `instance`: validates an Aggregator Description when `aggregatorUrl` is configured.
- `service`: validates Service Collection behavior plus opt-in service lifecycle, PATCH, PUT, catalog, and negative deployment checks.
- `rdf`: fetches and validates the advertised server-level Transformation Catalog.
- `security`: validates UMA challenge behavior for protected Aggregator resources.
- `provenance`: validates an advertised service provenance log when configured or discoverable.

See `PLAN.md` for the broader roadmap.

## Quick Start

Run against a local implementation:

```bash
npm run conformance -- --base-url http://localhost:3000/
```

Or use a config file:

```bash
node ./src/cli/main.js test --config ./examples/aggregator-conformance.json
```

Emit JSON:

```bash
node ./src/cli/main.js test --base-url http://localhost:3000/ --report json
```

Emit JUnit XML for CI:

```bash
node ./src/cli/main.js test --base-url http://localhost:3000/ --report junit
```

Validate a local RDF fixture:

```bash
node ./src/cli/main.js validate --shape transformation-catalog ./fixtures/catalogs/valid-transformation-catalog.ttl
```

List registered assertions:

```bash
node ./src/cli/main.js assertions --profile discovery --section server-description --report json
```

## Config

```json
{
  "baseUrl": "http://localhost:3000/",
  "profiles": ["discovery", "management"],
  "auth": {
    "mode": "none"
  }
}
```

Bearer tokens can be supplied through an environment variable:

```json
{
  "baseUrl": "http://localhost:3000/",
  "auth": {
    "mode": "bearer",
    "tokenEnv": "AGGREGATOR_CLIENT_TOKEN"
  }
}
```

Bearer tokens can also come from a command that prints the token to stdout:

```json
{
  "baseUrl": "http://localhost:3000/",
  "auth": {
    "mode": "bearer",
    "tokenCommand": ["op", "read", "op://Aggregator/token"]
  }
}
```

Use `profileAuth` when different profiles need different credentials:

```json
{
  "baseUrl": "http://localhost:3000/",
  "profiles": ["discovery", "service"],
  "auth": {
    "mode": "none"
  },
  "profileAuth": {
    "service": {
      "mode": "bearer",
      "tokenEnv": "AGGREGATOR_RPT"
    }
  }
}
```

Validate a config before running it:

```bash
node ./src/cli/main.js config doctor --config ./examples/aggregator-conformance.json
```

The full schema is documented in [docs/configuration.md](docs/configuration.md), with a machine-readable schema at [schemas/config.schema.json](schemas/config.schema.json). Common service request templates live in [fixtures/templates](fixtures/templates).

Run instance metadata checks by providing an Aggregator Description URL:

```json
{
  "baseUrl": "http://localhost:3000/",
  "aggregatorUrl": "http://localhost:3000/aggregators/agg-1/",
  "profiles": ["instance"],
  "auth": {
    "mode": "bearer",
    "tokenEnv": "AGGREGATOR_CLIENT_TOKEN"
  }
}
```

Run service collection checks from either `aggregatorUrl` or `serviceCollectionUrl`:

```json
{
  "baseUrl": "http://localhost:3000/",
  "aggregatorUrl": "http://localhost:3000/aggregators/agg-1/",
  "profiles": ["service"],
  "auth": {
    "mode": "bearer",
    "tokenEnv": "AGGREGATOR_CLIENT_TOKEN"
  }
}
```

Run the mutating service lifecycle checks by adding a valid service request fixture:

```json
{
  "baseUrl": "http://localhost:3000/",
  "serviceCollectionUrl": "http://localhost:3000/aggregators/agg-1/services",
  "profiles": ["service"],
  "allowMutating": true,
  "auth": {
    "mode": "bearer",
    "tokenEnv": "AGGREGATOR_CLIENT_TOKEN"
  },
  "serviceFixtures": {
    "validServiceRequest": "./fixtures/service-requests/valid-service-request.ttl",
    "invalidServiceRequest": "./fixtures/service-requests/missing-performs.ttl",
    "duplicateServiceRequest": "./fixtures/service-requests/duplicate-service-request.ttl",
    "contentType": "text/turtle"
  }
}
```

Run UMA challenge checks against a protected resource:

```json
{
  "baseUrl": "http://localhost:3000/",
  "profiles": ["security"],
  "security": {
    "protectedResourceUrl": "http://localhost:3000/aggregators/agg-1/services",
    "invalidToken": "invalid-rpt",
    "validRptEnv": "AGGREGATOR_RPT"
  }
}
```

Run the deterministic auth lab checks:

```json
{
  "baseUrl": "http://localhost:3000/",
  "profiles": ["security"],
  "security": {
    "protectedResourceUrl": "http://localhost:4581/resource",
    "invalidToken": "invalid-rpt",
    "expiredRpt": "expired-rpt",
    "insufficientRpt": "insufficient-rpt",
    "validRpt": "valid-rpt",
    "authLab": {
      "enabled": true,
      "negative": true
    },
    "derivation": {
      "enabled": true
    },
    "scopeEnforcement": {
      "enabled": true,
      "collectionUrl": "http://localhost:4581/services"
    }
  }
}
```

Run opt-in Aggregator Management lifecycle checks for the `none` flow:

```json
{
  "baseUrl": "http://localhost:3000/",
  "profiles": ["management"],
  "allowMutating": true,
  "auth": {
    "mode": "none"
  },
  "management": {
    "lifecycleFlow": "none"
  }
}
```

Run opt-in Aggregator Management lifecycle checks for the `provision` flow:

```json
{
  "baseUrl": "http://localhost:3000/",
  "profiles": ["management"],
  "allowMutating": true,
  "auth": {
    "mode": "bearer",
    "tokenEnv": "AGGREGATOR_CLIENT_TOKEN"
  },
  "management": {
    "lifecycleFlow": "provision"
  }
}
```

Run opt-in Aggregator Management checks for the `authorization_code` flow:

```json
{
  "baseUrl": "http://localhost:3000/",
  "profiles": ["management"],
  "allowMutating": true,
  "auth": {
    "mode": "bearer",
    "tokenEnv": "AGGREGATOR_CLIENT_TOKEN"
  },
  "management": {
    "lifecycleFlow": "authorization_code",
    "authorizationCode": {
      "authorizationServer": "http://localhost:4000/",
      "finish": {
        "code": "replace-with-test-authorization-code",
        "redirectUri": "http://localhost:8080/callback"
      },
      "update": {
        "aggregator": "http://localhost:3000/aggregators/existing/",
        "code": "replace-with-test-authorization-code",
        "redirectUri": "http://localhost:8080/callback"
      }
    }
  }
}
```

Run opt-in Aggregator Management checks for the `device_code` flow:

```json
{
  "baseUrl": "http://localhost:3000/",
  "profiles": ["management"],
  "allowMutating": true,
  "auth": {
    "mode": "bearer",
    "tokenEnv": "AGGREGATOR_CLIENT_TOKEN"
  },
  "management": {
    "lifecycleFlow": "device_code",
    "deviceCode": {
      "authorizationServer": "http://localhost:4000/",
      "pollPending": true,
      "complete": true,
      "update": {
        "aggregator": "http://localhost:3000/aggregators/existing/",
        "pollPending": true
      }
    }
  }
}
```

Run opt-in Aggregator Management negative checks:

```json
{
  "baseUrl": "http://localhost:3000/",
  "profiles": ["management"],
  "allowMutating": true,
  "auth": {
    "mode": "bearer",
    "tokenEnv": "AGGREGATOR_CLIENT_TOKEN"
  },
  "management": {
    "negative": {
      "noneUpdateAggregator": "http://localhost:3000/aggregators/existing/",
      "provisionUpdateAggregator": "http://localhost:3000/aggregators/existing/",
      "authorizationCodeInvalidState": {},
      "authorizationCodeMissingCode": {},
      "authorizationCodeInvalidRedirectUri": {},
      "authorizationCodeInvalidCode": {},
      "deviceCodeInvalidState": {},
      "invalidAggregator": "not-a-url",
      "unknownAggregator": "http://localhost:3000/aggregators/missing/",
      "unauthorizedAggregator": "http://localhost:3000/aggregators/other-user/"
    }
  }
}
```

Run provenance checks with a direct provenance log URL:

```json
{
  "baseUrl": "http://localhost:3000/",
  "profiles": ["provenance"],
  "provenance": {
    "logUrl": "http://localhost:3000/aggregators/agg-1/services/service-1/provenance"
  },
  "auth": {
    "mode": "bearer",
    "tokenEnv": "AGGREGATOR_CLIENT_TOKEN"
  }
}
```

## Profiles

### discovery

Fetches the Aggregator Server Description from `baseUrl` and checks:

- required members
- absolute endpoint URLs
- defined management flow tokens
- required management request formats
- semantic version format

### management

Fetches the server description, follows `management_endpoint`, and checks:

- unsupported request content types return `415`
- malformed JSON returns `400` when the endpoint can be probed
- unsupported `management_flow` values return `400` when the endpoint can be probed
- authenticated `GET` returns a JSON array of Aggregator Description URLs

Auth-dependent checks are skipped when no usable bearer token is configured.

When `management.lifecycleFlow` is set to `none`, the profile also runs mutating lifecycle checks:

- verify `none` is advertised in `supported_management_flows`
- `POST` `{ "management_flow": "none" }`
- require `201 Created`
- require an absolute `aggregator` URL in the response body
- verify lifecycle responses do not expose token or credential fields
- verify `GET` lists the created Aggregator Instance
- `DELETE` the created Aggregator Instance
- verify `GET` no longer lists the deleted Aggregator Instance

If the target protects `none` flow management operations, configure bearer auth as usual.

When `management.lifecycleFlow` is set to `provision`, the profile runs equivalent lifecycle checks for the `provision` flow:

- verify `provision` is advertised in `supported_management_flows`
- `POST` `{ "management_flow": "provision" }`
- require `201 Created`
- require an absolute `aggregator` URL in the response body
- require a non-empty `subject` string in the response body
- verify lifecycle responses do not expose token or credential fields
- verify `GET` lists the provisioned Aggregator Instance
- `DELETE` the provisioned Aggregator Instance
- verify `GET` no longer lists the deleted Aggregator Instance

When `management.lifecycleFlow` is set to `authorization_code`, the profile runs start request checks:

- verify `authorization_code` is advertised in `supported_management_flows`
- require `management.authorizationCode.authorizationServer`
- `POST` `management_flow=authorization_code` with the configured authorization server
- require `201 Created`
- require `aggregator_client_id`, `code_challenge`, `code_challenge_method`, and `state`
- verify the start response does not expose token fields or the PKCE `code_verifier`

When `management.authorizationCode.finish` is configured, the profile also runs the finish lifecycle:

- `POST` `management_flow=authorization_code` with configured `code`, configured `redirectUri`, and the `state` returned by the start response
- require `201 Created`
- require an absolute `aggregator` URL in the response body
- verify finish/list/delete responses do not expose token or credential fields
- verify `GET` lists the created Aggregator Instance
- `DELETE` the created Aggregator Instance
- verify `GET` no longer lists the deleted Aggregator Instance

When `management.authorizationCode.update` is configured, the profile also verifies re-authentication for an existing Aggregator Instance:

- include `aggregator` in the start request
- finish with the configured replacement `code`, configured `redirectUri`, and returned `state`
- require `200 OK`
- require the response `aggregator` to match the configured existing instance
- verify update responses do not expose token or credential fields

When `management.lifecycleFlow` is set to `device_code`, the profile runs start request checks:

- verify `device_code` is advertised in `supported_management_flows`
- require `management.deviceCode.authorizationServer`
- `POST` `management_flow=device_code` with the configured authorization server
- require `201 Created`
- require `state`, `user_code`, `verification_uri`, and `expires_in`
- validate optional `verification_uri_complete` and `interval` types when present
- verify the start response does not expose token fields or confidential `device_code`
- when `management.deviceCode.pollPending` is `true`, poll once and require `202 Accepted`

When `management.deviceCode.complete` is `true`, the profile also runs the successful completion lifecycle:

- poll with the `state` returned by the start response
- require `201 Created`
- require an absolute `aggregator` URL in the response body
- verify completion/list/delete responses do not expose token, credential, or `device_code` fields
- verify `GET` lists the created Aggregator Instance
- `DELETE` the created Aggregator Instance
- verify `GET` no longer lists the deleted Aggregator Instance

When `management.deviceCode.update` is configured, the profile verifies re-authentication for an existing Aggregator Instance:

- include `aggregator` in the start request
- optionally require a pending `202 Accepted` poll with `update.pollPending`
- poll again and require `200 OK`
- require the response `aggregator` to match the configured existing instance
- verify update responses do not expose token, credential, or `device_code` fields

When `management.negative` is configured, the profile runs explicit negative checks for invalid state, missing code, invalid authorization code, invalid redirect URI, expired or invalid device state, invalid `aggregator` members, unknown instances, unauthorized instances, and unsupported update attempts for `none` and `provision`.

### instance

Fetches `aggregatorUrl` and checks:

- Aggregator Description is JSON
- required members are present
- advertised URLs are absolute
- timestamp fields parse as date-time strings
- `login_status` is boolean

### service

Discovers the service collection from `serviceCollectionUrl` or from `aggregatorUrl`, then checks:

- `HEAD` returns `200 OK`
- `HEAD` includes an `ETag`
- `HEAD` advertises the configured service request content type with `Accept-Post`
- `GET` returns `200 OK`
- `GET` returns the same `ETag`
- `GET` includes a response body
- `GET` body conforms to the Service Collection RDF shape

Because service endpoints are protected by the protocol, these checks are skipped unless bearer auth is configured. For local non-conformant development servers, set `service.allowUnauthenticated` to `true`.

When `serviceFixtures.validServiceRequest` is configured, the profile also runs mutating lifecycle checks:

- `POST` the configured RDF service request to the Service Collection
- require `201 Created`
- require an absolute `Location` header
- validate the response body as a Service Description
- verify the Service Collection `ETag` changes after creation
- `GET` the created Service Description from the returned `Location`
- validate the fetched Service Description RDF body
- verify the service output endpoint links back with `rel=aggr:fromService` when the output URL is configured or discoverable
- `DELETE` the created service at the returned `Location`
- verify the Service Collection `ETag` changes after deletion
- require unsupported service deployment content types to return `415`

When additional negative fixtures are configured, the profile checks:

- `serviceFixtures.invalidServiceRequest` returns `400 Bad Request`
- `serviceFixtures.duplicateServiceRequest` returns `409 Conflict`

The duplicate fixture should use a requested service URI that the target implementation already treats as in use, or be backed by test setup that creates that URI before this check runs.

When `service.patch.enabled` is `true`, the profile also checks:

- Service Description `GET` advertises the configured patch format with `Accept-Patch`
- unsupported PATCH content types return `415`
- malformed or invalid PATCH bodies return `400`
- valid PATCH bodies return `200` with a conforming Service Description
- PATCH bodies that modify Aggregator-managed fields return `400`

When `service.put.enabled` is `true`, the profile also checks:

- malformed or invalid PUT replacements return `400`
- valid PUT replacements return `200` with a conforming Service Description
- PUT replacements that modify Aggregator-managed fields return `400`

When `service.catalog.enabled` is `true`, configure `service.catalog.url` with the instance-level Transformation Catalog. The profile checks:

- the catalog changes after service creation
- an Applied Function is advertised when `service.catalog.appliedFunction.enabled` is set
- equivalent Applied Functions do not create duplicate catalog entries when `service.catalog.equivalentAppliedFunction.enabled` is set
- composite transformations are advertised and used by the created service when `service.catalog.composite.enabled` is set

### rdf

Fetches the server description, follows `transformation_catalog`, and checks:

- the catalog is retrievable
- the catalog is parseable as RDF
- the catalog is typed as `aggr:TransformationCatalog`
- the catalog references transformations with `aggr:hasTransformation`
- referenced transformations are typed as `fno:Function` in the returned document

RDF validation uses RDF/JS parsing plus SHACL validation. The current built-in shapes cover the protocol resources used by the implemented profiles.

### security

Probes a configured protected resource and checks:

- the resource URL is configured and absolute
- a request without an RPT returns `401 Unauthorized`
- the `401` response includes `WWW-Authenticate: UMA`
- the UMA challenge includes an absolute `as_uri`
- the UMA challenge includes a non-empty `ticket`
- a configured invalid bearer token is rejected with `401` or `403`
- a configured expired RPT is rejected with `401` or `403`
- a configured insufficient-scope RPT is rejected with `403`
- a configured valid RPT returns a 2xx response

The protected resource URL is resolved from:

- `security.protectedResourceUrl`
- `security.resourceUrl`
- `serviceOutputUrl`
- `serviceCollectionUrl`
- `aggregatorUrl`
- `instance.aggregatorUrl`

Invalid-token, expired-token, insufficient-token, and valid-token checks are skipped unless `security.invalidToken`, `security.expiredRpt`, `security.insufficientRpt`, `security.validRpt`, or `security.validRptEnv` are configured.

When `security.authLab.enabled` is `true`, the profile also follows the UMA challenge `as_uri` to `/.well-known/uma2-configuration` and checks:

- metadata includes `token_endpoint` and `introspection_endpoint`
- the UMA ticket grant returns an RPT
- introspection reports the configured valid RPT as active
- introspection reports a configured invalid or expired RPT as inactive

When `security.authLab.negative` is `true`, the profile also checks that:

- invalid UMA tickets are rejected
- missing or invalid transformation-description claims are rejected
- missing or invalid upstream access token claims are rejected
- invalid `management_access_token` values cannot inspect derivation resources
- valid `management_access_token` values cannot create unrelated resource registrations

When `security.derivation.enabled` is `true`, the profile additionally checks the deterministic derivation flows:

- upstream UMA `need_info` requests a transformation-description claim
- derivation-creation token response includes `derivation_resource_id` and `management_access_token`
- `management_access_token` can inspect the linked `derivation_resource_id` resource
- derived-resource UMA `need_info` requests a derivation-access claim
- an upstream access token claim can be exchanged for a derived-resource RPT

When `security.scopeEnforcement.enabled` is `true`, the profile checks service operation scopes:

- `GET` on the Service Collection requires a read-scoped RPT
- `POST` on the Service Collection requires a create-scoped RPT
- update on a Service resource requires an update-scoped RPT
- `DELETE` on a Service resource requires a delete-scoped RPT

For local wiring, this repo includes a tiny mock challenge server:

```bash
node docker/mock-uma-challenge/server.js
node ./src/cli/main.js test --config ./examples/aggregator-conformance.security.json
```

For deterministic auth-lab checks, run:

```bash
node docker/auth-lab/server.js
node ./src/cli/main.js test --config ./examples/aggregator-conformance.auth-lab.json
```

Or with Compose:

```bash
docker compose -f docker-compose.auth-lab.yml up
```

For a split-role lab with separate OIDC issuer, upstream AS, Aggregator AS, Aggregator RS, and upstream RS:

```bash
docker compose -f docker-compose.auth-lab.split.yml up
node ./src/cli/main.js test --config ./examples/aggregator-conformance.auth-lab-split.json
```

See [docs/auth-lab-integration.md](docs/auth-lab-integration.md) for endpoint wiring, deterministic token values, and real-implementation setup guidance.

### provenance

Fetches and validates a service provenance log. The log URL is resolved from:

- `provenance.logUrl`
- `service.provenanceLogUrl`
- `provenanceLogUrl`

If no direct log URL is configured, the profile can discover it by fetching a configured service description and reading `aggr:provenanceLog` from RDF. The service description URL is resolved from:

- `provenance.serviceDescriptionUrl`
- `service.descriptionUrl`
- `serviceDescriptionUrl`

The profile checks:

- provenance log URL is configured or discovered
- provenance log is retrievable
- provenance log is parseable as RDF
- log is typed as `aggr:ProvenanceLog`
- log references activities with `aggr:hasActivity`
- activities are typed as `fno:Execution` and `prov:Activity`
- activities include `fno:executes`, `prov:associatedWith`, and `prov:startedAtTime`

## Validate Command

The `validate` command runs SHACL-backed RDF checks against a local file:

```bash
node ./src/cli/main.js validate --shape service-description ./fixtures/services/valid-service-description.ttl
```

Available shapes:

- `aggregator-server-description`
- `aggregator-description`
- `transformation-catalog`
- `service-collection`
- `service-description`
- `provenance-log`

## Assertions Command

The `assertions` command lists assertion registry entries from `assertions/`:

```bash
node ./src/cli/main.js assertions --profile management --section aggregator-management-endpoint-post
```

Use `--report json` to emit machine-readable assertion metadata. JSON conformance reports include the same registry metadata on each `AGGR-*` result, including `profile`, `section`, `requirement`, `spec`, and assertion `text`.

## Config Doctor

The `config doctor` command validates config files without running profiles:

```bash
node ./src/cli/main.js config doctor --config ./examples/aggregator-conformance.json
```

Use `--report json` for machine-readable validation errors, warnings, and informational capability notes.

## Development Checks

Run the full local verification suite:

```bash
npm run ci
```

This runs syntax linting, formatting checks, and the Node.js test suite. GitHub Actions runs the same command on Node.js 20 and 22.

Conformance runner releases follow the policy in [docs/versioning.md](docs/versioning.md). In short, package versions use semver for the runner, while release notes identify the Aggregator Protocol spec version or draft revision targeted by the assertion registry.

## Result Statuses

- `pass`: requirement satisfied.
- `fail`: requirement violated.
- `skip`: requirement not applicable.
- `warn`: SHOULD-level recommendation not satisfied.
