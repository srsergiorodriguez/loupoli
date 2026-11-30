import { describe, expect, it } from 'vitest';
import { formatAnimationDuration } from './formatDuration';

describe('formatAnimationDuration', () => {
  it('formats short animation durations in seconds', () => {
    expect(formatAnimationDuration(0)).toBe('0.0s');
    expect(formatAnimationDuration(2)).toBe('2.0s');
    expect(formatAnimationDuration(2.25)).toBe('2.3s');
  });

  it('formats long durations as minutes and seconds', () => {
    expect(formatAnimationDuration(62.4)).toBe('1:02.4');
    expect(formatAnimationDuration(120)).toBe('2:00.0');
  });

  it('handles non-finite and negative values', () => {
    expect(formatAnimationDuration(Number.NaN)).toBe('0.0s');
    expect(formatAnimationDuration(-2)).toBe('0.0s');
  });
});
