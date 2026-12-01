import type { Vector3 } from 'three';

/** Geometry targets available to translation snapping. */
export type GeometrySnapKind = 'vertex' | 'edge' | 'face' | 'midpoint';

/** Target filter used by the Snap popover. */
export type GeometrySnapTarget = 'auto' | GeometrySnapKind;

/** One screen-space geometry snap candidate. */
export interface GeometrySnapCandidate {
  readonly kind: GeometrySnapKind;
  readonly nodeId: string;
  readonly point: Vector3;
  readonly screenX: number;
  readonly screenY: number;
  /** Screen distance plus a small kind-priority bias. */
  readonly distancePx: number;
}

/** Closest point on a 2D segment, including its parameter and pixel distance. */
export function nearestPointOnSegment2D(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): { t: number; distance: number } {
  const dx = bx - ax;
  const dy = by - ay;
  const lengthSq = dx * dx + dy * dy;
  if (lengthSq <= 1e-12) {
    return { t: 0, distance: Math.hypot(px - ax, py - ay) };
  }
  const t = Math.max(
    0,
    Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lengthSq)
  );
  return {
    t,
    distance: Math.hypot(px - (ax + dx * t), py - (ay + dy * t))
  };
}

/** Small priority bias so a vertex wins over a coincident edge or face. */
export function snapKindBias(kind: GeometrySnapKind): number {
  return kind === 'vertex' ? 0 : kind === 'midpoint' ? 1 : kind === 'edge' ? 2 : 3;
}

/** Whether a candidate kind passes the selected filter. */
export function acceptsSnapKind(
  kind: GeometrySnapKind,
  target: GeometrySnapTarget
): boolean {
  return target === 'auto' || target === kind;
}
