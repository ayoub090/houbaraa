/**
 * ============================================================================
 *  CHART2024.xlsx PRODUCTION IMPORTER  (full body — no truncations)
 * ----------------------------------------------------------------------------
 *  Source shape (sheet "Feuil1"):
 *    - A header row holds dates across columns (the breeding calendar).
 *    - Each data row = one cage timeline: [cageLabel, ringNumber, ...dated cells].
 *    - Each dated cell carries an event token:
 *        LOOKED → readiness check     FINS/INS → insemination
 *        W/w    → recheck / hold      FEGG/EGG → egg laid
 *
 *  Pipeline:
 *    1. Stream row arrays from xlsx (header:1).
 *    2. Resolve each cage label via the certified `normalizeCageCode`
 *       ("FC2,1" → Block "B2", Cage "B2F001"; 3-digit pad).
 *    3. Derive deterministic entities (idempotent ids) for:
 *         Block · Cage · Bird · FemaleReadinessLog · Egg
 *    4. Assign a Last-Male-Precedence *fallback* to each egg: CHART carries no
 *       male identity, so paternity is left null and `multiplePaternityRisk` is
 *       set when ≥2 inseminations fall inside the 48 h displacement window
 *       before laying (the certified LMP window constant).
 *    5. Persist with chunked `createMany({ skipDuplicates: true })` so a 50k-row
 *       sheet never queues thousands of statements against the pool, and every
 *       re-run is a no-op (deterministic ids + unique keys).
 *
 *  Determinism note: import-generated egg codes use the form
 *  `E{YYYY}-{cageIndex}-{MMDD}[-n]` (stable across re-runs). Operational eggs
 *  created in the UI use the yearly running-sequence form `E{YYYY}-{seq}`.
 *  Both satisfy the unique constraint.
 * ============================================================================
 */
import * as XLSX from "xlsx";
import { prisma } from "@/lib/db";
import { BreedingEventToken, type Prisma } from "@prisma/client";
import { LMP_WINDOW_HOURS } from "@/lib/biological/calculations";

// ---------------------------------------------------------------------------
//  1. CANONICAL CAGE-CODE NORMALIZATION RESOLVER  (certified)
// ---------------------------------------------------------------------------
//  Sheet → Canonical
//    FC{block},{n}  →  Block "B{block}"  ·  Cage "B{block}F{nnn}"
//    MC{block},{n}  →  Block "B{block}"  ·  Cage "B{block}M{nnn}"

export type CanonicalCageType = "FEMALE" | "MALE";

export interface NormalizedCage {
  blockId: string; // "B2"
  blockNumber: number; // 2
  cageId: string; // "B2F001"
  cageNumber: number; // 1
  type: CanonicalCageType;
  raw: string; // original label, for audit
}

const CAGE_RE = /^\s*(FC|MC)\s*(\d+)\s*[,\-]\s*(\d+)\s*$/i;
const pad3 = (n: number): string => String(n).padStart(3, "0");
const pad2 = (n: number): string => String(n).padStart(2, "0");

export function normalizeCageCode(raw: unknown): NormalizedCage | null {
  if (typeof raw !== "string") return null;
  const m = CAGE_RE.exec(raw);
  if (!m) return null;

  const [, prefixRaw, blockRaw, cageRaw] = m;
  if (!prefixRaw || !blockRaw || !cageRaw) return null;
  const prefix = prefixRaw.toUpperCase();
  const blockNumber = Number.parseInt(blockRaw, 10);
  const cageNumber = Number.parseInt(cageRaw, 10);
  if (!Number.isInteger(blockNumber) || !Number.isInteger(cageNumber)) return null;

  const type: CanonicalCageType = prefix === "FC" ? "FEMALE" : "MALE";
  const sexLetter = type === "FEMALE" ? "F" : "M";
  const blockId = `B${blockNumber}`;

  return {
    blockId,
    blockNumber,
    cageId: `${blockId}${sexLetter}${pad3(cageNumber)}`,
    cageNumber,
    type,
    raw,
  };
}

// ---------------------------------------------------------------------------
//  2. EVENT-TOKEN CLASSIFIER
// ---------------------------------------------------------------------------

