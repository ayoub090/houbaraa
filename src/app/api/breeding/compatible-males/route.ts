/**
 * GET /api/breeding/compatible-males?femaleId=<uuid>
 * Returns ACTIVE males scored against the female by Wright's offspring F,
 * sorted ascending (least inbred first) with a Green/Amber/Red classification.
 * Used when a female is graded GRADE_2_RECEPTIVE.
 */
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { assertRole } from "@/lib/auth/session";
import {
  PedigreeEngine,
  classifyInbreeding,
  type InbreedingClass,
} from "@/lib/biological/pedigree";
import { roundTo } from "@/lib/biological/calculations";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const WRITE_BREEDING = ["ADMIN", "BREEDING", "VET"] as const;
// Bird.id is a String PK (uuid by default, but importer/demo use stable ids).
const QuerySchema = z.object({ femaleId: z.string().min(1).max(64) });

export interface CompatibleMale {
  id: string;
  ringNumber: string;
  cageId: string | null;
  ageClass: string;
  inbreedingF: number; // offspring F for this pairing (0..1)
  inbreedingPct: number; // F × 100, 2 dp
  classification: InbreedingClass;
}

export async function GET(req: NextRequest): Promise<NextResponse> {
  try {
    await assertRole(WRITE_BREEDING);
  } catch (e) {
    const status = (e as Error).message === "FORBIDDEN" ? 403 : 401;
    return NextResponse.json({ error: (e as Error).message }, { status });
  }

  const parsed = QuerySchema.safeParse({
    femaleId: req.nextUrl.searchParams.get("femaleId") ?? "",
  });
  if (!parsed.success) {
    return NextResponse.json({ error: "BAD_REQUEST" }, { status: 400 });
  }
  const { femaleId } = parsed.data;

  const female = await prisma.bird.findUnique({
    where: { id: femaleId },
    select: { id: true, sex: true },
  });
  if (!female || female.sex !== "FEMALE") {
    return NextResponse.json({ error: "FEMALE_NOT_FOUND" }, { status: 404 });
  }

  const males = await prisma.bird.findMany({
    where: { sex: "MALE", status: "ACTIVE" },
    select: { id: true, ringNumber: true, currentCageId: true, ageClass: true },
  });

  // One engine for the whole sweep → female pedigree paths cached once.
  const engine = new PedigreeEngine(prisma);

  const scored: CompatibleMale[] = [];
  for (const m of males) {
    const f = await engine.pairOffspringF(m.id, femaleId);
    scored.push({
      id: m.id,
      ringNumber: m.ringNumber,
      cageId: m.currentCageId,
      ageClass: m.ageClass,
      inbreedingF: f,
      inbreedingPct: roundTo(f * 100, 2),
      classification: classifyInbreeding(f),
    });
  }

  scored.sort((a, b) => a.inbreedingF - b.inbreedingF);
  return NextResponse.json({ femaleId, count: scored.length, males: scored });
}
