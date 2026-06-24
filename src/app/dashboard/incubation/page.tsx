/**
 * /dashboard/incubation — Incubation Ledger Matrix (INCUB2024).
 *
 * Server component: authenticates, negotiates locale, and loads every egg in an
 * active incubation cycle (incubating / dry-or-humid transfer / in hatcher),
 * including the assumed sire ring (Last-Male-Precedence) and mother ring. Rows
 * are serialized to the LedgerMatrix client island for inline weight editing
 * with live diagnostic badges.
 */
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/session";
import { LOCALE_COOKIE } from "@/lib/auth/constants";
import { normalizeLocale, DIR, getDictionary } from "@/i18n/dictionaries";
import { LedgerMatrix, type LedgerRow } from "./_components/LedgerMatrix";
import type { EggStatus } from "@prisma/client";

export const dynamic = "force-dynamic";

const ACTIVE_STATUSES: EggStatus[] = [
  "INCUBATING",
  "DRY_AREA_TRANSFER",
  "HUMID_AREA_TRANSFER",
  "TRANSFERRED_TO_HATCHER",
];

export default async function IncubationPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/dashboard/incubation");

  const locale = normalizeLocale(cookies().get(LOCALE_COOKIE)?.value);
  const dict = getDictionary(locale);

  const eggs = await prisma.egg.findMany({
    where: { currentStatus: { in: ACTIVE_STATUSES } },
    orderBy: { layingDate: "desc" },
    take: 500,
    select: {
      id: true,
      eggCode: true,
      layingDate: true,
      currentStatus: true,
      candlingStatus: true,
      multiplePaternityRisk: true,
      weightInitialG: true,
      weightDay10G: true,
      weightDay20G: true,
      assumedFather: { select: { ringNumber: true } },
      mother: { select: { ringNumber: true } },
    },
  });

  const rows: LedgerRow[] = eggs.map((e) => ({
    id: e.id,
    eggCode: e.eggCode,
    sireRing: e.assumedFather?.ringNumber ?? null,
    motherRing: e.mother?.ringNumber ?? null,
    layingDate: e.layingDate.toISOString(),
    currentStatus: e.currentStatus,
    candlingStatus: e.candlingStatus,
    multiplePaternityRisk: e.multiplePaternityRisk,
    weightInitialG: e.weightInitialG,
    weightDay10G: e.weightDay10G,
    weightDay20G: e.weightDay20G,
  }));

  return (
    <main dir={DIR[locale]} className="min-h-screen bg-obsidian-900 p-2 font-mono">
      <header className="mb-2 flex items-center justify-between border border-edge-strong bg-obsidian-700 px-3 py-1.5">
        <div className="flex items-center gap-2">
          <span className="hud-badge bg-status-green" aria-hidden />
          <h1 className="text-sm font-bold tracking-widest text-ink">{dict.incubation.title}</h1>
        </div>
        <span className="hud-num text-2xs tracking-widest text-ink-dim">
          {rows.length} ACTIVE
        </span>
      </header>

      <LedgerMatrix rows={rows} locale={locale} />
    </main>
  );
}
