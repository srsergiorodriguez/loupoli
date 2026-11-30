import type { PaintSelectionClip } from './PaintSelection';

/** Minimal RGBA image data shared by browser ImageData and tests. */
export interface RgbaImageData {
  readonly data: Uint8ClampedArray;
}

/**
 * Restore unselected pixels in one painted preview rectangle from the
 * committed layer.
 *
 * Paint tools draw into a full scratch copy of the layer, so clipping the
 * newly painted stroke would require a second stroke buffer in every tool.
 * Restoring only unselected texels keeps the selection rule universal while
 * leaving selected pixels and the committed layer untouched.
 *
 * Coordinates are in texture space. `painted` and `committed` must describe
 * the same `width` × `height` rectangle. Returns whether anything changed.
 */
export function restoreUnselectedPixels(
  painted: RgbaImageData,
  committed: RgbaImageData,
  selection: PaintSelectionClip,
  left: number,
  top: number,
  width: number,
  height: number
): boolean {
  let changed = false;
  for (let y = 0; y < height; y += 1) {
    const rowOffset = y * width * 4;
    const maskRow = (top + y) * selection.width + left;
    for (let x = 0; x < width; x += 1) {
      const coverage = selection.data[maskRow + x];
      if (coverage >= 255) {
        continue;
      }
      const offset = rowOffset + x * 4;
      if (coverage === 0) {
        painted.data[offset] = committed.data[offset];
        painted.data[offset + 1] = committed.data[offset + 1];
        painted.data[offset + 2] = committed.data[offset + 2];
        painted.data[offset + 3] = committed.data[offset + 3];
      } else {
        const keep = coverage / 255;
        const restore = 1 - keep;
        painted.data[offset] =
          painted.data[offset] * keep + committed.data[offset] * restore;
        painted.data[offset + 1] =
          painted.data[offset + 1] * keep + committed.data[offset + 1] * restore;
        painted.data[offset + 2] =
          painted.data[offset + 2] * keep + committed.data[offset + 2] * restore;
        painted.data[offset + 3] =
          painted.data[offset + 3] * keep + committed.data[offset + 3] * restore;
      }
      changed = true;
    }
  }
  return changed;
}
