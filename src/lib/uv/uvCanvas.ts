import type { HalfEdgeMesh } from '../geometry/HalfEdgeMesh';
import { buildUvTopology, type UvSelectionMode } from './uvElements';
import {
  computeUvProjection,
  uvToCanvas,
  type UvProjection,
  type UvViewState
} from './uvView';
import type { TextureAsset } from '../texture/TextureAsset';
import type { UvGizmoHandle, UvGizmoLayout } from './uvGizmo';
import {
  drawTextureChecker,
  drawTexturePixelGrid,
  drawTextureSurface,
  prepareTextureSurface
} from '../texture/TextureSurface';

function cssToken(name: string, fallback: string): string {
  const value = getComputedStyle(document.documentElement)
    .getPropertyValue(name)
    .trim();
  return value || fallback;
}

function faceCorners(mesh: HalfEdgeMesh, face: number): number[] {
  const corners: number[] = [];
  const start = mesh.faceHalfEdge[face];
  let halfEdge = start;
  do {
    corners.push(halfEdge);
    halfEdge = mesh.heNext[halfEdge];
  } while (halfEdge !== start && corners.length <= mesh.halfEdgeCount);
  return corners;
}


/** Visual options for a read-only UV wireframe. */
export interface UvWireframeOptions {
  color?: string;
  seamColor?: string;
  lineWidth?: number;
  seamWidth?: number;
  alpha?: number;
  seamAlpha?: number;
  drawSeams?: boolean;
}

/** Optional texel-cell overlay for the pixel-art workflow. */
export interface UvPixelGrid {
  readonly cellSize: number;
  readonly textureWidth: number;
  readonly textureHeight: number;
}

/** Optional screen-space transform gizmo for the UV editor. */
export interface UvGizmoDrawState {
  readonly layout: UvGizmoLayout;
  readonly mode: 'move' | 'rotate' | 'scale';
  readonly active: UvGizmoHandle | null;
}

/**
 * Stroke UV face boundaries and seams through a caller-provided projection.
 *
 * Both the UV editor and the Paint overlay use this so the wire geometry cannot
 * drift between views. It never draws handles, pins, or selection affordances.
 */
export function drawUvWireframe(
  context: CanvasRenderingContext2D,
  mesh: HalfEdgeMesh,
  toPoint: (u: number, v: number) => readonly [number, number],
  options: UvWireframeOptions = {}
): void {
  const color = options.color ?? cssToken('--wireframe-edge', 'rgba(242,239,230,.26)');
  const seamColor = options.seamColor ?? cssToken('--accent-warning', '#ffb45e');
  const lineWidth = options.lineWidth ?? 1;
  const seamWidth = options.seamWidth ?? 2;
  const alpha = options.alpha ?? 1;
  const seamAlpha = options.seamAlpha ?? alpha;

  context.save();
  context.globalAlpha = Math.min(1, Math.max(0, alpha));
  context.strokeStyle = color;
  context.lineWidth = lineWidth;
  for (let face = 0; face < mesh.faceCount; face += 1) {
    const corners = faceCorners(mesh, face);
    if (corners.length < 3) {
      continue;
    }
    context.beginPath();
    for (let index = 0; index < corners.length; index += 1) {
      const corner = corners[index];
      const [x, y] = toPoint(
        mesh.heUv[corner * 2],
        mesh.heUv[corner * 2 + 1]
      );
      if (index === 0) {
        context.moveTo(x, y);
      } else {
        context.lineTo(x, y);
      }
    }
    context.closePath();
    context.stroke();
  }

  if (options.drawSeams !== false) {
    context.globalAlpha = Math.min(1, Math.max(0, seamAlpha));
    context.strokeStyle = seamColor;
    context.lineWidth = seamWidth;
    context.lineCap = 'round';
    context.beginPath();
    for (let edge = 0; edge < mesh.edgeCount; edge += 1) {
      if (!mesh.isEdgeSeam(edge)) {
        continue;
      }
      const halfEdge = mesh.edgeHalfEdge[edge];
      const [fromX, fromY] = toPoint(
        mesh.heUv[halfEdge * 2],
        mesh.heUv[halfEdge * 2 + 1]
      );
      const destination = mesh.heNext[halfEdge];
      const [toX, toY] = toPoint(
        mesh.heUv[destination * 2],
        mesh.heUv[destination * 2 + 1]
      );
      context.moveTo(fromX, fromY);
      context.lineTo(toX, toY);
    }
    context.stroke();
  }
  context.restore();
}

