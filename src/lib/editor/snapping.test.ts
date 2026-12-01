import { describe, expect, it } from 'vitest';
import {
  acceptsSnapKind,
  nearestPointOnSegment2D,
  snapKindBias
} from './snapping';

describe('geometry snapping helpers', () => {
  it('finds the closest point on a segment', () => {
    expect(nearestPointOnSegment2D(5, 4, 0, 0, 10, 0)).toEqual({
      t: 0.5,
      distance: 4
    });
    expect(nearestPointOnSegment2D(-3, 0, 0, 0, 10, 0)).toEqual({
      t: 0,
      distance: 3
    });
  });

  it('filters specific kinds and prioritizes vertices', () => {
    expect(acceptsSnapKind('vertex', 'auto')).toBe(true);
    expect(acceptsSnapKind('edge', 'vertex')).toBe(false);
    expect(snapKindBias('vertex')).toBeLessThan(snapKindBias('edge'));
  });
});
