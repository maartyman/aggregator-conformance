import http from "node:http";
import { pathToFileURL } from "node:url";

const defaults = {
  validRpt: "valid-rpt",
  expiredRpt: "expired-rpt",
  insufficientRpt: "insufficient-rpt",
  invalidRpt: "invalid-rpt",
  readRpt: "read-rpt",
  createRpt: "create-rpt",
  updateRpt: "update-rpt",
  deleteRpt: "delete-rpt",
  noScopeRpt: "no-scope-rpt",
  managementAccessToken: "management-access-token",
  authorizationCode: "valid-authorization-code",
  deviceCode: "valid-device-code",
  ticket: "mock-ticket",
  upstreamTicket: "derivation-ticket",
  upstreamContinuationTicket: "derivation-ticket-2",
  derivedResourceTicket: "derived-resource-ticket",
  derivedResourceContinuationTicket: "derived-resource-ticket-2",
  upstreamAccessToken: "upstream-access-token",
  derivationResourceId: "handle-id-1",
};

export function createAuthLabServer(options = {}) {
  const port = Number(options.port ?? process.env.PORT ?? 4581);
  const publicBaseUrl = trimTrailingSlash(options.publicBaseUrl ?? process.env.PUBLIC_BASE_URL ?? `http://localhost:${port}`);
  const asUri = trimTrailingSlash(options.asUri ?? process.env.AS_URI ?? publicBaseUrl);
  const tokenEndpoint = options.tokenEndpoint ?? process.env.TOKEN_ENDPOINT ?? `${publicBaseUrl}/token`;
  const introspectionEndpoint = options.introspectionEndpoint ?? process.env.INTROSPECTION_ENDPOINT ?? `${publicBaseUrl}/introspect`;
  const permissionEndpoint = options.permissionEndpoint ?? process.env.PERMISSION_ENDPOINT ?? `${publicBaseUrl}/permission`;
  const resourceRegistrationEndpoint = options.resourceRegistrationEndpoint
    ?? process.env.RESOURCE_REGISTRATION_ENDPOINT
    ?? `${publicBaseUrl}/resource-registration`;
  const tokens = { ...defaults, ...options.tokens };

  return http.createServer(async (request, response) => {
    const url = new URL(request.url, publicBaseUrl);

    if (request.method === "GET" && url.pathname === "/health") {
      return json(response, 200, { ok: true });
    }

    if (request.method === "GET" && url.pathname === "/.well-known/openid-configuration") {
      return json(response, 200, {
        issuer: publicBaseUrl,
        token_endpoint: tokenEndpoint,
        device_authorization_endpoint: `${publicBaseUrl}/device_authorization`,
        introspection_endpoint: introspectionEndpoint,
        jwks_uri: `${publicBaseUrl}/jwks`,
      });
    }

    if (request.method === "GET" && url.pathname === "/.well-known/uma2-configuration") {
      return json(response, 200, {
        issuer: publicBaseUrl,
        token_endpoint: tokenEndpoint,
        introspection_endpoint: introspectionEndpoint,
        permission_endpoint: permissionEndpoint,
        resource_registration_endpoint: resourceRegistrationEndpoint,
      });
    }

    if (request.method === "GET" && url.pathname === "/jwks") {
      return json(response, 200, { keys: [] });
    }

    if (request.method === "POST" && url.pathname === "/device_authorization") {
      return json(response, 200, {
        device_code: tokens.deviceCode,
        user_code: "AGGR-1234",
        verification_uri: `${publicBaseUrl}/device`,
        verification_uri_complete: `${publicBaseUrl}/device?user_code=AGGR-1234`,
        expires_in: 600,
        interval: 1,
      });
    }

    if (request.method === "POST" && url.pathname === "/permission") {
      return json(response, 201, { ticket: tokens.ticket });
    }

    if (request.method === "POST" && url.pathname === "/token") {
      const body = await readForm(request);
      if (body.get("grant_type") === "urn:ietf:params:oauth:grant-type:uma-ticket") {
        if (body.get("ticket") === tokens.upstreamTicket) {
          return json(response, 400, {
            error: "need_info",
            ticket: tokens.upstreamContinuationTicket,
            required_claims: [
              {
                claim_type: "https://spec.knows.idlab.ugent.be/aggregator-protocol/latest/#transformation-description",
                claim_token_format: ["http://www.w3.org/ns/formats/Turtle"],
              },
            ],
          });
        }

        if (body.get("ticket") === tokens.upstreamContinuationTicket) {
          if (!body.get("claim_token") || body.get("claim_token_format") !== "http://www.w3.org/ns/formats/Turtle") {
            return oauthError(response, "invalid_claims");
          }
          return json(response, 200, {
            access_token: tokens.upstreamAccessToken,
            token_type: "Bearer",
            expires_in: 300,
            scope: "urn:knows:uma:scopes:derivation-creation",
            derivation_resource_id: tokens.derivationResourceId,
            management_access_token: {
              access_token: tokens.managementAccessToken,
              token_type: "Bearer",
              expires_in: 300,
            },
          });
        }

        if (body.get("ticket") === tokens.derivedResourceTicket) {
          return json(response, 400, {
            error: "need_info",
            ticket: tokens.derivedResourceContinuationTicket,
            required_claims: [
              {
                claim_type: "https://spec.knows.idlab.ugent.be/aggregator-protocol/latest/#derivation-access",
                claim_token_format: "urn:ietf:params:oauth:token-type:access_token",
                issuer: publicBaseUrl,
                derivation_resource_id: tokens.derivationResourceId,
                resource_scopes: ["urn:knows:uma:scopes:read"],
              },
            ],
          });
        }

        if (body.get("ticket") === tokens.derivedResourceContinuationTicket) {
          if (body.get("claim_token") !== tokens.upstreamAccessToken
            || body.get("claim_token_format") !== "urn:ietf:params:oauth:token-type:access_token") {
            return oauthError(response, "invalid_claims");
          }
          return json(response, 200, {
            access_token: tokens.validRpt,
            token_type: "Bearer",
            expires_in: 300,
            scope: "urn:knows:uma:scopes:read",
          });
        }

        if (body.get("ticket") !== tokens.ticket) {
          return oauthError(response, "invalid_grant");
        }
        return json(response, 200, {
          access_token: tokens.validRpt,
          token_type: "Bearer",
          expires_in: 300,
          scope: "read create update delete",
        });
      }

      if (body.get("grant_type") === "authorization_code") {
        if (body.get("code") !== tokens.authorizationCode) {
          return oauthError(response, "invalid_grant");
        }
        return idpTokenSet(response, tokens);
      }

      if (body.get("grant_type") === "urn:ietf:params:oauth:grant-type:device_code") {
        if (body.get("device_code") !== tokens.deviceCode) {
          return oauthError(response, "authorization_pending");
        }
        return idpTokenSet(response, tokens);
      }

      return oauthError(response, "unsupported_grant_type");
    }

    if (request.method === "POST" && url.pathname === "/introspect") {
      const body = await readForm(request);
      const token = body.get("token");
      if (token === tokens.validRpt) {
        return json(response, 200, {
          active: true,
          scope: "read create update delete",
          token_type: "Bearer",
          exp: Math.floor(Date.now() / 1000) + 300,
        });
      }
      if (token === tokens.insufficientRpt) {
        return json(response, 200, {
          active: true,
          scope: "read",
          token_type: "Bearer",
          exp: Math.floor(Date.now() / 1000) + 300,
        });
      }
      if (token === tokens.readRpt) {
        return activeScope(response, "read");
      }
      if (token === tokens.createRpt) {
        return activeScope(response, "create");
      }
      if (token === tokens.updateRpt) {
        return activeScope(response, "update");
      }
      if (token === tokens.deleteRpt) {
        return activeScope(response, "delete");
      }
      if (token === tokens.noScopeRpt) {
        return activeScope(response, "");
      }
      if (token === tokens.upstreamAccessToken) {
        return json(response, 200, {
          active: true,
          scope: "urn:knows:uma:scopes:read",
          token_type: "Bearer",
          exp: Math.floor(Date.now() / 1000) + 300,
          permissions: [
            {
              resource_id: tokens.derivationResourceId,
              resource_scopes: ["urn:knows:uma:scopes:read"],
            },
          ],
        });
      }
      return json(response, 200, { active: false });
    }

    if (url.pathname === "/services") {
      if (request.method === "GET" || request.method === "HEAD") {
        if (!hasToken(request, tokens.validRpt, tokens.readRpt)) {
          return serviceDenied(request, response, asUri, tokens.ticket);
        }
        response.writeHead(200, {
          "content-type": "text/turtle",
          etag: '"services-v1"',
        });
        response.end(request.method === "HEAD" ? "" : "<> a <ServiceCollection> .");
        return;
      }

      if (request.method === "POST") {
        await drain(request);
        if (!hasToken(request, tokens.validRpt, tokens.createRpt)) {
          return serviceDenied(request, response, asUri, tokens.ticket);
        }
        return json(response, 201, {
          service: `${publicBaseUrl}/services/service-1`,
        }, {
          location: `${publicBaseUrl}/services/service-1`,
        });
      }
    }

    if (url.pathname === "/services/service-1") {
      if (request.method === "GET") {
        if (!hasToken(request, tokens.validRpt, tokens.readRpt)) {
          return serviceDenied(request, response, asUri, tokens.ticket);
        }
        response.writeHead(200, { "content-type": "text/turtle" });
        response.end("<> a <Service> .");
        return;
      }

      if (request.method === "PATCH" || request.method === "PUT") {
        await drain(request);
        if (!hasToken(request, tokens.validRpt, tokens.updateRpt)) {
          return serviceDenied(request, response, asUri, tokens.ticket);
        }
        return json(response, 200, { updated: true });
      }

      if (request.method === "DELETE") {
        if (!hasToken(request, tokens.validRpt, tokens.deleteRpt)) {
          return serviceDenied(request, response, asUri, tokens.ticket);
        }
        response.writeHead(204);
        response.end();
        return;
      }
    }

    if (request.method === "GET" && url.pathname === "/upstream-resource") {
      const authorization = request.headers.authorization ?? "";
      if (authorization === `Bearer ${tokens.upstreamAccessToken}`) {
        response.writeHead(200, { "content-type": "text/plain" });
        response.end("upstream resource");
        return;
      }
      return umaChallenge(response, asUri, tokens.upstreamTicket);
    }

    if (request.method === "GET" && url.pathname.startsWith("/resource-registration/")) {
      const authorization = request.headers.authorization ?? "";
      const id = decodeURIComponent(url.pathname.slice("/resource-registration/".length));
      if (authorization !== `Bearer ${tokens.managementAccessToken}`) {
        return json(response, 403, { error: "forbidden" });
      }
      if (id !== tokens.derivationResourceId) {
        return json(response, 404, { error: "not_found" });
      }
      return json(response, 200, {
        derivation_resource_id: tokens.derivationResourceId,
        resource_scopes: ["urn:knows:uma:scopes:read"],
      });
    }

    if (request.method === "PATCH" && url.pathname.startsWith("/resource-registration/")) {
      const authorization = request.headers.authorization ?? "";
      const id = decodeURIComponent(url.pathname.slice("/resource-registration/".length));
      if (authorization !== `Bearer ${tokens.managementAccessToken}`) {
        return json(response, 403, { error: "forbidden" });
      }
      if (id !== tokens.derivationResourceId) {
        return json(response, 404, { error: "not_found" });
      }
      return json(response, 200, {
        derivation_resource_id: tokens.derivationResourceId,
        updated: true,
      });
    }

    if (request.method === "POST" && url.pathname === "/resource-registration") {
      const authorization = request.headers.authorization ?? "";
      if (authorization === `Bearer ${tokens.managementAccessToken}`) {
        return json(response, 403, { error: "management_token_cannot_create_resources" });
      }
      return json(response, 401, { error: "unauthorized" });
    }

    if (request.method === "GET" && url.pathname === "/resource") {
      const authorization = request.headers.authorization ?? "";
      if (authorization === `Bearer ${tokens.validRpt}`) {
        response.writeHead(200, { "content-type": "text/plain" });
        response.end("protected resource");
        return;
      }
      if (authorization === `Bearer ${tokens.insufficientRpt}`) {
        response.writeHead(403, { "content-type": "text/plain" });
        response.end("insufficient_scope");
        return;
      }
      return umaChallenge(response, asUri, tokens.ticket);
    }

    return json(response, 404, { error: "not_found" });
  });
}

