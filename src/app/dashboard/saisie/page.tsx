/**
 * /dashboard/saisie — Saisie HUD (Operative Landing Console).
 *
 * Server component: authenticates, negotiates locale, loads the live alert
 * feed, and renders a dense, keyboard-navigable workspace in the Obsidian HUD
 * language. The QuickEntryBar (client) handles fast bird/egg code entry.
 */
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { getCurrentUser } from "@/lib/auth/session";
import { LOCALE_COOKIE } from "@/lib/auth/constants";
import { getDictionary, normalizeLocale, DIR } from "@/i18n/dictionaries";
import { getAlertFeed } from "@/lib/alerts/feed";
import { QuickEntryBar } from "./_components/QuickEntryBar";

export const dynamic = "force-dynamic"; // always reflect current alert state

export default async function SaisiePage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/dashboard/saisie");

  const locale = normalizeLocale(cookies().get(LOCALE_COOKIE)?.value);
  const dict = getDictionary(locale);
  const t = dict.saisie;
  const a = dict.alerts;
  const feed = await getAlertFeed();

  return (
    <main dir={DIR[locale]} className="min-h-screen bg-obsidian-900 p-2 font-mono">
      {/* Header */}
      <header className="mb-2 flex items-center justify-between border border-edge-strong bg-obsidian-700 px-3 py-1.5">
        <div className="flex items-center gap-2">
          <span className="hud-badge bg-status-green" aria-hidden />
          <h1 className="text-sm font-bold tracking-widest text-ink">{t.title}</h1>
        </div>
        <div className="flex items-center gap-4 text-2xs tracking-widest text-ink-dim">
          <span>
            {t.operator}: <span className="text-ink">{user.displayName}</span>
          </span>
          <span>
            {t.role}: <span className="text-status-blue">{user.role}</span>
          </span>
        </div>
      </header>

      {/* Two-column dense layout: entry (left) + alert feed (right) */}
      <div className="grid grid-cols-1 gap-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <QuickEntryBar label={t.quickEntry} hint={t.quickEntryHint} />

        <section className="border border-edge-strong bg-obsidian-800">
          <header className="flex items-center justify-between border-b border-edge bg-obsidian-700 px-2 py-1">
            <span className="text-2xs font-bold tracking-widest text-ink-dim">
              {t.alerts}
            </span>
            <span className="hud-num text-2xs text-ink-faint">
              {new Date(feed.generatedAtMs).toISOString().slice(0, 16).replace("T", " ")}Z
            </span>
          </header>

          <div className="grid grid-cols-1 gap-px bg-edge md:grid-cols-3">
            {/* Day-10 transfers */}
            <AlertColumn
              accent="amber"
              title={a.day10Due}
              desc={a.day10DueDesc}
              total={feed.day10Due.total}
              empty={a.none}
            >
              {feed.day10Due.items.map((it) => (
                <Row key={it.eggCode} code={it.eggCode}>
                  <span className="text-ink-dim">
                    {a.age} <span className="hud-num text-status-amber">{it.ageDays}d</span>
                  </span>
                </Row>
              ))}
            </AlertColumn>

            {/* Weight deviations */}
            <AlertColumn
              accent="blue"
              title="WEIGHT Δ"
              desc={a.weightDesc}
              total={feed.weightDeviations.total}
              empty={a.none}
            >
              {feed.weightDeviations.items.map((it) => (
                <Row key={it.eggCode} code={it.eggCode}>
                  <span className="hud-num text-ink-dim">{it.lossPct}%</span>
                  <span
                    className={
                      "px-1 text-2xs font-bold " +
                      (it.zone === "DRY"
                        ? "bg-status-amber text-black"
                        : "bg-status-blue text-white")
                    }
                  >
                    {it.zone === "DRY" ? a.weightDry : a.weightHumid}
                  </span>
                </Row>
              ))}
            </AlertColumn>

            {/* J20 window */}
            <AlertColumn
              accent="green"
              title={a.j20}
              desc={a.j20Desc}
              total={feed.j20Window.total}
              empty={a.none}
            >
              {feed.j20Window.items.map((it) => (
                <Row key={it.eggCode} code={it.eggCode}>
                  <span className="text-ink-dim">
                    {a.age} <span className="hud-num text-status-green">{it.ageDays}d</span>
                  </span>
                </Row>
              ))}
            </AlertColumn>
          </div>
        </section>
      </div>
    </main>
  );
}

/* --------------------------------------------------------------------------
 * Local presentational primitives (kept in-file for a self-contained page)
 * ------------------------------------------------------------------------ */

const ACCENT: Record<string, string> = {
  amber: "bg-status-amber",
  blue: "bg-status-blue",
  green: "bg-status-green",
  red: "bg-status-red",
  grey: "bg-status-grey",
};

function AlertColumn({
  accent,
  title,
  desc,
  total,
  empty,
  children,
}: {
  accent: keyof typeof ACCENT | string;
  title: string;
  desc: string;
  total: number;
  empty: string;
  children: React.ReactNode;
}) {
  const hasItems = total > 0;
  return (
    <div className="bg-obsidian-800">
      <div className="flex items-center justify-between border-b border-edge px-2 py-1.5">
        <div className="flex items-center gap-2">
          <span className={"hud-badge " + (ACCENT[accent] ?? "bg-status-grey")} aria-hidden />
          <span className="text-2xs font-bold tracking-widest text-ink">{title}</span>
        </div>
        <span
          className={
            "hud-num min-w-6 px-1 text-center text-sm font-bold " +
            (hasItems ? "text-ink" : "text-ink-faint")
          }
        >
          {total}
        </span>
      </div>
      <p className="px-2 py-1 text-2xs leading-tight text-ink-faint">{desc}</p>
      {hasItems ? (
        <ul className="text-2xs">{children}</ul>
      ) : (
        <p className="px-2 py-2 text-2xs text-ink-faint">{empty}</p>
      )}
    </div>
  );
}

function Row({ code, children }: { code: string; children: React.ReactNode }) {
  return (
    <li className="flex items-center justify-between gap-2 border-b border-edge/50 px-2 py-1">
      <span className="hud-num text-ink">{code}</span>
      <span className="flex items-center gap-2">{children}</span>
    </li>
  );
}
