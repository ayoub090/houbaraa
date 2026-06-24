/**
 * ============================================================================
 *  DATABASE SEED  —  predictable, idempotent, production-guarded
 * ----------------------------------------------------------------------------
 *  Safety guarantees:
 *   1. Refuses to run against a production DB unless SEED_ALLOW_PRODUCTION=true
 *      (prevents accidental credential reset on a live sanctuary node).
 *   2. Every write is an upsert / skipDuplicates → re-running is a no-op.
 *   3. Default passphrases come from env; if absent, a clearly-flagged dev
 *      default is used and printed once so first login is deterministic.
 *
 *  Seeds:
 *   - One operational user per role: ADMIN, BREEDING, INCUBATION, VET.
 *   - Canonical structural blocks (default B1, B2), each with
 *     300 female cages (F001..F300) + 100 male cages (M001..M100).
 * ============================================================================
 */
import { PrismaClient, type UserRole, type CageType } from "@prisma/client";
import { hashPassword } from "../src/lib/auth/password";

const prisma = new PrismaClient();

// ---- Configuration (env-overridable for predictability) -------------------

const BLOCKS: readonly string[] = (process.env.SEED_BLOCKS ?? "B1,B2")
  .split(",")
  .map((b) => b.trim().toUpperCase())
  .filter(Boolean);

const FEMALE_CAGES = Number(process.env.SEED_FEMALE_CAGES ?? 300); // F001..F300
const MALE_CAGES = Number(process.env.SEED_MALE_CAGES ?? 100); //   M001..M100

const DEV_DEFAULT_PASSWORD = "houbara-dev-2024"; // dev-only, flagged loudly

interface SeedUser {
  username: string;
  displayName: string;
  role: UserRole;
  envKey: string;
}

const USERS: readonly SeedUser[] = [
  { username: "admin", displayName: "System Administrator", role: "ADMIN", envKey: "SEED_ADMIN_PASSWORD" },
  { username: "breeding", displayName: "Breeding Operator", role: "BREEDING", envKey: "SEED_BREEDING_PASSWORD" },
  { username: "incubation", displayName: "Incubation Technician", role: "INCUBATION", envKey: "SEED_INCUBATION_PASSWORD" },
  { username: "vet", displayName: "Veterinarian", role: "VET", envKey: "SEED_VET_PASSWORD" },
];

const pad3 = (n: number): string => String(n).padStart(3, "0");

// ---- Safety guard ---------------------------------------------------------

function assertSeedSafe(): void {
  const isProd = process.env.NODE_ENV === "production";
  const allowed = process.env.SEED_ALLOW_PRODUCTION === "true";
  if (isProd && !allowed) {
    throw new Error(
      "Refusing to seed: NODE_ENV=production. Set SEED_ALLOW_PRODUCTION=true to override.",
    );
  }
}

// ---- Seeders --------------------------------------------------------------

async function seedUsers(): Promise<void> {
  const usedDevDefault: string[] = [];

  for (const u of USERS) {
    const fromEnv = process.env[u.envKey];
    const plain = fromEnv && fromEnv.length > 0 ? fromEnv : DEV_DEFAULT_PASSWORD;
    if (!fromEnv) usedDevDefault.push(u.username);

    const passwordHash = await hashPassword(plain);

    // Idempotent: create on first run; on re-run, refresh role/displayName but
    // only reset the passphrase when one was explicitly provided via env.
    await prisma.user.upsert({
      where: { username: u.username },
      update: {
        displayName: u.displayName,
        role: u.role,
        isActive: true,
        ...(fromEnv ? { passwordHash } : {}),
      },
      create: {
        username: u.username,
        displayName: u.displayName,
        role: u.role,
        passwordHash,
        isActive: true,
        locale: "en",
      },
    });
  }

  if (usedDevDefault.length > 0) {
    console.warn(
      `⚠  Using DEV default passphrase "${DEV_DEFAULT_PASSWORD}" for: ${usedDevDefault.join(", ")}.\n` +
        "   Set SEED_<ROLE>_PASSWORD env vars before any non-dev deployment.",
    );
  }
}

async function seedBlocksAndCages(): Promise<void> {
  for (const code of BLOCKS) {
    await prisma.block.upsert({
      where: { code },
      update: { femaleRows: FEMALE_CAGES, maleRows: MALE_CAGES },
      create: { id: code, code, femaleRows: FEMALE_CAGES, maleRows: MALE_CAGES },
    });

    const cages: { id: string; blockId: string; type: CageType; index: number }[] = [];
    for (let i = 1; i <= FEMALE_CAGES; i++) {
      cages.push({ id: `${code}F${pad3(i)}`, blockId: code, type: "FEMALE", index: i });
    }
    for (let i = 1; i <= MALE_CAGES; i++) {
      cages.push({ id: `${code}M${pad3(i)}`, blockId: code, type: "MALE", index: i });
    }

    // Bulk insert; skipDuplicates keeps it idempotent across re-runs.
    const result = await prisma.cage.createMany({ data: cages, skipDuplicates: true });
    console.log(
      `  ✓ ${code}: ensured ${cages.length} cages (${FEMALE_CAGES}F + ${MALE_CAGES}M), ${result.count} new.`,
    );
  }
}

async function main(): Promise<void> {
  assertSeedSafe();
  console.log("Seeding Houbara Sanctuary database (idempotent)…");
  await seedUsers();
  await seedBlocksAndCages();
  console.log("Seed complete.");
}

main()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
