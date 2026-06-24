/**
 * POST /api/auth/login  —  Node runtime (argon2 + Prisma + jose).
 *
 * - Validates JSON credentials (zod).
 * - Delegates to the Node session layer: argon2id verify → DB Session row →
 *   jose-signed JWT set as an httpOnly, SameSite=Strict cookie.
 * - Anti-enumeration baseline delay: every response (success or failure) takes
 *   at least MIN_RESPONSE_MS so timing cannot distinguish "no such user" from
 *   "wrong passphrase".
 * - Zero external/cloud calls.
 */
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { login } from "@/lib/auth/session";

// argon2 is a native addon — force the Node.js runtime (never Edge).
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MIN_RESPONSE_MS = 600;

const CredentialsSchema = z.object({
  username: z.string().min(1).max(64),
  password: z.string().min(1).max(256),
});

function clientIp(req: NextRequest): string | undefined {
  const fwd = req.headers.get("x-forwarded-for");
  return fwd ? fwd.split(",")[0]?.trim() : undefined;
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  const startedAt = Date.now();

  // Ensure a constant minimum latency regardless of the outcome.
  const settle = async (res: NextResponse): Promise<NextResponse> => {
    const elapsed = Date.now() - startedAt;
    if (elapsed < MIN_RESPONSE_MS) {
      await new Promise((r) => setTimeout(r, MIN_RESPONSE_MS - elapsed));
    }
    return res;
  };

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return settle(
      NextResponse.json({ ok: false, error: "BAD_REQUEST" }, { status: 400 }),
    );
  }

  const parsed = CredentialsSchema.safeParse(body);
  if (!parsed.success) {
    return settle(
      NextResponse.json({ ok: false, error: "BAD_REQUEST" }, { status: 400 }),
    );
  }

  const { username, password } = parsed.data;
  const result = await login(username, password, {
    ip: clientIp(req),
    userAgent: req.headers.get("user-agent") ?? undefined,
  });

  if (!result.ok) {
    // Uniform 401 for both INVALID_CREDENTIALS and (optionally) INACTIVE.
    const status = result.error === "INACTIVE" ? 403 : 401;
    return settle(
      NextResponse.json({ ok: false, error: result.error }, { status }),
    );
  }

  return settle(
    NextResponse.json({
      ok: true,
      user: {
        username: result.user!.username,
        displayName: result.user!.displayName,
        role: result.user!.role,
        locale: result.user!.locale,
      },
    }),
  );
}
