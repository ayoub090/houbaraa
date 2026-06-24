/**
 * POST /api/readiness
 * Records a FemaleReadinessLog. Auto-triggers a veterinary referral when the
 * female has been GRADE_0_CLOSED on 3 consecutive checks (this one included),
 * or when `forceVetReferral` is sent. On referral the bird flips to VET_CARE.
 */
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { assertRole } from "@/lib/auth/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const WRITE_BREEDING = ["ADMIN", "BREEDING", "VET"] as const;

const BodySchema = z.object({
  femaleId: z.string().min(1).max(64),
  grade: z.enum(["GRADE_0_CLOSED", "GRADE_1_TRANSITION", "GRADE_2_RECEPTIVE"]),
  notes: z.string().max(500).optional(),
  recheckDelayDays: z.number().int().min(1).max(60).optional(),
  forceVetReferral: z.boolean().optional(),
});

export async function POST(req: NextRequest): Promise<NextResponse> {
  let actorId: string;
  try {
    const user = await assertRole(WRITE_BREEDING);
    actorId = user.id;
  } catch (e) {
    const status = (e as Error).message === "FORBIDDEN" ? 403 : 401;
    return NextResponse.json({ error: (e as Error).message }, { status });
  }

  const body = await req.json().catch(() => null);
  const parsed = BodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "BAD_REQUEST" }, { status: 400 });
  }
  const { femaleId, grade, notes, recheckDelayDays, forceVetReferral } = parsed.data;

  const female = await prisma.bird.findUnique({
    where: { id: femaleId },
    select: { id: true, sex: true },
  });
  if (!female || female.sex !== "FEMALE") {
    return NextResponse.json({ error: "FEMALE_NOT_FOUND" }, { status: 404 });
  }

  // Two most recent prior checks → 3-consecutive-Grade-0 detection.
  const priorTwo = await prisma.femaleReadinessLog.findMany({
    where: { femaleId },
    orderBy: { timestamp: "desc" },
    take: 2,
    select: { oviductGrade: true },
  });

  const twoPriorGrade0 =
    priorTwo.length === 2 &&
    priorTwo.every((l) => l.oviductGrade === "GRADE_0_CLOSED");
  const vetReferralTriggered =
    Boolean(forceVetReferral) || (grade === "GRADE_0_CLOSED" && twoPriorGrade0);

  // Grade 2 rechecks sooner (3d); closed/transition default to 3d unless given.
  const delay = recheckDelayDays ?? 3;

  const log = await prisma.$transaction(async (tx) => {
    const created = await tx.femaleReadinessLog.create({
      data: {
        femaleId,
        oviductGrade: grade,
        notes,
        recheckDelayDays: delay,
        vetReferralTriggered,
      },
    });

    if (vetReferralTriggered) {
      await tx.bird.update({ where: { id: femaleId }, data: { status: "VET_CARE" } });
    }

    await tx.auditEvent.create({
      data: {
        userId: actorId,
        action: "readiness.record",
        entityType: "FemaleReadinessLog",
        entityId: created.id,
        payload: { femaleId, grade, vetReferralTriggered },
      },
    });

    return created;
  });

  return NextResponse.json({ ok: true, log, vetReferralTriggered });
}
