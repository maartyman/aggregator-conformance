# Auth Lab Integration Guide

This guide describes how an Aggregator implementation can use the deterministic auth lab to exercise the `security` profile.

The auth lab is intentionally simple. It is not a production IdP or UMA server. It provides stable endpoints, tickets, and tokens so implementations can wire their public HTTP behavior to predictable OIDC/UMA responses.

## Lab Modes

### Combined Lab

Use the combined lab when you only need one local mock server:

```sh
docker compose -f docker-compose.auth-lab.yml up
node ./src/cli/main.js test --config ./examples/aggregator-conformance.auth-lab.json
```

The combined lab listens on `http://localhost:4581` and exposes OIDC metadata, UMA metadata, token/introspection endpoints, protected resource endpoints, service endpoints, and derivation-resource registration endpoints.

### Split-Role Lab

Use the split-role lab when your Aggregator needs distinct issuers/resource servers:

```sh
docker compose -f docker-compose.auth-lab.split.yml up
node ./src/cli/main.js test --config ./examples/aggregator-conformance.auth-lab-split.json
```

The split-role lab exposes:

- OIDC issuer: `http://localhost:4582`
- Upstream Authorization Server: `http://localhost:4583`
- Aggregator Authorization Server: `http://localhost:4584`
- Aggregator Resource Server facade: `http://localhost:4585`
- Upstream Resource Server facade: `http://localhost:4586`

## Implementation Wiring

For visible UMA challenge checks, configure one protected Aggregator resource as `security.protectedResourceUrl`. A request without an RPT must return:

```http
HTTP/1.1 401 Unauthorized
WWW-Authenticate: UMA as_uri="http://localhost:4584", ticket="mock-ticket"
```

For auth-lab token checks, the `as_uri` metadata must expose:

- `token_endpoint`
- `introspection_endpoint`
- `permission_endpoint`

For derivation checks, configure `security.derivation.upstreamUmaMetadataUrl` when the upstream AS is distinct from the Aggregator AS.

For service scope checks, configure `security.scopeEnforcement.collectionUrl` to the Service Collection endpoint that should enforce read/create scopes. The created service `Location` is then used for update/delete scope checks.

## Deterministic Test Values

Use these values when wiring the lab:

- Valid RPT: `valid-rpt`
- Invalid RPT: `invalid-rpt`
- Expired RPT: `expired-rpt`
- Insufficient RPT: `insufficient-rpt`
- Read RPT: `read-rpt`
- Create RPT: `create-rpt`
- Update RPT: `update-rpt`
- Delete RPT: `delete-rpt`
- No-scope RPT: `no-scope-rpt`
- UMA ticket: `mock-ticket`
- Upstream derivation ticket: `derivation-ticket`
- Upstream derivation continuation ticket: `derivation-ticket-2`
- Derived-resource ticket: `derived-resource-ticket`
- Derived-resource continuation ticket: `derived-resource-ticket-2`
- Authorization code: `valid-authorization-code`
- Device code: `valid-device-code`
- Upstream access token: `upstream-access-token`
- Derivation resource id: `handle-id-1`
- Management access token: `management-access-token`

## Expected Behaviors

The `security` profile can check:

- Missing RPT returns UMA `401`.
- Invalid and expired RPTs are rejected.
- Insufficient RPTs are rejected.
- Valid RPTs can access the protected resource.
- UMA ticket grant returns an RPT.
- Introspection reports valid RPTs as active and invalid/expired RPTs as inactive.
- Upstream derivation creation can return `need_info` for transformation-description claims.
- Derivation creation returns `derivation_resource_id` and `management_access_token`.
- Aggregator AS can return `need_info` for derivation-access claims.
- Upstream access token claims can be exchanged for a derived-resource RPT.
- `management_access_token` can inspect only its linked derivation resource.
- Service read/create/update/delete operations enforce their corresponding scopes.
- Bad tickets, bad claims, invalid management tokens, and management-token resource creation are rejected.

## Environment Overrides

Each auth-lab server supports these environment variables:

- `PORT`
- `PUBLIC_BASE_URL`
- `AS_URI`
- `TOKEN_ENDPOINT`
- `INTROSPECTION_ENDPOINT`
- `PERMISSION_ENDPOINT`
- `RESOURCE_REGISTRATION_ENDPOINT`

Use these when placing the lab behind a proxy or when splitting roles across different hosts.
