import {
  HalfEdgeMesh,
  type MeshCornerSpec,
  type MeshFaceSpec,
  type Vec3
} from './HalfEdgeMesh';
import { transferSegmentSeams } from './topology';

/** Result of one dissolve operation. */
export interface DissolveResult {
  readonly mesh: HalfEdgeMesh;
  /** New merged faces, in ascending representative-face order. */
  readonly faces: readonly number[];
}

/** Disjoint-set over face indices. */
class FaceUnion {
  private readonly parent: number[];

  constructor(size: number) {
    this.parent = Array.from({ length: size }, (_, index) => index);
  }

  find(index: number): number {
    let root = index;
    while (this.parent[root] !== root) {
      root = this.parent[root];
    }
    while (this.parent[index] !== index) {
      const next = this.parent[index];
      this.parent[index] = root;
      index = next;
    }
    return root;
  }

  union(a: number, b: number): void {
    const rootA = this.find(a);
    const rootB = this.find(b);
    if (rootA !== rootB) {
      this.parent[rootB] = rootA;
    }
  }
}

/** One vertex position in the source mesh. */
function vertexPosition(mesh: HalfEdgeMesh, vertex: number): Vec3 {
  const offset = vertex * 3;
  return [
    mesh.positions[offset],
    mesh.positions[offset + 1],
    mesh.positions[offset + 2]
  ];
}

/** Group face indices by their DSU root, preserving deterministic order. */
function groupsForFaces(
  union: FaceUnion,
  faces: readonly number[]
): Map<number, number[]> {
  const groups = new Map<number, number[]>();
  for (const face of faces) {
    const root = union.find(face);
    const group = groups.get(root);
    if (group) {
      group.push(face);
    } else {
      groups.set(root, [face]);
    }
  }
  for (const group of groups.values()) {
    group.sort((a, b) => a - b);
  }
  return groups;
}

/** Build the merged face for one connected face group. */
function mergedFace(
  mesh: HalfEdgeMesh,
  faces: ReadonlySet<number>,
  removedVertices: ReadonlySet<number>
): MeshFaceSpec {
  const materials = new Set<number>();
  const boundaryHalfEdges: number[] = [];
  for (const face of faces) {
    materials.add(mesh.faceMaterial[face]);
    const start = mesh.faceHalfEdge[face];
    let current = start;
    do {
      const twin = mesh.heTwin[current];
      if (
        twin < 0 ||
        mesh.heFace[twin] < 0 ||
        !faces.has(mesh.heFace[twin])
      ) {
        boundaryHalfEdges.push(current);
      }
      current = mesh.heNext[current];
    } while (current !== start);
  }
  if (materials.size !== 1) {
    throw new Error(
      'Dissolve would merge faces with different materials; separate them first.'
    );
  }
  if (boundaryHalfEdges.length === 0) {
    throw new Error('Dissolve cannot remove the entire closed surface.');
  }

  const boundary = new Set(boundaryHalfEdges);
  const outgoing = new Map<number, number>();
  for (const halfEdge of boundaryHalfEdges) {
    const from = mesh.heOrigin[halfEdge];
    if (outgoing.has(from)) {
      throw new Error('Dissolve boundary is not manifold.');
    }
    outgoing.set(from, halfEdge);
  }
  const unvisited = new Set(boundaryHalfEdges);
  let boundaryLoop: number[] | null = null;
  while (unvisited.size > 0) {
    const start = unvisited.values().next().value as number;
    const loop: number[] = [];
    let current = start;
    do {
      if (!boundary.has(current)) {
        throw new Error('Dissolve boundary is not manifold.');
      }
      loop.push(current);
      unvisited.delete(current);
      const destination = mesh.halfEdgeDestination(current);
      const next = outgoing.get(destination);
      if (next === undefined) {
        throw new Error('Dissolve boundary is not a closed loop.');
      }
      current = next;
    } while (current !== start && loop.length <= boundaryHalfEdges.length);
    if (current !== start) {
      throw new Error('Dissolve boundary is not a closed loop.');
    }
    if (boundaryLoop !== null) {
      throw new Error(
        'Dissolve would create a face with a hole; dissolve only one boundary region.'
      );
    }
    boundaryLoop = loop;
  }
  if (!boundaryLoop || boundaryLoop.length < 3) {
    throw new Error('Dissolve boundary is degenerate.');
  }

  const corners: MeshCornerSpec[] = [];
  for (const halfEdge of boundaryLoop) {
    const vertex = mesh.heOrigin[halfEdge];
    if (removedVertices.has(vertex)) {
      continue;
    }
    corners.push({
      position: vertexPosition(mesh, vertex),
      uv: [...mesh.getCornerUv(halfEdge)]
    });
  }
  if (corners.length < 3) {
    throw new Error('Dissolve would collapse the merged face.');
  }
  return {
    corners,
    material: materials.values().next().value as number
  };
}

