/**
 * /api/incubation/diagnostics
 *
 *  GET  ?eggId=…           → current weights + recomputed diagnostics.
 *  PATCH { eggId, weights } → updates inline weight metrics, recomputes the
 *                             Day-10 / Day-20 loss diagnostics, shifts the egg's
 *                             incubation zone (Dry/Humid), stamps the Day-10
 *                             transfer date, and emits targeted audit events
 *                             when a transfer or a Day-20 vet-isolation
 *                             threshold fires.
 *
 *  All thresholds come from the single source of truth in
 *  src/lib/biological/calculations.ts — this route never re-encodes them.
 */
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { assertRole } from "@/lib/auth/session";
import {
  evaluateDay10WeightLoss,
  evaluateDay20WeightLoss,
  type WeightLossResult,
} from "@/lib/biological/calculations";
import type { EggStatus, Prisma } from "@prisma/client";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const WRITE_INCUBATION = ["ADMIN", "INCUBATION", "VET"] as const;

const PatchSchema = z
  .object({
    eggId: z.string().min(1).max(64),
    weightInitialG: z.number().positive().max(200).nullish(),
    weightDay10G: z.number().positive().max(200).nullish(),
    weightDay20G: z.number().positive().max(200).nullish(),
  })
  .refine(
    (v) =>
      v.weightInitialG !== undefined ||
      v.weightDay10G !== undefined ||
      v.weightDay20G !== undefined,
    { message: "At least one weight field is required." },
  );

export interface DiagnosticsResponse {
  eggId: string;
  eggCode: string;
  currentStatus: EggStatus;
  weights: {
    initialG: number | null;
    day10G: number | null;
    day20G: number | null;
  };
  day10: WeightLossResult | null;
  day20: WeightLossResult | null;
  transferDateDay10: string | null;
}

function diagnose(
  initial: number | null,
  day10: number | null,
  day20: number | null,
): { day10: WeightLossResult | null; day20: WeightLossResult | null } {
  const hasInit = typeof initial === "number" && initial > 0;
  return {
    day10: hasInit && typeof day10 === "number" ? evaluateDay10WeightLoss(initial, day10) : null,
    day20: hasInit && typeof day20 === "number" ? evaluateDay20WeightLoss(initial, day20) : null,
  };
}

function unauthorized(e: unknown): NextResponse {
  const msg = (e as Error).message;
  return NextResponse.json({ error: msg }, { status: msg === "FORBIDDEN" ? 403 : 401 });
}

// ---------------------------------------------------------------------------
//  GET — read current diagnostics
// ---------------------------------------------------------------------------
export async function GET(req: NextRequest): Promise<NextResponse> {
  try {
    await assertRole(WRITE_INCUBATION);
  } catch (e) {
    return unauthorized(e);
  }

  const eggId = req.nextUrl.searchParams.get("eggId") ?? "";
  if (!z.string().min(1).max(64).safeParse(eggId).success) {
    return NextResponse.json({ error: "BAD_REQUEST" }, { status: 400 });
  }

  const egg = await prisma.egg.findUnique({
    where: { id: eggId },
    select: {
      id: true,
      eggCode: true,
      currentStatus: true,
      weightInitialG: true,
      weightDay10G: true,
      weightDay20G: true,
      transferDateDay10: true,
    },
  });
  if (!egg) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });

  const d = diagnose(egg.weightInitialG, egg.weightDay10G, egg.weightDay20G);
  const body: DiagnosticsResponse = {
    eggId: egg.id,
    eggCode: egg.eggCode,
    currentStatus: egg.currentStatus,
    weights: {
      initialG: egg.weightInitialG,
      day10G: egg.weightDay10G,
      day20G: egg.weightDay20G,
    },
    day10: d.day10,
    day20: d.day20,
    transferDateDay10: egg.transferDateDay10?.toISOString() ?? null,
  };
  return NextResponse.json(body);
}

