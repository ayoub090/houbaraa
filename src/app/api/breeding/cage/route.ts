/**
 * GET /api/breeding/cage?cageId=B2F001
 * Returns the cage, its current bird, and recent operational history
 * (readiness logs + eggs) for the CageActionModal.
 */
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { assertRole } from "@/lib/auth/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const WRITE_BREEDING = ["ADMIN", "BREEDING", "VET"] as const;
const QuerySchema = z.object({ cageId: z.string().min(1).max(32) });

export async function GET(req: NextRequest): Promise<NextResponse> {
  try {
    await assertRole(WRITE_BREEDING);
  } catch (e) {
    const status = (e as Error).message === "FORBIDDEN" ? 403 : 401;
    return NextResponse.json({ error: (e as Error).message }, { status });
  }

  const parsed = QuerySchema.safeParse({
    cageId: req.nextUrl.searchParams.get("cageId") ?? "",
  });
  if (!parsed.success) {
    return NextResponse.json({ error: "BAD_REQUEST" }, { status: 400 });
  }

  const cage = await prisma.cage.findUnique({
    where: { id: parsed.data.cageId },
    include: {
      currentBird: {
        select: {
          id: true,
          ringNumber: true,
          sex: true,
          status: true,
          ageClass: true,
          rearingOrigin: true,
          inbreedingCoefficient: true,
        },
      },
    },
  });

  if (!cage) {
    return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  }

  const birdId = cage.currentBird?.id;
  const [readinessLogs, eggs] = birdId
    ? await Promise.all([
        prisma.femaleReadinessLog.findMany({
          where: { femaleId: birdId },
          orderBy: { timestamp: "desc" },
          take: 8,
          select: {
            id: true,
            timestamp: true,
            oviductGrade: true,
            recheckDelayDays: true,
            vetReferralTriggered: true,
            notes: true,
          },
        }),
        prisma.egg.findMany({
          where: { femaleId: birdId },
          orderBy: { layingDate: "desc" },
          take: 8,
          select: {
            id: true,
            eggCode: true,
            layingDate: true,
            currentStatus: true,
            candlingStatus: true,
            multiplePaternityRisk: true,
          },
        }),
      ])
    : [[], []];

  return NextResponse.json({
    cage: { id: cage.id, type: cage.type, index: cage.index, status: cage.status },
    bird: cage.currentBird,
    readinessLogs,
    eggs,
  });
}
