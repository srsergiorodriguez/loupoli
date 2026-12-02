import {
  HalfEdgeMesh,
  type MeshFaceSpec,
  type Vec2,
  type Vec3
} from './HalfEdgeMesh';

/** Hard ceiling on the source faces a single Subdivide action may process. */
export const MAX_SUBDIVIDE_FACES = 20_000;
/** Maximum cuts per selected edge in one Subdivide action. */
export const MAX_SUBDIVIDE_CUTS = 10;
/** Hard ceiling on generated faces, independent of source face count. */
export const MAX_SUBDIVIDE_OUTPUT_FACES = 100_000;

/** Optional selection and shaping for one Subdivide action. */
export interface SubdivideOptions {
  /** Source faces whose child faces should be selected after the operation. */
  readonly faces?: ReadonlySet<number>;
  /** Explicit selected edges; when omitted, all edges of `faces` (or the mesh) split. */
  readonly edges?: ReadonlySet<number>;
  /** Cuts per selected edge, 1–10. Defaults to 1. */
  readonly cuts?: number;
  /** Linear-to-curvature blend, 0–1. Defaults to 0. */
  readonly smoothness?: number;
}

/** Subdivided mesh plus the faces produced from the selected source faces. */
export interface SubdivideResult {
  readonly mesh: HalfEdgeMesh;
  readonly faces: readonly number[];
}

/** One source face corner, including the edge that leaves it. */
interface SourceCorner {
  readonly vertex: number;
  readonly edge: number;
  readonly position: Vec3;
  readonly uv: Vec2;
}

interface SourceFace {
  readonly material: number;
  readonly corners: readonly SourceCorner[];
}

interface EdgeCurve {
  readonly start: Vec3;
  readonly end: Vec3;
  /** Sphere center used by Smoothness > 0, or null for a straight boundary. */
  readonly center: Vec3 | null;
  readonly radius: number;
  readonly startDirection: Vec3;
  readonly endDirection: Vec3;
  readonly angle: number;
}

interface PointCorner {
  readonly position: Vec3;
  readonly uv: Vec2;
}

function positionKey(position: readonly number[]): string {
  // Mesh positions are stored as Float32. Round the computed seam endpoints to
  // the same precision before keying, so large coordinates do not drop seams.
  return `${Math.fround(position[0])}|${Math.fround(position[1])}|${Math.fround(position[2])}`;
}

