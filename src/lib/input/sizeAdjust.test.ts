import { describe, expect, it } from 'vitest';
import { acceleratedSizeStep } from './sizeAdjust';

describe('held brush-size acceleration', () => {
  it('starts precise and doubles in groups of four repeats', () => {
    expect(acceleratedSizeStep(0)).toBe(1);
    expect(acceleratedSizeStep(3)).toBe(1);
    expect(acceleratedSizeStep(4)).toBe(2);
    expect(acceleratedSizeStep(8)).toBe(4);
    expect(acceleratedSizeStep(12)).toBe(8);
    expect(acceleratedSizeStep(16)).toBe(16);
  });

  it('caps the step and tolerates invalid repeat counts', () => {
    expect(acceleratedSizeStep(20)).toBe(32);
    expect(acceleratedSizeStep(100)).toBe(32);
    expect(acceleratedSizeStep(-4)).toBe(1);
    expect(acceleratedSizeStep(Number.NaN)).toBe(1);
  });
});
