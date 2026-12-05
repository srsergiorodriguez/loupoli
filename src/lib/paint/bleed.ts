/** Integer texture-pixel gutter width copied from painted UV edges. */
export interface PaintBleedContext {
  readonly pixels: number;
  /** UV coverage for every mesh bound to the active texture. */
  readonly coverage: Uint8Array;
  /** UV chart ownership per texel, or null for owner-agnostic dilation. */
  readonly owners?: Uint16Array | null;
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
  pixels: number,
  owners: Uint16Array | null = null
): PaintBleedBounds | null {
  const passes = Math.max(0, Math.floor(pixels));
  if (
    passes === 0 ||
    width <= 0 ||
    height <= 0 ||
    painted.length < width * height * 4 ||
    committed.length < width * height * 4 ||
    coverage.length < textureWidth * textureHeight ||
    (owners !== null && owners.length < textureWidth * textureHeight)
  ) {
    return null;
  }

  const visited = new Uint8Array(width * height);
  let current: number[] = [];
  let currentOwners: number[] = [];
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  const offset = (x: number, y: number): number => (y * width + x) * 4;
  const covered = (x: number, y: number): boolean =>
    coverage[(top + y) * textureWidth + left + x] !== 0;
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

  const isBoundary = (x: number, y: number): boolean =>
    (x > 0 && !covered(x - 1, y)) ||
    (x + 1 < width && !covered(x + 1, y)) ||
    (y > 0 && !covered(x, y - 1)) ||
    (y + 1 < height && !covered(x, y + 1));

  const boundaryDirection = (x: number, y: number): number => {
    let mask = 0;
    if (x > 0 && !covered(x - 1, y)) mask |= 1;
    if (x + 1 < width && !covered(x + 1, y)) mask |= 2;
    if (y > 0 && !covered(x, y - 1)) mask |= 4;
    if (y + 1 < height && !covered(x, y + 1)) mask |= 8;
    return mask;
  };

  /**
   * The nearest UV chart to a gutter texel, or 0 when none is nearby.
   *
   * Ties are treated as unowned so neither side of a one-texel channel wins by
   * scan order. The search radius is the bleed depth: deeper texels are not
   * written by this gesture anyway.
   */
  const nearestOwner = (gx: number, gy: number, radius: number): number => {
    if (!owners) {
      return 0;
    }
    let best = 0;
    let bestDistance = Infinity;
    let tied = false;
    const extent = Math.min(radius, Math.max(width, height));
    for (let oy = -extent; oy <= extent; oy += 1) {
      const ty = gy + oy;
      if (ty < 0 || ty >= height || top + ty >= textureHeight) {
        continue;
      }
      for (let ox = -extent; ox <= extent; ox += 1) {
        const tx = gx + ox;
        if (tx < 0 || tx >= width || left + tx >= textureWidth) {
          continue;
        }
        if (!covered(tx, ty)) {
          continue;
        }
        const owner = owners[(top + ty) * textureWidth + left + tx];
        if (owner === 0) {
          continue;
        }
        const distance = ox * ox + oy * oy;
        if (distance < bestDistance) {
          best = owner;
          bestDistance = distance;
          tied = false;
        } else if (distance === bestDistance && owner !== best) {
          tied = true;
        }
      }
    }
    return tied ? 0 : best;
  };

  /**
   * Blend the nearest covered colors around a gutter texel.
   *
   * A single nearest donor still wins on a straight seam. At a reflex corner
   * two boundaries are equally close; averaging them avoids a one-sided copy
   * and keeps the corner transition continuous.
   */
  /**
   * Copy a straight-edge gutter exactly; blend only when two edge directions
   * meet at a corner.
   *
   * Averaging every nearby boundary texel blurs the line edge by one pixel.
   * Keeping the nearest donor per empty-neighbor direction preserves hard
   * line pixels on straight seams while still smoothing the reflex corner.
   */
  const blendTarget = (
    gx: number,
    gy: number,
    donor: number
  ): boolean => {
    if (owners && donor !== 0) {
      const owner = nearestOwner(gx, gy, passes);
      if (owner !== donor) {
        return false;
      }
    }
    const radius = Math.min(passes, 3);
    const donors = new Map<
      number,
      { red: number; green: number; blue: number; alpha: number; distance: number }
    >();
    for (let oy = -radius; oy <= radius; oy += 1) {
      const sy = gy + oy;
      if (sy < 0 || sy >= height) {
        continue;
      }
      for (let ox = -radius; ox <= radius; ox += 1) {
        const sx = gx + ox;
        if (
          sx < 0 ||
          sx >= width ||
          !covered(sx, sy) ||
          !isBoundary(sx, sy)
        ) {
          continue;
        }
        if (owners && donor !== 0) {
          const owner =
            owners[(top + sy) * textureWidth + left + sx];
          if (owner !== donor) {
            continue;
          }
        }
        const at = offset(sx, sy);
        const mask = boundaryDirection(sx, sy);
        const distance = ox * ox + oy * oy;
        const color = {
          red: painted[at],
          green: painted[at + 1],
          blue: painted[at + 2],
          alpha: painted[at + 3],
          distance
        };
        for (let bit = 1; bit <= 8; bit <<= 1) {
          if ((mask & bit) === 0) {
            continue;
          }
          const previous = donors.get(bit);
          if (
            previous === undefined ||
            distance < previous.distance ||
            (distance === previous.distance &&
              color.alpha > previous.alpha)
          ) {
            donors.set(bit, color);
          }
        }
      }
    }
    if (donors.size === 0) {
      return false;
    }
    const to = offset(gx, gy);
    if (donors.size === 1) {
      const source = donors.values().next().value;
      if (!source) {
        return false;
      }
      painted[to] = source.red;
      painted[to + 1] = source.green;
      painted[to + 2] = source.blue;
      painted[to + 3] = source.alpha;
      return true;
    }
    let alphaWeight = 0;
    let red = 0;
    let green = 0;
    let blue = 0;
    for (const source of donors.values()) {
      const alpha = source.alpha / 255;
      if (alpha <= 0) {
        continue;
      }
      alphaWeight += alpha;
      red += source.red * alpha;
      green += source.green * alpha;
      blue += source.blue * alpha;
    }
    if (alphaWeight <= 0) {
      painted[to] = 0;
      painted[to + 1] = 0;
      painted[to + 2] = 0;
      painted[to + 3] = 0;
      return true;
    }
    painted[to] = Math.round(red / alphaWeight);
    painted[to + 1] = Math.round(green / alphaWeight);
    painted[to + 2] = Math.round(blue / alphaWeight);
    painted[to + 3] = Math.round((alphaWeight / donors.size) * 255);
    return true;
  };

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
            const donor = owners
              ? owners[(top + y) * textureWidth + left + x]
              : 0;
            if (!blendTarget(nx, ny, donor)) {
              continue;
            }
            visited[target] = 1;
            current.push(target);
            currentOwners.push(donor);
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
    const nextOwners: number[] = [];
    for (let index = 0; index < current.length; index += 1) {
      const source = current[index];
      const donor = currentOwners[index] ?? 0;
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
          if (!blendTarget(nx, ny, donor)) {
            continue;
          }
          visited[target] = 1;
          next.push(target);
          nextOwners.push(donor);
          minX = Math.min(minX, left + nx);
          minY = Math.min(minY, top + ny);
          maxX = Math.max(maxX, left + nx);
          maxY = Math.max(maxY, top + ny);
        }
      }
    }
    current = next;
    currentOwners = nextOwners;
  }

  if (!Number.isFinite(minX)) {
    return null;
  }
  return { minX, minY, maxX, maxY };
}
