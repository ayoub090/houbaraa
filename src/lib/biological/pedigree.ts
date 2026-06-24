/**
 * ============================================================================
 *  PEDIGREE & INBREEDING — Wright's Path Coefficient
 * ----------------------------------------------------------------------------
 *  Computes the coefficient of inbreeding F of the *hypothetical offspring* of
 *  a (male × female) pairing — equivalently the coancestry (kinship) of the two
 *  parents:
 *
 *      F = Σ_A  (1/2)^(n1 + n2 + 1) · (1 + F_A)
 *
 *  summed over every common ancestor A reachable by a pair of vertex-disjoint
 *  paths (disjoint except at A), where n1 / n2 are the edge counts from each
 *  parent up to A, and F_A is A's own inbreeding coefficient (computed
 *  recursively, so inbred ancestors are handled correctly).
 *
 *  Safety:
 *   - Cyclic pedigree references (data errors) are guarded both per-path
 *     (a node never revisits itself on a path) and in the F_A recursion
 *     (in-progress set breaks any cycle by returning 0).
 *   - `maxDepth` bounds traversal so a pathological graph cannot run away.
 *   - All caches (parents / paths / F) make repeated lookups O(1), so scoring
 *     many candidate males against one female stays cheap.
 *   - Result is rounded to 6 dp to tame floating-point drift.
 * ============================================================================
 */
import type { PrismaClient } from "@prisma/client";
import { roundTo } from "@/lib/biological/calculations";

// ---- Genetic-management thresholds (offspring F) --------------------------
/** F below this is acceptable (< 1/16 ≈ second cousins). */
export const INBREEDING_OK_MAX = 0.0625;
/** F at/above OK but below this warrants caution (< 1/8 ≈ first cousins). */
export const INBREEDING_CAUTION_MAX = 0.125;

export type InbreedingClass = "OK" | "CAUTION" | "BLOCKED";

/** Map an offspring F to a HUD badge class (Green / Amber / Red blocker). */
export function classifyInbreeding(f: number): InbreedingClass {
  if (f < INBREEDING_OK_MAX) return "OK";
  if (f < INBREEDING_CAUTION_MAX) return "CAUTION";
  return "BLOCKED";
}

interface Parents {
  fatherId: string | null;
  motherId: string | null;
}

interface PathInfo {
  /** Number of edges (generations) from the traversal start to this node. */
  edges: number;
  /** Every node on the path, including start and this node (disjointness check). */
  nodes: ReadonlySet<string>;
}

/**
 * Stateful engine that caches pedigree lookups across many pair evaluations.
 * Instantiate once per request and reuse for a whole candidate-male sweep.
 */
export class PedigreeEngine {
  private readonly parentsCache = new Map<string, Parents>();
  private readonly pathsCache = new Map<string, Map<string, PathInfo[]>>();
  private readonly inbreedingCache = new Map<string, number>();
  private readonly inProgress = new Set<string>();

  constructor(
    private readonly db: PrismaClient,
    private readonly maxDepth = 12,
  ) {}

  private async getParents(id: string): Promise<Parents> {
    const cached = this.parentsCache.get(id);
    if (cached) return cached;
    const bird = await this.db.bird.findUnique({
      where: { id },
      select: { fatherId: true, motherId: true },
    });
    const parents: Parents = {
      fatherId: bird?.fatherId ?? null,
      motherId: bird?.motherId ?? null,
    };
    this.parentsCache.set(id, parents);
    return parents;
  }

  /**
   * Enumerate every simple upward path from `start` (including the trivial
   * length-0 path to `start` itself, so ancestor↔descendant matings count).
   */
  private async enumeratePaths(start: string): Promise<Map<string, PathInfo[]>> {
    const cached = this.pathsCache.get(start);
    if (cached) return cached;

    const acc = new Map<string, PathInfo[]>();

    const visit = async (node: string, chain: readonly string[], edges: number): Promise<void> => {
      const nodes = new Set<string>(chain);
      nodes.add(node);

      const list = acc.get(node);
      if (list) list.push({ edges, nodes });
      else acc.set(node, [{ edges, nodes }]);

      if (edges >= this.maxDepth) return;

      const { fatherId, motherId } = await this.getParents(node);
      for (const parent of [fatherId, motherId]) {
        if (parent && !nodes.has(parent)) {
          // cycle guard: never revisit a node already on this path
          await visit(parent, [...chain, node], edges + 1);
        }
      }
    };

    await visit(start, [], 0);
    this.pathsCache.set(start, acc);
    return acc;
  }

  private disjointExcept(
    a: ReadonlySet<string>,
    b: ReadonlySet<string>,
    except: string,
  ): boolean {
    for (const n of a) {
      if (n !== except && b.has(n)) return false;
    }
    return true;
  }

  /** Coancestry (kinship) of two individuals = offspring F of their pairing. */
  async coancestry(aId: string | null, bId: string | null): Promise<number> {
    if (!aId || !bId) return 0;

    const pathsA = await this.enumeratePaths(aId);
    const pathsB = await this.enumeratePaths(bId);

    let f = 0;
    for (const [ancestor, listA] of pathsA) {
      const listB = pathsB.get(ancestor);
      if (!listB) continue;

      const fa = await this.inbreedingOf(ancestor);
      for (const pa of listA) {
        for (const pb of listB) {
          if (this.disjointExcept(pa.nodes, pb.nodes, ancestor)) {
            f += Math.pow(0.5, pa.edges + pb.edges + 1) * (1 + fa);
          }
        }
      }
    }
    return f;
  }

  /** Inbreeding coefficient of a single individual (coancestry of its parents). */
  async inbreedingOf(id: string): Promise<number> {
    const cached = this.inbreedingCache.get(id);
    if (cached !== undefined) return cached;
    if (this.inProgress.has(id)) return 0; // cycle → break with 0

    this.inProgress.add(id);
    const { fatherId, motherId } = await this.getParents(id);
    const f = fatherId && motherId ? await this.coancestry(fatherId, motherId) : 0;
    this.inProgress.delete(id);

    this.inbreedingCache.set(id, f);
    return f;
  }

  /** Rounded offspring F for an explicit male × female pairing. */
  async pairOffspringF(maleId: string, femaleId: string): Promise<number> {
    return roundTo(await this.coancestry(maleId, femaleId), 6);
  }
}

/**
 * Convenience wrapper — computes the offspring inbreeding coefficient F for a
 * single male × female pairing. For scoring many males against one female,
 * construct a {@link PedigreeEngine} once and reuse it (shared caches).
 */
export async function computeInbreedingCoefficient(
  db: PrismaClient,
  maleId: string,
  femaleId: string,
  maxDepth = 12,
): Promise<number> {
  return new PedigreeEngine(db, maxDepth).pairOffspringF(maleId, femaleId);
}
