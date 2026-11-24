import test from "node:test";
import assert from "node:assert/strict";
import {
  getInternalWorkerSecret,
  isCronRequestAuthorized,
  signInternalPayload,
  verifyBearerSecret,
  verifyInternalSignature,
} from "../lib/internalAuth";

const ENV_KEYS = [
  "DISCORD_WORKER_SECRET",
  "CRON_SECRET",
  "NEXTAUTH_SECRET",
  "DISCORD_PUBLIC_KEY",
] as const;

function withCleanEnv(overrides: Partial<Record<(typeof ENV_KEYS)[number], string>>, fn: () => void) {
  const backup: Record<string, string | undefined> = {};
  for (const k of ENV_KEYS) {
    backup[k] = process.env[k];
    delete process.env[k];
  }
  for (const [k, v] of Object.entries(overrides)) {
    if (v !== undefined) {
      process.env[k] = v;
    }
  }
  try {
    fn();
  } finally {
    for (const k of ENV_KEYS) {
      if (backup[k] === undefined) {
        delete process.env[k];
      } else {
        process.env[k] = backup[k];
      }
    }
  }
}

test("getInternalWorkerSecret never falls back to DISCORD_PUBLIC_KEY", () => {
  withCleanEnv({ DISCORD_PUBLIC_KEY: "public-ed25519-key" }, () => {
    assert.equal(getInternalWorkerSecret(), null);
    assert.equal(signInternalPayload('{"action":"cancel"}'), null);
  });
});

test("signInternalPayload and verifyInternalSignature validate HMAC-SHA256", () => {
  withCleanEnv({ DISCORD_WORKER_SECRET: "super-secret-worker-key" }, () => {
    const payload = JSON.stringify({ callId: "c1", userId: "u1", action: "accept_call" });
    const sig = signInternalPayload(payload);
    assert.ok(sig && sig.length === 64);
    assert.equal(verifyInternalSignature(payload, sig), true);
    assert.equal(verifyInternalSignature(payload, "0".repeat(64)), false);
    assert.equal(verifyInternalSignature(payload + " ", sig), false);
    assert.equal(verifyInternalSignature(payload, null), false);
  });
});

test("verifyBearerSecret fails closed on missing secret or malformed header", () => {
  assert.equal(verifyBearerSecret("Bearer undefined", undefined), false);
  assert.equal(verifyBearerSecret("Bearer ", ""), false);
  assert.equal(verifyBearerSecret(null, "expected-secret"), false);
  assert.equal(verifyBearerSecret("Token expected-secret", "expected-secret"), false);
  assert.equal(verifyBearerSecret("Bearer wrong-secret", "expected-secret"), false);
  assert.equal(verifyBearerSecret("Bearer expected-secret", "expected-secret"), true);
});

test("isCronRequestAuthorized fails closed in production when CRON_SECRET is unset", () => {
  assert.equal(isCronRequestAuthorized(null, undefined, "production"), false);
  assert.equal(isCronRequestAuthorized("Bearer undefined", undefined, "production"), false);
  assert.equal(isCronRequestAuthorized("Bearer wrong", "prod-secret", "production"), false);
  assert.equal(isCronRequestAuthorized("Bearer prod-secret", "prod-secret", "production"), true);
  assert.equal(isCronRequestAuthorized(null, undefined, "development"), true);
});
