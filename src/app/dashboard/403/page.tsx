/**
 * /dashboard/403 — Access Denied (RBAC fallback).
 *
 * The Edge middleware rewrites here when an authenticated user's role fails the
 * route policy. Stark, high-contrast terminal panel stating the explicit
 * security violation, the active role, and the role grant that was required.
 */
import Link from "next/link";
import { getCurrentUser } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export default async function AccessDeniedPage() {
  const user = await getCurrentUser();

  return (
    <main className="flex min-h-[80vh] items-center justify-center bg-obsidian-900 p-4 font-mono">
      <div className="w-full max-w-md border border-status-red/70 bg-obsidian-800 shadow-hud">
        <header className="flex items-center justify-between border-b border-status-red/70 bg-status-red/10 px-3 py-2">
          <span className="flex items-center gap-2">
            <span className="hud-badge bg-status-red" aria-hidden />
            <span className="text-sm font-bold tracking-widest text-status-red">
              ACCESS DENIED · 403
            </span>
          </span>
          <span className="text-2xs tracking-widest text-ink-faint">RBAC VIOLATION</span>
        </header>

        <div className="space-y-3 p-4 text-xs">
          <p className="leading-relaxed text-ink-dim">
            Your role does not hold the clearance required to enter this operational
            area. This event has been evaluated by the air-gapped access-control
            middleware.
          </p>

          <dl className="grid grid-cols-2 gap-px border border-edge bg-edge text-2xs">
            <div className="bg-obsidian-900 px-2 py-1">
              <div className="text-ink-faint">OPERATOR</div>
              <div className="hud-num text-ink">{user?.username ?? "—"}</div>
            </div>
            <div className="bg-obsidian-900 px-2 py-1">
              <div className="text-ink-faint">ACTIVE ROLE</div>
              <div className="text-status-amber">{user?.role ?? "UNAUTHENTICATED"}</div>
            </div>
          </dl>

          <div className="border border-edge bg-obsidian-900 px-2 py-1.5 text-2xs text-ink-faint">
            <span className="text-status-red">VIOLATION</span> · insufficient role
            privileges for the requested resource.
          </div>

          <Link
            href="/dashboard/saisie"
            className="block rounded-none border border-status-blue bg-status-blue/20 py-2 text-center text-2xs font-bold tracking-widest text-ink hover:bg-status-blue/30"
          >
            RETURN TO SAISIE CONSOLE
          </Link>
        </div>

        <footer className="border-t border-edge px-3 py-1.5 text-center text-2xs tracking-widest text-ink-faint">
          LAN · AIR-GAPPED · ACCESS CONTROL ENFORCED
        </footer>
      </div>
    </main>
  );
}
