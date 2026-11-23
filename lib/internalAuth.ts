import { createHmac, timingSafeEqual } from "crypto";

/**
 * Returns the shared secret used to sign internal Discord interaction worker calls.
 */
export function getInternalWorkerSecret(): string | null {
  return (
    process.env.DISCORD_WORKER_SECRET ||
    process.env.CRON_SECRET ||
    process.env.NEXTAUTH_SECRET ||
    null
  );
}

/**
 * Checks whether a cron request is authorized (fails closed outside development).
 */
export function isCronRequestAuthorized(
  authHeader: string | null,
  expectedSecret: string | undefined = process.env.CRON_SECRET,
  nodeEnv: string | undefined = process.env.NODE_ENV
): boolean {
  if (nodeEnv === "development") {
    return true;
  }
  return verifyBearerSecret(authHeader, expectedSecret);
}

/**
 * Signs a serialized JSON payload with HMAC-SHA256 for internal worker authentication.
 */
export function signInternalPayload(payload: string): string | null {
  const secret = getInternalWorkerSecret();
  if (!secret) {
    return null;
  }
  return createHmac("sha256", secret).update(payload, "utf8").digest("hex");
}

/**
 * Verifies an HMAC-SHA256 signature in constant time.
 */
export function verifyInternalSignature(payload: string, signature: string | null): boolean {
  const expected = signInternalPayload(payload);
  if (!expected || !signature) {
    return false;
  }
  const expectedBuf = Buffer.from(expected, "utf8");
  const sigBuf = Buffer.from(signature, "utf8");
  if (expectedBuf.length !== sigBuf.length) {
    return false;
  }
  return timingSafeEqual(expectedBuf, sigBuf);
}

/**
 * Compares a Bearer Authorization header against an expected secret in constant time.
 */
export function verifyBearerSecret(
  authHeader: string | null,
  expectedSecret: string | undefined
): boolean {
  if (!authHeader || !expectedSecret || !authHeader.startsWith("Bearer ")) {
    return false;
  }
  const provided = authHeader.slice("Bearer ".length);
  const providedBuf = Buffer.from(provided, "utf8");
  const expectedBuf = Buffer.from(expectedSecret, "utf8");
  if (providedBuf.length !== expectedBuf.length) {
    return false;
  }
  return timingSafeEqual(providedBuf, expectedBuf);
}