/** Draw the 2D UV transform gizmo at its current layout. */
function drawUvGizmo(
  context: CanvasRenderingContext2D,
  state: UvGizmoDrawState
): void {
  const accent = cssToken('--text-primary', '#f2efe6');
  const secondary = cssToken('--accent-secondary', '#8f8ff8');
  const background = cssToken('--bg-panel-strong', '#1a1a1f');
  const text = cssToken('--text-tertiary', '#8e8c96');
  const { layout, mode, active } = state;
  const colorFor = (handle: UvGizmoHandle): string =>
    active === handle ? secondary : accent;

  context.save();
  context.lineCap = 'round';
  context.lineJoin = 'round';

  if (mode === 'rotate') {
    context.beginPath();
    context.arc(
      layout.pivot.x,
      layout.pivot.y,
      layout.rotateRadius,
      0,
      Math.PI * 2
    );
    context.strokeStyle = active === 'rotate' ? secondary : accent;
    context.lineWidth = 1.5;
    context.setLineDash([4, 4]);
    context.stroke();
    context.setLineDash([]);
    context.beginPath();
    context.arc(layout.rotate.x, layout.rotate.y, 5, 0, Math.PI * 2);
    context.fillStyle = colorFor('rotate');
    context.fill();
    context.lineWidth = 2;
    context.strokeStyle = background;
    context.stroke();
  } else {
    if (mode === 'scale') {
      // Two concentric rings make the all-axes scale area explicit; the
      // center remains the pivot marker and the whole area is a 44 px target.
      context.strokeStyle = active === 'view' ? secondary : accent;
      context.lineWidth = 1.5;
      for (const radius of [layout.uniformInnerRadius, layout.uniformRadius]) {
        context.beginPath();
        context.arc(layout.pivot.x, layout.pivot.y, radius, 0, Math.PI * 2);
        context.stroke();
      }
    }
    context.strokeStyle = accent;
    context.lineWidth = 1.5;
    context.beginPath();
    context.moveTo(layout.pivot.x, layout.pivot.y);
    context.lineTo(layout.u.x, layout.u.y);
    context.moveTo(layout.pivot.x, layout.pivot.y);
    context.lineTo(layout.v.x, layout.v.y);
    context.stroke();
    const arrow = (
      from: { x: number; y: number },
      to: { x: number; y: number },
      color: string
    ): void => {
      const angle = Math.atan2(to.y - from.y, to.x - from.x);
      const size = 7;
      context.beginPath();
      context.moveTo(to.x, to.y);
      context.lineTo(
        to.x - Math.cos(angle - 0.5) * size,
        to.y - Math.sin(angle - 0.5) * size
      );
      context.lineTo(
        to.x - Math.cos(angle + 0.5) * size,
        to.y - Math.sin(angle + 0.5) * size
      );
      context.closePath();
      context.fillStyle = color;
      context.fill();
    };
    arrow(layout.pivot, layout.u, colorFor('u'));
    arrow(layout.pivot, layout.v, colorFor('v'));
    for (const [handle, point] of [
      ['u', layout.u],
      ['v', layout.v]
    ] as const) {
      context.beginPath();
      if (mode === 'scale') {
        context.rect(point.x - 4, point.y - 4, 8, 8);
      } else {
        context.arc(point.x, point.y, 4.5, 0, Math.PI * 2);
      }
      context.fillStyle = colorFor(handle);
      context.fill();
      context.lineWidth = 1.5;
      context.strokeStyle = background;
      context.stroke();
    }
    context.font = `600 10px ${cssToken('--font-ui', 'sans-serif')}`;
    context.fillStyle = text;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText('U', layout.u.x, layout.u.y - 12);
    context.fillText('V', layout.v.x + 12, layout.v.y);
  }

  context.beginPath();
  context.arc(layout.pivot.x, layout.pivot.y, 7, 0, Math.PI * 2);
  context.fillStyle = background;
  context.fill();
  context.lineWidth = 1.5;
  context.strokeStyle = active === 'view' ? secondary : accent;
  context.stroke();
  context.beginPath();
  context.arc(layout.pivot.x, layout.pivot.y, 2.3, 0, Math.PI * 2);
  context.fillStyle = active === 'view' ? secondary : accent;
  context.fill();
  context.restore();
}

/**
 * Draw the editable UV layout into a 2D canvas.
 *
 * The DCEL remains the source of truth; this function is a view of per-corner
 * UVs and selected corner indices. It is called only when UV state or the
 * canvas size changes, never from a continuous animation loop.
 */
