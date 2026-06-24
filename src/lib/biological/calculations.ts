/**
 * ============================================================================
 *  AFRICAN HOUBARA SANCTUARY — CORE BIOLOGICAL CALCULATION UTILITIES
 * ----------------------------------------------------------------------------
 *  Pure, isolated, deterministic functions. No I/O, no Date.now(), no DB.
 *  Every numeric return is explicitly rounded; callers persist the result.
 *
 *  Covered:
 *   1. Lake 7.1 volumetric dilution (target 10M sperm in a 60 µL dose)
 *   2. Day-10 / Day-20 incubation weight-loss diagnostics
 *   3. Last-Male-Precedence (LMP) paternity assignment
 * ============================================================================
 */

// ---------------------------------------------------------------------------
//  Constants (single source of truth — never inline magic numbers)
// ---------------------------------------------------------------------------

/** Target dose delivered to each female (µL). */
export const STANDARD_DOSE_UL = 60 as const;

/** Sperm required per dose (millions). 10M sperm in 60 µL. */
export const TARGET_SPERM_MILLION_PER_DOSE = 10 as const;

/**
 * Concentration threshold (million/mL) above which dilution is required.
 * Derived: to put 10M sperm in 60 µL you need 166.67 million/mL.
 *   10e6 sperm / 0.060 mL = 166.67e6 /mL.
 */
export const CONCENTRATION_THRESHOLD_MILLION_ML = 166.67 as const;

/** Lake 7.1 diluent identifier (for labelling / audit). */
export const DILUENT_NAME = "Lake 7.1" as const;

/** Day-10 expected proportional weight loss bounds. */
export const DAY10_LOSS_MIN_PCT = 6 as const;
export const DAY10_LOSS_MAX_PCT = 9 as const;

/** Day-20 expected cumulative proportional weight loss bounds. */
export const DAY20_LOSS_MIN_PCT = 12 as const;
export const DAY20_LOSS_MAX_PCT = 16 as const;

/** LMP sperm-displacement window (hours) and dominant-male probability. */
export const LMP_WINDOW_HOURS = 48 as const;
export const LMP_LAST_MALE_PROBABILITY = 0.7 as const;

// ---------------------------------------------------------------------------
//  Rounding helpers — explicit, deterministic floating-point control
// ---------------------------------------------------------------------------

/**
 * Round to `digits` decimal places using a stable, half-up strategy that
 * avoids the classic binary-float artefacts (e.g. 1.005 → 1.01, not 1.00).
 */
