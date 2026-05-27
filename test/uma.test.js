import assert from "node:assert/strict";
import test from "node:test";
import { isValidUmaChallenge, parseUmaChallenge } from "../src/auth/uma.js";

test("parseUmaChallenge extracts UMA as_uri and ticket", () => {
  const challenge = parseUmaChallenge('UMA as_uri="https://as.example/", ticket="ticket-123"');

  assert.deepEqual(challenge, {
    scheme: "UMA",
    params: {
      as_uri: "https://as.example/",
      ticket: "ticket-123",
    },
    asUri: "https://as.example/",
    ticket: "ticket-123",
  });
});

test("parseUmaChallenge finds UMA among multiple challenges", () => {
  const challenge = parseUmaChallenge('Bearer realm="example", UMA as_uri="https://as.example/", ticket="ticket-123"');

  assert.equal(challenge.asUri, "https://as.example/");
  assert.equal(challenge.ticket, "ticket-123");
});

test("isValidUmaChallenge rejects missing values", () => {
  assert.equal(isValidUmaChallenge('UMA as_uri="https://as.example/"'), false);
  assert.equal(isValidUmaChallenge('UMA ticket="ticket-123"'), false);
  assert.equal(isValidUmaChallenge('UMA as_uri="notaurl", ticket="ticket-123"'), false);
});

