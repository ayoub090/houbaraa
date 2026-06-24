"use client";

/**
 * Interactive cage scroll-grid (client island).
 * Dense, sharp-bordered Obsidian HUD squares; clicking a cage opens the
 * CageActionModal. Status colour is precomputed server-side per cage.
 */
import { useState } from "react";
import { useRouter } from "next/navigation";
import { CageActionModal } from "./CageActionModal";

export type BadgeColor = "grey" | "green" | "amber" | "blue" | "red";

export type OviductGrade =
  | "GRADE_0_CLOSED"
  | "GRADE_1_TRANSITION"
  | "GRADE_2_RECEPTIVE";

export interface CageBird {
  id: string;
  ringNumber: string;
  sex: "MALE" | "FEMALE";
  status: "ACTIVE" | "INACTIVE" | "VET_CARE" | "DEAD" | "RELEASED";
}

export interface CageCell {
  id: string;
  type: "FEMALE" | "MALE";
  index: number;
  cageStatus: "ACTIVE" | "MAINTENANCE" | "QUARANTINE";
  color: BadgeColor;
  bird: CageBird | null;
  latestGrade: OviductGrade | null;
}

export const BADGE_BG: Record<BadgeColor, string> = {
  grey: "bg-status-grey",
  green: "bg-status-green",
  amber: "bg-status-amber",
  blue: "bg-status-blue",
  red: "bg-status-red",
};

const LEGEND: { color: BadgeColor; label: string }[] = [
  { color: "grey", label: "UNASSIGNED" },
  { color: "green", label: "ACTIVE" },
  { color: "amber", label: "VET / WARN" },
  { color: "blue", label: "RECEPTIVE" },
  { color: "red", label: "DEAD" },
];

function CageSquare({
  cell,
  onClick,
}: {
  cell: CageCell;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={`${cell.id}${cell.bird ? ` · ${cell.bird.ringNumber} · ${cell.bird.status}` : " · empty"}`}
      className={
        "hud-num flex h-7 items-center justify-center rounded-none border border-edge text-[9px] leading-none text-black/70 outline-none transition-colors hover:brightness-125 focus:ring-1 focus:ring-ink " +
        BADGE_BG[cell.color]
      }
    >
      {cell.index}
    </button>
  );
}

function GridSection({
  title,
  cells,
  onSelect,
}: {
  title: string;
  cells: CageCell[];
  onSelect: (c: CageCell) => void;
}) {
  return (
    <section className="border border-edge-strong bg-obsidian-800">
      <header className="flex items-center justify-between border-b border-edge bg-obsidian-700 px-2 py-1">
        <span className="text-2xs font-bold tracking-widest text-ink-dim">{title}</span>
        <span className="hud-num text-2xs text-ink-faint">{cells.length}</span>
      </header>
      <div
        className="grid gap-px overflow-auto p-1.5"
        style={{
          gridTemplateColumns: "repeat(auto-fill, minmax(28px, 1fr))",
          maxHeight: "38vh",
        }}
      >
        {cells.map((c) => (
          <CageSquare key={c.id} cell={c} onClick={() => onSelect(c)} />
        ))}
      </div>
    </section>
  );
}

export function CageGrid({ cages }: { cages: CageCell[] }) {
  const router = useRouter();
  const [selected, setSelected] = useState<CageCell | null>(null);

  const females = cages.filter((c) => c.type === "FEMALE");
  const males = cages.filter((c) => c.type === "MALE");

  return (
    <div className="space-y-2">
      {/* Legend */}
      <div className="flex flex-wrap items-center gap-3 border border-edge bg-obsidian-800 px-2 py-1">
        {LEGEND.map((l) => (
          <span key={l.color} className="flex items-center gap-1 text-2xs text-ink-dim">
            <span className={"hud-badge " + BADGE_BG[l.color]} aria-hidden />
            {l.label}
          </span>
        ))}
      </div>

      <GridSection title="FEMALE CAGES · F001–F300" cells={females} onSelect={setSelected} />
      <GridSection title="MALE CAGES · M001–M100" cells={males} onSelect={setSelected} />

      {selected && (
        <CageActionModal
          cage={selected}
          onClose={() => setSelected(null)}
          onMutated={() => router.refresh()}
        />
      )}
    </div>
  );
}
