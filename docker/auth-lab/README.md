# Aggregator Auth Lab

Deterministic local OIDC/UMA-style test server for the `security` profile.

It exposes:

- `GET /.well-known/openid-configuration`
- `GET /.well-known/uma2-configuration`
- `POST /device_authorization`
- `POST /token`
- `POST /introspect`
- `POST /permission`
- `GET /resource`
- `GET /services`
- `POST /services`
- `GET /services/service-1`
- `PATCH /services/service-1`
- `DELETE /services/service-1`
- `GET /upstream-resource`
- `GET /resource-registration/:derivation_resource_id`
- `PATCH /resource-registration/:derivation_resource_id`
- `POST /resource-registration`

Default test values:

- valid RPT: `valid-rpt`
- expired RPT: `expired-rpt`
- insufficient RPT: `insufficient-rpt`
- read RPT: `read-rpt`
- create RPT: `create-rpt`
- update RPT: `update-rpt`
- delete RPT: `delete-rpt`
- no-scope RPT: `no-scope-rpt`
- UMA ticket: `mock-ticket`
- upstream derivation ticket: `derivation-ticket`
- derived-resource ticket: `derived-resource-ticket`
- authorization code: `valid-authorization-code`
- device code: `valid-device-code`
- upstream access token: `upstream-access-token`
- derivation resource id: `handle-id-1`
- management access token: `management-access-token`

Run:

```sh
node ./docker/auth-lab/server.js
```

Then point the security profile at `http://localhost:4581/resource` and enable `security.authLab.enabled`.
Enable `security.authLab.negative` to run invalid ticket, invalid claim, and management-token misuse checks.
Enable `security.derivation.enabled` to run the derivation `need_info`, upstream access-token claim, and `management_access_token` checks.
Enable `security.scopeEnforcement.enabled` to run service read/create/update/delete scope checks against `/services`.

The same server can be started multiple times to simulate separate lab roles. Set `PUBLIC_BASE_URL` to the public URL
advertised by each instance and `AS_URI` on resource-server instances to control the UMA challenge issuer. Endpoint
metadata can also be overridden with `TOKEN_ENDPOINT`, `INTROSPECTION_ENDPOINT`, `PERMISSION_ENDPOINT`, and
`RESOURCE_REGISTRATION_ENDPOINT`.

Compose files:

- `docker-compose.auth-lab.yml`: one combined deterministic lab at `http://localhost:4581`
- `docker-compose.auth-lab.split.yml`: separate OIDC issuer, upstream AS, Aggregator AS, Aggregator RS, and upstream RS roles
