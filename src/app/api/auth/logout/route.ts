/**
 * POST /api/auth/logout — Node runtime. Destroys DB session + clears cookie.
 */
import { NextResponse } from "next/server";
import { logout } from "@/lib/auth/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(): Promise<NextResponse> {
  await logout();
  return NextResponse.json({ ok: true });
}
