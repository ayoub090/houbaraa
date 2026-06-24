/**
 * Live Alert Feed selectors for the Saisie HUD.
 *
 * Pulls minimal columns from Postgres, then derives operational alerts with the
 * pure biology utilities (single source of truth for the thresholds). Lists are
 * capped for the dense feed; totals reflect the full count.
 */
import "server-only";
import { prisma } from "@/lib/db";
import {
  evaluateDay10WeightLoss,
  daysBetween,
  type IncubatorZone,
} from "@/lib/biological/calculations";

const LIST_CAP = 8;
const DAY = 24 * 60 * 60 * 1000;

export interface Day10DueItem {
  eggCode: string;
  ageDays: number;
}

export interface WeightDeviationItem {
  eggCode: string;
  lossPct: number;
  zone: Exclude<IncubatorZone, "OPTIMAL">;
}

export interface J20Item {
  eggCode: string;
  ageDays: number;
}

export interface AlertFeed {
  generatedAtMs: number;
  day10Due: { total: number; items: Day10DueItem[] };
  weightDeviations: { total: number; items: WeightDeviationItem[] };
  j20Window: { total: number; items: J20Item[] };
}

export async function getAlertFeed(nowMs: number = Date.now()): Promise<AlertFeed> {
  const tenDaysAgo = new Date(nowMs - 10 * DAY);
  const twentyDaysAgo = new Date(nowMs - 20 * DAY);

  const [day10Rows, deviationRows, j20Rows] = await Promise.all([
    // 1) Day-10 transfers due: incubating, ≥10 days old, not yet transferred.
    prisma.egg.findMany({
      where: {
        currentStatus: "INCUBATING",
        transferDateDay10: null,
        layingDate: { lte: tenDaysAgo },
      },
      select: { eggCode: true, layingDate: true },
      orderBy: { layingDate: "asc" },
    }),

    // 2) Weight-loss deviations: both weights present; classify in-memory.
    prisma.egg.findMany({
      where: {
        currentStatus: { in: ["INCUBATING", "DRY_AREA_TRANSFER", "HUMID_AREA_TRANSFER"] },
        weightInitialG: { not: null },
        weightDay10G: { not: null },
      },
      select: { eggCode: true, weightInitialG: true, weightDay10G: true },
      orderBy: { updatedAt: "desc" },
    }),

    // 3) J20 hatching window: ≥20 days old, not yet hatched/discarded.
    prisma.egg.findMany({
      where: {
        currentStatus: {
          in: ["INCUBATING", "DRY_AREA_TRANSFER", "HUMID_AREA_TRANSFER", "TRANSFERRED_TO_HATCHER"],
        },
        layingDate: { lte: twentyDaysAgo },
      },
      select: { eggCode: true, layingDate: true },
      orderBy: { layingDate: "asc" },
    }),
  ]);

  // ---- 1. Day-10 due -------------------------------------------------------
  const day10Items: Day10DueItem[] = day10Rows.map((e) => ({
    eggCode: e.eggCode,
    ageDays: daysBetween(e.layingDate.getTime(), nowMs),
  }));

  // ---- 2. Weight deviations (zone !== OPTIMAL) -----------------------------
  const deviationItems: WeightDeviationItem[] = [];
  for (const e of deviationRows) {
    const res = evaluateDay10WeightLoss(e.weightInitialG!, e.weightDay10G!);
    if (res.zone !== "OPTIMAL") {
      deviationItems.push({ eggCode: e.eggCode, lossPct: res.lossPct, zone: res.zone });
    }
  }

  // ---- 3. J20 window -------------------------------------------------------
  const j20Items: J20Item[] = j20Rows.map((e) => ({
    eggCode: e.eggCode,
    ageDays: daysBetween(e.layingDate.getTime(), nowMs),
  }));

  return {
    generatedAtMs: nowMs,
    day10Due: { total: day10Items.length, items: day10Items.slice(0, LIST_CAP) },
    weightDeviations: {
      total: deviationItems.length,
      items: deviationItems.slice(0, LIST_CAP),
    },
    j20Window: { total: j20Items.length, items: j20Items.slice(0, LIST_CAP) },
  };
}
