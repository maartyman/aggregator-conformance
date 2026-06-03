# Implementer Examples

This directory contains evidence examples for implementation repositories.

## `minimal-core/`

A complete passing example for an implementation that claims only `core.discovery`.

Run:

```bash
node ../../src/cli/main.js check \
  --deployment minimal-core/deployment.yml \
  --coverage minimal-core/coverage.yml \
  --results minimal-core/results.pass.json
```

Expected outcome: pass.

The same example also includes single-assertion result fragments under `minimal-core/results/`. These can be passed directly to `check` or merged first:

```bash
node ../../src/cli/main.js results merge \
  --implementation minimal-core-aggregator \
  --version 1.0.0 \
  --results minimal-core/results/server-description-shape.json \
  --results minimal-core/results/server-description-required-members.json \
  --results minimal-core/results/server-description-endpoints.json \
  --results minimal-core/results/server-description-flows.json \
  --results minimal-core/results/server-description-formats.json \
  --results minimal-core/results/server-description-version.json
```

## `failing-core/`

A deliberately incomplete/failing example for an implementation that claims `core.discovery` but does not cover every applicable assertion and has a failed result.

Run:

```bash
node ../../src/cli/main.js check \
  --deployment failing-core/deployment.yml \
  --coverage failing-core/coverage.yml \
  --results failing-core/results.fail.json
```

Expected outcome: fail with missing coverage, missing results, and a failed assertion.

