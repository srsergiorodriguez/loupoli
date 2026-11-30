import { describe, expect, it } from 'vitest';
import {
  convertLength,
  formatLength,
  fromMeters,
  isLengthUnit,
  lengthDisplayStep,
  lengthExportScale,
  lengthPrecisionForMinimum,
  lengthUnitPrecision,
  normalizeLengthUnit,
  toMeters
} from './units';

describe('unit conversion', () => {
  it('uses one scene unit as one meter', () => {
    expect(fromMeters(10, 'cm')).toBeCloseTo(1000);
    expect(toMeters(1000, 'cm')).toBeCloseTo(10);
    expect(toMeters(100, 'cm')).toBeCloseTo(1);
    expect(toMeters(10, 'mm')).toBeCloseTo(0.01);
  });

  it('converts 10 cm to 0.1 scene units', () => {
    expect(toMeters(10, 'cm')).toBeCloseTo(0.1);
    expect(formatLength(0.1, 'm')).toBe('0.100');
    expect(formatLength(0.1, 'cm')).toBe('10.00');
    expect(formatLength(0.1, 'mm')).toBe('100.0');
  });

  it('converts steps and exports without losing physical length', () => {
    expect(lengthDisplayStep(0.01, 'cm')).toBeCloseTo(1);
    expect(lengthDisplayStep(0.01, 'mm')).toBeCloseTo(10);
    expect(lengthExportScale('cm')).toBe(100);
    expect(lengthExportScale('mm')).toBe(1000);
    expect(convertLength(100, 'cm', 'm')).toBeCloseTo(1);
  });

  it('validates and normalizes units', () => {
    expect(isLengthUnit('cm')).toBe(true);
    expect(isLengthUnit('ft')).toBe(false);
    expect(normalizeLengthUnit('mm')).toBe('mm');
    expect(normalizeLengthUnit('inches')).toBe('m');
    expect(lengthUnitPrecision('m')).toBe(3);
    expect(lengthUnitPrecision('cm')).toBe(2);
    expect(lengthUnitPrecision('mm')).toBe(1);
    expect(lengthPrecisionForMinimum(0.000001, 'm')).toBe(6);
    expect(lengthPrecisionForMinimum(0.000001, 'cm')).toBe(4);
    expect(lengthPrecisionForMinimum(0.000001, 'mm')).toBe(3);
    expect(lengthPrecisionForMinimum(0, 'cm')).toBe(2);
  });
});
