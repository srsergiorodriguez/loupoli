import {
  HalfEdgeMesh,
  type MeshCornerSpec,
  type MeshFaceSpec,
  type Vec2,
  type Vec3
} from './HalfEdgeMesh';

/** Result of the single-edge bevel compatibility wrapper. */
export interface BevelEdgeResult {
  readonly mesh: HalfEdgeMesh;
  /** Chamfer face in the rebuilt mesh. */
  readonly chamferFace: number;
}

interface FaceCorner {
  readonly halfEdge: number;
  readonly vertex: number;
  readonly position: Vec3;
  readonly uv: Vec2;
}

function add(a: Vec3, b: Vec3): Vec3 {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

function subtract(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function scale(v: Vec3, amount: number): Vec3 {
  return [v[0] * amount, v[1] * amount, v[2] * amount];
}

function dot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function cross(a: Vec3, b: Vec3): Vec3 {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0]
  ];
}

function normalize(v: Vec3): Vec3 {
  const length = Math.hypot(v[0], v[1], v[2]);
  if (length <= 1e-9) {
    throw new Error('Bevel cannot use a zero-length edge or face normal.');
  }
  return [v[0] / length, v[1] / length, v[2] / length];
}

function lerp(a: Vec2, b: Vec2, t: number): Vec2 {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}

function faceCorners(mesh: HalfEdgeMesh, face: number): FaceCorner[] {
  const corners: FaceCorner[] = [];
  const start = mesh.faceHalfEdge[face];
  let current = start;
  do {
    const vertex = mesh.heOrigin[current];
    const offset = vertex * 3;
    const uvOffset = current * 2;
    corners.push({
      halfEdge: current,
      vertex,
      position: [
        mesh.positions[offset],
        mesh.positions[offset + 1],
        mesh.positions[offset + 2]
      ],
      uv: [mesh.heUv[uvOffset], mesh.heUv[uvOffset + 1]]
    });
    current = mesh.heNext[current];
  } while (current !== start);
  return corners;
}

/** Newell normal for a potentially non-planar polygon. */
function faceNormal(corners: readonly FaceCorner[]): Vec3 {
  let x = 0;
  let y = 0;
  let z = 0;
  for (let index = 0; index < corners.length; index += 1) {
    const a = corners[index].position;
    const b = corners[(index + 1) % corners.length].position;
    x += (a[1] - b[1]) * (a[2] + b[2]);
    y += (a[2] - b[2]) * (a[0] + b[0]);
    z += (a[0] - b[0]) * (a[1] + b[1]);
  }
  return normalize([x, y, z]);
}

function cornerSpec(corner: FaceCorner): MeshCornerSpec {
  return {
    position: [...corner.position] as Vec3,
    uv: [...corner.uv] as Vec2
  };
}

function detach(spec: MeshCornerSpec): MeshCornerSpec {
  return {
    position: [...spec.position] as Vec3,
    uv: [...spec.uv] as Vec2
  };
}

/** Outgoing half-edges around one vertex in deterministic face order. */
function outgoingHalfEdges(mesh: HalfEdgeMesh, vertex: number): number[] {
  const start = mesh.vertexOut[vertex];
  if (start < 0) {
    throw new Error('Bevel requires a connected vertex.');
  }
  const result: number[] = [];
  let current = start;
  do {
    result.push(current);
    let previous = current;
    while (mesh.heNext[previous] !== current) {
      previous = mesh.heNext[previous];
    }
    const twin = mesh.heTwin[previous];
    if (twin < 0) {
      throw new Error('Bevel reached an open boundary.');
    }
    current = twin;
  } while (current !== start && result.length <= mesh.halfEdgeCount);
  return result;
}

/** Result of one single-edge bevel operation. */
export function bevelEdge(
  mesh: HalfEdgeMesh,
  edge: number,
  amount: number
): BevelEdgeResult {
  const result = bevelEdges(mesh, [edge], amount);
  return { mesh: result.mesh, chamferFace: result.faces[0] };
}

/**
 * Unique edges contained in a face selection.
 *
 * This follows Blender's face-mode bevel behavior: every edge of every selected
 * face is included, including edges shared by two selected faces. Open boundary
 * edges remain in the list so the bevel validator can reject unsupported input
 * instead of silently dropping part of the selection.
 */
