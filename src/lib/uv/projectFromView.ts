import type { Vec2 } from '../geometry/HalfEdgeMesh';

/** A point in the 3D viewport's CSS pixel space. */
export interface ScreenPoint {
  readonly x: number;
  readonly y: number;
}

/**
 * Fit projected screen points into 0–1 UV space while preserving their aspect.
 *
 * The result is centered in the texture square. Y is flipped because screen Y
 * grows downward while UV V grows upward.
 */
export function fitProjectedUvs(
  points: ReadonlyMap<number, ScreenPoint>
): Map<number, Vec2> {
  const result = new Map<number, Vec2>();
  if (points.size === 0) {
    return result;
  }
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const point of points.values()) {
    minX = Math.min(minX, point.x);
    minY = Math.min(minY, point.y);
    maxX = Math.max(maxX, point.x);
    maxY = Math.max(maxY, point.y);
  }
  const spanX = Math.max(1e-6, maxX - minX);
  const spanY = Math.max(1e-6, maxY - minY);
  const scale = 1 / Math.max(spanX, spanY);
  const offsetU = (1 - spanX * scale) * 0.5;
  const offsetV = (1 - spanY * scale) * 0.5;
  for (const [id, point] of points) {
    result.set(id, [
      offsetU + (point.x - minX) * scale,
      offsetV + (maxY - point.y) * scale
    ]);
  }
  return result;
}
