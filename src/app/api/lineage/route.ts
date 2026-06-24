/**
 * GET /api/lineage?q=<ringNumber|birdId>[&depth=3]
 *
 * Resolves a bird by metal/plastic ring or UUID, then returns its recursive
 * lineage tree (default 3 generations) with per-node sex, status, age class,
 * and inbreeding coefficient F via the memoized PedigreeEngine.
 *
 * Node runtime; explicit error scoping with discrete status codes.
 */
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { assertRole } from "@/lib/auth/session";
import { buildLineageTree, resolveBirdId, type LineageNode } from "@/lib/biological/lineage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Any authenticated role may read lineage (read-only included).
const ANY_ROLE = ["ADMIN", "BREEDING", "INCUBATION", "VET", "READ_ONLY"] as const;

const QuerySchema = z.object({
  q: z.string().min(1).max(64),
  depth: z.coerce.number().int().min(1).max(5).default(3),
});

export interface LineageResponse {
  query: string;
  depth: number;
  root: LineageNode;
}

export async function GET(req: NextRequest): Promise<NextResponse> {
  // --- auth scope ---
  try {
    await assertRole(ANY_ROLE);
  } catch (e) {
    const msg = (e as Error).message;
    return NextResponse.json({ error: msg }, { status: msg === "FORBIDDEN" ? 403 : 401 });
  }

  // --- input scope ---
  const parsed = QuerySchema.safeParse({
    q: req.nextUrl.searchParams.get("q") ?? "",
    depth: req.nextUrl.searchParams.get("depth") ?? undefined,
  });
  if (!parsed.success) {
    return NextResponse.json({ error: "BAD_REQUEST" }, { status: 400 });
  }
  const { q, depth } = parsed.data;

  // --- resolution + build scope ---
  try {
    const rootId = await resolveBirdId(prisma, q);
    if (!rootId) {
      return NextResponse.json({ error: "BIRD_NOT_FOUND", query: q }, { status: 404 });
    }

    const root = await buildLineageTree(prisma, rootId, depth);
    if (!root) {
      return NextResponse.json({ error: "BIRD_NOT_FOUND", query: q }, { status: 404 });
    }

    const body: LineageResponse = { query: q, depth, root };
    return NextResponse.json(body);
  } catch (err) {
    console.error("lineage build failed:", err);
    return NextResponse.json({ error: "LINEAGE_BUILD_FAILED" }, { status: 500 });
  }
}
