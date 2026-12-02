import {
  HalfEdgeMesh,
  type MeshCornerSpec,
  type MeshFaceSpec,
  type Vec2,
  type Vec3
} from './HalfEdgeMesh';
import type {
  EvaluatedModifierMesh,
  ModifierProvenance
} from './modifiers';
import { MAX_MODIFIER_FACES } from './modifierLimits';

/** Maximum Catmull-Clark levels exposed by the simplified modifier. */
export const MAX_SUBDIVISION_LEVELS = 2;

/** One face corner of the current subdivision cage. */
interface SourceCorner {
  readonly vertex: number;
  readonly edge: number;
  readonly position: Vec3;
  readonly uv: Vec2;
}

/** One cage face with its material and base provenance. */
interface SourceFace {
  readonly material: number;
  readonly corners: readonly SourceCorner[];
  readonly baseFace: number;
}

/** One output face plus the current-cage elements it came from. */
interface ChildFace {
  readonly corners: readonly MeshCornerSpec[];
  readonly material: number;
  readonly baseFace: number;
}

function positionKey(position: readonly number[]): string {
  return `${Math.fround(position[0])}|${Math.fround(position[1])}|${Math.fround(position[2])}`;
}

function edgeKey(a: Vec3, b: Vec3): string {
  const first = positionKey(a);
  const second = positionKey(b);
  return first < second ? `${first}/${second}` : `${second}/${first}`;
}

