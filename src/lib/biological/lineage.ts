/**
 * Lineage tree construction — recursive ancestry up to N generations, with each
 * node's own coefficient of inbreeding F supplied by the memoized PedigreeEngine
 * (so the whole tree shares one set of pedigree caches).
 *
 * Pure data-shaping over Prisma; safe to call from a route handler or a server
 * component.
 */
import type { PrismaClient } from "@prisma/client";
import { PedigreeEngine } from "./pedigree";
import { roundTo } from "./calculations";

export interface LineageNode {
  id: string;
  ringNumber: string;
  sex: "MALE" | "FEMALE";
  status: "ACTIVE" | "INACTIVE" | "VET_CARE" | "DEAD" | "RELEASED";
  ageClass: string;
  inbreedingF: number; // individual's own F (0..1)
  inbreedingPct: number; // F × 100, 2 dp
  depth: number; // 0 = root (the searched bird)
  father: LineageNode | null;
  mother: LineageNode | null;
}

interface BirdRow {
  id: string;
  ringNumber: string;
  sex: "MALE" | "FEMALE";
  status: "ACTIVE" | "INACTIVE" | "VET_CARE" | "DEAD" | "RELEASED";
  ageClass: string;
  fatherId: string | null;
  motherId: string | null;
}

const SELECT = {
  id: true,
  ringNumber: true,
  sex: true,
  status: true,
  ageClass: true,
  fatherId: true,
  motherId: true,
} as const;

/** Resolve a search query (UUID id OR ring number) to a bird id. */
export async function resolveBirdId(
  db: PrismaClient,
  query: string,
): Promise<string | null> {
  const q = query.trim();
  if (!q) return null;
  const byId = await db.bird.findUnique({ where: { id: q }, select: { id: true } });
  if (byId) return byId.id;
  const byRing = await db.bird.findUnique({
    where: { ringNumber: q },
    select: { id: true },
  });
  return byRing?.id ?? null;
}

/**
 * Build the lineage tree rooted at `rootId`, descending `maxDepth` ancestor
 * generations (default 3 → parents, grandparents, great-grandparents).
 */
export async function buildLineageTree(
  db: PrismaClient,
  rootId: string,
  maxDepth = 3,
): Promise<LineageNode | null> {
  const engine = new PedigreeEngine(db);
  const cache = new Map<string, BirdRow | null>();

  const load = async (id: string): Promise<BirdRow | null> => {
    if (cache.has(id)) return cache.get(id) ?? null;
    const bird = await db.bird.findUnique({ where: { id }, select: SELECT });
    cache.set(id, bird);
    return bird;
  };

  const build = async (id: string, depth: number): Promise<LineageNode | null> => {
    const bird = await load(id);
    if (!bird) return null;

    const f = await engine.inbreedingOf(bird.id);

    let father: LineageNode | null = null;
    let mother: LineageNode | null = null;
    if (depth < maxDepth) {
      if (bird.fatherId) father = await build(bird.fatherId, depth + 1);
      if (bird.motherId) mother = await build(bird.motherId, depth + 1);
    }

    return {
      id: bird.id,
      ringNumber: bird.ringNumber,
      sex: bird.sex,
      status: bird.status,
      ageClass: bird.ageClass,
      inbreedingF: f,
      inbreedingPct: roundTo(f * 100, 2),
      depth,
      father,
      mother,
    };
  };

  return build(rootId, 0);
}
