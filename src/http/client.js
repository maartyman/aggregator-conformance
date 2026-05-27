import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

export async function request(url, { method = "GET", headers = {}, body, auth } = {}) {
  let response;
  try {
    const authorizationHeaders = await authHeaders(auth);
    response = await fetch(url, {
      method,
      headers: {
        ...headers,
        ...authorizationHeaders,
      },
      ...(body === undefined ? {} : { body }),
    });
  } catch (error) {
    return {
      url,
      status: 0,
      ok: false,
      headers: new Headers(),
      body: undefined,
      text: "",
      networkError: error,
    };
  }

  const text = await response.text();
  const contentType = response.headers.get("content-type") ?? "";
  const parsed = parseBody(text, contentType);

  return {
    url,
    status: response.status,
    ok: response.ok,
    headers: response.headers,
    body: parsed.body,
    text,
    parseError: parsed.parseError,
  };
}

export async function requestJson(url, { auth } = {}) {
  return request(url, {
    auth,
    headers: {
      accept: "application/json, application/ld+json;q=0.9, */*;q=0.1",
    },
  });
}

export async function requestJsonBody(url, { method = "POST", auth, body } = {}) {
  return request(url, {
    method,
    auth,
    headers: {
      accept: "application/json, */*;q=0.1",
      "content-type": "application/json",
    },
    body: JSON.stringify(body),
  });
}

export function hasUsableBearerAuth(auth = { mode: "none" }) {
  if (auth.mode !== "bearer") {
    return false;
  }

  return Boolean(auth.token ?? auth.tokenCommand ?? (auth.tokenEnv ? process.env[auth.tokenEnv] : undefined));
}

async function authHeaders(auth = { mode: "none" }) {
  if (auth.mode !== "bearer") {
    return {};
  }

  const token = await bearerToken(auth);
  return token ? { authorization: `Bearer ${token}` } : {};
}

async function bearerToken(auth) {
  if (auth.token) return auth.token;
  if (auth.tokenEnv && process.env[auth.tokenEnv]) return process.env[auth.tokenEnv];
  if (!auth.tokenCommand) return undefined;

  if (auth.resolvedToken) return auth.resolvedToken;

  const command = Array.isArray(auth.tokenCommand)
    ? auth.tokenCommand
    : [auth.tokenCommand];
  const [file, ...args] = command;
  const { stdout } = await execFileAsync(file, args, {
    timeout: auth.tokenCommandTimeoutMs ?? 5000,
    maxBuffer: 1024 * 1024,
  });
  auth.resolvedToken = stdout.trim();
  return auth.resolvedToken;
}

function parseBody(text, contentType) {
  if (text.length === 0 || !contentType.includes("json")) {
    return { body: undefined };
  }

  try {
    return { body: JSON.parse(text) };
  } catch (error) {
    return { body: undefined, parseError: error };
  }
}
