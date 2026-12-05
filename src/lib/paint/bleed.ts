/** Integer texture-pixel gutter width copied from painted UV edges. */
export interface PaintBleedContext {
  readonly pixels: number;
  /** UV coverage for every mesh bound to the active texture. */
  readonly coverage: Uint8Array;
}

/** Texture-space bounds of the pixels written by an edge bleed. */
export interface PaintBleedBounds {
  readonly minX: number;
  readonly minY: number;
  readonly maxX: number;
  readonly maxY: number;
}

/**
 * Extend pixels changed by one paint gesture into empty UV gutter.
 *
 * A texture atlas is clipped exactly to its UV faces. Without a gutter,
 * filtering at a chart edge samples transparent or neighboring pixels and
 * produces a visible seam. This dilation is intentionally limited to pixels
 * outside the full asset UV coverage, so it cannot overwrite another island or
 * cross a paint-selection boundary inside a face.
 *
 * `painted` and `committed` describe the same `width` × `height` rectangle at
 * `(left, top)` in a `textureWidth` × `textureHeight` texture. The caller must
 * expand that rectangle by at least `pixels` so the entire gutter is writable.
 * Returns the bounds actually written, or null when no edge had gutter.
 */
export function bleedChangedPixels(
  painted: Uint8ClampedArray,
  committed: Uint8ClampedArray,
  left: number,
  top: number,
  width: number,
  height: number,
  textureWidth: number,
  textureHeight: number,
  coverage: Uint8Array,
  pixels: number
): PaintBleedBounds | null {
  const passes = Math.max(0, Math.floor(pixels));
  if (
    passes === 0 ||
    width <= 0 ||
    height <= 0 ||
    painted.length < width * height * 4 ||
    committed.length < width * height * 4 ||
    coverage.length < textureWidth * textureHeight
  ) {
    return null;
  }

  const visited = new Uint8Array(width * height);
  let current: number[] = [];
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  const offset = (x: number, y: number): number => (y * width + x) * 4;
  const covered = (x: number, y: number): boolean =>
    coverage[(top + y) * textureWidth + left + x] !== 0;
  const copy = (fromX: number, fromY: number, toX: number, toY: number): void => {
    const from = offset(fromX, fromY);
    const to = offset(toX, toY);
    painted[to] = painted[from];
    painted[to + 1] = painted[from + 1];
    painted[to + 2] = painted[from + 2];
    painted[to + 3] = painted[from + 3];
  };

  // A one-texel channel with coverage on both sides belongs to two islands.
  // Leave it untouched rather than choosing a winner by scan order.
  const contested = (x: number, y: number): boolean =>
    (x > 0 &&
      x + 1 < width &&
      covered(x - 1, y) &&
      covered(x + 1, y)) ||
    (y > 0 &&
      y + 1 < height &&
      covered(x, y - 1) &&
      covered(x, y + 1));

  // Refresh every covered boundary pixel in the dirty rectangle. Changed
  // pixels seed first, then unchanged edges fill only untouched gutter. A
  // one-texel channel between islands is skipped rather than picking a side.
  const seedBoundary = (changedOnly: boolean): void => {
    for (let y = 0; y < height; y += 1) {
      const textureY = top + y;
      if (textureY < 0 || textureY >= textureHeight) {
        continue;
      }
      for (let x = 0; x < width; x += 1) {
        const textureX = left + x;
        if (textureX < 0 || textureX >= textureWidth || !covered(x, y)) {
          continue;
        }
        if (changedOnly) {
          const at = offset(x, y);
          if (
            painted[at] === committed[at] &&
            painted[at + 1] === committed[at + 1] &&
            painted[at + 2] === committed[at + 2] &&
            painted[at + 3] === committed[at + 3]
          ) {
            continue;
          }
        }
        for (let oy = -1; oy <= 1; oy += 1) {
          const ny = y + oy;
          if (ny < 0 || ny >= height) {
            continue;
          }
          for (let ox = -1; ox <= 1; ox += 1) {
            const nx = x + ox;
            if (
              nx < 0 ||
              nx >= width ||
              (ox === 0 && oy === 0) ||
              covered(nx, ny)
            ) {
              continue;
            }
            const target = ny * width + nx;
            if (visited[target] !== 0 || contested(nx, ny)) {
              continue;
            }
            visited[target] = 1;
            copy(x, y, nx, ny);
            current.push(target);
            minX = Math.min(minX, left + nx);
            minY = Math.min(minY, top + ny);
            maxX = Math.max(maxX, left + nx);
            maxY = Math.max(maxY, top + ny);
          }
        }
      }
    }
  };
  seedBoundary(true);
  seedBoundary(false);

  for (let depth = 1; depth < passes && current.length > 0; depth += 1) {
    const next: number[] = [];
    for (const source of current) {
      const sx = source % width;
      const sy = Math.floor(source / width);
      for (let oy = -1; oy <= 1; oy += 1) {
        const ny = sy + oy;
        if (ny < 0 || ny >= height) {
          continue;
        }
        for (let ox = -1; ox <= 1; ox += 1) {
          const nx = sx + ox;
          if (
            nx < 0 ||
            nx >= width ||
            (ox === 0 && oy === 0) ||
            covered(nx, ny)
          ) {
            continue;
          }
          const target = ny * width + nx;
          if (visited[target] !== 0 || contested(nx, ny)) {
            continue;
          }
          visited[target] = 1;
          copy(sx, sy, nx, ny);
          next.push(target);
          minX = Math.min(minX, left + nx);
          minY = Math.min(minY, top + ny);
          maxX = Math.max(maxX, left + nx);
          maxY = Math.max(maxY, top + ny);
        }
      }
    }
    current = next;
  }

  if (!Number.isFinite(minX)) {
    return null;
  }
  return { minX, minY, maxX, maxY };
}
