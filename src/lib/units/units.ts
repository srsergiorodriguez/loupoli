/** User-facing metric length units supported by the project unit system. */
export type LengthUnit = 'm' | 'cm' | 'mm';

/** Canonical length of one scene unit in meters. */
export const SCENE_UNIT_METERS = 1;

/** Default project display unit. */
export const DEFAULT_LENGTH_UNIT: LengthUnit = 'm';

/** Selectable metric units in display order. */
export const LENGTH_UNITS: readonly LengthUnit[] = ['m', 'cm', 'mm'];

/** Meters represented by one unit of each supported display unit. */
export const LENGTH_UNIT_METERS: Readonly<Record<LengthUnit, number>> = {
  m: 1,
  cm: 0.01,
  mm: 0.001
};

/** Short unit label shown in numeric fields. */
export const LENGTH_UNIT_LABELS: Readonly<Record<LengthUnit, string>> = {
  m: 'm',
  cm: 'cm',
  mm: 'mm'
};

/** Validate an untrusted length-unit string. */
export function isLengthUnit(value: unknown): value is LengthUnit {
  return value === 'm' || value === 'cm' || value === 'mm';
}

/** Normalize an optional length unit to the meter default. */
export function normalizeLengthUnit(value: unknown): LengthUnit {
  return isLengthUnit(value) ? value : DEFAULT_LENGTH_UNIT;
}

/** Convert internal scene meters into the selected display unit. */
export function fromMeters(meters: number, unit: LengthUnit): number {
  return meters / LENGTH_UNIT_METERS[unit];
}

/** Convert a user-entered display value back into internal scene meters. */
export function toMeters(value: number, unit: LengthUnit): number {
  return value * LENGTH_UNIT_METERS[unit];
}

/** Convert between two display units without changing physical length. */
export function convertLength(
  value: number,
  from: LengthUnit,
  to: LengthUnit
): number {
  return fromMeters(toMeters(value, from), to);
}

/** Default display decimal places for each unit (roughly sub-millimeter). */
export function lengthUnitPrecision(unit: LengthUnit): number {
  return unit === 'm' ? 3 : unit === 'cm' ? 2 : 1;
}

/** Enough decimals to keep a minimum positive length visible in display units. */
export function lengthPrecisionForMinimum(
  minimumMeters: number,
  unit: LengthUnit
): number {
  const base = lengthUnitPrecision(unit);
  if (!Number.isFinite(minimumMeters) || minimumMeters <= 0) {
    return base;
  }
  const displayMinimum = fromMeters(minimumMeters, unit);
  if (!Number.isFinite(displayMinimum) || displayMinimum <= 0) {
    return base;
  }
  return Math.max(
    base,
    Math.min(8, Math.ceil(-Math.log10(displayMinimum)))
  );
}

/** Convert an internal step in meters into a display step. */
export function lengthDisplayStep(
  stepMeters: number,
  unit: LengthUnit
): number {
  return fromMeters(stepMeters, unit);
}

/** Conversion factor from internal meters to an OBJ export unit. */
export function lengthExportScale(unit: LengthUnit): number {
  return 1 / LENGTH_UNIT_METERS[unit];
}

/** Format a physical length for a static readout. */
export function formatLength(
  meters: number,
  unit: LengthUnit,
  precision = lengthUnitPrecision(unit)
): string {
  return fromMeters(meters, unit).toFixed(precision);
}
