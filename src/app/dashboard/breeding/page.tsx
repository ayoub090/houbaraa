/**
 * /dashboard/breeding — Interactive Breeding Chart (CHART2024 scroll grid).
 *
 * Server component: authenticates, resolves the selected Block from the
 * `?block=` search param, queries cages + current birds + latest female
 * readiness, precomputes each cage's HUD status colour, and hands a serialized
 * cell array to the CageGrid client island.
 */
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/session";
import { CageGrid, type CageCell, type BadgeColor, type OviductGrade } from "./_components/CageGrid";

export const dynamic = "force-dynamic";

type SearchParams = { [key: string]: string | string[] | undefined };

function resolveColor(
  cageStatus: "ACTIVE" | "MAINTENANCE" | "QUARANTINE",
  bird: { status: string } | null,
  latestGrade: OviductGrade | null,
): BadgeColor {
  if (!bird) return "grey";
  if (bird.status === "DEAD") return "red";
  if (bird.status === "VET_CARE") return "amber";
  if (bird.status === "INACTIVE" || bird.status === "RELEASED") return "grey";
  if (cageStatus === "QUARANTINE") return "amber";
  if (cageStatus === "MAINTENANCE") return "grey";
  if (latestGrade === "GRADE_2_RECEPTIVE") return "blue"; // receptive
  return "green"; // healthy / active
}

export default async function BreedingPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/dashboard/breeding");

  const blocks = await prisma.block.findMany({
    select: { id: true, code: true },
    orderBy: { code: "asc" },
  });

  if (blocks.length === 0) {
    return (
      <main className="min-h-screen bg-obsidian-900 p-4 font-mono text-ink">
        <div className="border border-edge-strong bg-obsidian-800 p-4 text-sm">
          No blocks found. Run <code className="text-status-amber">npm run db:seed</code> to
          populate canonical blocks and cages.
        </div>
      </main>
    );
  }

  const rawParam = searchParams.block;
  const requested = Array.isArray(rawParam) ? rawParam[0] : rawParam;
  const selected = blocks.find((b) => b.code === requested) ?? blocks[0]!;

  const cages = await prisma.cage.findMany({
    where: { blockId: selected.id },
    orderBy: [{ type: "asc" }, { index: "asc" }],
    select: {
      id: true,
      type: true,
      index: true,
      status: true,
      currentBird: { select: { id: true, ringNumber: true, sex: true, status: true } },
    },
  });

  // Latest readiness grade per resident female (single distinct query).
  const femaleBirdIds = cages
    .filter((c) => c.currentBird?.sex === "FEMALE")
    .map((c) => c.currentBird!.id);

  const latestReadiness = femaleBirdIds.length
    ? await prisma.femaleReadinessLog.findMany({
        where: { femaleId: { in: femaleBirdIds } },
        // DISTINCT ON (femaleId): femaleId must lead ORDER BY, then newest first.
        orderBy: [{ femaleId: "asc" }, { timestamp: "desc" }],
        distinct: ["femaleId"],
        select: { femaleId: true, oviductGrade: true },
      })
    : [];
  const gradeByFemale = new Map<string, OviductGrade>(
    latestReadiness.map((r) => [r.femaleId, r.oviductGrade as OviductGrade]),
  );

  const cells: CageCell[] = cages.map((c) => {
    const latestGrade = c.currentBird ? gradeByFemale.get(c.currentBird.id) ?? null : null;
    return {
      id: c.id,
      type: c.type,
      index: c.index,
      cageStatus: c.status,
      bird: c.currentBird
        ? {
            id: c.currentBird.id,
            ringNumber: c.currentBird.ringNumber,
            sex: c.currentBird.sex,
            status: c.currentBird.status,
          }
        : null,
      latestGrade,
      color: resolveColor(c.status, c.currentBird, latestGrade),
    };
  });

  const occupied = cells.filter((c) => c.bird).length;

  return (
    <main className="min-h-screen bg-obsidian-900 p-2 font-mono">
      {/* Header + block selector */}
      <header className="mb-2 flex flex-wrap items-center justify-between gap-2 border border-edge-strong bg-obsidian-700 px-3 py-1.5">
        <div className="flex items-center gap-2">
          <span className="hud-badge bg-status-green" aria-hidden />
          <h1 className="text-sm font-bold tracking-widest text-ink">
            BREEDING CHART · BLOCK {selected.code}
          </h1>
        </div>
        <div className="flex items-center gap-3 text-2xs tracking-widest text-ink-dim">
          <span>
            OCCUPIED <span className="hud-num text-ink">{occupied}</span> /{" "}
            <span className="hud-num">{cells.length}</span>
          </span>
          <nav className="flex gap-px border border-edge">
            {blocks.map((b) => (
              <a
                key={b.id}
                href={`?block=${b.code}`}
                className={
                  "px-2 py-1 " +
                  (b.code === selected.code
                    ? "bg-status-blue text-white"
                    : "bg-obsidian-700 text-ink-dim hover:text-ink")
                }
              >
                {b.code}
              </a>
            ))}
          </nav>
        </div>
      </header>

      <CageGrid cages={cells} />
    </main>
  );
}