export function faceBevelEdgeIndices(
  mesh: HalfEdgeMesh,
  faces: readonly number[]
): number[] {
  const edges = new Set<number>();
  for (const face of faces) {
    if (!Number.isInteger(face) || face < 0 || face >= mesh.faceCount) {
      continue;
    }
    const start = mesh.faceHalfEdge[face];
    let halfEdge = start;
    do {
      const edge = mesh.heEdge[halfEdge];
      if (edge >= 0 && edge < mesh.edgeCount) {
        edges.add(edge);
      }
      halfEdge = mesh.heNext[halfEdge];
    } while (halfEdge !== start);
  }
  return [...edges].sort((a, b) => a - b);
}

/** Result of a generalized one-segment edge bevel. */
export interface BevelEdgesResult {
  readonly mesh: HalfEdgeMesh;
  /** New chamfer and vertex-cap faces, in deterministic order. */
  readonly faces: readonly number[];
}

interface CornerPlan {
  readonly face: number;
  readonly vertex: number;
  readonly previous: FaceCorner;
  readonly next: FaceCorner;
  readonly previousEdge: number;
  readonly nextEdge: number;
  readonly previousSelected: boolean;
  readonly nextSelected: boolean;
  readonly replacements: readonly MeshCornerSpec[];
}

function positionKey(position: Vec3): string {
  return `${Math.fround(position[0])}|${Math.fround(position[1])}|${Math.fround(
    position[2]
  )}`;
}

function averagePosition(points: readonly Vec3[]): Vec3 {
  const result: Vec3 = [0, 0, 0];
  for (const point of points) {
    result[0] += point[0];
    result[1] += point[1];
    result[2] += point[2];
  }
  const scaleValue = 1 / Math.max(1, points.length);
  return [result[0] * scaleValue, result[1] * scaleValue, result[2] * scaleValue];
}

/** Whether every face fan around a vertex is closed and manifold. */
function isClosedVertex(mesh: HalfEdgeMesh, vertex: number): boolean {
  const start = mesh.vertexOut[vertex];
  if (start < 0) {
    return false;
  }
  let current = start;
  let steps = 0;
  do {
    if (mesh.heFace[current] < 0) {
      return false;
    }
    let previous = current;
    while (mesh.heNext[previous] !== current) {
      previous = mesh.heNext[previous];
    }
    const twin = mesh.heTwin[previous];
    if (twin < 0 || mesh.heFace[twin] < 0) {
      return false;
    }
    current = twin;
    steps += 1;
  } while (current !== start && steps <= mesh.halfEdgeCount);
  return current === start;
}

/**
 * Bevel a connected or disconnected set of interior manifold edges.
 *
 * The construction is a one-segment chamfer. Every selected edge receives an
 * offset segment in each adjacent face. At a beveled vertex, each incident
 * face replaces its corner with points along the face edges (or one inward
 * intersection when both corner edges are selected); the remaining ring
 * becomes a cap polygon. This handles arbitrary vertex valence and shared
 * bevel endpoints without triangular fans or an external geometry kernel.
 */
