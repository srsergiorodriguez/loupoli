import { describe, expect, it } from 'vitest';
import { restoreUnselectedPixels } from './selectionClip';

function rgba(...values: number[]): Uint8ClampedArray {
  return new Uint8ClampedArray(values);
}

describe('restoreUnselectedPixels', () => {
  it('restores committed pixels outside a binary selection', () => {
    const painted = { data: rgba(255, 0, 0, 255, 255, 0, 0, 255) };
    const committed = { data: rgba(0, 0, 0, 255, 0, 0, 0, 255) };
    const selection = {
      width: 2,
      height: 1,
      data: new Uint8Array([255, 0])
    };
    const changed = restoreUnselectedPixels(
      painted,
      committed,
      selection,
      0,
      0,
      2,
      1
    );
    expect(changed).toBe(true);
    expect(Array.from(painted.data)).toEqual([255, 0, 0, 255, 0, 0, 0, 255]);
  });

  it('blends partial mask coverage and leaves fully selected pixels alone', () => {
    const painted = { data: rgba(255, 0, 0, 255, 255, 0, 0, 255) };
    const committed = { data: rgba(0, 0, 0, 255, 0, 0, 0, 255) };
    const selection = {
      width: 2,
      height: 1,
      data: new Uint8Array([255, 128])
    };
    restoreUnselectedPixels(painted, committed, selection, 0, 0, 2, 1);
    expect(Array.from(painted.data)).toEqual([
      255, 0, 0, 255, 128, 0, 0, 255
    ]);
  });

  it('does nothing when every pixel is selected', () => {
    const painted = { data: rgba(255, 0, 0, 255) };
    const committed = { data: rgba(0, 0, 0, 255) };
    const selection = {
      width: 1,
      height: 1,
      data: new Uint8Array([255])
    };
    expect(
      restoreUnselectedPixels(painted, committed, selection, 0, 0, 1, 1)
    ).toBe(false);
    expect(Array.from(painted.data)).toEqual([255, 0, 0, 255]);
  });
});
