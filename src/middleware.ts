/**
 * Edge middleware — air-gapped auth gate + RBAC.
 *
 * Runs on every request before the route. Stateless: verifies the JWT
 * signature (jose, edge-safe) and checks the role claim against ROUTE_POLICY.
 * No DB call here (that would not run on the edge); the Node session layer
 * performs the authoritative DB-backed revocation check inside handlers.
 */
import { NextResponse, type NextRequest } from "next/server";
// IMPORTANT: import the cookie name from the dependency-free constants module,
// NOT from session.ts — session.ts transitively loads argon2 (native C++) and
// `server-only`, which must never enter the Edge isolate.
import { SESSION_COOKIE } from "@/lib/auth/constants";
import { verifySessionToken } from "@/lib/auth/jwt";
import { canAccess, isPublicPath, policyFor, type Role } from "@/lib/auth/rbac";

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // Public routes pass straight through.
  if (isPublicPath(pathname)) return NextResponse.next();

  const token = req.cookies.get(SESSION_COOKIE)?.value;
  const claims = token ? await verifySessionToken(token) : null;

  // Unauthenticated → API gets 401 JSON, pages get redirected to /login.
  if (!claims) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "UNAUTHENTICATED" }, { status: 401 });
    }
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }

  // Authenticated but lacking the role for this area.
  const role = claims.role as Role;
  if (policyFor(pathname) && !canAccess(role, pathname)) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });
    }
    const url = req.nextUrl.clone();
    url.pathname = "/dashboard/403";
    return NextResponse.rewrite(url);
  }

  // Propagate identity to downstream handlers via request headers.
  const headers = new Headers(req.headers);
  headers.set("x-user-id", claims.sub);
  headers.set("x-user-role", role);
  return NextResponse.next({ request: { headers } });
}

export const config = {
  // Protect everything except Next internals and bundled static assets.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|fonts/).*)"],
};