// ---------------------------------------------------------------------------
//  PATCH — update weights + recompute + side-effects
// ---------------------------------------------------------------------------
export async function PATCH(req: NextRequest): Promise<NextResponse> {
  let actorId: string;
  try {
    const user = await assertRole(WRITE_INCUBATION);
    actorId = user.id;
  } catch (e) {
    return unauthorized(e);
  }

  const parsed = PatchSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "BAD_REQUEST" }, { status: 400 });
  }
  const { eggId, weightInitialG, weightDay10G, weightDay20G } = parsed.data;

  const egg = await prisma.egg.findUnique({
    where: { id: eggId },
    select: {
      id: true,
      eggCode: true,
      currentStatus: true,
      weightInitialG: true,
      weightDay10G: true,
      weightDay20G: true,
      transferDateDay10: true,
    },
  });
  if (!egg) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });

  // Merge incoming values over existing (undefined = leave as-is).
  const effInitial = weightInitialG === undefined ? egg.weightInitialG : weightInitialG;
  const effDay10 = weightDay10G === undefined ? egg.weightDay10G : weightDay10G;
  const effDay20 = weightDay20G === undefined ? egg.weightDay20G : weightDay20G;

  const diag = diagnose(effInitial, effDay10, effDay20);

  // Derive the next incubation zone/status from the Day-10 diagnostic.
  const day10NewlyProvided = weightDay10G !== undefined && weightDay10G !== null;
  let nextStatus: EggStatus = egg.currentStatus;
  if (diag.day10) {
    if (diag.day10.zone === "DRY") nextStatus = "DRY_AREA_TRANSFER";
    else if (diag.day10.zone === "HUMID") nextStatus = "HUMID_AREA_TRANSFER";
    else if (
      egg.currentStatus === "DRY_AREA_TRANSFER" ||
      egg.currentStatus === "HUMID_AREA_TRANSFER"
    ) {
      // Back inside the optimal band → return to standard incubation.
      nextStatus = "INCUBATING";
    }
  }

  const data: Prisma.EggUpdateInput = {
    weightInitialG: effInitial,
    weightDay10G: effDay10,
    weightDay20G: effDay20,
    currentStatus: nextStatus,
  };
  if (day10NewlyProvided && !egg.transferDateDay10) {
    data.transferDateDay10 = new Date();
  }

  const vetIsolation = diag.day20?.vetObservation === true;

  const updated = await prisma.$transaction(async (tx) => {
    const u = await tx.egg.update({ where: { id: eggId }, data });

    await tx.auditEvent.create({
      data: {
        userId: actorId,
        action: "egg.weights.update",
        entityType: "Egg",
        entityId: eggId,
        payload: {
          weightInitialG: effInitial,
          weightDay10G: effDay10,
          weightDay20G: effDay20,
          day10LossPct: diag.day10?.lossPct ?? null,
          day20LossPct: diag.day20?.lossPct ?? null,
        },
      },
    });

    if (diag.day10 && diag.day10.zone !== "OPTIMAL") {
      await tx.auditEvent.create({
        data: {
          userId: actorId,
          action: "egg.diagnostic.transfer",
          entityType: "Egg",
          entityId: eggId,
          payload: { zone: diag.day10.zone, lossPct: diag.day10.lossPct, status: nextStatus },
        },
      });
    }

    if (vetIsolation) {
      await tx.auditEvent.create({
        data: {
          userId: actorId,
          action: "egg.diagnostic.vet_isolation",
          entityType: "Egg",
          entityId: eggId,
          payload: { day20LossPct: diag.day20?.lossPct ?? null },
        },
      });
    }

    return u;
  });

  const body: DiagnosticsResponse & { vetIsolation: boolean } = {
    eggId: updated.id,
    eggCode: updated.eggCode,
    currentStatus: updated.currentStatus,
    weights: {
      initialG: updated.weightInitialG,
      day10G: updated.weightDay10G,
      day20G: updated.weightDay20G,
    },
    day10: diag.day10,
    day20: diag.day20,
    transferDateDay10: updated.transferDateDay10?.toISOString() ?? null,
    vetIsolation,
  };
  return NextResponse.json(body);
}