function addVec3(a: Vec3, b: Vec3): Vec3 {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

function scaleVec3(value: Vec3, scale: number): Vec3 {
  return [value[0] * scale, value[1] * scale, value[2] * scale];
}

function averageVec3(values: readonly Vec3[]): Vec3 {
  if (values.length === 0) {
    return [0, 0, 0];
  }
  let x = 0;
  let y = 0;
  let z = 0;
  for (const value of values) {
    x += value[0];
    y += value[1];
    z += value[2];
  }
  return [x / values.length, y / values.length, z / values.length];
}

function averageVec2(values: readonly Vec2[]): Vec2 {
  if (values.length === 0) {
    return [0, 0];
  }
  let u = 0;
  let v = 0;
  for (const value of values) {
    u += value[0];
    v += value[1];
  }
  return [u / values.length, v / values.length];
}

function midpoint(a: Vec3, b: Vec3): Vec3 {
  return [(a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5, (a[2] + b[2]) * 0.5];
}

function midpointUv(a: Vec2, b: Vec2): Vec2 {
  return [(a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5];
}

function identityLinear(): number[] {
  return [1, 0, 0, 0, 1, 0, 0, 0, 1];
}

function readPosition(mesh: HalfEdgeMesh, vertex: number): Vec3 {
  const offset = vertex * 3;
  return [
    mesh.positions[offset],
    mesh.positions[offset + 1],
    mesh.positions[offset + 2]
  ];
}

function readUv(mesh: HalfEdgeMesh, halfEdge: number): Vec2 {
  const offset = halfEdge * 2;
  return [mesh.heUv[offset], mesh.heUv[offset + 1]];
}

/**
 * Apply one Catmull-Clark subdivision level to a cage, carrying provenance to
 * the unchanged base mesh.
 *
 * Interior vertices use the standard Catmull-Clark vertex stencil. Open
 * boundary vertices stay fixed in this simplified version, while boundary edge
 * points stay at their endpoint midpoint. Every source n-gon becomes n quads.
 */
function subdivideOnce(
  mesh: HalfEdgeMesh,
  provenance: ModifierProvenance
): EvaluatedModifierMesh {
  const sourceFaces: SourceFace[] = [];
  const vertexFaces: Set<number>[] = Array.from(
    { length: mesh.vertexCount },
    () => new Set<number>()
  );
  const vertexEdges: Set<number>[] = Array.from(
    { length: mesh.vertexCount },
    () => new Set<number>()
  );

  for (let face = 0; face < mesh.faceCount; face += 1) {
    const start = mesh.faceHalfEdge[face];
    const corners: SourceCorner[] = [];
    let halfEdge = start;
    do {
      const vertex = mesh.heOrigin[halfEdge];
      const edge = mesh.heEdge[halfEdge];
      corners.push({
        vertex,
        edge,
        position: readPosition(mesh, vertex),
        uv: readUv(mesh, halfEdge)
      });
      vertexFaces[vertex].add(face);
      vertexEdges[vertex].add(edge);
      halfEdge = mesh.heNext[halfEdge];
    } while (halfEdge !== start);
    sourceFaces.push({
      material: mesh.faceMaterial[face],
      corners,
      baseFace: provenance.faceBase[face] ?? face
    });
  }

  let outputFaceCount = 0;
  for (const face of sourceFaces) {
    outputFaceCount += face.corners.length;
  }
  if (outputFaceCount > MAX_MODIFIER_FACES) {
    throw new Error('Subdivision exceeds the modifier face limit.');
  }

  const edgeFaces: number[][] = Array.from(
    { length: mesh.edgeCount },
    () => []
  );
  for (let halfEdge = 0; halfEdge < mesh.halfEdgeCount; halfEdge += 1) {
    const face = mesh.heFace[halfEdge];
    if (face < 0) {
      continue;
    }
    const edge = mesh.heEdge[halfEdge];
    if (!edgeFaces[edge].includes(face)) {
      edgeFaces[edge].push(face);
    }
  }

  const facePoints = sourceFaces.map((face) =>
    averageVec3(face.corners.map((corner) => corner.position))
  );
  const faceUvs = sourceFaces.map((face) =>
    averageVec2(face.corners.map((corner) => corner.uv))
  );

  const edgePoints: Vec3[] = Array.from({ length: mesh.edgeCount }, () => [
    0,
    0,
    0
  ]);
  for (let edge = 0; edge < mesh.edgeCount; edge += 1) {
    const halfEdge = mesh.edgeHalfEdge[edge];
    const from = mesh.heOrigin[halfEdge];
    const to = mesh.heOrigin[mesh.heNext[halfEdge]];
    const a = readPosition(mesh, from);
    const b = readPosition(mesh, to);
    const adjacent = edgeFaces[edge];
    if (adjacent.length !== 2) {
      edgePoints[edge] = midpoint(a, b);
      continue;
    }
    const faceA = facePoints[adjacent[0]];
    const faceB = facePoints[adjacent[1]];
    edgePoints[edge] = [
      (a[0] + b[0] + faceA[0] + faceB[0]) * 0.25,
      (a[1] + b[1] + faceA[1] + faceB[1]) * 0.25,
      (a[2] + b[2] + faceA[2] + faceB[2]) * 0.25
    ];
  }

  const movedVertices: Vec3[] = Array.from(
    { length: mesh.vertexCount },
    (_, vertex) => readPosition(mesh, vertex)
  );
  for (let vertex = 0; vertex < mesh.vertexCount; vertex += 1) {
    const faces = [...vertexFaces[vertex]];
    const edges = [...vertexEdges[vertex]];
    const boundaryEdges = edges.filter((edge) => edgeFaces[edge].length !== 2);
    if (boundaryEdges.length > 0) {
      // Keep open boundaries pinned in the simplified modifier. This avoids
      // shrinking a flat card while still smoothing its interior.
      continue;
    }
    if (faces.length === 0 || edges.length < 3) {
      continue;
    }
    const point = readPosition(mesh, vertex);
    const faceAverage = averageVec3(faces.map((face) => facePoints[face]));
    const edgeMidpointAverage = averageVec3(
      edges.map((edge) => {
        const halfEdge = mesh.edgeHalfEdge[edge];
        const from = readPosition(mesh, mesh.heOrigin[halfEdge]);
        const to = readPosition(
          mesh,
          mesh.heOrigin[mesh.heNext[halfEdge]]
        );
        return midpoint(from, to);
      })
    );
    const valence = edges.length;
    movedVertices[vertex] = scaleVec3(
      addVec3(
        addVec3(faceAverage, scaleVec3(edgeMidpointAverage, 2)),
        scaleVec3(point, valence - 3)
      ),
      1 / valence
    );
  }

  const childFaces: ChildFace[] = [];
  for (let face = 0; face < sourceFaces.length; face += 1) {
    const source = sourceFaces[face];
    const count = source.corners.length;
    const center = facePoints[face];
    const centerUv = faceUvs[face];
    for (let index = 0; index < count; index += 1) {
      const previous = source.corners[(index + count - 1) % count];
      const current = source.corners[index];
      const next = source.corners[(index + 1) % count];
      const currentPoint = movedVertices[current.vertex];
      const edgePoint = edgePoints[current.edge];
      const previousEdgePoint = edgePoints[previous.edge];
      childFaces.push({
        material: source.material,
        baseFace: source.baseFace,
        corners: [
          {
            position: currentPoint,
            uv: current.uv
          },
          {
            position: edgePoint,
            uv: midpointUv(current.uv, next.uv)
          },
          {
            position: center,
            uv: centerUv
          },
          {
            position: previousEdgePoint,
            uv: midpointUv(previous.uv, current.uv)
          }
        ]
      });
    }
  }

  if (childFaces.length > MAX_MODIFIER_FACES) {
    throw new Error('Subdivision exceeds the modifier face limit.');
  }

  const specs: MeshFaceSpec[] = childFaces.map((face) => ({
    corners: face.corners,
    material: face.material
  }));
  const nextMesh = HalfEdgeMesh.fromPolygons(specs);

  // Child edges that lie on a source edge inherit its base edge. That lets the
  // stack-wide seam pass carry authored seams onto both halves of the split.
  const sourceEdgeByPosition = new Map<string, number>();
  for (let edge = 0; edge < mesh.edgeCount; edge += 1) {
    const halfEdge = mesh.edgeHalfEdge[edge];
    const from = mesh.heOrigin[halfEdge];
    const to = mesh.heOrigin[mesh.heNext[halfEdge]];
    sourceEdgeByPosition.set(
      edgeKey(movedVertices[from], edgePoints[edge]),
      edge
    );
    sourceEdgeByPosition.set(
      edgeKey(edgePoints[edge], movedVertices[to]),
      edge
    );
  }

  const edgeBase = new Int32Array(nextMesh.edgeCount).fill(-1);
  for (let edge = 0; edge < nextMesh.edgeCount; edge += 1) {
    const [from, to] = nextMesh.getEdgeVertices(edge);
    const sourceEdge = sourceEdgeByPosition.get(
      edgeKey(
        [
          nextMesh.positions[from * 3],
          nextMesh.positions[from * 3 + 1],
          nextMesh.positions[from * 3 + 2]
        ],
        [
          nextMesh.positions[to * 3],
          nextMesh.positions[to * 3 + 1],
          nextMesh.positions[to * 3 + 2]
        ]
      )
    );
    if (sourceEdge !== undefined) {
      edgeBase[edge] = provenance.edgeBase[sourceEdge] ?? -1;
    }
  }

  const vertexByPosition = new Map<
    string,
    { base: number; linear: readonly number[] }
  >();
  for (let vertex = 0; vertex < mesh.vertexCount; vertex += 1) {
    const base = provenance.vertexBase[vertex] ?? -1;
    if (base < 0) {
      continue;
    }
    vertexByPosition.set(positionKey(movedVertices[vertex]), {
      base,
      linear: Array.from(
        provenance.vertexLinear.subarray(vertex * 9, vertex * 9 + 9)
      )
    });
  }

  const vertexBase = new Int32Array(nextMesh.vertexCount).fill(-1);
  const vertexLinear = new Float32Array(nextMesh.vertexCount * 9);
  for (let vertex = 0; vertex < nextMesh.vertexCount; vertex += 1) {
    const offset = vertex * 3;
    const mapped = vertexByPosition.get(
      positionKey([
        nextMesh.positions[offset],
        nextMesh.positions[offset + 1],
        nextMesh.positions[offset + 2]
      ])
    );
    if (mapped) {
      vertexBase[vertex] = mapped.base;
      vertexLinear.set(mapped.linear, vertex * 9);
    } else {
      vertexBase[vertex] = -1;
      vertexLinear.set(identityLinear(), vertex * 9);
    }
  }

  const faceBase = new Int32Array(
    childFaces.map((face) => face.baseFace)
  );
  return {
    mesh: nextMesh,
    provenance: { vertexBase, edgeBase, faceBase, vertexLinear }
  };
}

/**
 * Evaluate Catmull-Clark subdivision for one modifier.
 *
 * Levels are capped at two so a low-poly cage cannot accidentally generate an
 * unusable dense mesh. Generated faces inherit the source face material; UVs
 * are linearly subdivided per face, preserving authored seam splits.
 */
export function subdivideCatmullClark(
  mesh: HalfEdgeMesh,
  provenance: ModifierProvenance,
  levels: number
): EvaluatedModifierMesh {
  if (!Number.isInteger(levels) || levels < 1 || levels > MAX_SUBDIVISION_LEVELS) {
    throw new Error(
      `Subdivision levels must be an integer from 1 to ${MAX_SUBDIVISION_LEVELS}.`
    );
  }
  if (mesh.faceCount === 0) {
    throw new Error('Subdivision requires at least one face.');
  }
  let current: EvaluatedModifierMesh = { mesh, provenance };
  for (let level = 0; level < levels; level += 1) {
    current = subdivideOnce(current.mesh, current.provenance);
  }
  return current;
}
