import type { HalfEdgeMesh } from '../geometry/HalfEdgeMesh';
import { extractUvCharts } from '../geometry/uvCharts';

/** Paint selection granularity exposed by the Selection Bar in Paint. */
export type PaintSelectionMode = 'face' | 'island' | 'rectangle' | 'lasso';

/** How a new paint selection combines with the existing one. */
export type PaintSelectionOperation = 'replace' | 'add' | 'subtract';

/** Rectangular texture-space extent of a paint selection. */
export interface PaintSelectionBounds {
  readonly minX: number;
  readonly minY: number;
  readonly maxX: number;
  readonly maxY: number;
}

/** Read-only view of the active selection mask used by the paint transaction. */
export interface PaintSelectionClip {
  readonly width: number;
  readonly height: number;
  readonly data: Uint8Array;
}

/** User-facing selection summary; never contains the mask itself. */
export interface PaintSelectionStats {
  readonly active: boolean;
  readonly revision: number;
  readonly selectedFaces: number;
  readonly selectedTexels: number;
  readonly coverageTexels: number;
  /** Selected percentage of the active object's UV-covered texels. */
  readonly coveragePercent: number;
  readonly bounds: PaintSelectionBounds | null;
}

/** Empty summary used before a Paint selection exists. */
export function emptyPaintSelectionStats(): PaintSelectionStats {
  return {
    active: false,
    revision: 0,
    selectedFaces: 0,
    selectedTexels: 0,
    coverageTexels: 0,
    coveragePercent: 0,
    bounds: null
  };
}

interface Point {
  readonly x: number;
  readonly y: number;
}


/** Clip a polygon against the texture rectangle. */
function clipToTexture(
  points: readonly Point[],
  width: number,
  height: number
): Point[] {
  if (points.length < 3) {
    return [];
  }
  let output = [...points];
  const edges: readonly [
    (point: Point) => boolean,
    (a: Point, b: Point) => Point
  ][] = [
    [(point) => point.x >= 0, (a, b) => clipEdge(a, b, 0, true)],
    [(point) => point.x <= width, (a, b) => clipEdge(a, b, width, true)],
    [(point) => point.y >= 0, (a, b) => clipEdge(a, b, 0, false)],
    [(point) => point.y <= height, (a, b) => clipEdge(a, b, height, false)]
  ];
  for (const [inside, intersect] of edges) {
    if (output.length === 0) {
      return [];
    }
    const next: Point[] = [];
    for (let index = 0; index < output.length; index += 1) {
      const current = output[index];
      const previous = output[(index + output.length - 1) % output.length];
      const currentInside = inside(current);
      const previousInside = inside(previous);
      if (currentInside) {
        if (!previousInside) {
          next.push(intersect(previous, current));
        }
        next.push(current);
      } else if (previousInside) {
        next.push(intersect(previous, current));
      }
    }
    output = next;
  }
  return output;
}

function clipEdge(a: Point, b: Point, value: number, xAxis: boolean): Point {
  const axis = xAxis ? a.x : a.y;
  const target = xAxis ? b.x : b.y;
  const denominator = target - axis;
  const t = Math.abs(denominator) < 1e-9 ? 0 : (value - axis) / denominator;
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t
  };
}

/** Rasterize a closed polygon at pixel centers. */
function fillPolygon(
  points: readonly Point[],
  width: number,
  height: number,
  visit: (index: number, x: number, y: number) => void
): void {
  if (points.length < 3) {
    return;
  }
  let minY = Infinity;
  let maxY = -Infinity;
  for (const point of points) {
    minY = Math.min(minY, point.y);
    maxY = Math.max(maxY, point.y);
  }
  const top = Math.max(0, Math.floor(minY));
  const bottom = Math.min(height, Math.ceil(maxY));
  const intersections: number[] = [];
  for (let y = top; y < bottom; y += 1) {
    const sampleY = y + 0.5;
    intersections.length = 0;
    for (let index = 0; index < points.length; index += 1) {
      const a = points[index];
      const b = points[(index + 1) % points.length];
      if (
        (a.y <= sampleY && b.y > sampleY) ||
        (b.y <= sampleY && a.y > sampleY)
      ) {
        intersections.push(
          a.x + ((sampleY - a.y) / (b.y - a.y)) * (b.x - a.x)
        );
      }
    }
    intersections.sort((a, b) => a - b);
    for (let index = 0; index + 1 < intersections.length; index += 2) {
      const left = intersections[index];
      const right = intersections[index + 1];
      const startX = Math.max(0, Math.ceil(left - 0.5));
      const endX = Math.min(width, Math.ceil(right - 0.5));
      for (let x = startX; x < endX; x += 1) {
        visit(y * width + x, x, y);
      }
    }
  }
}

