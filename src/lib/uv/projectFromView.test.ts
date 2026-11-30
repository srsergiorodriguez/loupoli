import { describe, expect, it } from 'vitest';
import { fitProjectedUvs } from './projectFromView';

describe('project from view UV fit', () => {
  it('fills the long screen axis and centers the short axis', () => {
    const uvs = fitProjectedUvs(
      new Map([
        [0, { x: 0, y: 0 }],
        [1, { x: 200, y: 0 }],
        [2, { x: 200, y: 100 }],
        [3, { x: 0, y: 100 }]
      ])
    );
    expect(uvs.get(0)).toEqual([0, 0.75]);
    expect(uvs.get(1)).toEqual([1, 0.75]);
    expect(uvs.get(2)).toEqual([1, 0.25]);
    expect(uvs.get(3)).toEqual([0, 0.25]);
  });

  it('flips screen Y into UV V', () => {
    const uvs = fitProjectedUvs(
      new Map([
        [0, { x: 10, y: 10 }],
        [1, { x: 10, y: 110 }]
      ])
    );
    expect(uvs.get(0)?.[1]).toBeGreaterThan(uvs.get(1)?.[1] ?? 0);
    expect(uvs.get(0)?.[0]).toBeCloseTo(uvs.get(1)?.[0] ?? 0, 7);
  });

  it('returns an empty map for no points', () => {
    expect(fitProjectedUvs(new Map()).size).toBe(0);
  });
});