export function roundTo(value: number, digits: number): number {
  if (!Number.isFinite(value)) return NaN;
  const factor = 10 ** digits;
  // Epsilon nudge defeats representation error before truncation.
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

/** µL are dispensed by micropipette — 2 decimals is the practical precision. */
export const roundUl = (v: number): number => roundTo(v, 2);

/** Percentages reported to 2 decimals for the ledger badges. */
export const roundPct = (v: number): number => roundTo(v, 2);

// ===========================================================================
//  1. LAKE 7.1 VOLUMETRIC DILUTION
// ===========================================================================

export interface SemenSample {
  /** Raw ejaculate volume (µL). */
  readonly volumeUl: number;
  /** Measured concentration (million sperm / mL). */
  readonly concentrationMillionMl: number;
  /** True if feces / urates / blood present. Locks the sample. */
  readonly contaminationFlag?: boolean;
}

export type DilutionDirective =
  | "DILUTE" // add Lake 7.1
  | "USE_UNDILUTED" // low-quality male, below threshold
  | "LOCKED_CONTAMINATED"; // contamination → unusable, do not inseminate

export interface DilutionResult {
  /** Volume of Lake 7.1 diluent to add (µL), rounded to 2dp. */
  readonly diluentToAddUl: number;
  /** Total volume after dilution (ejaculate + diluent), µL. */
  readonly finalVolumeUl: number;
  /** Machine directive for the LIMS workflow. */
  readonly directive: DilutionDirective;
  /** Human-facing flag for the HUD (en key). */
  readonly flag: string;
  /** True when the sample must not be used at all. */
  readonly locked: boolean;
}

/**
 * Compute the Lake 7.1 diluent volume required to deliver
 * TARGET_SPERM_MILLION_PER_DOSE sperm in a STANDARD_DOSE_UL dose.
 *
 *   If C > 166.67  → V_ext = V_ejac * (C / 166.67 - 1)
 *   If C ≤ 166.67  → V_ext = 0, flag "USE UNDILUTED (Low Quality male)"
 *   If contaminated → V_ext = 0, sample LOCKED.
 */
export function computeLake71Dilution(sample: SemenSample): DilutionResult {
  const { volumeUl, concentrationMillionMl, contaminationFlag = false } = sample;

  if (contaminationFlag) {
    return {
      diluentToAddUl: 0,
      finalVolumeUl: roundUl(volumeUl),
      directive: "LOCKED_CONTAMINATED",
      flag: "CONTAMINATED — sample locked, do not inseminate",
      locked: true,
    };
  }

  if (!(concentrationMillionMl > CONCENTRATION_THRESHOLD_MILLION_ML)) {
    return {
      diluentToAddUl: 0,
      finalVolumeUl: roundUl(volumeUl),
      directive: "USE_UNDILUTED",
      flag: "USE UNDILUTED (Low Quality male)",
      locked: false,
    };
  }

  const diluentRaw =
    volumeUl * (concentrationMillionMl / CONCENTRATION_THRESHOLD_MILLION_ML - 1);
  const diluentToAddUl = roundUl(diluentRaw);

  return {
    diluentToAddUl,
    finalVolumeUl: roundUl(volumeUl + diluentToAddUl),
    directive: "DILUTE",
    flag: `Add ${diluentToAddUl} µL ${DILUENT_NAME}`,
    locked: false,
  };
}

// ===========================================================================
//  2. DAY-10 / DAY-20 WEIGHT-LOSS DIAGNOSTICS
// ===========================================================================

export type IncubatorZone = "DRY" | "HUMID" | "OPTIMAL";

export interface WeightLossResult {
  /** Proportional loss versus initial weight (%), rounded to 2dp. */
  readonly lossPct: number;
  /** Recommended incubator zone for the badge. */
  readonly zone: IncubatorZone;
  /** True when the value sits inside the optimal band. */
  readonly inOptimalBand: boolean;
  /** True when the reading warrants close veterinary observation. */
  readonly vetObservation: boolean;
  /** Human-facing flag for the HUD. */
  readonly flag: string;
}

/** Shared loss computation: (initial - current) / initial * 100. */
function proportionalLossPct(initialG: number, currentG: number): number {
  if (!(initialG > 0)) return NaN;
  return roundPct(((initialG - currentG) / initialG) * 100);
}

/**
 * Day-10 diagnostic.
 *   loss < 6%  → "Transfer to DRY INCUBATOR AREA"
 *   loss > 9%  → "Transfer to HUMID INCUBATOR AREA"
 *   else       → OPTIMAL
 */
export function evaluateDay10WeightLoss(
  initialG: number,
  day10G: number,
): WeightLossResult {
  const lossPct = proportionalLossPct(initialG, day10G);

  if (lossPct < DAY10_LOSS_MIN_PCT) {
    return {
      lossPct,
      zone: "DRY",
      inOptimalBand: false,
      vetObservation: false,
      flag: "Transfer to DRY INCUBATOR AREA",
    };
  }
  if (lossPct > DAY10_LOSS_MAX_PCT) {
    return {
      lossPct,
      zone: "HUMID",
      inOptimalBand: false,
      vetObservation: false,
      flag: "Transfer to HUMID INCUBATOR AREA",
    };
  }
  return {
    lossPct,
    zone: "OPTIMAL",
    inOptimalBand: true,
    vetObservation: false,
    flag: "Optimal — hold position",
  };
}

/**
 * Day-20 cumulative diagnostic.
 *   loss outside [12%, 16%] → "Close Veterinary Observation flag"
 */
export function evaluateDay20WeightLoss(
  initialG: number,
  day20G: number,
): WeightLossResult {
  const lossPct = proportionalLossPct(initialG, day20G);
  const outOfBand =
    lossPct < DAY20_LOSS_MIN_PCT || lossPct > DAY20_LOSS_MAX_PCT;

  return {
    lossPct,
    zone: outOfBand ? (lossPct < DAY20_LOSS_MIN_PCT ? "DRY" : "HUMID") : "OPTIMAL",
    inOptimalBand: !outOfBand,
    vetObservation: outOfBand,
    flag: outOfBand
      ? "Close Veterinary Observation flag"
      : "Optimal cumulative loss",
  };
}

// ===========================================================================
//  3. LAST-MALE-PRECEDENCE (LMP) PATERNITY ASSIGNMENT
// ===========================================================================

export interface InseminationRecord {
  readonly maleId: string;
  /** Insemination time as epoch milliseconds (UTC). */
  readonly timestampMs: number;
}

export interface PaternityAssignment {
  /** Assumed sire by Last-Male-Precedence. Null when no inseminations exist. */
  readonly assumedPaternalId: string | null;
  /** True when ≥2 distinct males fall inside the 48h window. */
  readonly multiplePaternityRisk: boolean;
  /** Modelled probability the assumed sire is the true sire. */
  readonly assignedProbability: number;
  /** Distinct males competing inside the displacement window. */
  readonly competingMaleIds: readonly string[];
}

/**
 * Assign assumed paternity for an egg under Last-Male-Precedence.
 *
 * Among inseminations occurring within LMP_WINDOW_HOURS *before* the laying
 * event, the LAST male is assumed sire (sperm displacement in the Sperm
 * Storage Tubules). If two or more *distinct* males contributed inside that
 * window, `multiplePaternityRisk` is set and probability drops to 0.7.
 *
 * @param inseminations  All inseminations for this female (any order).
 * @param layingTimestampMs  Laying time (epoch ms). Inseminations at/after
 *                           this instant are ignored.
 */
export function assignLastMalePrecedence(
  inseminations: readonly InseminationRecord[],
  layingTimestampMs: number,
): PaternityAssignment {
  const windowMs = LMP_WINDOW_HOURS * 60 * 60 * 1000;
  const earliest = layingTimestampMs - windowMs;

  // Keep only inseminations strictly before laying and within the window.
  const inWindow = inseminations
    .filter((r) => r.timestampMs < layingTimestampMs && r.timestampMs >= earliest)
    .sort((a, b) => a.timestampMs - b.timestampMs);

  if (inWindow.length === 0) {
    // Fall back to the single most-recent insemination before laying, if any.
    const priors = inseminations
      .filter((r) => r.timestampMs < layingTimestampMs)
      .sort((a, b) => a.timestampMs - b.timestampMs);
    const last = priors.at(-1) ?? null;
    return {
      assumedPaternalId: last?.maleId ?? null,
      multiplePaternityRisk: false,
      assignedProbability: last ? 1 : 0,
      competingMaleIds: last ? [last.maleId] : [],
    };
  }

  const competingMaleIds = [...new Set(inWindow.map((r) => r.maleId))];
  const lastMaleId = inWindow.at(-1)!.maleId;
  const multiple = competingMaleIds.length >= 2;

  return {
    assumedPaternalId: lastMaleId,
    multiplePaternityRisk: multiple,
    assignedProbability: multiple ? LMP_LAST_MALE_PROBABILITY : 1,
    competingMaleIds,
  };
}

// ===========================================================================
//  Convenience: derived alert helpers for the Saisie HUD feed
// ===========================================================================

/** Whole days elapsed between two epoch-ms instants (floor). */
export function daysBetween(fromMs: number, toMs: number): number {
  return Math.floor((toMs - fromMs) / (24 * 60 * 60 * 1000));
}

/** True when an egg is due for its Day-10 transfer (age ≥ 10 days). */
export function isDueForDay10(layingMs: number, nowMs: number): boolean {
  return daysBetween(layingMs, nowMs) >= 10;
}

/** True when an egg is inside the J20 hatching window (age ≥ 20 days). */
export function isInHatchWindowJ20(layingMs: number, nowMs: number): boolean {
  return daysBetween(layingMs, nowMs) >= 20;
}
