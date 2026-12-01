import type { SceneDocument } from '../../scene/SceneDocument';
import {
  createNodeId,
  MeshNode,
  type NodeTransform
} from '../../scene/MeshNode';
import { cloneModifiers } from '../../geometry/modifiers';
import type { JournalPatch } from '../../project/journal';
import type { EditorCommand } from './EditorCommand';

function cloneTransform(transform: NodeTransform): NodeTransform {
  return {
    position: [...transform.position],
    rotation: [...transform.rotation],
    scale: [...transform.scale]
  };
}

/** Create one node whose editable base mesh is shared with a source group. */
export class CreateLinkedNodeCommand implements EditorCommand {
  readonly label: string;
  readonly estimatedBytes: number;
  readonly node: MeshNode;
  private readonly groupId: string;
  private readonly previousGroupId: string | null;
  private readonly peersBefore: readonly MeshNode[];

  constructor(
    private readonly document: SceneDocument,
    private readonly source: MeshNode,
    private readonly index: number
  ) {
    if (source.reference) {
      throw new Error('Reference images cannot be linked.');
    }
    if (source.shapeKeys.length > 0 || source.motionTracked) {
      throw new Error(
        'Remove shape keys and Mesh Motion before creating a linked copy.'
      );
    }
    this.groupId = source.linkGroupId ?? `linked-${createNodeId()}`;
    this.previousGroupId = source.linkGroupId;
    this.peersBefore = [source, ...source.linkedNodes];
    const node = new MeshNode(
      source.mesh,
      source.primitive,
      document.uniqueNodeName(`${source.name} linked`),
      createNodeId(),
      source.textureId,
      source.materialPalette
    );
    node.visible = source.visible;
    node.doubleSided = source.doubleSided;
    node.parentId = source.parentId;
    node.transform = cloneTransform(source.transform);
    node.setModifiers(cloneModifiers(source.modifiers));
    node.linkGroupId = this.groupId;
    this.node = node;
    this.label = `Linked copy of ${source.name}`;
    this.estimatedBytes =
      source.mesh.positions.byteLength +
      source.mesh.heOrigin.byteLength +
      source.mesh.heTwin.byteLength +
      source.mesh.heNext.byteLength +
      source.mesh.heFace.byteLength +
      source.mesh.heEdge.byteLength +
      source.mesh.heUv.byteLength;
  }

  execute(): void {
    this.document.insertNode(this.node, this.index);
    MeshNode.linkNodes([...this.peersBefore, this.node], this.groupId);
  }

  undo(): void {
    this.node.detachLinkedGroup();
    this.document.removeNode(this.node.id);
    if (this.previousGroupId === null) {
      for (const peer of this.peersBefore) {
        if (peer.linkGroupId === this.groupId) {
          peer.linkGroupId = null;
        }
      }
    }
  }

  journalPatch(
    direction: 'forward' | 'backward'
  ): JournalPatch | readonly JournalPatch[] {
    if (direction === 'forward') {
      const insert: JournalPatch = {
        type: 'insert-linked-node',
        index: this.index,
        nodeId: this.node.id,
        sourceId: this.source.id,
        name: this.node.name,
        linkGroupId: this.groupId,
        visible: this.node.visible,
        doubleSided: this.node.doubleSided,
        parentId: this.node.parentId,
        textureId: this.node.textureId,
        textureOwned: this.node.textureOwned,
        materialPalette: [...this.node.materialPalette],
        modifiers: cloneModifiers(this.node.modifiers),
        transform: cloneTransform(this.node.transform)
      };
      if (this.previousGroupId === null) {
        return [
          {
            type: 'set-node-link-group',
            nodeId: this.source.id,
            linkGroupId: this.groupId
          },
          insert
        ];
      }
      return insert;
    }
    const remove: JournalPatch = {
      type: 'remove-node',
      nodeId: this.node.id
    };
    if (this.previousGroupId === null) {
      return [
        remove,
        {
          type: 'set-node-link-group',
          nodeId: this.source.id,
          linkGroupId: null
        }
      ];
    }
    return remove;
  }
}

/** Clone this node's mesh object and detach it from its linked group. */
export class MakeNodeUniqueCommand implements EditorCommand {
  readonly label: string;
  readonly estimatedBytes: number;
  private readonly groupId: string;
  private readonly peers: readonly MeshNode[];

  constructor(private readonly node: MeshNode) {
    if (!node.linked || node.linkGroupId === null) {
      throw new Error('This node is not a linked copy.');
    }
    this.groupId = node.linkGroupId;
    this.peers = [...node.linkedNodes];
    this.label = `Make ${node.name} unique`;
    this.estimatedBytes = node.mesh.positions.byteLength;
  }

  execute(): void {
    this.node.makeUnique();
  }

  undo(): void {
    MeshNode.linkNodes([...this.peers, this.node], this.groupId);
  }

  journalPatch(direction: 'forward' | 'backward'): JournalPatch {
    return direction === 'forward'
      ? { type: 'make-node-unique', nodeId: this.node.id }
      : {
          type: 'set-node-link-group',
          nodeId: this.node.id,
          linkGroupId: this.groupId
        };
  }
}

