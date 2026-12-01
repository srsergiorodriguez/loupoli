import type { Vec2 } from '../geometry/HalfEdgeMesh';
import { uvToCanvas, type UvProjection } from './uvView';

/** Interactive handles on the 2D UV transform gizmo. */
export type UvGizmoHandle = 'u' | 'v' | 'view' | 'rotate';

/** Screen-space layout of the UV gizmo. */
export interface UvGizmoLayout {
  readonly pivot: { readonly x: number; readonly y: number };
  readonly u: { readonly x: number; readonly y: number };
  readonly v: { readonly x: number; readonly y: number };
  readonly rotate: { readonly x: number; readonly y: number };
  readonly axisLength: number;
  readonly rotateRadius: number;
  readonly uniformRadius: number;
  readonly uniformInnerRadius: number;
}

/** Build a fixed-size screen-space gizmo around a UV pivot. */
export function uvGizmoLayout(
  pivot: Vec2,
  projection: UvProjection,
  axisLength = 56
): UvGizmoLayout {
  const origin = uvToCanvas(pivot, projection);
  return {
    pivot: { x: origin.x, y: origin.y },
    u: { x: origin.x + axisLength, y: origin.y },
    v: { x: origin.x, y: origin.y - axisLength },
    rotate: {
      x: origin.x + axisLength * 0.78,
      y: origin.y
    },
    axisLength,
    rotateRadius: axisLength * 0.78,
    uniformRadius: 17,
    uniformInnerRadius: 10
  };
}

/** Pick a gizmo handle using a generous 44 px touch diameter. */
export function pickUvGizmoHandle(
  layout: UvGizmoLayout,
  mode: 'move' | 'rotate' | 'scale',
  x: number,
  y: number,
  hitRadius = 22
): UvGizmoHandle | null {
  const near = (point: { x: number; y: number }): boolean =>
    Math.hypot(x - point.x, y - point.y) <= hitRadius;
  if (mode === 'rotate') {
    const radius = Math.hypot(x - layout.pivot.x, y - layout.pivot.y);
    if (
      Math.abs(radius - layout.rotateRadius) <= hitRadius ||
      near(layout.rotate)
    ) {
      return 'rotate';
    }
    return null;
  }
  if (near(layout.u)) {
    return 'u';
  }
  if (near(layout.v)) {
    return 'v';
  }
  if (near(layout.pivot)) {
    return 'view';
  }
  return null;
}
