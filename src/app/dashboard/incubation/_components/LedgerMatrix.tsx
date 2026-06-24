"use client";

/**
 * LedgerMatrix — high-density incubation ledger (client island).
 *
 * Inline fast-keyboard weight entry (Initial / Day-10 / Day-20) with LIVE
 * diagnostic recomputation as the operator types — the badges use the very same
 * pure thresholds as the server (src/lib/biological/calculations.ts), so what
 * the keeper sees while typing matches exactly what PATCH persists.
 *
 *   Amber  → DRY area redirect      (Day-10 loss < 6%)
 *   Blue   → HUMID area redirect    (Day-10 loss > 9%)
 *   Green  → OPTIMAL
 *   Red    → VET ISOLATION          (Day-20 cumulative loss outside 12–16%)
 *
 * Layout uses logical properties (text-start / ps-* / pe-*) so it mirrors
 * cleanly under dir="rtl" on a 1080p viewport.
 */
import { useState } from "react";
import {
  evaluateDay10WeightLoss,
  evaluateDay20WeightLoss,
} from "@/lib/biological/calculations";
import { getDictionary, type Locale } from "@/i18n/dictionaries";

export interface LedgerRow {
  id: string;
  eggCode: string;
  sireRing: string | null;
  motherRing: string | null;
  layingDate: string; // ISO
  currentStatus: string;
  candlingStatus: string;
  multiplePaternityRisk: boolean;
  weightInitialG: number | null;
  weightDay10G: number | null;
  weightDay20G: number | null;
}

type Tone = "neutral" | "green" | "amber" | "blue" | "red";

const TONE_BADGE: Record<Tone, string> = {
  neutral: "bg-obsidian-600 text-ink-dim",
  green: "bg-status-green text-black",
  amber: "bg-status-amber text-black",
  blue: "bg-status-blue text-white",
  red: "bg-status-red text-white",
};

const TONE_BORDER: Record<Tone, string> = {
  neutral: "border-edge",
  green: "border-status-green",
  amber: "border-status-amber",
  blue: "border-status-blue",
  red: "border-status-red",
};

function parseNum(s: string): number | null {
  const t = s.trim();
  if (t === "") return null;
  const n = Number(t);
  return Number.isFinite(n) && n > 0 ? n : null;
}

