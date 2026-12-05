import { describe, expect, it } from 'vitest';
import { snapActionAmount } from './actionSnapping';

describe('snapActionAmount', () => {
  it('leaves values untouched when snapping is off', () => {
    expect(snapActionAmount('extrude', 0.137, false, 0.1)).toBe(0.137);
  });

  it('snaps world-space actions to the grid step', () => {
    expect(snapActionAmount('extrude', 0.137, true, 0.1)).toBeCloseTo(0.1);
    expect(snapActionAmount('bevel', 0.26, true, 0.05)).toBeCloseTo(0.25);
  });

  it('snaps normalized actions to five percent', () => {
    expect(snapActionAmount('inset', 0.137, true, 0.1)).toBeCloseTo(0.15);
    expect(snapActionAmount('loop-cut', 0.42, true, 0.1)).toBeCloseTo(0.4);
    expect(snapActionAmount('loop-slide', 0.58, true, 0.1)).toBeCloseTo(0.6);
  });
});