/** Rebuild the mesh with each face group replaced by one merged face. */
function rebuild(
  mesh: HalfEdgeMesh,
  groups: readonly (readonly number[])[],
  removedVertices: ReadonlySet<number>
): DissolveResult {
  const sourceFaces = mesh.faceCount;
  const groupByFace = new Map<number, number>();
  const groupFaces: Set<number>[] = [];
  const merged: MeshFaceSpec[] = [];
  for (let index = 0; index < groups.length; index += 1) {
    const set = new Set(groups[index]);
    groupFaces.push(set);
    merged.push(mergedFace(mesh, set, removedVertices));
    for (const face of set) {
      groupByFace.set(face, index);
    }
  }
  const firstFace = groups.map((group) => Math.min(...group));

  const faces: MeshFaceSpec[] = [];
  const newFaces: number[] = [];
  for (let face = 0; face < sourceFaces; face += 1) {
    const group = groupByFace.get(face);
    if (group === undefined) {
      const start = mesh.faceHalfEdge[face];
      const corners: MeshCornerSpec[] = [];
      let current = start;
      do {
        corners.push({
          position: vertexPosition(mesh, mesh.heOrigin[current]),
          uv: [...mesh.getCornerUv(current)]
        });
        current = mesh.heNext[current];
      } while (current !== start);
      faces.push({ corners, material: mesh.faceMaterial[face] });
      continue;
    }
    if (face !== firstFace[group]) {
      continue;
    }
    newFaces.push(faces.length);
    faces.push(merged[group]);
  }

  const result = HalfEdgeMesh.fromPolygons(faces);
  // Carry over seams on surviving edges. Internal dissolved seams disappear
  // with their edges, which is the intended result.
  transferSegmentSeams(mesh, result);
  return { mesh: result, faces: newFaces };
}

/** Dissolve selected vertices, merging all faces around each interior vertex. */
export function dissolveSelectedVertices(
  mesh: HalfEdgeMesh,
  indices: readonly number[]
): DissolveResult {
  const selected = new Set(indices);
  if (selected.size === 0) {
    throw new Error('Select at least one vertex to dissolve.');
  }
  const boundaryVertices = new Set<number>();
  for (let halfEdge = 0; halfEdge < mesh.halfEdgeCount; halfEdge += 1) {
    const twin = mesh.heTwin[halfEdge];
    if (
      mesh.heFace[halfEdge] >= 0 &&
      (twin < 0 || mesh.heFace[twin] < 0)
    ) {
      boundaryVertices.add(mesh.heOrigin[halfEdge]);
      boundaryVertices.add(mesh.halfEdgeDestination(halfEdge));
    }
  }
  const incidentFaces = new Map<number, Set<number>>();
  for (const vertex of selected) {
    if (
      !Number.isInteger(vertex) ||
      vertex < 0 ||
      vertex >= mesh.vertexCount
    ) {
      throw new RangeError(`Vertex ${vertex} is outside the mesh.`);
    }
    if (boundaryVertices.has(vertex)) {
      throw new Error('Dissolve vertices requires interior vertices.');
    }
    incidentFaces.set(vertex, new Set());
  }
  const union = new FaceUnion(mesh.faceCount);
  for (let face = 0; face < mesh.faceCount; face += 1) {
    const start = mesh.faceHalfEdge[face];
    let current = start;
    do {
      const vertex = mesh.heOrigin[current];
      const list = incidentFaces.get(vertex);
      if (list) {
        list.add(face);
      }
      current = mesh.heNext[current];
    } while (current !== start);
  }
  const allFaces = new Set<number>();
  for (const [vertex, faces] of incidentFaces) {
    if (faces.size < 3) {
      throw new Error(`Vertex ${vertex} does not have a closed face fan.`);
    }
    const first = faces.values().next().value as number;
    for (const face of faces) {
      union.union(first, face);
      allFaces.add(face);
    }
  }
  const groups = [...groupsForFaces(union, [...allFaces]).values()];
  return rebuild(mesh, groups, selected);
}

/** Dissolve selected edges, merging the faces on either side. */
export function dissolveSelectedEdges(
  mesh: HalfEdgeMesh,
  indices: readonly number[]
): DissolveResult {
  const selected = new Set(indices);
  if (selected.size === 0) {
    throw new Error('Select at least one edge to dissolve.');
  }
  const union = new FaceUnion(mesh.faceCount);
  const faces = new Set<number>();
  for (const edge of selected) {
    if (!Number.isInteger(edge) || edge < 0 || edge >= mesh.edgeCount) {
      throw new RangeError(`Edge ${edge} is outside the mesh.`);
    }
    const halfEdge = mesh.edgeHalfEdge[edge];
    const twin = mesh.heTwin[halfEdge];
    const first = mesh.heFace[halfEdge];
    const second = twin >= 0 ? mesh.heFace[twin] : -1;
    if (first < 0 || second < 0 || first === second) {
      throw new Error('Dissolve edges requires interior manifold edges.');
    }
    union.union(first, second);
    faces.add(first);
    faces.add(second);
  }
  const groups = [...groupsForFaces(union, [...faces]).values()];
  return rebuild(mesh, groups, new Set());
}

/** Dissolve selected faces, merging each connected selected region. */
export function dissolveSelectedFaces(
  mesh: HalfEdgeMesh,
  indices: readonly number[]
): DissolveResult {
  const selected = new Set(indices);
  if (selected.size === 0) {
    throw new Error('Select at least one face to dissolve.');
  }
  for (const face of selected) {
    if (!Number.isInteger(face) || face < 0 || face >= mesh.faceCount) {
      throw new RangeError(`Face ${face} is outside the mesh.`);
    }
  }
  const union = new FaceUnion(mesh.faceCount);
  for (let edge = 0; edge < mesh.edgeCount; edge += 1) {
    const firstHalfEdge = mesh.edgeHalfEdge[edge];
    const secondHalfEdge = mesh.heTwin[firstHalfEdge];
    const first = mesh.heFace[firstHalfEdge];
    const second = secondHalfEdge >= 0 ? mesh.heFace[secondHalfEdge] : -1;
    if (selected.has(first) && selected.has(second)) {
      union.union(first, second);
    }
  }
  const groups = [...groupsForFaces(union, [...selected]).values()];
  return rebuild(mesh, groups, new Set());
}
