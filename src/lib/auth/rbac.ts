/**
 * Offline RBAC — route ⇄ role policy.
 *
 * Edge-safe (no Node APIs, no DB) so `middleware.ts` can import it. The map is
 * the single source of truth for which roles may reach each top-level area.
 * Server route handlers re-check with `assertRole` for defence-in-depth.
 */

export type Role = "ADMIN" | "BREEDING" | "INCUBATION" | "VET" | "READ_ONLY";

export const ROLES: readonly Role[] = [
  "ADMIN",
  "BREEDING",
  "INCUBATION",
  "VET",
  "READ_ONLY",
] as const;

/** Paths reachable without a session. */
export const PUBLIC_PATHS: readonly string[] = [
  "/login",
  "/api/auth/login",
  "/api/auth/logout",
] as const;

/**
 * Ordered longest-prefix policy. First matching prefix wins, so more specific
 * paths must precede their parents.
 */
interface RoutePolicy {
  readonly prefix: string;
  readonly allow: readonly Role[];
}

const ALL: readonly Role[] = ROLES;
const WRITE_BREEDING: readonly Role[] = ["ADMIN", "BREEDING", "VET"];
const WRITE_INCUBATION: readonly Role[] = ["ADMIN", "INCUBATION", "VET"];

export const ROUTE_POLICY: readonly RoutePolicy[] = [
  { prefix: "/dashboard/admin", allow: ["ADMIN"] },
  { prefix: "/api/admin", allow: ["ADMIN"] },
  { prefix: "/dashboard/vet", allow: ["ADMIN", "VET"] },

  { prefix: "/dashboard/chart", allow: WRITE_BREEDING },
  { prefix: "/dashboard/breeding", allow: WRITE_BREEDING },
  { prefix: "/api/breeding", allow: WRITE_BREEDING },
  { prefix: "/api/readiness", allow: WRITE_BREEDING },
  { prefix: "/api/insemination", allow: WRITE_BREEDING },
  { prefix: "/api/ejaculate", allow: WRITE_BREEDING },

  { prefix: "/dashboard/incubation", allow: WRITE_INCUBATION },
  { prefix: "/api/incubation", allow: WRITE_INCUBATION },
  { prefix: "/api/egg", allow: WRITE_INCUBATION },

  // Shared, any authenticated role (read-only included).
  { prefix: "/dashboard/saisie", allow: ALL },
  { prefix: "/dashboard/lineage", allow: ALL },
  { prefix: "/api/alerts", allow: ALL },
  { prefix: "/api/lineage", allow: ALL },

  // Dashboard root — any authenticated role.
  { prefix: "/dashboard", allow: ALL },
] as const;

export function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATHS.some(
    (p) => pathname === p || pathname.startsWith(p + "/"),
  );
}

/** Resolve the policy governing a path (longest matching prefix). */
export function policyFor(pathname: string): RoutePolicy | undefined {
  return ROUTE_POLICY.filter(
    (r) => pathname === r.prefix || pathname.startsWith(r.prefix + "/"),
  ).sort((a, b) => b.prefix.length - a.prefix.length)[0];
}

/** True if `role` may access `pathname`. Unknown protected paths default-deny. */
export function canAccess(role: Role, pathname: string): boolean {
  const policy = policyFor(pathname);
  if (!policy) return false; // default-deny for unmapped protected routes
  return policy.allow.includes(role);
}
