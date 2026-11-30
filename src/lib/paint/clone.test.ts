import { describe, expect, it } from 'vitest';
import { cloneSourceDrawOrigin } from './clone';

describe('cloneSourceDrawOrigin', () => {
  it('places the source texel that feeds the destination origin at 0,0', () => {
    const regionX = 100;
    const regionY = 40;
    const offsetX = 30;
    const offsetY = -8;
    const origin = cloneSourceDrawOrigin(
      offsetX,
      offsetY,
      regionX,
      regionY
    );
    // Destination (100, 40) samples source (70, 48); that source texel must
    // land at the top-left of the region-sized scratch canvas.
    const sourceX = regionX - offsetX;
    const sourceY = regionY - offsetY;
    expect({ x: sourceX + origin.x, y: sourceY + origin.y }).toEqual({
      x: 0,
      y: 0
    });
  });

  it('handles negative offsets without changing sign', () => {
    expect(cloneSourceDrawOrigin(-20, -30, 5, 7)).toEqual({
      x: -25,
      y: -37
    });
  });
});
