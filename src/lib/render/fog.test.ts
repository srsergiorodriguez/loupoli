import { describe, expect, it } from 'vitest';
import { DEFAULT_FOG, fogAmount, normalizeFog } from './fog';

describe('scene fog', () => {
  it('normalizes invalid or partial settings', () => {
    expect(normalizeFog(null)).toEqual(DEFAULT_FOG);
    const fog = normalizeFog({
      enabled: true,
      color: '#abc',
      mode: 'exp2',
      near: 10,
      far: 4,
      density: 0
    });
    expect(fog.enabled).toBe(true);
    expect(fog.color).toBe(DEFAULT_FOG.color);
    expect(fog.mode).toBe('exp2');
    expect(fog.far).toBeGreaterThan(fog.near);
    expect(fog.density).toBeGreaterThan(0);
  });

  it('clamps linear and exponential distance fog', () => {
    const linear = {
      ...DEFAULT_FOG,
      enabled: true,
      mode: 'linear' as const,
      near: 5,
      far: 15
    };
    expect(fogAmount(1, linear)).toBe(0);
    expect(fogAmount(10, linear)).toBeCloseTo(0.5);
    expect(fogAmount(30, linear)).toBe(1);
    const exp = { ...DEFAULT_FOG, enabled: true, mode: 'exp2' as const, density: 0.1 };
    expect(fogAmount(10, exp)).toBeCloseTo(1 - Math.exp(-1));
    expect(fogAmount(0, exp)).toBe(0);
    expect(fogAmount(10, { ...exp, enabled: false })).toBe(0);
  });
});
