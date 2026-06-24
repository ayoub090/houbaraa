/**
 * Node-runtime session layer (server components & route handlers).
 *
 * Flow:
 *   login    → verify argon2 password → create DB Session row → sign JWT
 *              (jti = Session.id) → set httpOnly cookie.
 *   request  → read cookie → verify JWT (edge in middleware; here in Node)
 *              → confirm DB Session still exists & not expired (revocation).
 *   logout   → delete DB Session row → clear cookie.
 *
 * Zero external/cloud calls. All verification is local Postgres + local secret.
 */
import "server-only";
import { cookies } from "next/headers";
import { createHash, randomUUID } from "node:crypto";
import { prisma } from "@/lib/db";
import { verifyPassword } from "./password";
import { signSessionToken, verifySessionToken } from "./jwt";
import type { Role } from "./rbac";
import { SESSION_COOKIE } from "./constants";

// Re-export for Node-runtime callers that already import it from here.
export { SESSION_COOKIE };

function ttlSeconds(): number {
  const raw = Number(process.env.SESSION_TTL_SECONDS ?? 28800);
  return Number.isFinite(raw) && raw > 0 ? raw : 28800;
}

/** SHA-256 of the signed token; only the hash is stored, never the raw token. */
function tokenHash(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export interface AuthedUser {
  id: string;
  username: string;
  displayName: string;
  role: Role;
  locale: string;
}

export interface LoginResult {
  ok: boolean;
  user?: AuthedUser;
  error?: "INVALID_CREDENTIALS" | "INACTIVE";
}

/** Authenticate by username + password and establish a session cookie. */
export async function login(
  username: string,
  password: string,
  meta?: { ip?: string; userAgent?: string },
): Promise<LoginResult> {
  const user = await prisma.user.findUnique({ where: { username } });
  if (!user) {
    // Constant-ish work even on miss to blunt user enumeration timing.
    await verifyPassword("$argon2id$v=19$m=19456,t=2,p=1$x$y", password);
    return { ok: false, error: "INVALID_CREDENTIALS" };
  }
  if (!user.isActive) return { ok: false, error: "INACTIVE" };

  const valid = await verifyPassword(user.passwordHash, password);
  if (!valid) return { ok: false, error: "INVALID_CREDENTIALS" };

  const ttl = ttlSeconds();
  const sessionId = randomUUID();
  const role = user.role as Role;

  const token = await signSessionToken(
    { sub: user.id, jti: sessionId, role, username: user.username, locale: user.locale },
    ttl,
  );

  await prisma.session.create({
    data: {
      id: sessionId,
      userId: user.id,
      tokenHash: tokenHash(token),
      ipAddress: meta?.ip,
      userAgent: meta?.userAgent,
      expiresAt: new Date(Date.now() + ttl * 1000),
    },
  });

  cookies().set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.SESSION_COOKIE_SECURE === "true",
    path: "/",
    maxAge: ttl,
  });

  return {
    ok: true,
    user: {
      id: user.id,
      username: user.username,
      displayName: user.displayName,
      role,
      locale: user.locale,
    },
  };
}

/**
 * Resolve the current user from the cookie. Verifies JWT signature AND that
 * the backing DB Session is present, unexpired, and the token hash matches
 * (so a stolen-but-revoked token is rejected). Returns null if unauthenticated.
 */
export async function getCurrentUser(): Promise<AuthedUser | null> {
  const token = cookies().get(SESSION_COOKIE)?.value;
  if (!token) return null;

  const claims = await verifySessionToken(token);
  if (!claims) return null;

  const session = await prisma.session.findUnique({
    where: { id: claims.jti },
    include: { user: true },
  });

  if (
    !session ||
    session.tokenHash !== tokenHash(token) ||
    session.expiresAt.getTime() < Date.now() ||
    !session.user.isActive
  ) {
    return null;
  }

  return {
    id: session.user.id,
    username: session.user.username,
    displayName: session.user.displayName,
    role: session.user.role as Role,
    locale: session.user.locale,
  };
}

/** Destroy the active session (DB row + cookie). */
export async function logout(): Promise<void> {
  const token = cookies().get(SESSION_COOKIE)?.value;
  if (token) {
    const claims = await verifySessionToken(token);
    if (claims?.jti) {
      await prisma.session.deleteMany({ where: { id: claims.jti } });
    }
  }
  cookies().delete(SESSION_COOKIE);
}

/** Guard helper for route handlers / server actions. Throws on violation. */
export async function assertRole(allowed: readonly Role[]): Promise<AuthedUser> {
  const user = await getCurrentUser();
  if (!user) throw new Error("UNAUTHENTICATED");
  if (!allowed.includes(user.role)) throw new Error("FORBIDDEN");
  return user;
}
