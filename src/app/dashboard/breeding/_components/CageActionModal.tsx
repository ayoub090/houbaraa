"use client";

/**
 * CageActionModal — dense structural action panel (client).
 *
 * Triggered by clicking a cage. Shows current bird status + recent history and
 * exposes quick actions:
 *   (a) Record Female Readiness (Grade 0/1/2). On Grade 2, asynchronously loads
 *       compatible males with computed inbreeding F% and Green/Amber/Red badges.
 *   (b) Log a Laying Event (EGG) → server assigns the alphanumeric egg code.
 *   (c) Trigger an automatic veterinary referral flag.
 */
import { useCallback, useEffect, useState } from "react";
import type { CageCell, OviductGrade } from "./CageGrid";

type Tab = "INFO" | "READINESS" | "EGG";
type InbreedingClass = "OK" | "CAUTION" | "BLOCKED";

interface BirdDetail {
  id: string;
  ringNumber: string;
  sex: "MALE" | "FEMALE";
  status: string;
  ageClass: string;
  rearingOrigin: string;
  inbreedingCoefficient: number;
}
interface ReadinessLog {
  id: string;
  timestamp: string;
  oviductGrade: OviductGrade;
  recheckDelayDays: number;
  vetReferralTriggered: boolean;
  notes: string | null;
}
interface EggRow {
  id: string;
  eggCode: string;
  layingDate: string;
  currentStatus: string;
  candlingStatus: string;
  multiplePaternityRisk: boolean;
}
interface CageDetail {
  bird: BirdDetail | null;
  readinessLogs: ReadinessLog[];
  eggs: EggRow[];
}
interface CompatibleMale {
  id: string;
  ringNumber: string;
  cageId: string | null;
  ageClass: string;
  inbreedingF: number;
  inbreedingPct: number;
  classification: InbreedingClass;
}

const GRADES: { value: OviductGrade; label: string }[] = [
  { value: "GRADE_0_CLOSED", label: "G0 · CLOSED" },
  { value: "GRADE_1_TRANSITION", label: "G1 · TRANSITION" },
  { value: "GRADE_2_RECEPTIVE", label: "G2 · RECEPTIVE" },
];

const CLASS_BADGE: Record<InbreedingClass, string> = {
  OK: "bg-status-green text-black",
  CAUTION: "bg-status-amber text-black",
  BLOCKED: "bg-status-red text-white",
};

function fmtDate(iso: string): string {
  return iso.slice(0, 10);
}