/** Build one UV face polygon clipped to the texture rectangle. */
function uvFacePolygon(
  mesh: HalfEdgeMesh,
  face: number,
  width: number,
  height: number
): Point[] | null {
  if (face < 0 || face >= mesh.faceCount) {
    return null;
  }
  const start = mesh.faceHalfEdge[face];
  let halfEdge = start;
  const points: Point[] = [];
  do {
    const u = mesh.heUv[halfEdge * 2];
    const v = mesh.heUv[halfEdge * 2 + 1];
    if (!Number.isFinite(u) || !Number.isFinite(v)) {
      return null;
    }
    points.push({ x: u * width, y: (1 - v) * height });
    halfEdge = mesh.heNext[halfEdge];
  } while (halfEdge !== start);
  if (points.length < 3) {
    return null;
  }
  return clipToTexture(points, width, height);
}

/**
 * Rasterize the union of every supplied mesh's UV faces.
 *
 * The result is a binary 0/255 coverage map. Paint uses it to keep selection
 * masks inside the active object; edge bleed uses it across every object bound
 * to the same texture so a gutter never overwrites another island.
 */
export function rasterizeUvCoverage(
  meshes: readonly HalfEdgeMesh[],
  width: number,
  height: number,
  coverage = new Uint8Array(width * height)
): Uint8Array {
  for (const mesh of meshes) {
    for (let face = 0; face < mesh.faceCount; face += 1) {
      const polygon = uvFacePolygon(mesh, face, width, height);
      if (!polygon) {
        continue;
      }
      fillPolygon(polygon, width, height, (index) => {
        coverage[index] = 255;
      });
    }
  }
  return coverage;
}

/**
 * Rasterize the UV chart that owns each covered texel.
 *
 * Chart ids are local to this map (0 is empty). Edge bleed consults the map so
 * a gutter texel is only written by the chart that is actually nearest to it,
 * preventing a stroke on one side of a seam from displacing the other side.
 */
export function rasterizeUvChartOwners(
  meshes: readonly HalfEdgeMesh[],
  width: number,
  height: number
): Uint16Array {
  const owners = new Uint16Array(width * height);
  let nextChart = 1;
  for (const mesh of meshes) {
    for (const chart of extractUvCharts(mesh)) {
      if (nextChart > 65535) {
        return owners;
      }
      for (const face of chart.faces) {
        const polygon = uvFacePolygon(mesh, face, width, height);
        if (!polygon) {
          continue;
        }
        fillPolygon(polygon, width, height, (index) => {
          owners[index] = nextChart;
        });
      }
      nextChart += 1;
    }
  }
  return owners;
}

function pointInPolygon(x: number, y: number, points: readonly Point[]): boolean {
  let inside = false;
  for (
    let index = 0, previous = points.length - 1;
    index < points.length;
    previous = index, index += 1
  ) {
    const a = points[index];
    const b = points[previous];
    if (
      (a.y > y) !== (b.y > y) &&
      x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x
    ) {
      inside = !inside;
    }
  }
  return inside;
}

/**
 * Session-only, texture-space paint selection.
 *
 * The mask is the authority for paint clipping. Face indices are derived for
 * the 3D selection overlay; they are intentionally an approximation when an
 * area selection cuts through a face because paint itself still uses the exact
 * mask. Coverage is the union of the active mesh's UV layout, so rectangle and
 * lasso selections cannot paint unassigned texture regions.
 */
export class PaintSelection {
  readonly width: number;
  readonly height: number;
  private maskData: Uint8Array | null = null;
  private coverage: Uint8Array | null = null;
  private coverageNodeId: string | null = null;
  private coverageMesh: HalfEdgeMesh | null = null;
  private coverageMeshRevision = -1;
  private coverageCount = 0;
  private selectedCount = 0;
  private selectedBounds: PaintSelectionBounds | null = null;
  private selectedFaces: number[] = [];
  private currentRevision = 0;
  private isActive = false;

  constructor(width: number, height: number) {
    this.width = Math.max(1, Math.floor(width));
    this.height = Math.max(1, Math.floor(height));
  }

  /** Whether a selection currently limits painting. */
  get active(): boolean {
    return this.isActive;
  }

  /** Monotonic revision used by paint overlays and transactions. */
  get revision(): number {
    return this.currentRevision;
  }

  /** Mask bytes, or null when no selection exists. */
  get mask(): Uint8Array | null {
    return this.isActive ? this.maskData : null;
  }

  /** Mask view for the paint transaction. */
  get clip(): PaintSelectionClip | null {
    return this.isActive && this.maskData
      ? { width: this.width, height: this.height, data: this.maskData }
      : null;
  }

  /** Current selection extent, or null when empty. */
  get bounds(): PaintSelectionBounds | null {
    return this.selectedBounds;
  }

