import { describe, expect, it } from 'vitest';
import { bleedChangedPixels } from './bleed';

describe('paint edge bleed', () => {
  it('copies changed UV edge pixels into the empty gutter', () => {
    const width = 7;
    const height = 7;
    const coverage = new Uint8Array(width * height);
    for (let y = 2; y <= 4; y += 1) {
      for (let x = 2; x <= 4; x += 1) {
        coverage[y * width + x] = 255;
      }
    }
    const painted = new Uint8ClampedArray(width * height * 4);
    const committed = new Uint8ClampedArray(width * height * 4);
    for (let y = 2; y <= 4; y += 1) {
      for (let x = 2; x <= 4; x += 1) {
        const offset = (y * width + x) * 4;
        painted[offset] = 255;
        painted[offset + 3] = 255;
      }
    }
    const bounds = bleedChangedPixels(
      painted,
      committed,
      0,
      0,
      width,
      height,
      width,
      height,
      coverage,
      2
    );
    expect(bounds).toEqual({ minX: 0, minY: 0, maxX: 6, maxY: 6 });
    for (const [x, y] of [
      [1, 2],
      [0, 2],
      [5, 2],
      [6, 2],
      [2, 1],
      [3, 6],
      [0, 0],
      [6, 6]
    ]) {
      const offset = (y * width + x) * 4;
      expect(painted[offset]).toBe(255);
      expect(painted[offset + 3]).toBe(255);
    }
  });

  it('does not overwrite a different UV island', () => {
    const width = 7;
    const height = 3;
    const coverage = new Uint8Array(width * height);
    for (let x = 2; x <= 4; x += 1) {
      coverage[1 * width + x] = 255;
    }
    coverage[1 * width + 0] = 255;
    const painted = new Uint8ClampedArray(width * height * 4);
    const committed = new Uint8ClampedArray(width * height * 4);
    const target = (1 * width + 0) * 4;
    painted[target] = 10;
    painted[target + 1] = 20;
    painted[target + 2] = 30;
    painted[target + 3] = 255;
    committed[target] = 10;
    committed[target + 1] = 20;
    committed[target + 2] = 30;
    committed[target + 3] = 255;
    for (let x = 2; x <= 4; x += 1) {
      const offset = (1 * width + x) * 4;
      painted[offset] = 200;
      painted[offset + 3] = 255;
    }
    bleedChangedPixels(
      painted,
      committed,
      0,
      0,
      width,
      height,
      width,
      height,
      coverage,
      2
    );
    expect(Array.from(painted.slice(target, target + 4))).toEqual([
      10, 20, 30, 255
    ]);
    expect(painted[(1 * width + 1) * 4]).toBe(0);
  });

  it('refreshes gutter from unchanged edge pixels', () => {
    const width = 5;
    const height = 3;
    const coverage = new Uint8Array(width * height);
    for (let x = 1; x <= 3; x += 1) {
      coverage[1 * width + x] = 255;
    }
    const painted = new Uint8ClampedArray(width * height * 4);
    const committed = new Uint8ClampedArray(width * height * 4);
    for (let x = 1; x <= 3; x += 1) {
      const offset = (1 * width + x) * 4;
      painted[offset] = 255;
      painted[offset + 3] = 255;
      committed[offset] = 255;
      committed[offset + 3] = 255;
    }
    const bounds = bleedChangedPixels(
      painted,
      committed,
      0,
      0,
      width,
      height,
      width,
      height,
      coverage,
      2
    );
    expect(bounds).not.toBeNull();
    for (const [x, y] of [[0, 1], [1, 0], [2, 2], [4, 1]]) {
      const offset = (y * width + x) * 4;
      expect(painted[offset]).toBe(255);
      expect(painted[offset + 3]).toBe(255);
    }
  });

  it('propagates an erased edge as transparent gutter', () => {
    const width = 5;
    const height = 5;
    const coverage = new Uint8Array(width * height);
    for (let y = 1; y <= 3; y += 1) {
      for (let x = 1; x <= 3; x += 1) {
        coverage[y * width + x] = 255;
      }
    }
    const painted = new Uint8ClampedArray(width * height * 4);
    const committed = new Uint8ClampedArray(width * height * 4);
    for (let index = 0; index < width * height; index += 1) {
      painted[index * 4] = 0;
      committed[index * 4] = 0;
    }
    for (let y = 1; y <= 3; y += 1) {
      for (let x = 1; x <= 3; x += 1) {
        const offset = (y * width + x) * 4;
        committed[offset] = 200;
        committed[offset + 3] = 255;
        painted[offset] = 0;
        painted[offset + 3] = 0;
      }
    }
    // A stale opaque gutter from an earlier fill must be cleared with the edge.
    for (let y = 1; y <= 3; y += 1) {
      for (const x of [0, 4]) {
        const offset = (y * width + x) * 4;
        painted[offset] = 200;
        painted[offset + 3] = 255;
        committed[offset] = 200;
        committed[offset + 3] = 255;
      }
    }
    bleedChangedPixels(
      painted,
      committed,
      0,
      0,
      width,
      height,
      width,
      height,
      coverage,
      1
    );
    for (let y = 1; y <= 3; y += 1) {
      for (const x of [0, 4]) {
        const offset = (y * width + x) * 4;
        expect(painted[offset + 3]).toBe(0);
      }
    }
  });

  it('leaves a painted one-texel channel between two islands untouched', () => {
    const width = 3;
    const height = 3;
    const coverage = new Uint8Array(width * height);
    coverage[1 * width + 0] = 255;
    coverage[1 * width + 2] = 255;
    const painted = new Uint8ClampedArray(width * height * 4);
    const committed = new Uint8ClampedArray(width * height * 4);
    for (const [x, value] of [[0, 10], [2, 200]] as const) {
      const offset = (1 * width + x) * 4;
      painted[offset] = value;
      painted[offset + 3] = 255;
    }
    bleedChangedPixels(
      painted,
      committed,
      0,
      0,
      width,
      height,
      width,
      height,
      coverage,
      2
    );
    const gap = (1 * width + 1) * 4;
    expect(painted[gap]).toBe(0);
    expect(painted[gap + 3]).toBe(0);
  });

  it('lets each UV chart own its nearest gutter texels', () => {
    const width = 5;
    const height = 3;
    const coverage = new Uint8Array(width * height);
    const owners = new Uint16Array(width * height);
    coverage[1 * width + 0] = 255;
    coverage[1 * width + 4] = 255;
    owners[1 * width + 0] = 1;
    owners[1 * width + 4] = 2;
    const painted = new Uint8ClampedArray(width * height * 4);
    const committed = new Uint8ClampedArray(width * height * 4);
    for (const [x, value] of [[0, 10], [4, 200]] as const) {
      const offset = (1 * width + x) * 4;
      painted[offset] = value;
      painted[offset + 3] = 255;
    }
    bleedChangedPixels(
      painted,
      committed,
      0,
      0,
      width,
      height,
      width,
      height,
      coverage,
      2,
      owners
    );
    expect(painted[(1 * width + 1) * 4]).toBe(10);
    expect(painted[(1 * width + 2) * 4]).toBe(0);
    expect(painted[(1 * width + 3) * 4]).toBe(200);
  });

  it('mixes boundary colors at a seam corner instead of picking one side', () => {
    const width = 5;
    const height = 5;
    const coverage = new Uint8Array(width * height);
    const owners = new Uint16Array(width * height);
    for (const [x, y] of [
      [1, 1],
      [2, 1],
      [3, 1],
      [1, 2],
      [1, 3]
    ] as const) {
      coverage[y * width + x] = 255;
      owners[y * width + x] = 1;
    }
    const painted = new Uint8ClampedArray(width * height * 4);
    const committed = new Uint8ClampedArray(width * height * 4);
    for (const [x, y, value] of [
      [1, 2, 20],
      [2, 1, 220]
    ] as const) {
      const offset = (y * width + x) * 4;
      painted[offset] = value;
      painted[offset + 3] = 255;
    }
    bleedChangedPixels(
      painted,
      committed,
      0,
      0,
      width,
      height,
      width,
      height,
      coverage,
      2,
      owners
    );
    const corner = painted[(2 * width + 2) * 4];
    expect(corner).toBeGreaterThan(20);
    expect(corner).toBeLessThan(220);
  });
});
