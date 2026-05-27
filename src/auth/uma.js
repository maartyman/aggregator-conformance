export function parseUmaChallenge(header) {
  if (!header || typeof header !== "string") {
    return undefined;
  }

  const challenges = splitChallenges(header);
  const uma = challenges.find((challenge) => /^UMA(?:\s|$)/i.test(challenge.trim()));
  if (!uma) {
    return undefined;
  }

  const paramsText = uma.trim().replace(/^UMA\s*/i, "");
  const params = {};
  for (const part of splitParameters(paramsText)) {
    const [rawKey, ...rawValue] = part.split("=");
    const key = rawKey?.trim();
    if (!key || rawValue.length === 0) continue;
    params[key] = unquote(rawValue.join("=").trim());
  }

  return {
    scheme: "UMA",
    params,
    asUri: params.as_uri,
    ticket: params.ticket,
  };
}

export function isValidUmaChallenge(header) {
  const challenge = parseUmaChallenge(header);
  if (!challenge) return false;
  return isAbsoluteHttpUrl(challenge.asUri) && typeof challenge.ticket === "string" && challenge.ticket.length > 0;
}

function splitChallenges(header) {
  const parts = splitParameters(header);
  const challenges = [];
  let current = "";

  for (const part of parts) {
    if (/^\s*[A-Za-z][A-Za-z0-9_-]*(?:\s|$)/.test(part) && current) {
      challenges.push(current);
      current = part;
    } else {
      current = current ? `${current},${part}` : part;
    }
  }

  if (current) {
    challenges.push(current);
  }

  return challenges;
}

function splitParameters(text) {
  const parts = [];
  let current = "";
  let inQuotes = false;
  let escaped = false;

  for (const char of text) {
    if (escaped) {
      current += char;
      escaped = false;
      continue;
    }

    if (char === "\\" && inQuotes) {
      current += char;
      escaped = true;
      continue;
    }

    if (char === '"') {
      current += char;
      inQuotes = !inQuotes;
      continue;
    }

    if (char === "," && !inQuotes) {
      parts.push(current.trim());
      current = "";
      continue;
    }

    current += char;
  }

  if (current.trim()) {
    parts.push(current.trim());
  }

  return parts;
}

function unquote(value) {
  if (value.startsWith('"') && value.endsWith('"')) {
    return value.slice(1, -1).replace(/\\"/g, '"').replace(/\\\\/g, "\\");
  }
  return value;
}

function isAbsoluteHttpUrl(value) {
  if (typeof value !== "string") return false;
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

