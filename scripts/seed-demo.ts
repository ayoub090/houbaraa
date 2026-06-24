/**
 * ============================================================================
 *  DEMO / TEST DATA SEED  (idempotent, dev-only)
 * ----------------------------------------------------------------------------
 *  Populates Block B1 with a hand-built pedigree + operational state so every
 *  role's "normal day" walkthrough is fully executable:
 *
 *   - A receptive female (DM-F1, cage B1F001, GRADE_2) whose compatible-male
 *     scoring spans all three classes:
 *        DM-M2 (unrelated)      → F 0%     OK     (green)
 *        DM-M3 (half-sib)       → F 12.5%  CAUTION(amber)
 *        DM-M1 (full sib)       → F 25%    BLOCKED(red)
 *        DM-SA (her father)     → F 25%    BLOCKED(red)
 *   - An inbred chick (DM-CIN, F=25%) for a striking Lineage tree.
 *   - Status-colour demos: a DEAD female (red) and a VET_CARE female (amber).
 *   - Two eggs on DM-F1 awaiting weights, dated to trigger the Saisie alerts:
 *        E2099-901  → ~12 days old (Day-10 transfer due)
 *        E2099-902  → ~22 days old (J20 window), Day-10 already optimal
 *
 *  Re-running is a no-op (deterministic DEMO-/EGG-DEMO- ids + upserts).
 * ============================================================================
 */
import { PrismaClient, type Sex, type BirdStatus, type RearingOrigin } from "@prisma/client";

const prisma = new PrismaClient();

if (process.env.NODE_ENV === "production" && process.env.SEED_ALLOW_PRODUCTION !== "true") {
  console.error("Refusing to seed demo data in production. Set SEED_ALLOW_PRODUCTION=true to override.");
  process.exit(1);
}

const DAY = 24 * 60 * 60 * 1000;
const daysAgo = (n: number): Date => new Date(Date.now() - n * DAY);

interface DemoBird {
  ring: string;
  sex: Sex;
  status: BirdStatus;
  rearing: RearingOrigin;
  fatherRing: string | null;
  motherRing: string | null;
  cageId: string | null;
}

const id = (ring: string): string => `DEMO-${ring}`;

// Order matters for FK (Restrict): grandparents → founders → gen1 → gen2.
const BIRDS: DemoBird[] = [
  // Grandparents of the SA line (enable a first-cousin CAUTION case)
  { ring: "DM-GP1", sex: "MALE", status: "ACTIVE", rearing: "PARENT_REARED", fatherRing: null, motherRing: null, cageId: null },
  { ring: "DM-GP2", sex: "FEMALE", status: "ACTIVE", rearing: "PARENT_REARED", fatherRing: null, motherRing: null, cageId: null },
  // Founders
  { ring: "DM-SA", sex: "MALE", status: "ACTIVE", rearing: "PARENT_REARED", fatherRing: "DM-GP1", motherRing: "DM-GP2", cageId: "B1M004" },
  { ring: "DM-SC", sex: "MALE", status: "ACTIVE", rearing: "PARENT_REARED", fatherRing: "DM-GP1", motherRing: "DM-GP2", cageId: null }, // full sib of SA (uncle of F1)
  { ring: "DM-DA", sex: "FEMALE", status: "ACTIVE", rearing: "PARENT_REARED", fatherRing: null, motherRing: null, cageId: null },
  { ring: "DM-DD", sex: "FEMALE", status: "ACTIVE", rearing: "PARENT_REARED", fatherRing: null, motherRing: null, cageId: null },
  { ring: "DM-SB", sex: "MALE", status: "ACTIVE", rearing: "PARENT_REARED", fatherRing: null, motherRing: null, cageId: null },
  { ring: "DM-DB", sex: "FEMALE", status: "ACTIVE", rearing: "PARENT_REARED", fatherRing: null, motherRing: null, cageId: null },
  // Generation 1
  { ring: "DM-F1", sex: "FEMALE", status: "ACTIVE", rearing: "IMPRINTED_KEEPER", fatherRing: "DM-SA", motherRing: "DM-DA", cageId: "B1F001" },
  { ring: "DM-M1", sex: "MALE", status: "ACTIVE", rearing: "IMPRINTED_KEEPER", fatherRing: "DM-SA", motherRing: "DM-DA", cageId: "B1M001" }, // full sib of F1 → F 25%
  { ring: "DM-M2", sex: "MALE", status: "ACTIVE", rearing: "IMPRINTED_KEEPER", fatherRing: "DM-SB", motherRing: "DM-DB", cageId: "B1M002" }, // unrelated → F 0%
  { ring: "DM-M3", sex: "MALE", status: "ACTIVE", rearing: "IMPRINTED_KEEPER", fatherRing: "DM-SA", motherRing: "DM-DB", cageId: "B1M003" }, // half-sib → F 12.5%
  { ring: "DM-M4", sex: "MALE", status: "ACTIVE", rearing: "IMPRINTED_KEEPER", fatherRing: "DM-SC", motherRing: "DM-DD", cageId: "B1M005" }, // first cousin → F 6.25% CAUTION
  { ring: "DM-F2", sex: "FEMALE", status: "ACTIVE", rearing: "PARENT_REARED", fatherRing: "DM-SB", motherRing: "DM-DB", cageId: "B1F002" },
  // Status-colour demos
  { ring: "DM-DX", sex: "FEMALE", status: "DEAD", rearing: "PARENT_REARED", fatherRing: null, motherRing: null, cageId: "B1F003" },
  { ring: "DM-VX", sex: "FEMALE", status: "VET_CARE", rearing: "PARENT_REARED", fatherRing: null, motherRing: null, cageId: "B1F004" },
  // Generation 2 — inbred (M1 × F1, full sibs) → own F = 0.25
  { ring: "DM-CIN", sex: "FEMALE", status: "ACTIVE", rearing: "IMPRINTED_KEEPER", fatherRing: "DM-M1", motherRing: "DM-F1", cageId: "B1F005" },
];

