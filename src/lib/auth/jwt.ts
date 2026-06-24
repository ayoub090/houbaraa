/**
 * Stateless JWT (HS256) — edge-safe via `jose`.
 *
 * Used by both `middleware.ts` (edge runtime) and the Node session layer.
 * Contains NO Node-only APIs and NO database access, so it can run in the
 * middleware. Signature is keyed by the local AUTH_SECRET — never leaves the
 * LAN node. Revocation (DB session lookup) is enforced server-side.
 */
import { SignJWT, jwtVerify, type JWTPayload } from "jose";
import type { Role } from "./rbac";

const ALG = "HS256";

function secretKey(): Uint8Array {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error(
      "AUTH_SECRET missing or too short (need ≥32 chars). Generate one locally.",
    );
  }
  return new TextEncoder().encode(secret);
}

export interface SessionClaims extends JWTPayload {
  sub: string; // user id
  jti: string; // session id (DB Session.id) — enables revocation
  role: Role;
  username: string;
  locale: string;
}

export async function signSessionToken(
  claims: Omit<SessionClaims, "iat" | "exp">,
  ttlSeconds: number,
): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  return new SignJWT(claims)
    .setProtectedHeader({ alg: ALG })
    .setIssuedAt(now)
    .setExpirationTime(now + ttlSeconds)
    .setIssuer("houbara-lan")
    .setAudience("houbara-erp")
    .sign(secretKey());
}

/** Verify signature + standard claims. Returns null on any failure. */
export async function verifySessionToken(
  token: string,
): Promise<SessionClaims | null> {
  try {
    const { payload } = await jwtVerify(token, secretKey(), {
      algorithms: [ALG],
      issuer: "houbara-lan",
      audience: "houbara-erp",
    });
    return payload as SessionClaims;
  } catch {
    return null;
  }
}