  /** Derived faces for the 3D selection overlay. */
  get faces(): readonly number[] {
    return this.selectedFaces;
  }

  /** Snapshot-safe summary for the Inspector and pane chrome. */
  get stats(): PaintSelectionStats {
    return {
      active: this.isActive,
      revision: this.currentRevision,
      selectedFaces: this.selectedFaces.length,
      selectedTexels: this.selectedCount,
      coverageTexels: this.coverageCount,
      coveragePercent:
        this.coverageCount > 0
          ? (this.selectedCount / this.coverageCount) * 100
          : 0,
      bounds: this.selectedBounds
    };
  }

  /** Rebuild UV coverage when the active mesh or its UVs change. */
  ensureCoverage(mesh: HalfEdgeMesh, nodeId: string): void {
    if (
      this.coverage !== null &&
      this.coverageNodeId === nodeId &&
      this.coverageMesh === mesh &&
      this.coverageMeshRevision === mesh.meshRevision
    ) {
      return;
    }
    this.clear(false);
    this.coverageNodeId = nodeId;
    this.coverageMesh = mesh;
    this.coverageMeshRevision = mesh.meshRevision;
    const coverage = rasterizeUvCoverage([mesh], this.width, this.height);
    let count = 0;
    for (let index = 0; index < coverage.length; index += 1) {
      if (coverage[index] !== 0) {
        count += 1;
      }
    }
    this.coverage = coverage;
    this.coverageCount = count;
    this.currentRevision += 1;
  }

  /** Select complete faces or islands represented by their face indices. */
  selectFaces(
    mesh: HalfEdgeMesh,
    nodeId: string,
    faces: readonly number[],
    operation: PaintSelectionOperation
  ): void {
    this.ensureCoverage(mesh, nodeId);
    if (this.coverageCount === 0) {
      this.clear();
      return;
    }
    const valid = new Set(
      faces.filter((face) => Number.isInteger(face) && face >= 0 && face < mesh.faceCount)
    );
    if (valid.size === 0) {
      if (operation === 'replace') {
        this.clear();
      }
      return;
    }
    this.beginMask(operation);
    for (const face of valid) {
      const polygon = this.facePolygon(mesh, face);
      if (!polygon) {
        continue;
      }
      fillPolygon(polygon, this.width, this.height, (index) => {
        if (this.coverage?.[index] !== 255) {
          return;
        }
        if (operation === 'subtract') {
          this.maskData![index] = 0;
        } else {
          this.maskData![index] = 255;
        }
      });
    }
    this.finishMutation(mesh);
  }

  /**
   * Select the intersection of a texture-space polygon and the active UV
   * coverage. This is the shared primitive behind rectangle and lasso.
   */
  selectPolygon(
    mesh: HalfEdgeMesh,
    nodeId: string,
    points: readonly Point[],
    operation: PaintSelectionOperation
  ): void {
    this.ensureCoverage(mesh, nodeId);
    if (this.coverageCount === 0) {
      this.clear();
      return;
    }
    const clipped = clipToTexture(points, this.width, this.height);
    if (clipped.length < 3) {
      if (operation === 'replace') {
        this.clear();
      }
      return;
    }
    this.beginMask(operation);
    fillPolygon(clipped, this.width, this.height, (index) => {
      if (operation === 'subtract') {
        this.maskData![index] = 0;
      } else if (this.coverage?.[index] === 255) {
        this.maskData![index] = 255;
      }
    });
    this.finishMutation(mesh);
  }

  /** Select a texture-space rectangle. */
  selectRectangle(
    mesh: HalfEdgeMesh,
    nodeId: string,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    operation: PaintSelectionOperation
  ): void {
    const minX = Math.min(x0, x1);
    const minY = Math.min(y0, y1);
    const maxX = Math.max(x0, x1);
    const maxY = Math.max(y0, y1);
    this.selectPolygon(
      mesh,
      nodeId,
      [
        { x: minX, y: minY },
        { x: maxX, y: minY },
        { x: maxX, y: maxY },
        { x: minX, y: maxY }
      ],
      operation
    );
  }

  /** Select every UV-covered texel of the active object. */
  selectAll(mesh: HalfEdgeMesh, nodeId: string): void {
    this.ensureCoverage(mesh, nodeId);
    if (!this.coverage || this.coverageCount === 0) {
      this.clear();
      return;
    }
    this.maskData = this.coverage.slice();
    this.isActive = true;
    this.currentRevision += 1;
    this.refreshSummary(mesh);
  }

  /** Invert the selection inside the active UV coverage. */
  invert(mesh: HalfEdgeMesh, nodeId: string): void {
    this.ensureCoverage(mesh, nodeId);
    if (!this.coverage || this.coverageCount === 0) {
      this.clear();
      return;
    }
    const mask = this.ensureMask();
    for (let index = 0; index < mask.length; index += 1) {
      mask[index] =
        this.coverage[index] === 255 && mask[index] === 0 ? 255 : 0;
    }
    this.isActive = this.coverageCount > 0;
    this.currentRevision += 1;
    this.refreshSummary(mesh);
  }

