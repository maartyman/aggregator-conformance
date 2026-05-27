# Mock UMA Challenge Server

Tiny local server for exercising the `security` profile while wiring implementations.

```bash
node docker/mock-uma-challenge/server.js
```

It returns:

- `401 Unauthorized` with `WWW-Authenticate: UMA ...` for missing or invalid bearer tokens.
- `200 OK` when `Authorization: Bearer valid-rpt` is supplied.

Environment variables:

- `PORT`: listen port, default `4580`.
- `AS_URI`: advertised UMA Authorization Server URI.
- `VALID_RPT`: accepted bearer token, default `valid-rpt`.

