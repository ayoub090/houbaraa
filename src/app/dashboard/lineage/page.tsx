/**
 * /dashboard/lineage — Lineage search + recursive Pedigree Tree.
 *
 * Server component: resolves the `?q=` query (plastic/metal ring or UUID) to a
 * bird, builds a 3-generation lineage tree (shared PedigreeEngine caches), and
 * renders a compact CSS-nested ancestry hierarchy. Ancestors are colour-coded
 * by biological sex (inline-start accent) and survival status (badge square).
 */
import { prisma } from "@/lib/db";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import {
  buildLineageTree,
  resolveBirdId,
  type LineageNode,
} from "@/lib/biological/lineage";

export const dynamic = "force-dynamic";

type SearchParams = { [key: string]: string | string[] | undefined };

const STATUS_BADGE: Record<LineageNode["status"], string> = {
  ACTIVE: "bg-status-green",
  DEAD: "bg-status-red",
  VET_CARE: "bg-status-amber",
  RELEASED: "bg-status-grey",
  INACTIVE: "bg-status-grey",
};

function sexBorderStyle(sex: LineageNode["sex"]): React.CSSProperties {
  return {
    borderInlineStartWidth: "4px",
    borderInlineStartStyle: "solid",
    borderInlineStartColor: sex === "MALE" ? "var(--sex-m)" : "var(--sex-f)",
  };
}

/** Recursive pedigree node (proband at depth 0, ancestors nested toward end). */
function TreeNode({ node, label }: { node: LineageNode; label: string }) {
  const hasParents = Boolean(node.father || node.mother);
  return (
    <div className="flex items-stretch gap-2">
      {/* Node card */}
      <div
        className="flex min-w-[9.5rem] flex-col justify-center bg-obsidian-800 px-2 py-1.5 shadow-hud"
        style={sexBorderStyle(node.sex)}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-[9px] tracking-widest text-ink-faint">{label}</span>
          <span
            className="hud-badge"
            style={{ backgroundColor: node.sex === "MALE" ? "var(--sex-m)" : "var(--sex-f)" }}
            aria-hidden
          />
        </div>
        <div className="flex items-center gap-1.5">
          <span className="hud-num text-xs font-bold text-ink">{node.ringNumber}</span>
          <span className={"hud-badge " + STATUS_BADGE[node.status]} aria-hidden />
        </div>
        <div className="flex items-center justify-between gap-2 text-[9px] text-ink-dim">
          <span>{node.sex === "MALE" ? "♂ M" : "♀ F"}</span>
          <span>{node.status}</span>
        </div>
        <div className="hud-num text-[9px] text-ink-faint">F {node.inbreedingPct}%</div>
      </div>

      {/* Ancestors */}
      {hasParents && (
        <div className="flex flex-col justify-center gap-2 border-s border-edge ps-2">
          {node.father ? (
            <TreeNode node={node.father} label="SIRE" />
          ) : (
            <UnknownNode label="SIRE" />
          )}
          {node.mother ? (
            <TreeNode node={node.mother} label="DAM" />
          ) : (
            <UnknownNode label="DAM" />
          )}
        </div>
      )}
    </div>
  );
}

function UnknownNode({ label }: { label: string }) {
  return (
    <div className="flex min-w-[9.5rem] items-center gap-2 border border-dashed border-edge bg-obsidian-900 px-2 py-1.5 text-[9px] text-ink-faint">
      <span className="hud-badge bg-status-grey" aria-hidden />
      {label} · UNKNOWN
    </div>
  );
}

export default async function LineagePage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/dashboard/lineage");

  const rawQ = searchParams.q;
  const q = (Array.isArray(rawQ) ? rawQ[0] : rawQ)?.trim() ?? "";

  let root: LineageNode | null = null;
  let notFound = false;
  if (q) {
    const rootId = await resolveBirdId(prisma, q);
    if (rootId) root = await buildLineageTree(prisma, rootId, 3);
    else notFound = true;
  }

  return (
    <main className="min-h-screen bg-obsidian-900 p-2 font-mono">
      <header className="mb-2 flex flex-wrap items-center justify-between gap-2 border border-edge-strong bg-obsidian-700 px-3 py-1.5">
        <div className="flex items-center gap-2">
          <span className="hud-badge bg-status-green" aria-hidden />
          <h1 className="text-sm font-bold tracking-widest text-ink">LINEAGE · PEDIGREE TREE</h1>
        </div>
        {/* Fast search (GET → server re-render) */}
        <form method="GET" className="flex items-stretch gap-px">
          <input
            name="q"
            defaultValue={q}
            autoFocus
            placeholder="RING / METAL ID / UUID"
            spellCheck={false}
            className="hud-num w-56 rounded-none border border-edge bg-obsidian-900 px-2 py-1 text-xs uppercase text-ink outline-none placeholder:normal-case placeholder:text-ink-faint focus:border-status-blue"
          />
          <button
            type="submit"
            className="rounded-none border border-status-blue bg-status-blue/20 px-3 text-2xs font-bold tracking-widest text-ink hover:bg-status-blue/30"
          >
            TRACE
          </button>
        </form>
      </header>

      {/* Legend */}
      <div className="mb-2 flex flex-wrap items-center gap-3 border border-edge bg-obsidian-800 px-2 py-1 text-2xs text-ink-dim">
        <span className="flex items-center gap-1">
          <span className="hud-badge" style={{ backgroundColor: "var(--sex-m)" }} aria-hidden />♂ MALE
        </span>
        <span className="flex items-center gap-1">
          <span className="hud-badge" style={{ backgroundColor: "var(--sex-f)" }} aria-hidden />♀ FEMALE
        </span>
        <span className="flex items-center gap-1">
          <span className="hud-badge bg-status-green" aria-hidden />ACTIVE
        </span>
        <span className="flex items-center gap-1">
          <span className="hud-badge bg-status-amber" aria-hidden />VET
        </span>
        <span className="flex items-center gap-1">
          <span className="hud-badge bg-status-red" aria-hidden />DEAD
        </span>
        <span className="ms-auto text-ink-faint">F = coefficient of inbreeding</span>
      </div>

      {/* Result */}
      {!q && (
        <div className="border border-edge-strong bg-obsidian-800 p-4 text-xs text-ink-faint">
          Enter a ring or ID and press TRACE to resolve the ancestry (3 generations).
        </div>
      )}
      {notFound && (
        <div className="border border-status-red/60 bg-status-red/10 p-4 text-xs text-status-red">
          No bird matches “{q}”.
        </div>
      )}
      {root && (
        <div className="overflow-auto border border-edge-strong bg-obsidian-900 p-3">
          <TreeNode node={root} label="PROBAND" />
        </div>
      )}
    </main>
  );
}
