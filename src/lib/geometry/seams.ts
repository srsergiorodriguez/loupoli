import type { HalfEdgeMesh, Vec3 } from './HalfEdgeMesh';

function adjacentFacePair(
  mesh: HalfEdgeMesh,
  edge: number
): readonly [number, number] | null {
  const halfEdge = mesh.edgeHalfEdge[edge];
  const twin = mesh.heTwin[halfEdge];
  if (twin < 0) {
    return null;
  }
  const first = mesh.heFace[halfEdge];
  const second = mesh.heFace[twin];
  if (first < 0 || second < 0 || first === second) {
    return null;
  }
  return [first, second];
}

/**
 * Unseamed edges separating a selected face region from the rest of the mesh.
 *
 * Open mesh boundaries are already chart boundaries and need no seam flag.
 * Existing seams are omitted, so the list contains only new marks to add.
 */
export function faceBoundarySeamCandidates(
  mesh: HalfEdgeMesh,
  faces: ReadonlySet<number>
): number[] {
  if (faces.size === 0) {
    return [];
  }
  const edges: number[] = [];
  for (let edge = 0; edge < mesh.edgeCount; edge += 1) {
    if (mesh.isEdgeSeam(edge)) {
      continue;
    }
    const adjacent = adjacentFacePair(mesh, edge);
    if (!adjacent) {
      continue;
    }
    if (faces.has(adjacent[0]) !== faces.has(adjacent[1])) {
      edges.push(edge);
    }
  }
  return edges;
}

/**
 * Unseamed edges whose adjacent face normals bend by at least the given angle.
 *
 * The angle is the outer dihedral angle: 0° is coplanar and 90° is a cube
 * corner. Supplying a face filter restricts candidates to edges whose two
 * adjacent faces are both selected; the filter's perimeter is left to
 * `faceBoundarySeamCandidates`. Degenerate faces are skipped.
 */
export function angleSeamCandidates(
  mesh: HalfEdgeMesh,
  angleDegrees: number,
  faces?: ReadonlySet<number>
): number[] {
  if (!Number.isFinite(angleDegrees)) {
    return [];
  }
  const threshold = Math.min(180, Math.max(0, angleDegrees));
  const normals = new Map<number, Vec3 | null>();
  const normalFor = (face: number): Vec3 | null => {
    if (normals.has(face)) {
      return normals.get(face) ?? null;
    }
    try {
      const normal = mesh.computeFaceNormal(face);
      normals.set(face, normal);
      return normal;
    } catch {
      normals.set(face, null);
      return null;
    }
  };

  const edges: number[] = [];
  for (let edge = 0; edge < mesh.edgeCount; edge += 1) {
    if (mesh.isEdgeSeam(edge)) {
      continue;
    }
    const adjacent = adjacentFacePair(mesh, edge);
    if (!adjacent) {
      continue;
    }
    if (
      faces &&
      (!faces.has(adjacent[0]) || !faces.has(adjacent[1]))
    ) {
      continue;
    }
    const first = normalFor(adjacent[0]);
    const second = normalFor(adjacent[1]);
    if (!first || !second) {
      continue;
    }
    const dot = Math.min(
      1,
      Math.max(-1, first[0] * second[0] + first[1] * second[1] + first[2] * second[2])
    );
    const degrees = (Math.acos(dot) * 180) / Math.PI;
    if (degrees + 1e-9 >= threshold) {
      edges.push(edge);
    }
  }
  return edges;
}