export function bevelEdges(
  mesh: HalfEdgeMesh,
  indices: readonly number[],
  amount: number
): BevelEdgesResult {
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error('Bevel amount must be a positive finite number.');
  }
  const selected = new Set(indices);
  if (selected.size === 0) {
    throw new Error('Select at least one edge to bevel.');
  }
  const beveledVertices = new Set<number>();
  const selectedHalfEdges = new Map<number, number>();
  for (const edge of selected) {
    if (!Number.isInteger(edge) || edge < 0 || edge >= mesh.edgeCount) {
      throw new RangeError(`Edge ${edge} is outside the mesh.`);
    }
    const halfEdge = mesh.edgeHalfEdge[edge];
    const twin = mesh.heTwin[halfEdge];
    const first = mesh.heFace[halfEdge];
    const second = twin >= 0 ? mesh.heFace[twin] : -1;
    if (twin < 0 || first < 0 || second < 0) {
      throw new Error('Bevel requires interior manifold edges.');
    }
    if (first === second) {
      throw new Error('Bevel requires two distinct adjacent faces.');
    }
    const start = mesh.heOrigin[halfEdge];
    const end = mesh.heOrigin[mesh.heNext[halfEdge]];
    if (!isClosedVertex(mesh, start) || !isClosedVertex(mesh, end)) {
      throw new Error('Bevel cannot run into an open boundary.');
    }
    selectedHalfEdges.set(edge, halfEdge);
    beveledVertices.add(start);
    beveledVertices.add(end);
  }

  // Validate the width against every edge that will be split at a beveled
  // vertex. Keeping the offset strictly inside each edge avoids degenerate
  // replacement points and silently clamped geometry.
  for (const vertex of beveledVertices) {
    const position = mesh.getVertexPosition(vertex);
    const outgoing = outgoingHalfEdges(mesh, vertex);
    for (const halfEdge of outgoing) {
      const other = mesh.heOrigin[mesh.heNext[halfEdge]];
      if (other === vertex) {
        continue;
      }
      const target = mesh.getVertexPosition(other);
      const length = Math.hypot(
        target[0] - position[0],
        target[1] - position[1],
        target[2] - position[2]
      );
      if (length <= 1e-8) {
        throw new Error('Bevel encountered a zero-length edge.');
      }
      if (amount >= length * 0.999) {
        throw new Error('Bevel amount is too large for the endpoint corner.');
      }
    }
  }

  const pointPositions = new Map<string, Vec3>();
  const edgePointPosition = (
    vertex: number,
    edge: number
  ): Vec3 => {
    const key = `${vertex}:${edge}`;
    const cached = pointPositions.get(key);
    if (cached) {
      return cached;
    }
    const halfEdge = mesh.edgeHalfEdge[edge];
    const first = mesh.heOrigin[halfEdge];
    const second = mesh.heOrigin[mesh.heNext[halfEdge]];
    const other = first === vertex ? second : first;
    const position = normalize(
      subtract(mesh.getVertexPosition(other), mesh.getVertexPosition(vertex))
    );
    const point: Vec3 = [
      mesh.getVertexPosition(vertex)[0] + position[0] * amount,
      mesh.getVertexPosition(vertex)[1] + position[1] * amount,
      mesh.getVertexPosition(vertex)[2] + position[2] * amount
    ];
    pointPositions.set(key, point);
    return point;
  };

  const edgePointSpec = (
    vertex: number,
    edge: number,
    corner: FaceCorner,
    other: FaceCorner
  ): MeshCornerSpec => {
    const from = corner.position;
    const to = other.position;
    const length = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
    const t = amount / Math.max(length, 1e-9);
    return {
      position: [...edgePointPosition(vertex, edge)] as Vec3,
      uv: lerp(corner.uv, other.uv, t)
    };
  };

  const cornerPlans = new Map<string, CornerPlan>();
  const cornerKey = (face: number, vertex: number): string => `${face}:${vertex}`;
  const facePlans = new Map<number, FaceCorner[]>();
  const faceNormals = new Map<number, Vec3>();
  for (let face = 0; face < mesh.faceCount; face += 1) {
    const corners = faceCorners(mesh, face);
    facePlans.set(face, corners);
    faceNormals.set(face, faceNormal(corners));
  }

  for (const [face, corners] of facePlans) {
    for (let index = 0; index < corners.length; index += 1) {
      const corner = corners[index];
      if (!beveledVertices.has(corner.vertex)) {
        continue;
      }
      const previous = corners[(index - 1 + corners.length) % corners.length];
      const next = corners[(index + 1) % corners.length];
      const previousEdge = mesh.heEdge[previous.halfEdge];
      const nextEdge = mesh.heEdge[corner.halfEdge];
      const previousSelected = selected.has(previousEdge);
      const nextSelected = selected.has(nextEdge);
      let replacements: MeshCornerSpec[];
      if (!previousSelected && !nextSelected) {
        // A beveled vertex trims every face corner touching it, even when this
        // particular face has no selected edge of its own.
        replacements = [
          edgePointSpec(corner.vertex, previousEdge, corner, previous),
          edgePointSpec(corner.vertex, nextEdge, corner, next)
        ];
      } else if (previousSelected && nextSelected) {
        const normal = faceNormals.get(face) as Vec3;
        const center = averagePosition(corners.map((item) => item.position));
        const inward = (from: Vec3, to: Vec3): Vec3 => {
          const tangent = normalize(subtract(to, from));
          const candidate = cross(normal, tangent);
          return dot(candidate, subtract(center, from)) >= 0
            ? candidate
            : scale(candidate, -1);
        };
        const previousInward = inward(corner.position, previous.position);
        const nextInward = inward(corner.position, next.position);
        const a = add(
          corner.position,
          scale(nextInward, amount)
        );
        const b = add(
          corner.position,
          scale(previousInward, amount)
        );
        const nextDirection = normalize(subtract(next.position, corner.position));
        const previousDirection = normalize(
          subtract(previous.position, corner.position)
        );
        const denominator = dot(cross(nextDirection, previousDirection), normal);
        if (Math.abs(denominator) <= 1e-9) {
          throw new Error('Bevel cannot resolve a collinear face corner.');
        }
        const t = dot(cross(subtract(b, a), previousDirection), normal) / denominator;
        const point = add(a, scale(nextDirection, t));
        const offset = subtract(point, corner.position);
        const bDot = dot(nextDirection, previousDirection);
        const d = dot(offset, nextDirection);
        const e = dot(offset, previousDirection);
        const determinant = 1 - bDot * bDot;
        if (Math.abs(determinant) <= 1e-9) {
          throw new Error('Bevel cannot resolve a collinear face corner.');
        }
        const alpha = (d - bDot * e) / determinant;
        const beta = (e - bDot * d) / determinant;
        replacements = [
          {
            position: point,
            uv: [
              corner.uv[0] +
                alpha * (next.uv[0] - corner.uv[0]) +
                beta * (previous.uv[0] - corner.uv[0]),
              corner.uv[1] +
                alpha * (next.uv[1] - corner.uv[1]) +
                beta * (previous.uv[1] - corner.uv[1])
            ]
          }
        ];
      } else if (previousSelected) {
        replacements = [
          edgePointSpec(corner.vertex, nextEdge, corner, next)
        ];
      } else {
        replacements = [
          edgePointSpec(corner.vertex, previousEdge, corner, previous)
        ];
      }
      cornerPlans.set(cornerKey(face, corner.vertex), {
        face,
        vertex: corner.vertex,
        previous,
        next,
        previousEdge,
        nextEdge,
        previousSelected,
        nextSelected,
        replacements
      });
    }
  }

  const replacementFor = (
    face: number,
    vertex: number
  ): MeshCornerSpec => {
    const plan = cornerPlans.get(cornerKey(face, vertex));
    if (!plan || plan.replacements.length !== 1) {
      throw new Error('Bevel could not resolve an edge endpoint.');
    }
    return detach(plan.replacements[0]);
  };

  const faces: MeshFaceSpec[] = [];
  const newFaces: number[] = [];
  for (let face = 0; face < mesh.faceCount; face += 1) {
    const corners = facePlans.get(face) as FaceCorner[];
    const outputs: MeshCornerSpec[] = [];
    for (const corner of corners) {
      const plan = cornerPlans.get(cornerKey(face, corner.vertex));
      if (plan) {
        for (const replacement of plan.replacements) {
          outputs.push(detach(replacement));
        }
      } else {
        outputs.push(cornerSpec(corner));
      }
    }
    const deduped: MeshCornerSpec[] = [];
    for (const output of outputs) {
      const previous = deduped[deduped.length - 1];
      if (!previous || positionKey(previous.position) !== positionKey(output.position)) {
        deduped.push(output);
      }
    }
    if (
      deduped.length > 1 &&
      positionKey(deduped[0].position) ===
        positionKey(deduped[deduped.length - 1].position)
    ) {
      deduped.pop();
    }
    if (deduped.length < 3) {
      throw new Error('Bevel would collapse an adjacent face.');
    }
    faces.push({ corners: deduped, material: mesh.faceMaterial[face] });
  }

  // One chamfer quad per selected edge. The endpoints are the single offset
  // points contributed by each adjacent face at the edge's two endpoints.
  const chamferSeamSegments = new Map<number, readonly (readonly [Vec3, Vec3])[]>();
  for (const edge of selected) {
    const halfEdge = selectedHalfEdges.get(edge);
    if (halfEdge === undefined) {
      continue;
    }
    const twin = mesh.heTwin[halfEdge];
    const firstFace = mesh.heFace[halfEdge];
    const secondFace = mesh.heFace[twin];
    const start = mesh.heOrigin[halfEdge];
    const end = mesh.heOrigin[mesh.heNext[halfEdge]];
    const firstStart = replacementFor(firstFace, start);
    const firstEnd = replacementFor(firstFace, end);
    const secondStart = replacementFor(secondFace, end);
    const secondEnd = replacementFor(secondFace, start);
    if (mesh.isEdgeSeam(edge)) {
      // A beveled seam edge has no single successor. Follow Blender's seam
      // propagation and mark both long chamfer boundaries, keeping the new
      // chamfer strip in its own UV island instead of guessing one side.
      chamferSeamSegments.set(edge, [
        [firstStart.position, firstEnd.position],
        [secondEnd.position, secondStart.position]
      ]);
    }
    newFaces.push(faces.length);
    faces.push({
      material: mesh.faceMaterial[firstFace],
      corners: [firstEnd, firstStart, secondEnd, secondStart]
    });
  }

  // Cap the remaining ring around each beveled vertex. With one or two unique
  // points the neighboring chamfers already share that edge, so no face is
  // needed; three or more points form a corner polygon.
  for (const vertex of beveledVertices) {
    const outgoing = outgoingHalfEdges(mesh, vertex);
    const points: MeshCornerSpec[] = [];
    const seen = new Set<string>();
    let material = 0;
    let first = true;
    for (const halfEdge of outgoing) {
      const face = mesh.heFace[halfEdge];
      if (first) {
        material = mesh.faceMaterial[face];
        first = false;
      }
      const plan = cornerPlans.get(cornerKey(face, vertex));
      if (!plan) {
        continue;
      }
      for (const replacement of plan.replacements) {
        const key = positionKey(replacement.position);
        if (!seen.has(key)) {
          seen.add(key);
          points.push(detach(replacement));
        }
      }
    }
    if (points.length < 3) {
      continue;
    }
    let normal: Vec3 = [0, 0, 0];
    for (let index = 0; index < points.length; index += 1) {
      const a = points[index].position;
      const b = points[(index + 1) % points.length].position;
      normal[0] += (a[1] - b[1]) * (a[2] + b[2]);
      normal[1] += (a[2] - b[2]) * (a[0] + b[0]);
      normal[2] += (a[0] - b[0]) * (a[1] + b[1]);
    }
    const expected: Vec3 = [0, 0, 0];
    for (const halfEdge of outgoing) {
      const faceNormalValue = faceNormals.get(mesh.heFace[halfEdge]);
      if (faceNormalValue) {
        expected[0] += faceNormalValue[0];
        expected[1] += faceNormalValue[1];
        expected[2] += faceNormalValue[2];
      }
    }
    if (dot(normal, expected) < 0) {
      points.reverse();
    }
    newFaces.push(faces.length);
    faces.push({ corners: points, material });
  }

  const result = HalfEdgeMesh.fromPolygons(faces);

  // Carry seams across surviving unselected edges. Beveling shortens every
  // unselected edge that meets a beveled vertex, so matching whole source
  // segments is not enough; map each endpoint to its offset point and find the
  // corresponding shorter edge in the rebuilt mesh.
  const sourceKey = (position: Vec3): string =>
    `${Math.fround(position[0])}|${Math.fround(position[1])}|${Math.fround(position[2])}`;
  const resultVertices = new Map<string, number>();
  for (let vertex = 0; vertex < result.vertexCount; vertex += 1) {
    resultVertices.set(sourceKey(result.getVertexPosition(vertex)), vertex);
  }
  const resultEdgeBetween = (a: Vec3, b: Vec3): number | null => {
    const startKey = sourceKey(a);
    const endKey = sourceKey(b);
    if (!resultVertices.has(startKey) || !resultVertices.has(endKey)) {
      return null;
    }
    for (let resultEdge = 0; resultEdge < result.edgeCount; resultEdge += 1) {
      const resultHalfEdge = result.edgeHalfEdge[resultEdge];
      const from = result.heOrigin[resultHalfEdge];
      const to = result.heOrigin[result.heNext[resultHalfEdge]];
      const fromKey = sourceKey(result.getVertexPosition(from));
      const toKey = sourceKey(result.getVertexPosition(to));
      if (
        (fromKey === startKey && toKey === endKey) ||
        (fromKey === endKey && toKey === startKey)
      ) {
        return resultEdge;
      }
    }
    return null;
  };

  // A seam on a beveled edge becomes two long chamfer boundaries.
  for (const segments of chamferSeamSegments.values()) {
    for (const [a, b] of segments) {
      const resultEdge = resultEdgeBetween(a, b);
      if (resultEdge !== null) {
        result.setEdgeSeam(resultEdge, true);
      }
    }
  }

  for (let edge = 0; edge < mesh.edgeCount; edge += 1) {
    if (!mesh.isEdgeSeam(edge) || selected.has(edge)) {
      continue;
    }
    const halfEdge = mesh.edgeHalfEdge[edge];
    const startVertex = mesh.heOrigin[halfEdge];
    const endVertex = mesh.heOrigin[mesh.heNext[halfEdge]];
    const start = beveledVertices.has(startVertex)
      ? edgePointPosition(startVertex, edge)
      : mesh.getVertexPosition(startVertex);
    const end = beveledVertices.has(endVertex)
      ? edgePointPosition(endVertex, edge)
      : mesh.getVertexPosition(endVertex);
    const resultEdge = resultEdgeBetween(start, end);
    if (resultEdge !== null) {
      result.setEdgeSeam(resultEdge, true);
    }
  }

  return { mesh: result, faces: newFaces };
}
