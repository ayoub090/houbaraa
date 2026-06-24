/**
 * POST /api/breeding/egg
 * Logs a laying event: assigns a canonical yearly egg code ("E2024-042"),
 * and computes assumed paternity via Last-Male-Precedence over the female's
 * inseminations relative to the laying time.
 */
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { assertRole } from "@/lib/auth/session";
import { buildEggCode, yearBounds } from "@/lib/codes/egg-code";
import {
  assignLastMalePrecedence,
  type InseminationRecord,
} from "@/lib/biological/calculations";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const WRITE_BREEDING = ["ADMIN", "BREEDING", "VET"] as const;

const BodySchema = z.object({
  femaleId: z.string().min(1).max(64),
  layingDate: z.string().datetime().optional(), // ISO; defaults to now
  shellQuality: z
    .enum(["GOOD", "SMALL_EGG", "HARD_SHELL", "ROUGH_SHELL", "WHITE_COLOUR"])
    .optional(),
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
  const { femaleId, shellQuality } = parsed.data;
  const layingDate = parsed.data.layingDate ? new Date(parsed.data.layingDate) : new Date();

  const female = await prisma.bird.findUnique({
    where: { id: femaleId },
    select: { id: true, sex: true },
  });
  if (!female || female.sex !== "FEMALE") {
    return NextResponse.json({ error: "FEMALE_NOT_FOUND" }, { status: 404 });
  }

  // Last-Male-Precedence over this female's inseminations (male via ejaculate).
  const inseminations = await prisma.inseminationEvent.findMany({
    where: { femaleId },
    select: { timestamp: true, ejaculate: { select: { maleId: true } } },
  });
  const records: InseminationRecord[] = inseminations.map((i) => ({
    maleId: i.ejaculate.maleId,
    timestampMs: i.timestamp.getTime(),
  }));
  const paternity = assignLastMalePrecedence(records, layingDate.getTime());

  const { start, end } = yearBounds(layingDate.getUTCFullYear());

  // Transaction: derive the yearly sequence and insert atomically.
  const egg = await prisma.$transaction(async (tx) => {
    const countThisYear = await tx.egg.count({
      where: { layingDate: { gte: start, lt: end } },
    });
    const eggCode = buildEggCode(layingDate, countThisYear + 1);

    const created = await tx.egg.create({
      data: {
        eggCode,
        femaleId,
        assumedPaternalId: paternity.assumedPaternalId,
        multiplePaternityRisk: paternity.multiplePaternityRisk,
        layingDate,
        setOnDate: layingDate,
        shellQuality,
        candlingStatus: "PENDING",
        currentStatus: "INCUBATING",
        sourceToken: "EGG",
      },
    });

    await tx.auditEvent.create({
      data: {
        userId: actorId,
        action: "egg.lay",
        entityType: "Egg",
        entityId: created.id,
        payload: {
          eggCode,
          assumedPaternalId: paternity.assumedPaternalId,
          multiplePaternityRisk: paternity.multiplePaternityRisk,
          competingMaleIds: paternity.competingMaleIds,
        },
      },
    });

    return created;
  });

  return NextResponse.json({ ok: true, egg, paternity });
}
