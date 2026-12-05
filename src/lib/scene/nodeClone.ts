import type { HalfEdgeMesh } from '../geometry/HalfEdgeMesh';
import { MeshNode } from './MeshNode';

/** Explicit overrides for a detached mesh-node clone. */
export interface MeshNodeCloneOptions {
  readonly id?: string;
  readonly name?: string;
  readonly mesh?: HalfEdgeMesh;
  readonly textureId?: string | null;
  readonly textureOwned?: boolean;
  readonly visible?: boolean;
  readonly parentId?: string | null;
  readonly scatterBatchId?: string | null;
  readonly instanceColor?: string | null;
}

/**
 * Clone one mesh node without joining its linked-mesh group.
 *
 * Every node-local document field is copied; callers can replace the mesh,
 * texture, name, ownership, and visibility. Animation lives outside the node
 * and must be cloned separately for the new id.
 */
export function cloneMeshNode(
  source: MeshNode,
  options: MeshNodeCloneOptions = {}
): MeshNode {
  const mesh =
    options.mesh ?? source.mesh.withPositions(source.mesh.positions);
  const node = new MeshNode(
    mesh,
    source.primitive,
    options.name ?? source.name,
    options.id,
    options.textureId === undefined ? source.textureId : options.textureId,
    source.materialPalette
  );
  node.setTransform(source.transform);
  node.parentId = options.parentId === undefined ? source.parentId : options.parentId;
  node.visible = options.visible ?? source.visible;
  node.doubleSided = source.doubleSided;
  node.surfaceShading = source.surfaceShading;
  node.textureOwned = options.textureOwned ?? source.textureOwned;
  node.setReference(source.reference);
  node.setModifiers(source.modifiers);
  node.setShapeKeys(
    source.shapeKeys.map((key) => ({
      ...key,
      targetPositions: key.targetPositions.slice()
    }))
  );
  node.shapeBasePositions = source.shapeBasePositions?.slice() ?? null;
  node.scatterBatchId =
    options.scatterBatchId === undefined
      ? source.scatterBatchId
      : options.scatterBatchId;
  node.instanceColor =
    options.instanceColor === undefined
      ? source.instanceColor
      : options.instanceColor;
  node.motionTracked = false;
  node.linkGroupId = null;
  return node;
}