  /** Whether a texture-space point is inside the active selection. */
  containsTexture(x: number, y: number): boolean {
    if (!this.isActive || !this.maskData) {
      return true;
    }
    const px = Math.max(0, Math.min(this.width - 1, Math.floor(x)));
    const py = Math.max(0, Math.min(this.height - 1, Math.floor(y)));
    return this.maskData[py * this.width + px] !== 0;
  }

  /** Pick the faces whose UV polygon contains a texture-space point. */
  facesAt(mesh: HalfEdgeMesh, x: number, y: number): number[] {
    const faces: number[] = [];
    for (let face = 0; face < mesh.faceCount; face += 1) {
      const polygon = this.facePolygon(mesh, face);
      if (polygon && pointInPolygon(x, y, polygon)) {
        faces.push(face);
      }
    }
    return faces;
  }

  /** Clear the active selection while keeping coverage cached. */
  clear(incrementRevision = true): void {
    this.maskData = null;
    this.selectedCount = 0;
    this.selectedBounds = null;
    this.selectedFaces = [];
    this.isActive = false;
    if (incrementRevision) {
      this.currentRevision += 1;
    }
  }

  /** Release both masks when leaving Paint or changing the texture. */
  dispose(): void {
    this.maskData = null;
    this.coverage = null;
    this.coverageNodeId = null;
    this.coverageMesh = null;
    this.coverageMeshRevision = -1;
    this.coverageCount = 0;
    this.clear();
  }

  private beginMask(operation: PaintSelectionOperation): void {
    const mask = this.ensureMask();
    if (operation === 'replace') {
      mask.fill(0);
    }
  }

  private finishMutation(mesh: HalfEdgeMesh): void {
    this.currentRevision += 1;
    this.refreshSummary(mesh);
  }

  private ensureMask(): Uint8Array {
    if (!this.maskData) {
      this.maskData = new Uint8Array(this.width * this.height);
    }
    return this.maskData;
  }

  private refreshSummary(mesh: HalfEdgeMesh): void {
    const mask = this.maskData;
    if (!mask) {
      this.clear(false);
      return;
    }
    let selected = 0;
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (let y = 0; y < this.height; y += 1) {
      const row = y * this.width;
      for (let x = 0; x < this.width; x += 1) {
        if (mask[row + x] === 0) {
          continue;
        }
        selected += 1;
        minX = Math.min(minX, x);
        minY = Math.min(minY, y);
        maxX = Math.max(maxX, x);
        maxY = Math.max(maxY, y);
      }
    }
    this.selectedCount = selected;
    this.isActive = selected > 0;
    this.selectedBounds =
      selected > 0 ? { minX, minY, maxX, maxY } : null;
    this.selectedFaces = this.isActive ? this.deriveFaces(mesh) : [];
  }

  private deriveFaces(mesh: HalfEdgeMesh): number[] {
    const mask = this.maskData;
    const bounds = this.selectedBounds;
    if (!mask || !bounds) {
      return [];
    }
    const faces: number[] = [];
    for (let face = 0; face < mesh.faceCount; face += 1) {
      const polygon = this.facePolygon(mesh, face);
      if (!polygon) {
        continue;
      }
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (const point of polygon) {
        minX = Math.min(minX, point.x);
        minY = Math.min(minY, point.y);
        maxX = Math.max(maxX, point.x);
        maxY = Math.max(maxY, point.y);
      }
      const left = Math.max(bounds.minX, Math.floor(minX));
      const top = Math.max(bounds.minY, Math.floor(minY));
      const right = Math.min(bounds.maxX + 1, Math.ceil(maxX));
      const bottom = Math.min(bounds.maxY + 1, Math.ceil(maxY));
      if (right <= left || bottom <= top) {
        continue;
      }
      let found = false;
      for (let y = top; y < bottom && !found; y += 1) {
        const row = y * this.width;
        for (let x = left; x < right; x += 1) {
          // Test the same pixel center used by fillPolygon. Integer texel
          // corners sit on shared UV boundaries and can belong to both
          // adjacent faces, which made one paint face highlight its
          // neighbours in the 3D selection.
          if (
            mask[row + x] !== 0 &&
            pointInPolygon(x + 0.5, y + 0.5, polygon)
          ) {
            found = true;
            break;
          }
        }
      }
      if (found) {
        faces.push(face);
      }
    }
    return faces;
  }

  private facePolygon(mesh: HalfEdgeMesh, face: number): Point[] | null {
    return uvFacePolygon(mesh, face, this.width, this.height);
  }


}