function lerpVec3(a: Vec3, b: Vec3, t: number): Vec3 {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

function lerpVec2(a: Vec2, b: Vec2, t: number): Vec2 {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}

function averageVec3(points: readonly Vec3[]): Vec3 {
  const result: Vec3 = [0, 0, 0];
  for (const point of points) {
    result[0] += point[0];
    result[1] += point[1];
    result[2] += point[2];
  }
  const scale = 1 / Math.max(1, points.length);
  return [result[0] * scale, result[1] * scale, result[2] * scale];
}

function averageVec2(points: readonly Vec2[]): Vec2 {
  const result: Vec2 = [0, 0];
  for (const point of points) {
    result[0] += point[0];
    result[1] += point[1];
  }
  const scale = 1 / Math.max(1, points.length);
  return [result[0] * scale, result[1] * scale];
}

function subtractVec3(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function dotVec3(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function lengthVec3(value: Vec3): number {
  return Math.hypot(value[0], value[1], value[2]);
}

function normalizeVec3(value: Vec3): Vec3 | null {
  const length = lengthVec3(value);
  if (length < 1e-8) {
    return null;
  }
  return [value[0] / length, value[1] / length, value[2] / length];
}

/**
 * Build a local circular arc through an edge from the endpoint normals.
 *
 * The center is chosen so both endpoints lie on one sphere and the endpoint
 * normals point radially away from its center. Unlike a face-center Bezier
 * control, this bends new edge points outward along the local curvature. A
 * boundary edge or a nearly flat edge stays linear.
 */
function buildEdgeCurve(
  start: Vec3,
  end: Vec3,
  startNormal: Vec3,
  endNormal: Vec3,
  boundary: boolean
): EdgeCurve | null {
  if (boundary) {
    return null;
  }
  const nA = normalizeVec3(startNormal);
  const nB = normalizeVec3(endNormal);
  if (!nA || !nB) {
    return null;
  }
  const direction = subtractVec3(end, start);
  const normalDelta = subtractVec3(nB, nA);
  const denominator = dotVec3(normalDelta, normalDelta);
  if (denominator < 1e-8) {
    return null;
  }
  const radius = dotVec3(direction, normalDelta) / denominator;
  if (!Number.isFinite(radius) || radius < 1e-5) {
    return null;
  }
  const center: Vec3 = [
    start[0] - nA[0] * radius,
    start[1] - nA[1] * radius,
    start[2] - nA[2] * radius
  ];
  const startDirection = normalizeVec3(subtractVec3(start, center));
  const endDirection = normalizeVec3(subtractVec3(end, center));
  if (!startDirection || !endDirection) {
    return null;
  }
  const dot = Math.max(
    -1,
    Math.min(1, dotVec3(startDirection, endDirection))
  );
  const angle = Math.acos(dot);
  if (
    !Number.isFinite(angle) ||
    angle < 1e-5 ||
    angle > Math.PI - 1e-5
  ) {
    return null;
  }
  return {
    start,
    end,
    center,
    radius,
    startDirection,
    endDirection,
    angle
  };
}

function edgePoint(curve: EdgeCurve, t: number, smoothness: number): Vec3 {
  if (t <= 0) {
    return curve.start;
  }
  if (t >= 1) {
    return curve.end;
  }
  const linear = lerpVec3(curve.start, curve.end, t);
  if (smoothness <= 0 || curve.center === null) {
    return linear;
  }
  const inverseWeight = Math.sin((1 - t) * curve.angle);
  const weight = Math.sin(t * curve.angle);
  const direction = normalizeVec3([
    curve.startDirection[0] * inverseWeight +
      curve.endDirection[0] * weight,
    curve.startDirection[1] * inverseWeight +
      curve.endDirection[1] * weight,
    curve.startDirection[2] * inverseWeight +
      curve.endDirection[2] * weight
  ]);
  if (!direction) {
    return linear;
  }
  const curved: Vec3 = [
    curve.center[0] + direction[0] * curve.radius,
    curve.center[1] + direction[1] * curve.radius,
    curve.center[2] + direction[2] * curve.radius
  ];
  return lerpVec3(linear, curved, smoothness);
}

function linearEdgeCurve(start: Vec3, end: Vec3): EdgeCurve {
  return {
    start,
    end,
    center: null,
    radius: 0,
    startDirection: [0, 0, 0],
    endDirection: [0, 0, 0],
    angle: 0
  };
}

function addSeamSegment(
  segments: Set<string>,
  a: Vec3,
  b: Vec3
): void {
  segments.add(`${positionKey(a)}|${positionKey(b)}`);
}

/**
 * Subdivide selected edges with an optional cut count and smoothing.
 *
 * Faces with every boundary edge selected become quad grids when they are
 * quads. Triangles and n-gons keep quad-based radial rings (or the existing
 * center fan for one cut) so no face is poked into a triangle fan. Faces with a
 * partial edge selection insert the new cut points into their boundary and
 * remain one n-gon, which prevents T-junctions. Faces with no selected edge are
 * unchanged.
 *
 * Smoothness bends cut points outward along the local edge curvature using a
 * spherical interpolation of the endpoint normals. Original corners stay fixed
 * and open boundaries stay straight. UVs are interpolated per source face,
 * materials persist, and selected seams split onto every child segment.
 */
export function subdivideMeshDetailed(
  mesh: HalfEdgeMesh,
  options: SubdivideOptions = {}
): SubdivideResult {
  if (mesh.faceCount > MAX_SUBDIVIDE_FACES) {
    throw new Error('Subdivide exceeds the face limit.');
  }
  const cuts = options.cuts === undefined ? 1 : options.cuts;
  if (!Number.isInteger(cuts) || cuts < 1 || cuts > MAX_SUBDIVIDE_CUTS) {
    throw new Error(`Subdivide cuts must be an integer from 1 to ${MAX_SUBDIVIDE_CUTS}.`);
  }
  const smoothness = Math.max(
    0,
    Math.min(1, Number.isFinite(options.smoothness ?? 0) ? (options.smoothness ?? 0) : 0)
  );
  const divisions = cuts + 1;

  const selectedFaces = new Set<number>();
  if (options.faces) {
    for (const face of options.faces) {
      if (Number.isInteger(face) && face >= 0 && face < mesh.faceCount) {
        selectedFaces.add(face);
      }
    }
  }

  const sourceFaces: SourceFace[] = [];
  for (let face = 0; face < mesh.faceCount; face += 1) {
    const start = mesh.faceHalfEdge[face];
    const corners: SourceCorner[] = [];
    let halfEdge = start;
    do {
      const vertex = mesh.heOrigin[halfEdge];
      const offset = vertex * 3;
      const uvOffset = halfEdge * 2;
      corners.push({
        vertex,
        edge: mesh.heEdge[halfEdge],
        position: [
          mesh.positions[offset],
          mesh.positions[offset + 1],
          mesh.positions[offset + 2]
        ],
        uv: [mesh.heUv[uvOffset], mesh.heUv[uvOffset + 1]]
      });
      halfEdge = mesh.heNext[halfEdge];
    } while (halfEdge !== start);
    sourceFaces.push({ material: mesh.faceMaterial[face], corners });
  }
  const faceCenters = sourceFaces.map((face) =>
    averageVec3(face.corners.map((corner) => corner.position))
  );

  const selectedEdges = new Set<number>();
  if (options.edges) {
    for (const edge of options.edges) {
      if (Number.isInteger(edge) && edge >= 0 && edge < mesh.edgeCount) {
        selectedEdges.add(edge);
      }
    }
  } else if (selectedFaces.size > 0) {
    for (const face of selectedFaces) {
      for (const corner of sourceFaces[face].corners) {
        selectedEdges.add(corner.edge);
      }
    }
  } else {
    for (let edge = 0; edge < mesh.edgeCount; edge += 1) {
      selectedEdges.add(edge);
    }
  }
  if (selectedEdges.size === 0) {
    throw new Error('Select at least one edge or face to subdivide.');
  }

  const vertexNormals =
    smoothness > 0 ? mesh.computeVertexNormals() : null;
  const edgeCurves = new Map<number, EdgeCurve>();
  for (const edge of selectedEdges) {
    const halfEdge = mesh.edgeHalfEdge[edge];
    if (halfEdge < 0) {
      continue;
    }
    const from = mesh.heOrigin[halfEdge];
    const to = mesh.heOrigin[mesh.heNext[halfEdge]];
    if (from === to) {
      continue;
    }
    const a: Vec3 = [
      mesh.positions[from * 3],
      mesh.positions[from * 3 + 1],
      mesh.positions[from * 3 + 2]
    ];
    const b: Vec3 = [
      mesh.positions[to * 3],
      mesh.positions[to * 3 + 1],
      mesh.positions[to * 3 + 2]
    ];
    const twin = mesh.heTwin[halfEdge];
    const faceA = mesh.heFace[halfEdge];
    const faceB = twin >= 0 ? mesh.heFace[twin] : -1;
    if (vertexNormals === null) {
      edgeCurves.set(edge, linearEdgeCurve(a, b));
      continue;
    }
    const startNormal: Vec3 = [
      vertexNormals[from * 3],
      vertexNormals[from * 3 + 1],
      vertexNormals[from * 3 + 2]
    ];
    const endNormal: Vec3 = [
      vertexNormals[to * 3],
      vertexNormals[to * 3 + 1],
      vertexNormals[to * 3 + 2]
    ];
    edgeCurves.set(
      edge,
      buildEdgeCurve(a, b, startNormal, endNormal, faceA < 0 || faceB < 0) ??
        linearEdgeCurve(a, b)
    );
  }
  if (edgeCurves.size === 0) {
    throw new Error('Select at least one edge or face to subdivide.');
  }

  const edgeSequences = new Map<number, Vec3[]>();
  for (const [edge, curve] of edgeCurves) {
    const sequence: Vec3[] = [];
    for (let index = 0; index <= divisions; index += 1) {
      sequence.push(edgePoint(curve, index / divisions, smoothness));
    }
    edgeSequences.set(edge, sequence);
  }

  const faceSequence = (
    from: SourceCorner,
    to: SourceCorner
  ): Vec3[] | null => {
    const sequence = edgeSequences.get(from.edge);
    if (!sequence) {
      return null;
    }
    const halfEdge = mesh.edgeHalfEdge[from.edge];
    const canonicalFrom = mesh.heOrigin[halfEdge];
    if (from.vertex === canonicalFrom) {
      return sequence;
    }
    if (to.vertex === canonicalFrom) {
      return [...sequence].reverse();
    }
    return sequence;
  };

  const selectedCountFor = (face: SourceFace): number => {
    let count = 0;
    for (const corner of face.corners) {
      if (edgeSequences.has(corner.edge)) {
        count += 1;
      }
    }
    return count;
  };

  const sampleSequence = (sequence: readonly Vec3[], t: number): Vec3 => {
    if (sequence.length === 1) {
      return sequence[0];
    }
    const scaled = Math.max(0, Math.min(1, t)) * (sequence.length - 1);
    const index = Math.floor(scaled);
    const next = Math.min(sequence.length - 1, index + 1);
    return lerpVec3(sequence[index], sequence[next], scaled - index);
  };

  /**
   * Move face centers with the smoothed boundary. A Coons patch center keeps
   * the interior consistent with the curved edge samples; triangles and n-gons
   * use the average of their corners and curved edge midpoints.
   */
  const smoothedFaceCenters: Vec3[] = sourceFaces.map((face, faceIndex) => {
    if (smoothness <= 0 || selectedCountFor(face) !== face.corners.length) {
      return faceCenters[faceIndex];
    }
    const corners = face.corners;
    if (corners.length === 4) {
      const bottom = faceSequence(corners[0], corners[1]);
      const right = faceSequence(corners[1], corners[2]);
      const top = faceSequence(corners[2], corners[3]);
      const left = faceSequence(corners[3], corners[0]);
      if (bottom && right && top && left) {
        const u = 0.5;
        const v = 0.5;
        const bottomPoint = sampleSequence(bottom, u);
        const topPoint = sampleSequence(top, 1 - u);
        const leftPoint = sampleSequence(left, 1 - v);
        const rightPoint = sampleSequence(right, v);
        const c0 = corners[0].position;
        const c1 = corners[1].position;
        const c2 = corners[2].position;
        const c3 = corners[3].position;
        const bilinear: Vec3 = [
          c0[0] * (1 - u) * (1 - v) +
            c1[0] * u * (1 - v) +
            c2[0] * u * v +
            c3[0] * (1 - u) * v,
          c0[1] * (1 - u) * (1 - v) +
            c1[1] * u * (1 - v) +
            c2[1] * u * v +
            c3[1] * (1 - u) * v,
          c0[2] * (1 - u) * (1 - v) +
            c1[2] * u * (1 - v) +
            c2[2] * u * v +
            c3[2] * (1 - u) * v
        ];
        return [
          bottomPoint[0] * (1 - v) +
            topPoint[0] * v +
            leftPoint[0] * (1 - u) +
            rightPoint[0] * u -
            bilinear[0],
          bottomPoint[1] * (1 - v) +
            topPoint[1] * v +
            leftPoint[1] * (1 - u) +
            rightPoint[1] * u -
            bilinear[1],
          bottomPoint[2] * (1 - v) +
            topPoint[2] * v +
            leftPoint[2] * (1 - u) +
            rightPoint[2] * u -
            bilinear[2]
        ] as Vec3;
      }
    }
    const samples: Vec3[] = [];
    for (let index = 0; index < corners.length; index += 1) {
      const current = corners[index];
      const next = corners[(index + 1) % corners.length];
      samples.push(current.position);
      const sequence = faceSequence(current, next);
      if (sequence) {
        samples.push(sampleSequence(sequence, 0.5));
      }
    }
    return averageVec3(samples);
  });

  let outputEstimate = 0;
  for (const face of sourceFaces) {
    const count = selectedCountFor(face);
    if (count === 0 || count !== face.corners.length) {
      outputEstimate += 1;
    } else if (face.corners.length === 4) {
      outputEstimate += divisions * divisions;
    } else if (cuts === 1) {
      outputEstimate += face.corners.length;
    } else {
      const boundaryPoints = face.corners.length * divisions;
      outputEstimate += cuts * boundaryPoints + 1;
    }
  }
  if (outputEstimate > MAX_SUBDIVIDE_OUTPUT_FACES) {
    throw new Error(
      `Subdivide would create ${outputEstimate.toLocaleString()} faces, above the ${MAX_SUBDIVIDE_OUTPUT_FACES.toLocaleString()}-face limit.`
    );
  }

  const faces: MeshFaceSpec[] = [];
  const childFaces: number[] = [];

  for (let face = 0; face < mesh.faceCount; face += 1) {
    const source = sourceFaces[face];
    const corners = source.corners;
    const firstChild = faces.length;
    const count = selectedCountFor(source);

    if (count === 0) {
      faces.push({
        material: source.material,
        corners: corners.map((corner) => ({
          position: corner.position,
          uv: corner.uv
        }))
      });
    } else if (count === corners.length && corners.length === 4) {
      const bottom = faceSequence(corners[0], corners[1]);
      const right = faceSequence(corners[1], corners[2]);
      const top = faceSequence(corners[2], corners[3]);
      const left = faceSequence(corners[3], corners[0]);
      if (!bottom || !right || !top || !left) {
        throw new Error('Subdivide could not resolve every selected quad edge.');
      }
      const c0 = corners[0].position;
      const c1 = corners[1].position;
      const c2 = corners[2].position;
      const c3 = corners[3].position;
      const u0 = corners[0].uv;
      const u1 = corners[1].uv;
      const u2 = corners[2].uv;
      const u3 = corners[3].uv;
      const point = (uIndex: number, vIndex: number): Vec3 => {
        const u = uIndex / divisions;
        const v = vIndex / divisions;
        if (uIndex === 0) {
          return left[divisions - vIndex];
        }
        if (uIndex === divisions) {
          return right[vIndex];
        }
        if (vIndex === 0) {
          return bottom[uIndex];
        }
        if (vIndex === divisions) {
          return top[divisions - uIndex];
        }
        const bottomPoint = bottom[uIndex];
        const topPoint = top[divisions - uIndex];
        const leftPoint = left[divisions - vIndex];
        const rightPoint = right[vIndex];
        const bilinear: Vec3 = [
          c0[0] * (1 - u) * (1 - v) +
            c1[0] * u * (1 - v) +
            c2[0] * u * v +
            c3[0] * (1 - u) * v,
          c0[1] * (1 - u) * (1 - v) +
            c1[1] * u * (1 - v) +
            c2[1] * u * v +
            c3[1] * (1 - u) * v,
          c0[2] * (1 - u) * (1 - v) +
            c1[2] * u * (1 - v) +
            c2[2] * u * v +
            c3[2] * (1 - u) * v
        ];
        return [
          bottomPoint[0] * (1 - v) +
            topPoint[0] * v +
            leftPoint[0] * (1 - u) +
            rightPoint[0] * u -
            bilinear[0],
          bottomPoint[1] * (1 - v) +
            topPoint[1] * v +
            leftPoint[1] * (1 - u) +
            rightPoint[1] * u -
            bilinear[1],
          bottomPoint[2] * (1 - v) +
            topPoint[2] * v +
            leftPoint[2] * (1 - u) +
            rightPoint[2] * u -
            bilinear[2]
        ];
      };
      const uvAt = (uIndex: number, vIndex: number): Vec2 => {
        const u = uIndex / divisions;
        const v = vIndex / divisions;
        return [
          u0[0] * (1 - u) * (1 - v) +
            u1[0] * u * (1 - v) +
            u2[0] * u * v +
            u3[0] * (1 - u) * v,
          u0[1] * (1 - u) * (1 - v) +
            u1[1] * u * (1 - v) +
            u2[1] * u * v +
            u3[1] * (1 - u) * v
        ];
      };
      for (let v = 0; v < divisions; v += 1) {
        for (let u = 0; u < divisions; u += 1) {
          faces.push({
            material: source.material,
            corners: [
              { position: point(u, v), uv: uvAt(u, v) },
              { position: point(u + 1, v), uv: uvAt(u + 1, v) },
              { position: point(u + 1, v + 1), uv: uvAt(u + 1, v + 1) },
              { position: point(u, v + 1), uv: uvAt(u, v + 1) }
            ]
          });
        }
      }
    } else if (count === corners.length && cuts === 1) {
      const center = smoothedFaceCenters[face];
      const centerUv = averageVec2(corners.map((corner) => corner.uv));
      for (let index = 0; index < corners.length; index += 1) {
        const current = corners[index];
        const next = corners[(index + 1) % corners.length];
        const previous = corners[(index + corners.length - 1) % corners.length];
        const midNext = faceSequence(current, next)?.[1];
        const midPrevious = faceSequence(previous, current)?.[1];
        if (!midNext || !midPrevious) {
          throw new Error('Subdivide could not resolve every selected face edge.');
        }
        faces.push({
          material: source.material,
          corners: [
            { position: current.position, uv: current.uv },
            { position: midNext, uv: lerpVec2(current.uv, next.uv, 0.5) },
            { position: center, uv: centerUv },
            { position: midPrevious, uv: lerpVec2(previous.uv, current.uv, 0.5) }
          ]
        });
      }
    } else if (count === corners.length) {
      const boundary: PointCorner[] = [];
      for (let index = 0; index < corners.length; index += 1) {
        const current = corners[index];
        const next = corners[(index + 1) % corners.length];
        const sequence = faceSequence(current, next);
        if (!sequence) {
          throw new Error('Subdivide could not resolve every selected face edge.');
        }
        boundary.push({ position: current.position, uv: current.uv });
        for (let cut = 1; cut <= cuts; cut += 1) {
          boundary.push({
            position: sequence[cut],
            uv: lerpVec2(current.uv, next.uv, cut / divisions)
          });
        }
      }
      const center = smoothedFaceCenters[face];
      const centerUv = averageVec2(corners.map((corner) => corner.uv));
      const rings: PointCorner[][] = [boundary];
      for (let ring = 1; ring <= cuts; ring += 1) {
        const factor = ring / divisions;
        rings.push(
          boundary.map((corner) => ({
            position: lerpVec3(corner.position, center, factor),
            uv: lerpVec2(corner.uv, centerUv, factor)
          }))
        );
      }
      for (let ring = 1; ring <= cuts; ring += 1) {
        const previous = rings[ring - 1];
        const current = rings[ring];
        for (let index = 0; index < boundary.length; index += 1) {
          const next = (index + 1) % boundary.length;
          faces.push({
            material: source.material,
            corners: [
              { position: previous[index].position, uv: previous[index].uv },
              { position: previous[next].position, uv: previous[next].uv },
              { position: current[next].position, uv: current[next].uv },
              { position: current[index].position, uv: current[index].uv }
            ]
          });
        }
      }
      faces.push({
        material: source.material,
        corners: rings[cuts].map((corner) => ({
          position: corner.position,
          uv: corner.uv
        }))
      });
    } else {
      const polygon: PointCorner[] = [];
      for (let index = 0; index < corners.length; index += 1) {
        const current = corners[index];
        const next = corners[(index + 1) % corners.length];
        polygon.push({ position: current.position, uv: current.uv });
        const sequence = faceSequence(current, next);
        if (!sequence) {
          continue;
        }
        for (let cut = 1; cut <= cuts; cut += 1) {
          polygon.push({
            position: sequence[cut],
            uv: lerpVec2(current.uv, next.uv, cut / divisions)
          });
        }
      }
      if (polygon.length >= 3) {
        faces.push({ material: source.material, corners: polygon });
      }
    }

    if (selectedFaces.has(face)) {
      for (let index = firstChild; index < faces.length; index += 1) {
        childFaces.push(index);
      }
    }
  }

  const seamSegments = new Set<string>();
  for (let edge = 0; edge < mesh.edgeCount; edge += 1) {
    if (!mesh.isEdgeSeam(edge)) {
      continue;
    }
    const halfEdge = mesh.edgeHalfEdge[edge];
    if (halfEdge < 0) {
      continue;
    }
    const from = mesh.heOrigin[halfEdge];
    const to = mesh.heOrigin[mesh.heNext[halfEdge]];
    const sequence = edgeSequences.get(edge);
    if (sequence) {
      for (let index = 0; index < sequence.length - 1; index += 1) {
        addSeamSegment(seamSegments, sequence[index], sequence[index + 1]);
      }
    } else {
      addSeamSegment(
        seamSegments,
        [
          mesh.positions[from * 3],
          mesh.positions[from * 3 + 1],
          mesh.positions[from * 3 + 2]
        ],
        [
          mesh.positions[to * 3],
          mesh.positions[to * 3 + 1],
          mesh.positions[to * 3 + 2]
        ]
      );
    }
  }

  const result = HalfEdgeMesh.fromPolygons(faces);
  if (seamSegments.size > 0) {
    for (let edge = 0; edge < result.edgeCount; edge += 1) {
      const halfEdge = result.edgeHalfEdge[edge];
      const from = result.heOrigin[halfEdge];
      const to = result.heOrigin[result.heNext[halfEdge]];
      const fromKey = positionKey([
        result.positions[from * 3],
        result.positions[from * 3 + 1],
        result.positions[from * 3 + 2]
      ]);
      const toKey = positionKey([
        result.positions[to * 3],
        result.positions[to * 3 + 1],
        result.positions[to * 3 + 2]
      ]);
      if (
        seamSegments.has(`${fromKey}|${toKey}`) ||
        seamSegments.has(`${toKey}|${fromKey}`)
      ) {
        result.setEdgeSeam(edge, true);
      }
    }
  }

  return { mesh: result, faces: childFaces };
}

/**
 * Subdivide faces once with the default linear one-cut behavior.
 *
 * With no selection, or with every face selected, each face is split into
 * quads around its centroid and shared edge midpoints. With a partial face
 * selection, only the edges of those faces are split; adjacent unselected faces
 * insert the midpoint into their boundary instead of being triangulated.
 */
export function subdivideMesh(
  mesh: HalfEdgeMesh,
  selectedFaces?: ReadonlySet<number>
): HalfEdgeMesh {
  return subdivideMeshDetailed(mesh, {
    faces: selectedFaces && selectedFaces.size > 0 ? selectedFaces : undefined
  }).mesh;
}