export function CageActionModal({
  cage,
  onClose,
  onMutated,
}: {
  cage: CageCell;
  onClose: () => void;
  onMutated: () => void;
}) {
  const isFemale = cage.bird?.sex === "FEMALE";
  const [tab, setTab] = useState<Tab>("INFO");
  const [detail, setDetail] = useState<CageDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);

  // Readiness sub-state
  const [grade, setGrade] = useState<OviductGrade | null>(null);
  const [notes, setNotes] = useState("");
  const [males, setMales] = useState<CompatibleMale[] | null>(null);
  const [malesLoading, setMalesLoading] = useState(false);
  const [busy, setBusy] = useState(false);

  const loadDetail = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/breeding/cage?cageId=${encodeURIComponent(cage.id)}`);
      if (res.ok) setDetail((await res.json()) as CageDetail);
    } finally {
      setLoading(false);
    }
  }, [cage.id]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const birdId = cage.bird?.id ?? detail?.bird?.id ?? null;

  async function loadCompatibleMales() {
    if (!birdId) return;
    setMalesLoading(true);
    try {
      const res = await fetch(`/api/breeding/compatible-males?femaleId=${birdId}`);
      if (res.ok) {
        const data = (await res.json()) as { males: CompatibleMale[] };
        setMales(data.males);
      }
    } finally {
      setMalesLoading(false);
    }
  }

  function selectGrade(g: OviductGrade) {
    setGrade(g);
    setMales(null);
    if (g === "GRADE_2_RECEPTIVE") void loadCompatibleMales();
  }

  async function submitReadiness() {
    if (!birdId || !grade) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch("/api/readiness", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ femaleId: birdId, grade, notes: notes || undefined }),
      });
      const data = (await res.json().catch(() => ({}))) as { vetReferralTriggered?: boolean };
      if (res.ok) {
        setNotice(
          data.vetReferralTriggered
            ? "Readiness recorded · VET REFERRAL TRIGGERED"
            : "Readiness recorded.",
        );
        await loadDetail();
        onMutated();
      } else {
        setNotice("Failed to record readiness.");
      }
    } finally {
      setBusy(false);
    }
  }

  async function submitEgg() {
    if (!birdId) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch("/api/breeding/egg", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ femaleId: birdId }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        egg?: { eggCode: string };
        paternity?: { multiplePaternityRisk: boolean };
      };
      if (res.ok && data.egg) {
        setNotice(
          `EGG logged: ${data.egg.eggCode}` +
            (data.paternity?.multiplePaternityRisk ? " · MULTIPLE PATERNITY RISK" : ""),
        );
        await loadDetail();
        onMutated();
      } else {
        setNotice("Failed to log egg.");
      }
    } finally {
      setBusy(false);
    }
  }

  async function triggerVetReferral() {
    if (!birdId) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch("/api/readiness", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          femaleId: birdId,
          grade: "GRADE_0_CLOSED",
          forceVetReferral: true,
          notes: "Manual veterinary referral from breeding console.",
        }),
      });
      if (res.ok) {
        setNotice("VET REFERRAL flagged · bird set to VET_CARE.");
        await loadDetail();
        onMutated();
      } else {
        setNotice("Failed to flag referral.");
      }
    } finally {
      setBusy(false);
    }
  }

  const bird = detail?.bird ?? null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="flex max-h-[90vh] w-full max-w-xl flex-col border border-edge-strong bg-obsidian-800 font-mono shadow-hud"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Title bar */}
        <header className="flex items-center justify-between border-b border-edge-strong bg-obsidian-700 px-3 py-2">
          <div className="flex items-center gap-2">
            <span className={"hud-badge bg-status-" + cage.color} aria-hidden />
            <span className="hud-num text-sm font-bold tracking-widest text-ink">{cage.id}</span>
            <span className="text-2xs tracking-widest text-ink-faint">
              {cage.type} · #{cage.index}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="border border-edge px-2 text-sm text-ink-dim hover:text-ink"
          >
            ✕
          </button>
        </header>

        {/* Tabs */}
        <nav className="flex gap-px border-b border-edge bg-obsidian-900 text-2xs">
          {(["INFO", "READINESS", "EGG"] as Tab[]).map((tb) => {
            const disabled = tb !== "INFO" && !isFemale;
            return (
              <button
                key={tb}
                type="button"
                disabled={disabled}
                onClick={() => setTab(tb)}
                className={
                  "px-3 py-1.5 tracking-widest " +
                  (tab === tb
                    ? "bg-obsidian-700 text-ink"
                    : "text-ink-dim hover:text-ink") +
                  (disabled ? " cursor-not-allowed opacity-30" : "")
                }
              >
                {tb}
              </button>
            );
          })}
        </nav>

        <div className="min-h-0 flex-1 overflow-auto p-3 text-xs">
          {loading ? (
            <p className="text-ink-faint">Loading…</p>
          ) : (
            <>
              {tab === "INFO" && <InfoTab cage={cage} bird={bird} detail={detail} />}

              {tab === "READINESS" && isFemale && (
                <div className="space-y-3">
                  <div className="flex gap-px">
                    {GRADES.map((g) => (
                      <button
                        key={g.value}
                        type="button"
                        onClick={() => selectGrade(g.value)}
                        className={
                          "flex-1 rounded-none border border-edge px-2 py-2 text-2xs font-bold tracking-widest " +
                          (grade === g.value
                            ? g.value === "GRADE_2_RECEPTIVE"
                              ? "bg-status-blue text-white"
                              : "bg-obsidian-600 text-ink"
                            : "bg-obsidian-900 text-ink-dim hover:text-ink")
                        }
                      >
                        {g.label}
                      </button>
                    ))}
                  </div>

                  {grade === "GRADE_2_RECEPTIVE" && (
                    <section className="border border-edge bg-obsidian-900">
                      <header className="border-b border-edge px-2 py-1 text-2xs tracking-widest text-ink-dim">
                        COMPATIBLE MALES · INBREEDING F%
                      </header>
                      {malesLoading ? (
                        <p className="px-2 py-2 text-2xs text-ink-faint">Scoring pedigrees…</p>
                      ) : males && males.length > 0 ? (
                        <ul className="max-h-44 overflow-auto">
                          {males.map((m) => (
                            <li
                              key={m.id}
                              className="flex items-center justify-between gap-2 border-b border-edge/50 px-2 py-1"
                            >
                              <span className="flex items-center gap-2">
                                <span className="hud-num text-ink">{m.ringNumber}</span>
                                <span className="text-2xs text-ink-faint">{m.ageClass}</span>
                              </span>
                              <span className="flex items-center gap-2">
                                <span className="hud-num text-ink-dim">{m.inbreedingPct}%</span>
                                <span
                                  className={
                                    "px-1 text-2xs font-bold " + CLASS_BADGE[m.classification]
                                  }
                                >
                                  {m.classification === "BLOCKED" ? "BLOCK" : m.classification}
                                </span>
                              </span>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="px-2 py-2 text-2xs text-ink-faint">No active males found.</p>
                      )}
                    </section>
                  )}

                  <label className="block">
                    <span className="mb-1 block text-2xs tracking-widest text-ink-dim">NOTES</span>
                    <input
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      className="w-full rounded-none border border-edge bg-obsidian-900 px-2 py-1.5 text-xs text-ink outline-none focus:border-status-blue"
                    />
                  </label>

                  <button
                    type="button"
                    disabled={!grade || busy}
                    onClick={submitReadiness}
                    className="w-full rounded-none border border-status-blue bg-status-blue/20 py-2 text-2xs font-bold tracking-widest text-ink hover:bg-status-blue/30 disabled:opacity-40"
                  >
                    {busy ? "RECORDING…" : "RECORD READINESS"}
                  </button>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={triggerVetReferral}
                    className="w-full rounded-none border border-status-amber bg-status-amber/15 py-1.5 text-2xs font-bold tracking-widest text-status-amber hover:bg-status-amber/25 disabled:opacity-40"
                  >
                    ⚠ TRIGGER VET REFERRAL
                  </button>
                </div>
              )}

              {tab === "EGG" && isFemale && (
                <div className="space-y-3">
                  <p className="text-2xs leading-relaxed text-ink-dim">
                    Logs a laying event for this female. The server assigns the next yearly egg
                    code and computes assumed paternity via Last-Male-Precedence.
                  </p>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={submitEgg}
                    className="w-full rounded-none border border-status-green bg-status-green/20 py-2 text-2xs font-bold tracking-widest text-ink hover:bg-status-green/30 disabled:opacity-40"
                  >
                    {busy ? "LOGGING…" : "LOG LAYING EVENT (EGG)"}
                  </button>

                  {detail && detail.eggs.length > 0 && (
                    <ul className="border border-edge text-2xs">
                      {detail.eggs.map((e) => (
                        <li
                          key={e.id}
                          className="flex items-center justify-between border-b border-edge/50 px-2 py-1"
                        >
                          <span className="hud-num text-ink">{e.eggCode}</span>
                          <span className="text-ink-dim">{fmtDate(e.layingDate)}</span>
                          <span className="text-ink-faint">{e.currentStatus}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </>
          )}
        </div>

        {notice && (
          <div className="border-t border-edge bg-obsidian-900 px-3 py-1.5 text-2xs tracking-widest text-status-green">
            {notice}
          </div>
        )}
      </div>
    </div>
  );
}

function InfoTab({
  cage,
  bird,
  detail,
}: {
  cage: CageCell;
  bird: BirdDetail | null;
  detail: CageDetail | null;
}) {
  if (!bird) {
    return (
      <p className="text-ink-faint">
        Cage {cage.id} is unassigned ({cage.cageStatus}).
      </p>
    );
  }
  return (
    <div className="space-y-3">
      <dl className="grid grid-cols-2 gap-px border border-edge bg-edge text-2xs">
        <Field k="RING" v={bird.ringNumber} mono />
        <Field k="SEX" v={bird.sex} />
        <Field k="STATUS" v={bird.status} />
        <Field k="AGE CLASS" v={bird.ageClass} />
        <Field k="REARING" v={bird.rearingOrigin} />
        <Field k="INBREEDING F" v={`${(bird.inbreedingCoefficient * 100).toFixed(2)}%`} mono />
      </dl>

      <section className="border border-edge">
        <header className="border-b border-edge bg-obsidian-700 px-2 py-1 text-2xs tracking-widest text-ink-dim">
          READINESS HISTORY
        </header>
        {detail && detail.readinessLogs.length > 0 ? (
          <ul className="max-h-32 overflow-auto text-2xs">
            {detail.readinessLogs.map((l) => (
              <li
                key={l.id}
                className="flex items-center justify-between border-b border-edge/50 px-2 py-1"
              >
                <span className="text-ink-dim">{fmtDate(l.timestamp)}</span>
                <span className="text-ink">{l.oviductGrade.replace("GRADE_", "G")}</span>
                {l.vetReferralTriggered && (
                  <span className="px-1 text-2xs font-bold text-status-amber">VET</span>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="px-2 py-2 text-2xs text-ink-faint">No readiness checks logged.</p>
        )}
      </section>
    </div>
  );
}

function Field({ k, v, mono }: { k: string; v: string; mono?: boolean }) {
  return (
    <div className="bg-obsidian-800 px-2 py-1">
      <div className="text-ink-faint">{k}</div>
      <div className={(mono ? "hud-num " : "") + "text-ink"}>{v}</div>
    </div>
  );
}
