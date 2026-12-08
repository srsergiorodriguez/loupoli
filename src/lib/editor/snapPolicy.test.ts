import { describe, expect, it } from 'vitest';
import { SnapPolicy } from './snapPolicy';

const policy = (enabled = true): SnapPolicy =>
  new SnapPolicy({
    enabled,
    worldStep: 0.1,
    uvStep: 0.01,
    rotationStep: 15,
    scaleStep: 0.1
  });

describe('SnapPolicy', () => {
  it('leaves pointer values exact when snapping is disabled', () => {
    const off = policy(false);
    expect(off.world(0.137)).toBe(0.137);
    expect(off.worldPoint({ x: 0.137, y: -1.234, z: 2.71 })).toEqual({
      x: 0.137,
      y: -1.234,
      z: 2.71
    });
    expect(off.uv(0.137)).toBe(0.137);
    expect(off.rotation(Math.PI / 7)).toBe(Math.PI / 7);
    expect(off.scale(1.37)).toBe(1.37);
    expect(off.texel(12.4)).toBe(12.4);
    expect(off.action('extrude', 0.137)).toBe(0.137);
  });

  it('uses independent world, UV, rotation, scale, and texel steps', () => {
    const on = policy();
    expect(on.world(0.137)).toBeCloseTo(0.1);
    const point = on.worldPoint({ x: 0.137, y: -1.234, z: 2.71 });
    expect(point.x).toBeCloseTo(0.1);
    expect(point.y).toBeCloseTo(-1.2);
    expect(point.z).toBeCloseTo(2.7);
    expect(on.uv(0.137)).toBeCloseTo(0.14);
    expect(on.rotation(Math.PI / 10)).toBeCloseTo((15 * Math.PI) / 180);
    expect(on.scale(1.37)).toBeCloseTo(1.4);
    expect(on.texel(12.4)).toBe(12);
    expect(on.texel(12.6)).toBe(13);
    expect(on.action('extrude', 0.137)).toBeCloseTo(0.1);
    expect(on.action('inset', 0.137)).toBeCloseTo(0.15);
  });
});
