/**
 * Dashboard master layout — wraps every /dashboard/* route.
 *
 * Owns session context (redirects unauthenticated users), the top navigation
 * HUD bar, the active user's profile + role tag, and the hot-swappable
 * language/RTL switch. Navigation links are filtered by the user's role using
 * the same RBAC policy the middleware enforces.
 */
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import Link from "next/link";
import { getCurrentUser } from "@/lib/auth/session";
import { LOCALE_COOKIE } from "@/lib/auth/constants";
import { normalizeLocale, getDictionary } from "@/i18n/dictionaries";
import { canAccess, type Role } from "@/lib/auth/rbac";
import { NavControls } from "./_components/NavControls";

const ROLE_TAG: Record<Role, string> = {
  ADMIN: "bg-status-red text-white",
  BREEDING: "bg-status-blue text-white",
  INCUBATION: "bg-status-green text-black",
  VET: "bg-status-amber text-black",
  READ_ONLY: "bg-status-grey text-ink",
};

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const locale = normalizeLocale(cookies().get(LOCALE_COOKIE)?.value);
  const dict = getDictionary(locale);
  const role = user.role as Role;

  const links = [
    { href: "/dashboard/saisie", label: dict.nav.saisie },
    { href: "/dashboard/breeding", label: dict.nav.chart },
    { href: "/dashboard/incubation", label: dict.nav.incubation },
    { href: "/dashboard/lineage", label: dict.nav.lineage },
  ].filter((l) => canAccess(role, l.href));

  return (
    <div className="min-h-screen bg-obsidian-900 font-mono">
      <nav className="flex flex-wrap items-center justify-between gap-2 border-b border-edge-strong bg-obsidian-800 px-3 py-1.5">
        {/* Brand + links */}
        <div className="flex items-center gap-4">
          <span className="flex items-center gap-2">
            <span className="hud-badge bg-status-green" aria-hidden />
            <span className="text-sm font-bold tracking-widest text-ink">{dict.app.title}</span>
          </span>
          <div className="flex gap-px border border-edge text-2xs">
            {links.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                className="px-2.5 py-1 tracking-widest text-ink-dim hover:bg-obsidian-700 hover:text-ink"
              >
                {l.label}
              </Link>
            ))}
          </div>
        </div>

        {/* Profile + role + controls */}
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 text-2xs tracking-widest">
            <span className="text-ink">{user.displayName}</span>
            <span className={"px-1.5 py-0.5 font-bold " + ROLE_TAG[role]}>{role}</span>
          </div>
          <NavControls initialLocale={locale} logoutLabel={dict.nav.logout} />
        </div>
      </nav>

      {children}
    </div>
  );
}