export function LedgerMatrix({
  rows,
  locale,
}: {
  rows: LedgerRow[];
  locale: Locale;
}) {
  const t = getDictionary(locale).incubation;

  if (rows.length === 0) {
    return (
      <div className="border border-edge-strong bg-obsidian-800 p-4 text-xs text-ink-faint">
        {t.noEggs}
      </div>
    );
  }

  return (
    <div className="overflow-auto border border-edge-strong">
      <table className="w-full border-collapse text-2xs">
        <thead className="sticky top-0 bg-obsidian-700 text-ink-dim">
          <tr className="[&>th]:border [&>th]:border-edge [&>th]:px-2 [&>th]:py-1 [&>th]:text-start [&>th]:tracking-widest">
            <th>{t.egg}</th>
            <th>{t.sire}</th>
            <th>{t.laid}</th>
            <th>{t.status}</th>
            <th className="text-end">{t.initial}</th>
            <th className="text-end">{t.d10}</th>
            <th className="text-end">{t.lossD10}</th>
            <th className="text-end">{t.d20}</th>
            <th className="text-end">{t.lossD20}</th>
            <th>{t.save}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <LedgerRowView key={r.id} row={r} t={t} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

function LedgerRowView({
  row,
  t,
}: {
  row: LedgerRow;
  t: ReturnType<typeof getDictionary>["incubation"];
}) {
  const [init, setInit] = useState(row.weightInitialG?.toString() ?? "");
  const [d10, setD10] = useState(row.weightDay10G?.toString() ?? "");
  const [d20, setD20] = useState(row.weightDay20G?.toString() ?? "");
  const [status, setStatus] = useState(row.currentStatus);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const initN = parseNum(init);
  const d10N = parseNum(d10);
  const d20N = parseNum(d20);

  // Live diagnostics (identical math to the server).
  const d10res = initN && d10N ? evaluateDay10WeightLoss(initN, d10N) : null;
  const d20res = initN && d20N ? evaluateDay20WeightLoss(initN, d20N) : null;

  const d10Tone: Tone = d10res
    ? d10res.zone === "DRY"
      ? "amber"
      : d10res.zone === "HUMID"
        ? "blue"
        : "green"
    : "neutral";
  const d20Tone: Tone = d20res ? (d20res.vetObservation ? "red" : "green") : "neutral";

  const d10Label = d10res
    ? d10res.zone === "DRY"
      ? t.dry
      : d10res.zone === "HUMID"
        ? t.humid
        : t.optimal
    : "";
  const d20Label = d20res ? (d20res.vetObservation ? t.vet : t.optimal) : "";

  async function save() {
    setSaving(true);
    setSaved(false);
    try {
      const body: Record<string, number> = {};
      if (initN !== null) body.weightInitialG = initN;
      if (d10N !== null) body.weightDay10G = d10N;
      if (d20N !== null) body.weightDay20G = d20N;

      const res = await fetch("/api/incubation/diagnostics", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ eggId: row.id, ...body }),
      });
      if (res.ok) {
        const data = (await res.json()) as { currentStatus: string };
        setStatus(data.currentStatus);
        setSaved(true);
        window.setTimeout(() => setSaved(false), 1500);
      }
    } finally {
      setSaving(false);
    }
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter") void save();
  }

  const numCell =
    "hud-num w-16 rounded-none border bg-obsidian-900 px-1 py-0.5 text-end text-ink outline-none focus:border-status-blue ";

  return (
    <tr className="[&>td]:border [&>td]:border-edge/60 [&>td]:px-2 [&>td]:py-0.5 odd:bg-obsidian-800 even:bg-obsidian-900">
      <td className="hud-num text-ink">{row.eggCode}</td>
      <td className="text-start">
        <span className="hud-num text-ink-dim">{row.sireRing ?? t.unknownSire}</span>
        {row.multiplePaternityRisk && (
          <span className="ms-1 bg-status-amber px-1 text-[9px] font-bold text-black">
            {t.mpRisk}
          </span>
        )}
      </td>
      <td className="hud-num text-ink-faint">{row.layingDate.slice(0, 10)}</td>
      <td className="text-ink-dim">{status}</td>

      {/* Initial weight */}
      <td className="text-end">
        <input
          inputMode="decimal"
          value={init}
          onChange={(e) => setInit(e.target.value)}
          onKeyDown={onKeyDown}
          className={numCell + TONE_BORDER.neutral}
        />
      </td>

      {/* Day-10 weight + live tone */}
      <td className="text-end">
        <input
          inputMode="decimal"
          value={d10}
          onChange={(e) => setD10(e.target.value)}
          onKeyDown={onKeyDown}
          className={numCell + TONE_BORDER[d10Tone]}
        />
      </td>
      <td className="text-end">
        {d10res && (
          <span className={"px-1 text-[9px] font-bold " + TONE_BADGE[d10Tone]}>
            {d10res.lossPct}% {d10Label}
          </span>
        )}
      </td>

      {/* Day-20 weight + live tone */}
      <td className="text-end">
        <input
          inputMode="decimal"
          value={d20}
          onChange={(e) => setD20(e.target.value)}
          onKeyDown={onKeyDown}
          className={numCell + TONE_BORDER[d20Tone]}
        />
      </td>
      <td className="text-end">
        {d20res && (
          <span className={"px-1 text-[9px] font-bold " + TONE_BADGE[d20Tone]}>
            {d20res.lossPct}% {d20Label}
          </span>
        )}
      </td>

      <td>
        <button
          type="button"
          onClick={save}
          disabled={saving}
          className={
            "rounded-none border px-2 py-0.5 text-[9px] font-bold tracking-widest disabled:opacity-40 " +
            (saved
              ? "border-status-green bg-status-green/20 text-status-green"
              : "border-edge-strong bg-obsidian-700 text-ink hover:bg-obsidian-600")
          }
        >
          {saving ? t.saving : saved ? t.saved : t.save}
        </button>
      </td>
    </tr>
  );
}
