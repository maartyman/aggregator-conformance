# Configuration

Config files may be JSON or simple YAML. The machine-readable schema is available at `schemas/config.schema.json`.

Top-level fields:

- `baseUrl`: required HTTP(S) URL for the Aggregator Server Description.
- `profiles`: profiles to run. Supported values are `discovery`, `rdf`, `management`, `instance`, `service`, `security`, and `provenance`.
- `report`: `text`, `json`, or `junit`.
- `allowMutating`: must be `true` when enabling lifecycle checks that create, update, or delete resources.
- `auth`: default authentication.
- `profileAuth`: per-profile auth overrides keyed by profile name.
- `capabilities`: explicit optional capability declarations.

Auth fields:

- `mode`: `none` or `bearer`.
- `token`: inline bearer token for local testing.
- `tokenEnv`: environment variable containing a bearer token.
- `tokenCommand`: command string or array that prints a bearer token to stdout.

Capability fields:

- `capabilities.service.post`: whether service deployment is expected.
- `capabilities.service.patch`: whether service PATCH is expected. This also sets `service.patch.enabled` when provided.
- `capabilities.service.put`: whether service PUT is expected. This also sets `service.put.enabled` when provided.
- `capabilities.provenance`: whether provenance is expected.
- `capabilities.managementFlows`: supported management flows.
- `capabilities.rdfSerializations`: supported RDF content types.

Run `config doctor` before a conformance run:

```bash
node ./src/cli/main.js config doctor --config ./examples/aggregator-conformance.json
```

Use `--report json` for machine-readable doctor output.
