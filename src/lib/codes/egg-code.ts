/**
 * Egg-code parsing / formatting.  Canonical form: "E{YYYY}-{seq}" → "E2024-042".
 * The sequence is a yearly running counter (zero-padded to ≥3 digits) derived
 * from the laying date + per-year egg count at insert time.
 */

export interface ParsedEggCode {
  year: number;
  sequence: number;
}

const EGG_CODE_RE = /^E(\d{4})-(\d{1,5})$/i;

/** Build a canonical egg code from a laying date and a yearly sequence number. */
export function buildEggCode(layingDate: Date, sequence: number): string {
  const year = layingDate.getUTCFullYear();
  return `E${year}-${String(sequence).padStart(3, "0")}`;
}

/** Parse a canonical egg code. Returns null when the input is malformed. */
export function parseEggCode(code: string): ParsedEggCode | null {
  const m = EGG_CODE_RE.exec(code.trim());
  if (!m) return null;
  const [, yearRaw, seqRaw] = m;
  if (!yearRaw || !seqRaw) return null;
  return { year: Number.parseInt(yearRaw, 10), sequence: Number.parseInt(seqRaw, 10) };
}

/** UTC [start, end) bounds for a calendar year (for yearly sequence counting). */
export function yearBounds(year: number): { start: Date; end: Date } {
  return {
    start: new Date(Date.UTC(year, 0, 1)),
    end: new Date(Date.UTC(year + 1, 0, 1)),
  };
}