function idpTokenSet(response, tokens) {
  return json(response, 200, {
    access_token: tokens.managementAccessToken,
    refresh_token: "refresh-token",
    token_type: "Bearer",
    expires_in: 300,
  });
}

function umaChallenge(response, asUri, ticket) {
  response.writeHead(401, {
    "www-authenticate": `UMA as_uri="${asUri}", ticket="${ticket}"`,
    "content-type": "text/plain",
  });
  response.end("UMA ticket required");
}

function oauthError(response, error) {
  return json(response, 400, { error });
}

function json(response, status, body, headers = {}) {
  response.writeHead(status, { "content-type": "application/json", ...headers });
  response.end(JSON.stringify(body));
}

function activeScope(response, scope) {
  return json(response, 200, {
    active: true,
    scope,
    token_type: "Bearer",
    exp: Math.floor(Date.now() / 1000) + 300,
  });
}

function hasToken(request, ...tokens) {
  const authorization = request.headers.authorization ?? "";
  return tokens.some((token) => authorization === `Bearer ${token}`);
}

function serviceDenied(request, response, asUri, ticket) {
  if (!request.headers.authorization) {
    return umaChallenge(response, asUri, ticket);
  }
  response.writeHead(403, { "content-type": "text/plain" });
  response.end("insufficient_scope");
}

async function readForm(request) {
  const chunks = [];
  for await (const chunk of request) {
    chunks.push(chunk);
  }
  return new URLSearchParams(Buffer.concat(chunks).toString("utf8"));
}

async function drain(request) {
  for await (const _chunk of request) {
    // Consume request body so clients can reuse the connection.
  }
}

function trimTrailingSlash(value) {
  return value.endsWith("/") ? value.slice(0, -1) : value;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT ?? 4581);
  const server = createAuthLabServer({ port });
  server.listen(port, () => {
    console.log(`aggregator auth lab listening on http://localhost:${port}`);
  });
}