export function drawUvCanvas(
  canvas: HTMLCanvasElement,
  mesh: HalfEdgeMesh,
  selected: ReadonlySet<number>,
  pinned: ReadonlySet<number>,
  width: number,
  height: number,
  textureAsset: TextureAsset | null = null,
  view?: UvViewState,
  selectionMode: UvSelectionMode = 'vertex',
  projectionOverride?: UvProjection,
  pixelGrid?: UvPixelGrid,
  gizmo?: UvGizmoDrawState
): void {
  if (width <= 0 || height <= 0) {
    return;
  }
  const prepared = prepareTextureSurface(canvas, width, height);
  if (!prepared) {
    return;
  }
  const { context } = prepared;

  const border = cssToken('--border-subtle', 'rgba(255,255,255,.08)');
  const background = cssToken('--bg-panel-strong', '#1a1a1f');
  const wire = cssToken('--wireframe-edge', 'rgba(242,239,230,.26)');
  const seam = cssToken('--accent-warning', '#ffb45e');
  const accent = cssToken('--accent-primary', '#c9f45c');
  const pin = cssToken('--accent-secondary', '#8f8ff8');
  const text = cssToken('--text-tertiary', '#8e8c96');

  const projection =
    projectionOverride ?? computeUvProjection(mesh, width, height, 26, view);
  const imageOrigin = uvToCanvas([0, 1], projection);
  const imageRect = {
    x: imageOrigin.x,
    y: imageOrigin.y,
    width: projection.scale,
    height: projection.scale
  };
  if (textureAsset) {
    drawTextureChecker(context, imageRect);
    drawTextureSurface(context, textureAsset, imageRect);
  }
  if (pixelGrid && pixelGrid.textureWidth > 0 && pixelGrid.textureHeight > 0) {
    drawTexturePixelGrid(
      context,
      imageRect,
      pixelGrid.textureWidth,
      pixelGrid.textureHeight,
      pixelGrid.cellSize
    );
  }
  const toPoint = (u: number, v: number): [number, number] => {
    const point = uvToCanvas([u, v], projection);
    return [point.x, point.y];
  };

  // A subtle unit square makes tiled UVs and negative coordinates legible.
  const [originX, originY] = toPoint(0, 1);
  context.strokeStyle = border;
  context.lineWidth = 1;
  context.setLineDash([3, 4]);
  context.strokeRect(originX, originY, projection.scale, projection.scale);
  context.setLineDash([]);

  // Faces first: selected faces read as a soft lime wash.
  for (let face = 0; face < mesh.faceCount; face += 1) {
    const corners = faceCorners(mesh, face);
    if (corners.length < 3) {
      continue;
    }
    context.beginPath();
    for (let index = 0; index < corners.length; index += 1) {
      const corner = corners[index];
      const u = mesh.heUv[corner * 2];
      const v = mesh.heUv[corner * 2 + 1];
      const [x, y] = toPoint(u, v);
      if (index === 0) {
        context.moveTo(x, y);
      } else {
        context.lineTo(x, y);
      }
    }
    context.closePath();
    const faceSelected = corners.every((corner) => selected.has(corner));
    if (faceSelected) {
      context.fillStyle = 'rgba(201, 244, 92, 0.16)';
      context.fill();
    }
  }

  drawUvWireframe(context, mesh, toPoint, {
    color: wire,
    seamColor: seam,
    lineWidth: 1,
    seamWidth: 2
  });

  // Draw each unique UV location once as a small corner dot.
  const seen = new Set<string>();
  context.fillStyle = text;
  for (let halfEdge = 0; halfEdge < mesh.halfEdgeCount; halfEdge += 1) {
    const u = mesh.heUv[halfEdge * 2];
    const v = mesh.heUv[halfEdge * 2 + 1];
    const key = `${u.toFixed(5)}|${v.toFixed(5)}`;
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    const [x, y] = toPoint(u, v);
    context.beginPath();
    context.arc(x, y, 1.4, 0, Math.PI * 2);
    context.fill();
  }

  // In edge mode, draw selected UV edges before the point handles. A UV edge
  // is identified by its two UV points, not by the underlying mesh edge.
  if (selectionMode === 'edge') {
    const topology = buildUvTopology(mesh);
    context.strokeStyle = accent;
    context.lineWidth = 2.5;
    context.lineCap = 'round';
    for (const edge of topology.edges) {
      if (
        !edge.aCorners.every((corner) => selected.has(corner)) ||
        !edge.bCorners.every((corner) => selected.has(corner))
      ) {
        continue;
      }
      const a = toPoint(edge.uvA[0], edge.uvA[1]);
      const b = toPoint(edge.uvB[0], edge.uvB[1]);
      context.beginPath();
      context.moveTo(a[0], a[1]);
      context.lineTo(b[0], b[1]);
      context.stroke();
    }
  }

  // Selected corners are the editable units and must remain distinct.
  for (const corner of selected) {
    if (corner < 0 || corner >= mesh.halfEdgeCount) {
      continue;
    }
    const [x, y] = toPoint(
      mesh.heUv[corner * 2],
      mesh.heUv[corner * 2 + 1]
    );
    context.beginPath();
    context.arc(x, y, 4.2, 0, Math.PI * 2);
    context.fillStyle = accent;
    context.fill();
    context.lineWidth = 1.5;
    context.strokeStyle = background;
    context.stroke();
  }

  for (const corner of pinned) {
    if (corner < 0 || corner >= mesh.halfEdgeCount) {
      continue;
    }
    const [x, y] = toPoint(
      mesh.heUv[corner * 2],
      mesh.heUv[corner * 2 + 1]
    );
    context.beginPath();
    context.arc(x, y, 6.5, 0, Math.PI * 2);
    context.lineWidth = 2;
    context.strokeStyle = pin;
    context.stroke();
    context.beginPath();
    context.moveTo(x - 2.5, y);
    context.lineTo(x + 2.5, y);
    context.moveTo(x, y - 2.5);
    context.lineTo(x, y + 2.5);
    context.lineWidth = 1.5;
    context.stroke();
  }

  if (gizmo) {
    drawUvGizmo(context, gizmo);
  }
}
