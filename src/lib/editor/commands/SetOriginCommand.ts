import { Vector3 } from 'three';
import type { Vec3 } from '../../geometry/HalfEdgeMesh';
import type { HalfEdgeMesh } from '../../geometry/HalfEdgeMesh';
import type { MeshNode, NodeTransform, ShapeKey } from '../../scene/MeshNode';
import { transformMatrix } from '../groupTransforms';
import { snapshotMesh } from '../../project/lpoly';
import type { JournalPatch } from '../../project/journal';
import type { EditorCommand } from './EditorCommand';

/** Relative origin targets exposed by the Transform Inspector. */
export type OriginAnchor = 'selection' | 'bounds-center' | 'bounds-bottom';

interface PeerOriginState {
  readonly node: MeshNode;
  readonly beforeTransform: NodeTransform;
  readonly afterTransform: NodeTransform;
  readonly beforeKeys: readonly ShapeKey[];
  readonly afterKeys: readonly ShapeKey[];
  readonly beforeBase: Float32Array | null;
  readonly afterBase: Float32Array | null;
}

function cloneKeys(keys: readonly ShapeKey[]): ShapeKey[] {
  return keys.map((key) => ({
    id: key.id,
    name: key.name,
    weight: key.weight,
    visible: key.visible,
    targetPositions: key.targetPositions.slice()
  }));
}

function shiftPositions(source: Float32Array, pivot: Vec3): Float32Array {
  const result = new Float32Array(source.length);
  for (let offset = 0; offset < source.length; offset += 3) {
    result[offset] = source[offset] - pivot[0];
    result[offset + 1] = source[offset + 1] - pivot[1];
    result[offset + 2] = source[offset + 2] - pivot[2];
  }
  return result;
}

function shiftedKeys(keys: readonly ShapeKey[], pivot: Vec3): ShapeKey[] {
  return keys.map((key) => ({
    id: key.id,
    name: key.name,
    weight: key.weight,
    visible: key.visible,
    targetPositions: shiftPositions(key.targetPositions, pivot)
  }));
}

function offsetTransform(transform: NodeTransform, pivot: Vec3): NodeTransform {
  const position = new Vector3(pivot[0], pivot[1], pivot[2]).applyMatrix4(
    transformMatrix(transform)
  );
  return {
    position: [position.x, position.y, position.z],
    rotation: [...transform.rotation],
    scale: [...transform.scale]
  };
}

/**
 * Move an editable mesh's local origin to a local-space pivot without moving
 * its world-space geometry. Linked copies receive the same base-mesh pivot and
 * compensate their own transforms so every copy stays visually fixed.
 */
export class SetOriginCommand implements EditorCommand {
  readonly label: string;
  readonly estimatedBytes: number;
  private readonly peers: readonly PeerOriginState[];
  private readonly beforeMesh: HalfEdgeMesh;
  private readonly afterMesh: HalfEdgeMesh;

  constructor(
    private readonly node: MeshNode,
    pivot: Vec3,
    label = 'Set origin'
  ) {
    this.beforeMesh = node.mesh;
    this.afterMesh = node.mesh.withPositions(
      shiftPositions(node.mesh.positions, pivot)
    );
    const group = [node, ...node.linkedNodes];
    this.peers = group.map((peer) => {
      const beforeBase = peer.shapeBasePositions
        ? peer.shapeBasePositions.slice()
        : null;
      const beforeKeys = cloneKeys(peer.shapeKeys);
      const afterKeys = shiftedKeys(peer.shapeKeys, pivot);
      return {
        node: peer,
        beforeTransform: {
          position: [...peer.transform.position],
          rotation: [...peer.transform.rotation],
          scale: [...peer.transform.scale]
        },
        afterTransform: offsetTransform(peer.transform, pivot),
        beforeKeys,
        afterKeys,
        beforeBase,
        afterBase:
          beforeBase !== null
            ? shiftPositions(beforeBase, pivot)
            : beforeKeys.length > 0
              ? this.afterMesh.positions.slice()
              : null
      };
    });
    this.label = label;
    this.estimatedBytes =
      this.afterMesh.positions.byteLength +
      this.peers.reduce(
        (sum, peer) =>
          sum +
          peer.beforeKeys.reduce(
            (keySum, key) => keySum + key.targetPositions.byteLength,
            0
          ) +
          96,
        0
      );
  }

  execute(): void {
    this.apply(this.afterMesh, 'after');
  }

  undo(): void {
    this.apply(this.beforeMesh, 'before');
  }

  journalPatch(
    direction: 'forward' | 'backward'
  ): readonly JournalPatch[] {
    const phase = direction === 'forward' ? 'after' : 'before';
    const patches: JournalPatch[] = [
      {
        type: 'replace-base-mesh',
        nodeId: this.node.id,
        mesh: snapshotMesh(direction === 'forward' ? this.afterMesh : this.beforeMesh)
      }
    ];
    for (const peer of this.peers) {
      patches.push({
        type: 'transform-node',
        nodeId: peer.node.id,
        transform:
          phase === 'after' ? peer.afterTransform : peer.beforeTransform
      });
      if (peer.beforeKeys.length > 0 || peer.afterKeys.length > 0) {
        patches.push({
          type: 'set-shape-keys',
          nodeId: peer.node.id,
          keys: phase === 'after' ? peer.afterKeys : peer.beforeKeys
        });
      }
    }
    return patches;
  }

  private apply(mesh: HalfEdgeMesh, phase: 'before' | 'after'): void {
    // replaceBaseMesh propagates the shared base to every linked peer.
    this.node.replaceBaseMesh(mesh);
    for (const peer of this.peers) {
      peer.node.setTransform(
        phase === 'after' ? peer.afterTransform : peer.beforeTransform
      );
      peer.node.setShapeKeys(
        phase === 'after' ? peer.afterKeys : peer.beforeKeys
      );
      peer.node.shapeBasePositions =
        phase === 'after' ? peer.afterBase : peer.beforeBase;
    }
  }
}
