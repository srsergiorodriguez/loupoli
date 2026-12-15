import type { HalfEdgeMesh } from './HalfEdgeMesh';
import type {
  PrimitiveKind,
  PrimitiveParameters
} from './primitives';

function setSeamBetweenPatches(
  mesh: HalfEdgeMesh,
  patchByFace: Int32Array,
  first: number,
  second: number,
  seam: boolean
): void {
  for (let edge = 0; edge < mesh.edgeCount; edge += 1) {
    const halfEdge = mesh.edgeHalfEdge[edge];
    const twin = mesh.heTwin[halfEdge];
    if (twin < 0) {
      continue;
    }
    const a = mesh.heFace[halfEdge];
    const b = mesh.heFace[twin];
    if (
      a >= 0 &&
      b >= 0 &&
      ((patchByFace[a] === first && patchByFace[b] === second) ||
        (patchByFace[a] === second && patchByFace[b] === first))
    ) {
      mesh.setEdgeSeam(edge, seam);
    }
  }
}

/** Assign the default UV seam profile for a newly created primitive. */
export function applyDefaultSeams(
  mesh: HalfEdgeMesh,
  kind: PrimitiveKind,
  parameters?: PrimitiveParameters
): void {
  const faceCount = mesh.faceCount;
  if (kind === 'grid') {
    // A grid is already one open chart. Mark only its perimeter edges as
    // seams; the interior remains continuous and no extra chart is created.
    for (let edge = 0; edge < mesh.edgeCount; edge += 1) {
      const halfEdge = mesh.edgeHalfEdge[edge];
      const twin = mesh.heTwin[halfEdge];
      if (twin < 0 || mesh.heFace[twin] < 0) {
        mesh.setEdgeSeam(edge, true);
      }
    }
    return;
  }

  if (kind === 'disc') {
    return;
  }

  if (kind === 'torus') {
    applyTorusSeams(mesh, parameters);
    return;
  }

  if (kind === 'imported' || kind === 'reference') {
    return;
  }

  const patchByFace = new Int32Array(faceCount);
  if (kind === 'cube') {
    patchByFace.set(Array.from({ length: faceCount }, (_, index) => index));
  } else if (kind === 'quadsphere') {
    const patchSize = Math.max(1, Math.ceil(faceCount / 6));
    for (let face = 0; face < faceCount; face += 1) {
      patchByFace[face] = Math.min(5, Math.floor(face / patchSize));
    }
  } else {
    applyBandSeams(mesh, kind, parameters);
    return;
  }
  for (let edge = 0; edge < mesh.edgeCount; edge += 1) {
    const halfEdge = mesh.edgeHalfEdge[edge];
    const twin = mesh.heTwin[halfEdge];
    if (twin < 0) {
      continue;
    }
    const a = mesh.heFace[halfEdge];
    const b = mesh.heFace[twin];
    if (a >= 0 && b >= 0 && patchByFace[a] !== patchByFace[b]) {
      mesh.setEdgeSeam(edge, true);
    }
  }
  // Cube: a standard six-face cross net. The four side faces remain a ring,
  // while the top and bottom attach to the front face. This gives LSCM one
  // disk chart instead of three unrelated strips. The other primitives keep
  // their full patch boundaries.
  const connectedPairs =
    kind === 'cube'
      ? [
          [2, 3],
          [3, 4],
          [4, 5],
          [1, 2],
          [0, 2]
        ]
      : [];
  for (const [first, second] of connectedPairs) {
    setSeamBetweenPatches(mesh, patchByFace, first, second, false);
  }
}

/**
 * Split a cap-bearing primitive into two side strips and separate caps.
 *
 * Cylinders and wedges always have two caps. Cones have one cap at the base
 * when topRadius is zero, and two caps for a frustum. Pyramids have one base
 * cap. Side faces are ordered first, so the cap count is all that is needed to
 * identify the band and its end faces.
 */