export function classifyToken(cell: unknown): BreedingEventToken | null {
  if (typeof cell !== "string") return null;
  switch (cell.trim().toUpperCase()) {
    case "LOOKED":
      return BreedingEventToken.LOOKED;
    case "FINS":
      return BreedingEventToken.FINS;
    case "INS":
      return BreedingEventToken.INS;
    case "W":
      return BreedingEventToken.WAIT;
    case "FEGG":
      return BreedingEventToken.FEGG;
    case "EGG":
      return BreedingEventToken.EGG;
    default:
      return null;
  }
}

// ---------------------------------------------------------------------------
//  3. PARSE — stream row arrays into flat event intents
// ---------------------------------------------------------------------------

export interface CageEventIntent {
  cage: NormalizedCage;
  ringNumber: string;
  token: BreedingEventToken;
  date: Date;
}

/** Excel serial date → JS Date (1900 date system, UTC midnight). */
function excelSerialToDate(serial: number): Date {
  return new Date(Math.round((serial - 25569) * 86_400_000));
}

function coerceDate(v: unknown): Date | null {
  if (v instanceof Date) return v;
  if (typeof v === "number" && Number.isFinite(v)) return excelSerialToDate(v);
  if (typeof v === "string") {
    const d = new Date(v);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return null;
}

export function parseChartWorkbook(
  filePath: string,
  opts: { sheet?: string; headerRowIndex?: number } = {},
): CageEventIntent[] {
  // Header row (0-based) holds the breeding-calendar dates; data begins below.
  // CHART2024 "Feuil1": KPIs occupy rows 0–7, the column header is row 8.
  const { sheet = "Feuil1", headerRowIndex = 8 } = opts;
  const wb = XLSX.readFile(filePath, { cellDates: true });
  const ws = wb.Sheets[sheet];
  if (!ws) throw new Error(`Sheet "${sheet}" not found in ${filePath}`);

  // blankrows:true preserves worksheet-row alignment so headerRowIndex is exact
  // (the sheet has empty spacer rows above the data we must NOT collapse).
  const grid = XLSX.utils.sheet_to_json<unknown[]>(ws, {
    header: 1,
    blankrows: true,
    defval: null,
  });

  const headerRow = grid[headerRowIndex] ?? [];
  const columnDates = new Map<number, Date>();
  for (let c = 2; c < headerRow.length; c++) {
    const d = coerceDate(headerRow[c]);
    if (d) columnDates.set(c, d);
  }

  const intents: CageEventIntent[] = [];
  for (let r = headerRowIndex + 1; r < grid.length; r++) {
    const row = grid[r];
    if (!row) continue;

    const cage = normalizeCageCode(row[0]);
    if (!cage) continue; // skip totals / blank / malformed rows
    const ringNumber = row[1] != null ? String(row[1]).trim() : "";

    for (const [col, date] of columnDates) {
      const token = classifyToken(row[col]);
      if (token) intents.push({ cage, ringNumber, token, date });
    }
  }
  return intents;
}

// ---------------------------------------------------------------------------
//  4. DERIVE ENTITIES (deterministic ids → idempotent)
// ---------------------------------------------------------------------------

const READINESS_TOKENS = new Set<BreedingEventToken>([
  BreedingEventToken.LOOKED,
  BreedingEventToken.WAIT,
]);
const INSEMINATION_TOKENS = new Set<BreedingEventToken>([
  BreedingEventToken.FINS,
  BreedingEventToken.INS,
]);
const EGG_TOKENS = new Set<BreedingEventToken>([
  BreedingEventToken.FEGG,
  BreedingEventToken.EGG,
]);

const LMP_WINDOW_MS = LMP_WINDOW_HOURS * 60 * 60 * 1000;

const birdId = (ring: string): string => `BRD-${ring}`;
const mmdd = (d: Date): string => `${pad2(d.getUTCMonth() + 1)}${pad2(d.getUTCDate())}`;

/** Map an imported token to an oviduct grade (CHART does not capture grade). */
function readinessGrade(token: BreedingEventToken): Prisma.FemaleReadinessLogCreateManyInput["oviductGrade"] {
  return token === BreedingEventToken.WAIT ? "GRADE_1_TRANSITION" : "GRADE_0_CLOSED";
}

export interface DerivedEntities {
  birds: Prisma.BirdCreateManyInput[];
  readiness: Prisma.FemaleReadinessLogCreateManyInput[];
  eggs: Prisma.EggCreateManyInput[];
  stats: {
    intents: number;
    birds: number;
    inseminationsDetected: number;
    readiness: number;
    eggs: number;
    skippedNoRing: number;
  };
}

export function deriveEntities(intents: CageEventIntent[]): DerivedEntities {
  // --- Birds: dedupe by ring (first cage wins) and guard unique cage assignment.
  const birdByRing = new Map<string, Prisma.BirdCreateManyInput>();
  const claimedCages = new Set<string>();
  for (const i of intents) {
    if (!i.ringNumber) continue;
    if (birdByRing.has(i.ringNumber)) continue;
    const cageId = claimedCages.has(i.cage.cageId) ? null : i.cage.cageId;
    if (cageId) claimedCages.add(cageId);
    birdByRing.set(i.ringNumber, {
      id: birdId(i.ringNumber),
      ringNumber: i.ringNumber,
      sex: i.cage.type, // FEMALE / MALE from cage type
      status: "ACTIVE",
      // CHART carries neither rearing origin nor exact age — import defaults.
      rearingOrigin: "PARENT_REARED",
      ageClass: "FULL_MATURE_3_6Y",
      currentCageId: cageId,
    });
  }

  // --- Per-female insemination timeline (for the LMP fallback window).
  const inseminationDatesByRing = new Map<string, number[]>();
  let inseminationsDetected = 0;
  for (const i of intents) {
    if (!i.ringNumber || !INSEMINATION_TOKENS.has(i.token)) continue;
    inseminationsDetected++;
    const list = inseminationDatesByRing.get(i.ringNumber) ?? [];
    list.push(i.date.getTime());
    inseminationDatesByRing.set(i.ringNumber, list);
  }
  for (const list of inseminationDatesByRing.values()) list.sort((a, b) => a - b);

  // --- Readiness logs.
  const readiness: Prisma.FemaleReadinessLogCreateManyInput[] = [];
  // --- Eggs (with deterministic, collision-suffixed codes).
  const eggs: Prisma.EggCreateManyInput[] = [];
  const usedEggCodes = new Set<string>();
  let skippedNoRing = 0;

  // Stable ordering so collision suffixes are deterministic across re-runs.
  const ordered = [...intents].sort((a, b) => a.date.getTime() - b.date.getTime());

  for (const i of ordered) {
    const bird = i.ringNumber ? birdByRing.get(i.ringNumber) : undefined;
    if (!bird) {
      if (READINESS_TOKENS.has(i.token) || EGG_TOKENS.has(i.token)) skippedNoRing++;
      continue;
    }
    const fid = bird.id!;

    if (READINESS_TOKENS.has(i.token) && bird.sex === "FEMALE") {
      readiness.push({
        id: `RL-${fid}-${i.date.getTime()}-${i.token}`,
        femaleId: fid,
        timestamp: i.date,
        oviductGrade: readinessGrade(i.token),
        recheckDelayDays: 3,
        vetReferralTriggered: false,
        sourceToken: i.token,
        notes: `CHART2024 import · ${i.cage.raw} · token ${i.token}`,
      });
    }

    if (EGG_TOKENS.has(i.token) && bird.sex === "FEMALE") {
      // LMP fallback: count inseminations within 48h before laying.
      const layMs = i.date.getTime();
      const insems = inseminationDatesByRing.get(i.ringNumber) ?? [];
      const inWindow = insems.filter((t) => t < layMs && t >= layMs - LMP_WINDOW_MS).length;
      const multiplePaternityRisk = inWindow >= 2;

      // Deterministic, collision-suffixed egg code.
      const base = `E${i.date.getUTCFullYear()}-${pad3(i.cage.cageNumber)}-${mmdd(i.date)}`;
      let code = base;
      let n = 2;
      while (usedEggCodes.has(code)) code = `${base}-${n++}`;
      usedEggCodes.add(code);

      eggs.push({
        id: `EG-${code}`,
        eggCode: code,
        femaleId: fid,
        assumedPaternalId: null, // unknown from CHART; resolved by semen/AI log
        multiplePaternityRisk,
        layingDate: i.date,
        setOnDate: i.date,
        candlingStatus: "PENDING",
        currentStatus: "INCUBATING",
        sourceToken: i.token,
      });
    }
  }

  return {
    birds: [...birdByRing.values()],
    readiness,
    eggs,
    stats: {
      intents: intents.length,
      birds: birdByRing.size,
      inseminationsDetected,
      readiness: readiness.length,
      eggs: eggs.length,
      skippedNoRing,
    },
  };
}

// ---------------------------------------------------------------------------
//  5. PERSIST — chunked createMany (pool-safe, idempotent)
// ---------------------------------------------------------------------------

const CHUNK = 500;

/** Ensure Block + Cage rows for the full cage set. Idempotent, bulk-inserted. */
export async function ensureBlocksAndCages(
  cages: Iterable<NormalizedCage>,
): Promise<{ blocks: number; cagesInserted: number }> {
  const byCage = new Map<string, NormalizedCage>();
  for (const c of cages) byCage.set(c.cageId, c);

  const blockIds = [...new Set([...byCage.values()].map((c) => c.blockId))];
  for (const blockId of blockIds) {
    await prisma.block.upsert({
      where: { code: blockId },
      update: {},
      create: { id: blockId, code: blockId },
    });
  }

  const rows: Prisma.CageCreateManyInput[] = [...byCage.values()].map((c) => ({
    id: c.cageId,
    blockId: c.blockId,
    type: c.type,
    index: c.cageNumber,
  }));

  let inserted = 0;
  for (let i = 0; i < rows.length; i += CHUNK) {
    const res = await prisma.cage.createMany({
      data: rows.slice(i, i + CHUNK),
      skipDuplicates: true,
    });
    inserted += res.count;
  }
  return { blocks: blockIds.length, cagesInserted: inserted };
}

async function insertBirds(rows: Prisma.BirdCreateManyInput[]): Promise<number> {
  let n = 0;
  for (let i = 0; i < rows.length; i += CHUNK) {
    const res = await prisma.bird.createMany({
      data: rows.slice(i, i + CHUNK),
      skipDuplicates: true,
    });
    n += res.count;
  }
  return n;
}

async function insertReadiness(
  rows: Prisma.FemaleReadinessLogCreateManyInput[],
): Promise<number> {
  let n = 0;
  for (let i = 0; i < rows.length; i += CHUNK) {
    const res = await prisma.femaleReadinessLog.createMany({
      data: rows.slice(i, i + CHUNK),
      skipDuplicates: true,
    });
    n += res.count;
  }
  return n;
}

async function insertEggs(rows: Prisma.EggCreateManyInput[]): Promise<number> {
  let n = 0;
  for (let i = 0; i < rows.length; i += CHUNK) {
    const res = await prisma.egg.createMany({
      data: rows.slice(i, i + CHUNK),
      skipDuplicates: true,
    });
    n += res.count;
  }
  return n;
}

// ---------------------------------------------------------------------------
//  6. ENTRYPOINT
// ---------------------------------------------------------------------------

async function main(): Promise<void> {
  const file = process.argv[2] ?? "CHART2024.xlsx";
  console.log(`▶ Importing CHART workbook: ${file}`);

  const intents = parseChartWorkbook(file);
  const uniqueCages = new Map<string, NormalizedCage>();
  for (const i of intents) uniqueCages.set(i.cage.cageId, i.cage);

  // Order matters for FKs: Block/Cage → Bird → Readiness/Egg.
  const cageRes = await ensureBlocksAndCages(uniqueCages.values());
  console.log(`  ✓ blocks=${cageRes.blocks} · cages +${cageRes.cagesInserted} new`);

  const derived = deriveEntities(intents);
  const birds = await insertBirds(derived.birds);
  const reads = await insertReadiness(derived.readiness);
  const eggs = await insertEggs(derived.eggs);

  console.log("  ✓ ingest complete:");
  console.table({
    eventIntents: derived.stats.intents,
    cagesParsed: uniqueCages.size,
    birds: `${birds} new / ${derived.stats.birds} derived`,
    inseminationsDetected: derived.stats.inseminationsDetected,
    readinessLogs: `${reads} new / ${derived.stats.readiness} derived`,
    eggs: `${eggs} new / ${derived.stats.eggs} derived`,
    skippedNoRing: derived.stats.skippedNoRing,
  });

  await prisma.$disconnect();
}

// Run only when invoked directly (not when imported by tests).
if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, "/"))) {
  main().catch(async (err) => {
    console.error("✗ Import failed:", err);
    await prisma.$disconnect();
    process.exit(1);
  });
}