async function ensureBlockB1(): Promise<void> {
  await prisma.block.upsert({
    where: { code: "B1" },
    update: {},
    create: { id: "B1", code: "B1", femaleRows: 300, maleRows: 100 },
  });
  // Make sure the cages we reference exist (seed normally creates them).
  const need = BIRDS.map((b) => b.cageId).filter((c): c is string => Boolean(c));
  for (const cageId of need) {
    const isFemale = cageId.includes("F");
    const index = Number(cageId.slice(-3));
    await prisma.cage.upsert({
      where: { id: cageId },
      update: {},
      create: { id: cageId, blockId: "B1", type: isFemale ? "FEMALE" : "MALE", index },
    });
  }
}

async function upsertBirds(): Promise<void> {
  for (const b of BIRDS) {
    const data = {
      ringNumber: b.ring,
      sex: b.sex,
      status: b.status,
      rearingOrigin: b.rearing,
      ageClass: "FULL_MATURE_3_6Y" as const,
      fatherId: b.fatherRing ? id(b.fatherRing) : null,
      motherId: b.motherRing ? id(b.motherRing) : null,
      currentCageId: b.cageId,
    };
    await prisma.bird.upsert({ where: { id: id(b.ring) }, update: data, create: { id: id(b.ring), ...data } });
  }
}

async function makeReceptive(): Promise<void> {
  // DM-F1 graded GRADE_2 today (turns her cage badge blue + enables male scoring).
  await prisma.femaleReadinessLog.upsert({
    where: { id: "RL-DEMO-F1-G2" },
    update: {},
    create: {
      id: "RL-DEMO-F1-G2",
      femaleId: id("DM-F1"),
      timestamp: new Date(),
      oviductGrade: "GRADE_2_RECEPTIVE",
      recheckDelayDays: 3,
      notes: "DEMO seed: receptive female for compatible-male scoring.",
    },
  });
}

async function makeEggs(): Promise<void> {
  // E2099-901 — ~12 days old, no weights yet → Day-10 transfer due alert.
  await prisma.egg.upsert({
    where: { id: "EGG-DEMO-1" },
    // Reset to pristine state on re-run so the walkthrough starts clean.
    update: {
      weightInitialG: 100,
      weightDay10G: null,
      weightDay20G: null,
      transferDateDay10: null,
      currentStatus: "INCUBATING",
    },
    create: {
      id: "EGG-DEMO-1",
      eggCode: "E2099-901",
      femaleId: id("DM-F1"),
      layingDate: daysAgo(12),
      setOnDate: daysAgo(12),
      weightInitialG: 100,
      candlingStatus: "FERTILE",
      currentStatus: "INCUBATING",
    },
  });
  // E2099-902 — ~22 days old, Day-10 optimal (92g) → J20 window, awaiting Day-20.
  await prisma.egg.upsert({
    where: { id: "EGG-DEMO-2" },
    update: {
      weightInitialG: 100,
      weightDay10G: 92,
      weightDay20G: null,
      currentStatus: "INCUBATING",
    },
    create: {
      id: "EGG-DEMO-2",
      eggCode: "E2099-902",
      femaleId: id("DM-F1"),
      layingDate: daysAgo(22),
      setOnDate: daysAgo(22),
      transferDateDay10: daysAgo(12),
      weightInitialG: 100,
      weightDay10G: 92,
      candlingStatus: "FERTILE",
      currentStatus: "INCUBATING",
    },
  });
}

async function main(): Promise<void> {
  console.log("Seeding DEMO walkthrough data into Block B1…");
  await ensureBlockB1();
  await upsertBirds();
  await makeReceptive();
  await makeEggs();
  console.log(`  ✓ ${BIRDS.length} demo birds, 1 receptive female, 2 eggs.`);
  console.log("  ✓ Receptive female: DM-F1 (cage B1F001)");
  console.log("  ✓ Inbred chick for lineage: DM-CIN (F=25%)");
  console.log("  ✓ Demo eggs: E2099-901 (Day-10 due), E2099-902 (J20)");
}

main()
  .catch((e) => {
    console.error("Demo seed failed:", e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
