import {
  HalfEdgeMesh,
  type MeshFaceSpec,
  type Vec2,
  type Vec3
} from './HalfEdgeMesh';

/** Hard ceiling on the source faces a single Subdivide action may process. */
export const MAX_SUBDIVIDE_FACES = 20_000;

/** Optional element selection that limits which edges are split. */
export interface SubdivideOptions {
  /** Source faces whose child faces should be selected after the operation. */
  readonly faces?: ReadonlySet<number>;
  /** Explicit selected edges; when omitted, all edges of `faces` (or the mesh) split. */
  readonly edges?: ReadonlySet<number>;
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

function positionKey(position: readonly number[]): string {
  return `${position[0]}|${position[1]}|${position[2]}`;
}

function midpointPosition(a: Vec3, b: Vec3): Vec3 {
  return [
    (a[0] + b[0]) / 2,
    (a[1] + b[1]) / 2,
    (a[2] + b[2]) / 2
  ];
}

function midpointUv(a: Vec2, b: Vec2): Vec2 {
  return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
}

function addSeamSegment(
  segments: Set<string>,
  a: Vec3,
  b: Vec3
): void {
  segments.add(`${positionKey(a)}|${positionKey(b)}`);
}

/**
 * Subdivide selected edges once.
 *
 * Faces with every boundary edge selected become one quad per source corner
 * around their centroid. Faces with a partial edge selection insert the new
 * midpoints into their boundary and remain a single n-gon, so the operation
 * never pokes a face into a triangle fan or leaves a T-junction. Faces with no
 * selected edge are unchanged.
 *
 * Original vertices stay fixed, so this is a linear split. UVs are interpolated
 * per source face, materials are preserved, and a selected seam edge becomes
 * two seam child edges.
 */
export function subdivideMeshDetailed(
  mesh: HalfEdgeMesh,
  options: SubdivideOptions = {}
): SubdivideResult {
  if (mesh.faceCount > MAX_SUBDIVIDE_FACES) {
    throw new Error('Subdivide exceeds the face limit.');
  }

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

  const midpointPositions = new Map<number, Vec3>();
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
    midpointPositions.set(
      edge,
      midpointPosition(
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
      )
    );
  }

  if (midpointPositions.size === 0) {
    throw new Error('Select at least one edge or face to subdivide.');
  }

  const faces: MeshFaceSpec[] = [];
  const childFaces: number[] = [];

  for (let face = 0; face < mesh.faceCount; face += 1) {
    const source = sourceFaces[face];
    const corners = source.corners;
    const firstChild = faces.length;
    let selectedCount = 0;
    for (const corner of corners) {
      if (midpointPositions.has(corner.edge)) {
        selectedCount += 1;
      }
    }

    if (selectedCount === 0) {
      faces.push({
        material: source.material,
        corners: corners.map((corner) => ({
          position: corner.position,
          uv: corner.uv
        }))
      });
    } else if (selectedCount === corners.length) {
      const center: Vec3 = [0, 0, 0];
      const centerUv: Vec2 = [0, 0];
      for (const corner of corners) {
        center[0] += corner.position[0];
        center[1] += corner.position[1];
        center[2] += corner.position[2];
        centerUv[0] += corner.uv[0];
        centerUv[1] += corner.uv[1];
      }
      center[0] /= corners.length;
      center[1] /= corners.length;
      center[2] /= corners.length;
      centerUv[0] /= corners.length;
      centerUv[1] /= corners.length;

      for (let index = 0; index < corners.length; index += 1) {
        const previous = (index + corners.length - 1) % corners.length;
        const current = corners[index];
        const next = corners[(index + 1) % corners.length];
        const previousCorner = corners[previous];
        faces.push({
          material: source.material,
          corners: [
            { position: current.position, uv: current.uv },
            {
              position: midpointPositions.get(current.edge) as Vec3,
              uv: midpointUv(current.uv, next.uv)
            },
            { position: center, uv: centerUv },
            {
              position: midpointPositions.get(previousCorner.edge) as Vec3,
              uv: midpointUv(
                previousCorner.uv,
                current.uv
              )
            }
          ]
        });
      }
    } else {
      const polygon: MeshFaceSpec['corners'][number][] = [];
      for (let index = 0; index < corners.length; index += 1) {
        const current = corners[index];
        const next = corners[(index + 1) % corners.length];
        polygon.push({ position: current.position, uv: current.uv });
        if (selectedCount > 0 && midpointPositions.has(current.edge)) {
          polygon.push({
            position: midpointPositions.get(current.edge) as Vec3,
            uv: midpointUv(current.uv, next.uv)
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
    const fromPosition: Vec3 = [
      mesh.positions[from * 3],
      mesh.positions[from * 3 + 1],
      mesh.positions[from * 3 + 2]
    ];
    const toPosition: Vec3 = [
      mesh.positions[to * 3],
      mesh.positions[to * 3 + 1],
      mesh.positions[to * 3 + 2]
    ];
    const midpoint = midpointPositions.get(edge);
    if (midpoint) {
      addSeamSegment(seamSegments, fromPosition, midpoint);
      addSeamSegment(seamSegments, midpoint, toPosition);
    } else {
      addSeamSegment(seamSegments, fromPosition, toPosition);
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
 * Subdivide faces once.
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