function applyBandSeams(
  mesh: HalfEdgeMesh,
  kind: PrimitiveKind,
  parameters?: PrimitiveParameters
): void {
  const faceCount = mesh.faceCount;
  let sideFaces = faceCount - 2;
  if (kind === 'cone') {
    const hasTop = (parameters?.topRadius ?? 0) > 1e-9;
    sideFaces = faceCount - (hasTop ? 2 : 1);
  } else if (kind === 'pyramid') {
    sideFaces = faceCount - 1;
  }
  if (sideFaces < 2) {
    return;
  }

  const patchByFace = new Int32Array(faceCount);
  patchByFace.fill(0);
  if (faceCount > sideFaces) {
    patchByFace[faceCount - 1] = 1;
  }
  if (faceCount - sideFaces > 1) {
    patchByFace[faceCount - 2] = 2;
  }

  for (let edge = 0; edge < mesh.edgeCount; edge += 1) {
    const halfEdge = mesh.edgeHalfEdge[edge];
    const twin = mesh.heTwin[halfEdge];
    if (twin < 0) {
      continue;
    }
    const a = mesh.heFace[halfEdge];
    const b = mesh.heFace[twin];
    if (
      a >= 0 &&
      b >= 0 &&
      a < sideFaces &&
      b < sideFaces &&
      ((a === 0 && b === sideFaces - 1) ||
        (b === 0 && a === sideFaces - 1) ||
        (a === Math.floor(sideFaces / 2) &&
          b === Math.floor(sideFaces / 2) - 1) ||
        (b === Math.floor(sideFaces / 2) &&
          a === Math.floor(sideFaces / 2) - 1))
    ) {
      mesh.setEdgeSeam(edge, true);
    }
  }

  for (let edge = 0; edge < mesh.edgeCount; edge += 1) {
    const halfEdge = mesh.edgeHalfEdge[edge];
    const twin = mesh.heTwin[halfEdge];
    if (twin < 0) {
      continue;
    }
    const a = mesh.heFace[halfEdge];
    const b = mesh.heFace[twin];
    if (
      a >= 0 &&
      b >= 0 &&
      (a >= sideFaces || b >= sideFaces) &&
      patchByFace[a] !== patchByFace[b]
    ) {
      mesh.setEdgeSeam(edge, true);
    }
  }
}

/** Cut one major and one minor loop so a torus unwraps as a rectangle. */
function applyTorusSeams(
  mesh: HalfEdgeMesh,
  parameters?: PrimitiveParameters
): void {
  const majorSegments = parameters?.majorSegments;
  const minorSegments = parameters?.minorSegments;
  if (
    majorSegments === undefined ||
    minorSegments === undefined ||
    !Number.isInteger(majorSegments) ||
    !Number.isInteger(minorSegments)
  ) {
    // Without the construction parameters the face grid cannot be identified
    // safely. Cutting every edge keeps the mesh unwrappable.
    for (let edge = 0; edge < mesh.edgeCount; edge += 1) {
      mesh.setEdgeSeam(edge, true);
    }
    return;
  }

  for (let edge = 0; edge < mesh.edgeCount; edge += 1) {
    const halfEdge = mesh.edgeHalfEdge[edge];
    const twin = mesh.heTwin[halfEdge];
    if (twin < 0) {
      continue;
    }
    const a = mesh.heFace[halfEdge];
    const b = mesh.heFace[twin];
    if (a < 0 || b < 0) {
      continue;
    }
    const majorA = Math.floor(a / minorSegments);
    const minorA = a % minorSegments;
    const majorB = Math.floor(b / minorSegments);
    const minorB = b % minorSegments;
    const majorWrap =
      majorA === majorB &&
      ((minorA === 0 && minorB === minorSegments - 1) ||
        (minorB === 0 && minorA === minorSegments - 1));
    const minorWrap =
      minorA === minorB &&
      ((majorA === 0 && majorB === majorSegments - 1) ||
        (majorB === 0 && majorA === majorSegments - 1));
    if (majorWrap || minorWrap) {
      mesh.setEdgeSeam(edge, true);
    }
  }
}
