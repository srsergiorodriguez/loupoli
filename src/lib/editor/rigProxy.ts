import { createPrimitiveMesh } from '../geometry/primitives';
import type { HalfEdgeMesh, Vec3 } from '../geometry/HalfEdgeMesh';
import type { RigBounds } from '../scene/RigAsset';

/**
 * Build a hidden proxy mesh for a render-only rig node.
 *
 * The proxy supplies stable object bounds for the outliner, framing, transforms,
 * and gizmos without pretending the imported skin is editable topology.
 */
export function rigProxyMesh(bounds: RigBounds): HalfEdgeMesh {
  const cube = createPrimitiveMesh('cube');
  const positions = cube.positions.slice();
  let sourceMin: Vec3 = [Infinity, Infinity, Infinity];
  let sourceMax: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (let vertex = 0; vertex < cube.vertexCount; vertex += 1) {
    for (let axis = 0; axis < 3; axis += 1) {
      const value = positions[vertex * 3 + axis];
      sourceMin[axis] = Math.min(sourceMin[axis], value);
      sourceMax[axis] = Math.max(sourceMax[axis], value);
    }
  }
  const targetSize: Vec3 = [
    Math.max(0.001, bounds.max[0] - bounds.min[0]),
    Math.max(0.001, bounds.max[1] - bounds.min[1]),
    Math.max(0.001, bounds.max[2] - bounds.min[2])
  ];
  for (let vertex = 0; vertex < cube.vertexCount; vertex += 1) {
    for (let axis = 0; axis < 3; axis += 1) {
      const span = Math.max(1e-6, sourceMax[axis] - sourceMin[axis]);
      const t = (positions[vertex * 3 + axis] - sourceMin[axis]) / span;
      positions[vertex * 3 + axis] = bounds.min[axis] + t * targetSize[axis];
    }
  }
  return cube.withPositions(positions);
}
