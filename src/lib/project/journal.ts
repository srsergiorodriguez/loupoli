import type { Vec2, Vec3 } from '../geometry/HalfEdgeMesh';
import { MeshNode, type NodeTransform, type SurfaceShading } from '../scene/MeshNode';
import type { LightSnapshot } from '../scene/SceneLight';
import { SceneCamera, type CameraSnapshot } from '../scene/SceneCamera';
import {
  estimateAnimationSnapshotBytes,
  SceneAnimation,
  type AnimationSnapshot
} from '../scene/SceneAnimation';
import type { ShapeKeySnapshot } from '../editor/commands/ShapeKeyCommands';
import { validateModifiers, type Modifier } from '../geometry/modifiers';
import { SceneDocument } from '../scene/SceneDocument';
import { SceneLight } from '../scene/SceneLight';
import {
  restoreGroup,
  restoreMesh,
  restoreNode,
  snapshotNode,
  type GroupSnapshot,
  type MeshSnapshot,
  type NodeSnapshot
} from './lpoly';

/** One applied document transition recorded by the autosave journal. */
export type JournalPatch =
  | {
      readonly type: 'move-vertex';
      readonly nodeId: string;
      readonly vertex: number;
      readonly position: Vec3;
    }
  | {
      readonly type: 'set-edge-seam';
      readonly nodeId: string;
      readonly edge: number;
      readonly seam: boolean;
    }
  | {
      readonly type: 'move-uv';
      readonly nodeId: string;
      readonly corner: number;
      readonly uv: Vec2;
    }
  | {
      readonly type: 'replace-uv';
      readonly nodeId: string;
      readonly uvs: Float32Array;
    }
  | {
      readonly type: 'insert-node';
      readonly index: number;
      readonly node: NodeSnapshot;
    }
  | {
      readonly type: 'remove-node';
      readonly nodeId: string;
    }
  | {
      readonly type: 'transform-node';
      readonly nodeId: string;
      readonly transform: NodeTransform;
    }
  | {
      readonly type: 'replace-mesh';
      readonly nodeId: string;
      readonly mesh: MeshSnapshot;
    }
  | {
      readonly type: 'replace-base-mesh';
      readonly nodeId: string;
      readonly mesh: MeshSnapshot;
    }
  | {
      readonly type: 'insert-group';
      readonly index: number;
      readonly group: GroupSnapshot;
    }
  | {
      readonly type: 'remove-group';
      readonly groupId: string;
    }
  | {
      readonly type: 'parent-node';
      readonly nodeId: string;
      readonly parentId: string | null;
    }
  | {
      readonly type: 'transform-group';
      readonly groupId: string;
      readonly transform: NodeTransform;
    }
  | {
      readonly type: 'set-modifiers';
      readonly nodeId: string;
      readonly modifiers: readonly Modifier[];
    }
  | {
      readonly type: 'reorder-node';
      readonly nodeId: string;
      readonly index: number;
    }
  | {
      readonly type: 'reorder-group';
      readonly groupId: string;
      readonly index: number;
    }
  | {
      readonly type: 'set-node-visible';
      readonly nodeId: string;
      readonly visible: boolean;
    }
  | {
      readonly type: 'set-node-double-sided';
      readonly nodeId: string;
      readonly doubleSided: boolean;
    }
  | {
      readonly type: 'set-node-surface-shading';
      readonly nodeId: string;
      readonly shading: SurfaceShading;
    }
  | {
      readonly type: 'set-node-name';
      readonly nodeId: string;
      readonly name: string;
    }
  | {
      readonly type: 'set-node-texture';
      readonly nodeId: string;
      readonly textureId: string | null;
      readonly textureOwned?: boolean;
    }
  | {
      readonly type: 'set-node-reference';
      readonly nodeId: string;
      readonly reference: import('../scene/MeshNode').ReferenceSettings | null;
    }
  | {
      readonly type: 'set-node-rig';
      readonly nodeId: string;
      readonly rig: import('../scene/RigAsset').RigNodeSettings | null;
    }
  | {
      readonly type: 'insert-linked-node';
      readonly index: number;
      readonly nodeId: string;
      readonly sourceId: string;
      readonly name: string;
      readonly linkGroupId: string;
      readonly visible: boolean;
      readonly doubleSided: boolean;
      readonly parentId: string | null;
      readonly textureId: string | null;
      readonly textureOwned: boolean;
      readonly materialPalette: readonly string[];
      readonly scatterBatchId?: string | null;
      readonly instanceColor?: string | null;
      readonly modifiers: readonly Modifier[];
      readonly transform: NodeTransform;
    }
  | {
      readonly type: 'set-node-link-group';
      readonly nodeId: string;
      readonly linkGroupId: string | null;
    }
  | {
      readonly type: 'make-node-unique';
      readonly nodeId: string;
    }
  | {
      readonly type: 'set-group-visible';
      readonly groupId: string;
      readonly visible: boolean;
    }
  | {
      readonly type: 'set-group-source';
      readonly groupId: string;
      readonly sourceGroupId: string | null;
    }
  | {
      readonly type: 'set-group-name';
      readonly groupId: string;
      readonly name: string;
    }
  | {
      readonly type: 'insert-light';
      readonly index: number;
      readonly light: LightSnapshot;
    }
  | {
      readonly type: 'remove-light';
      readonly index: number;
      readonly light: LightSnapshot;
    }
  | {
      readonly type: 'update-light';
      readonly light: LightSnapshot;
    }
  | {
      readonly type: 'set-ambient-occlusion';
      readonly ambientOcclusion: import('../lighting/ao').AmbientOcclusionSettings;
    }
  | {
      readonly type: 'set-ambient-light';
      readonly ambient: { readonly color: string; readonly intensity: number };
    }
  | {
      readonly type: 'set-fog';
      readonly fog: import('../render/fog').FogSettings;
    }
  | {
      readonly type: 'set-background';
      readonly background: import('../render/background').SceneBackground;
    }
  | {
      readonly type: 'insert-camera';
      readonly index: number;
      readonly camera: CameraSnapshot;
    }
  | {
      readonly type: 'remove-camera';
      readonly index: number;
      readonly camera: CameraSnapshot;
    }
  | {
      readonly type: 'update-camera';
      readonly camera: CameraSnapshot;
    }
  | {
      readonly type: 'set-annotations';
      readonly annotations: readonly import('../scene/SceneAnnotations').AnnotationStrokeSnapshot[];
    }
  | {
      readonly type: 'set-animation';
      readonly animation: AnimationSnapshot;
    }
  | {
      readonly type: 'set-shape-keys';
      readonly nodeId: string;
      readonly keys: readonly ShapeKeySnapshot[];
    };

/** Apply one journal patch to a reconstructed scene document. */
export function applyJournalPatch(
  document: SceneDocument,
  patch: JournalPatch
): void {
  switch (patch.type) {
    case 'move-vertex': {
      const node = document.getNode(patch.nodeId);
      if (!node) {
        throw new Error(`Autosave references missing node ${patch.nodeId}.`);
      }
      node.mesh.setVertexPosition(patch.vertex, patch.position);
      return;
    }
    case 'move-uv': {
      const node = document.getNode(patch.nodeId);
      if (!node) {
        throw new Error(`Autosave references missing node ${patch.nodeId}.`);
      }
      node.mesh.setCornerUv(patch.corner, patch.uv);
      return;
    }
    case 'replace-uv': {
      const node = document.getNode(patch.nodeId);
      if (!node) {
        throw new Error(`Autosave references missing node ${patch.nodeId}.`);
      }
      node.mesh.setAllCornerUvs(patch.uvs);
      return;
    }
    case 'set-edge-seam': {
      const node = document.getNode(patch.nodeId);
      if (!node) {
        throw new Error(`Autosave references missing node ${patch.nodeId}.`);
      }
      node.mesh.setEdgeSeam(patch.edge, patch.seam);
      return;
    }
    case 'insert-node': {
      document.insertNode(restoreNode(patch.node), patch.index);
      return;
    }
    case 'insert-linked-node': {
      if (document.getNode(patch.nodeId)) {
        throw new Error(`Autosave already contains node ${patch.nodeId}.`);
      }
      const source = document.getNode(patch.sourceId);
      if (!source) {
        throw new Error(
          `Autosave linked node references missing source ${patch.sourceId}.`
        );
      }
      const node = new MeshNode(
        source.mesh,
        source.primitive,
        patch.name,
        patch.nodeId,
        patch.textureId,
        patch.materialPalette
      );
      node.visible = patch.visible;
      node.doubleSided = patch.doubleSided;
      node.scatterBatchId = patch.scatterBatchId ?? null;
      node.instanceColor = patch.instanceColor ?? null;
      node.parentId = patch.parentId;
      node.textureOwned = patch.textureOwned;
      node.setModifiers(validateModifiers(patch.modifiers));
      node.setTransform(patch.transform);
      node.linkGroupId = patch.linkGroupId;
      document.insertNode(node, patch.index);
      return;
    }
    case 'remove-node': {
      if (!document.removeNode(patch.nodeId)) {
        throw new Error(`Autosave cannot remove missing node ${patch.nodeId}.`);
      }
      return;
    }
    case 'transform-node': {
      const node = document.getNode(patch.nodeId);
      if (!node) {
        throw new Error(`Autosave references missing node ${patch.nodeId}.`);
      }
      node.setTransform(patch.transform);
      return;
    }
    case 'replace-mesh': {
      const node = document.getNode(patch.nodeId);
      if (!node) {
        throw new Error(`Autosave references missing node ${patch.nodeId}.`);
      }
      node.setMesh(restoreMesh(patch.mesh));
      return;
    }
    case 'replace-base-mesh': {
      const node = document.getNode(patch.nodeId);
      if (!node) {
        throw new Error(`Autosave references missing node ${patch.nodeId}.`);
      }
      node.replaceBaseMesh(restoreMesh(patch.mesh));
      return;
    }
    case 'insert-group': {
      document.insertGroup(restoreGroup(patch.group), patch.index);
      return;
    }
    case 'remove-group': {
      if (!document.removeGroup(patch.groupId)) {
        throw new Error(`Autosave cannot remove missing group ${patch.groupId}.`);
      }
      return;
    }
    case 'parent-node': {
      const node = document.getNode(patch.nodeId);
      if (!node) {
        throw new Error(`Autosave references missing node ${patch.nodeId}.`);
      }
      if (patch.parentId !== null && !document.getGroup(patch.parentId)) {
        throw new Error(`Autosave references missing group ${patch.parentId}.`);
      }
      node.setParentId(patch.parentId);
      return;
    }
    case 'transform-group': {
      const group = document.getGroup(patch.groupId);
      if (!group) {
        throw new Error(`Autosave references missing group ${patch.groupId}.`);
      }
      group.setTransform(patch.transform);
      return;
    }
    case 'reorder-node': {
      if (!document.moveNodeToIndex(patch.nodeId, patch.index)) {
        throw new Error(`Autosave cannot reorder node ${patch.nodeId}.`);
      }
      return;
    }
    case 'reorder-group': {
      if (!document.moveGroupToIndex(patch.groupId, patch.index)) {
        throw new Error(`Autosave cannot reorder group ${patch.groupId}.`);
      }
      return;
    }
    case 'set-node-visible': {
      const node = document.getNode(patch.nodeId);
      if (!node) {
        throw new Error(`Autosave references missing node ${patch.nodeId}.`);
      }
      node.visible = patch.visible;
      return;
    }
    case 'set-node-double-sided': {
      const node = document.getNode(patch.nodeId);
      if (!node) {
        throw new Error(`Autosave references missing node ${patch.nodeId}.`);
      }
      node.doubleSided = patch.doubleSided;
      return;
    }
    case 'set-node-surface-shading': {
      const node = document.getNode(patch.nodeId);
      if (!node) {
        throw new Error(`Autosave references missing node ${patch.nodeId}.`);
      }
      node.surfaceShading = patch.shading;
      return;
    }
    case 'set-node-name': {
      const node = document.getNode(patch.nodeId);
      if (!node) {
        throw new Error(`Autosave references missing node ${patch.nodeId}.`);
      }
      node.name = patch.name;
      return;
    }
    case 'set-node-texture': {
      const node = document.getNode(patch.nodeId);
      if (!node) {
        throw new Error(`Autosave references missing node ${patch.nodeId}.`);
      }
      node.textureId = patch.textureId;
      if (patch.textureOwned !== undefined) {
        node.textureOwned = patch.textureOwned;
      }
      return;
    }
    case 'set-node-reference': {
      const node = document.getNode(patch.nodeId);
      if (!node) {
        throw new Error(`Autosave references missing node ${patch.nodeId}.`);
      }
      node.setReference(patch.reference);
      return;
    }
    case 'set-node-link-group': {
      const node = document.getNode(patch.nodeId);
      if (!node) {
        throw new Error(`Autosave references missing node ${patch.nodeId}.`);
      }
      if (patch.linkGroupId === null) {
        node.detachLinkedGroup();
      } else {
        node.linkGroupId = patch.linkGroupId;
        const peers = document.nodes.filter(
          (item) => item !== node && item.linkGroupId === patch.linkGroupId
        );
        if (peers.length > 0) {
          MeshNode.linkNodes([...peers, node], patch.linkGroupId);
        }
      }
      return;
    }
    case 'make-node-unique': {
      const node = document.getNode(patch.nodeId);
      if (!node) {
        throw new Error(`Autosave references missing node ${patch.nodeId}.`);
      }
      node.makeUnique();
      return;
    }
    case 'set-group-visible': {
      const group = document.getGroup(patch.groupId);
      if (!group) {
        throw new Error(`Autosave references missing group ${patch.groupId}.`);
      }
      group.visible = patch.visible;
      return;
    }
    case 'set-group-source': {
      const group = document.getGroup(patch.groupId);
      if (!group) {
        throw new Error(`Autosave references missing group ${patch.groupId}.`);
      }
      if (
        patch.sourceGroupId !== null &&
        !document.getGroup(patch.sourceGroupId)
      ) {
        throw new Error(
          `Autosave group instance references missing source ${patch.sourceGroupId}.`
        );
      }
      group.sourceGroupId = patch.sourceGroupId;
      return;
    }
    case 'set-group-name': {
      const group = document.getGroup(patch.groupId);
      if (!group) {
        throw new Error(`Autosave references missing group ${patch.groupId}.`);
      }
      group.name = patch.name;
      return;
    }
    case 'insert-light': {
      const light = SceneLight.fromSnapshot(patch.light);
      document.insertLight(light, patch.index);
      return;
    }
    case 'remove-light': {
      document.removeLight(patch.light.id);
      return;
    }
    case 'update-light': {
      const light = document.getLight(patch.light.id);
      if (!light) {
        throw new Error(`Autosave references missing light ${patch.light.id}.`);
      }
      light.apply(patch.light);
      return;
    }
    case 'set-ambient-occlusion': {
      document.ambientOcclusion = { ...patch.ambientOcclusion };
      return;
    }
    case 'set-ambient-light': {
      document.ambientColor = patch.ambient.color;
      document.ambientIntensity = patch.ambient.intensity;
      return;
    }
    case 'set-fog': {
      document.fog = { ...patch.fog };
      return;
    }
    case 'set-background': {
      document.background = { ...patch.background };
      return;
    }
    case 'insert-camera': {
      document.insertCamera(SceneCamera.fromSnapshot(patch.camera), patch.index);
      return;
    }
    case 'remove-camera': {
      document.removeCamera(patch.camera.id);
      return;
    }
    case 'update-camera': {
      const camera = document.getCamera(patch.camera.id);
      if (!camera) {
        throw new Error(`Autosave references missing camera ${patch.camera.id}.`);
      }
      camera.apply(patch.camera);
      return;
    }
    case 'set-annotations': {
      document.annotations.apply(patch.annotations);
      return;
    }
    case 'set-animation': {
      document.replaceAnimation(SceneAnimation.fromSnapshot(patch.animation));
      return;
    }
    case 'set-shape-keys': {
      const node = document.getNode(patch.nodeId);
      if (!node) {
        throw new Error(`Autosave references missing node ${patch.nodeId}.`);
      }
      node.setShapeKeys(patch.keys);
      node.shapeBasePositions =
        patch.keys.length > 0 ? node.mesh.positions.slice() : null;
      return;
    }
    case 'set-modifiers': {
      const node = document.getNode(patch.nodeId);
      if (!node) {
        throw new Error(`Autosave references missing node ${patch.nodeId}.`);
      }
      node.setModifiers(validateModifiers(patch.modifiers));
    }
  }
}

/** Approximate structured-clone byte footprint of one journal patch. */
export function journalPatchBytes(patch: JournalPatch): number {
  if (patch.type === 'move-vertex') {
    return 48;
  }
  if (patch.type === 'reorder-node') {
    return patch.nodeId.length * 2 + 32;
  }
  if (patch.type === 'reorder-group') {
    return patch.groupId.length * 2 + 32;
  }
  if (patch.type === 'set-node-visible') {
    return patch.nodeId.length * 2 + 24;
  }
  if (patch.type === 'set-node-rig') {
    return 256 + JSON.stringify(patch.rig).length;
  }
  if (patch.type === 'set-node-name') {
    return patch.nodeId.length * 2 + patch.name.length * 2 + 16;
  }
  if (patch.type === 'set-node-texture') {
    return patch.nodeId.length * 2 + (patch.textureId?.length ?? 0) * 2 + 24;
  }
  if (patch.type === 'set-node-reference') {
    return patch.nodeId.length * 2 + 64;
  }
  if (patch.type === 'set-node-link-group') {
    return patch.nodeId.length * 2 + (patch.linkGroupId?.length ?? 0) * 2 + 24;
  }
  if (patch.type === 'make-node-unique') {
    return patch.nodeId.length * 2 + 24;
  }
  if (patch.type === 'insert-linked-node') {
    return (
      patch.nodeId.length * 2 +
      patch.sourceId.length * 2 +
      patch.name.length * 2 +
      patch.linkGroupId.length * 2 +
      patch.modifiers.length * 64 +
      (patch.scatterBatchId?.length ?? 0) * 2 +
      (patch.instanceColor?.length ?? 0) * 2 +
      160
    );
  }
  if (patch.type === 'set-group-visible') {
    return patch.groupId.length * 2 + 24;
  }
  if (patch.type === 'set-group-source') {
    return (
      patch.groupId.length * 2 +
      (patch.sourceGroupId?.length ?? 0) * 2 +
      24
    );
  }
  if (patch.type === 'set-group-name') {
    return patch.groupId.length * 2 + patch.name.length * 2 + 16;
  }
  if (patch.type === 'insert-light' || patch.type === 'remove-light' || patch.type === 'update-light') {
    return patch.light.id.length * 2 + patch.light.name.length * 2 + 96;
  }
  if (patch.type === 'set-ambient-occlusion') {
    return 64;
  }
  if (patch.type === 'set-ambient-light') {
    return 48;
  }
  if (patch.type === 'set-fog') {
    return 96;
  }
  if (patch.type === 'set-background') {
    return 144;
  }
  if (
    patch.type === 'insert-camera' ||
    patch.type === 'remove-camera' ||
    patch.type === 'update-camera'
  ) {
    return patch.camera.id.length * 2 + patch.camera.name.length * 2 + 96;
  }
  if (patch.type === 'set-annotations') {
    return (
      64 +
      patch.annotations.reduce(
        (sum, stroke) => sum + 32 + stroke.points.length * 28,
        0
      )
    );
  }
  if (patch.type === 'set-animation') {
    return estimateAnimationSnapshotBytes(patch.animation);
  }
  if (patch.type === 'set-shape-keys') {
    return (
      patch.nodeId.length * 2 +
      patch.keys.reduce((sum, key) => sum + key.targetPositions.byteLength, 0) +
      64
    );
  }
  if (patch.type === 'remove-node') {
    return patch.nodeId.length * 2 + 16;
  }
  if (patch.type === 'transform-node') {
    return patch.nodeId.length * 2 + 96;
  }
  if (patch.type === 'remove-group') {
    return patch.groupId.length * 2 + 16;
  }
  if (patch.type === 'parent-node') {
    return patch.nodeId.length * 2 + (patch.parentId?.length ?? 0) * 2 + 32;
  }
  if (patch.type === 'transform-group') {
    return patch.groupId.length * 2 + 96;
  }
  if (patch.type === 'insert-group') {
    return (
      patch.group.id.length * 2 +
      patch.group.name.length * 2 +
      192
    );
  }
  if (patch.type === 'set-modifiers') {
    return patch.nodeId.length * 2 + patch.modifiers.length * 128 + 32;
  }
  if (patch.type === 'set-edge-seam') {
    return patch.nodeId.length * 2 + 24;
  }
  if (patch.type === 'move-uv') {
    return patch.nodeId.length * 2 + 32;
  }
  if (patch.type === 'replace-uv') {
    return patch.nodeId.length * 2 + patch.uvs.byteLength + 16;
  }
  if (patch.type === 'replace-mesh') {
    const mesh = patch.mesh;
    return (
      patch.nodeId.length * 2 +
      mesh.positions.byteLength +
      mesh.vertexOut.byteLength +
      mesh.heOrigin.byteLength +
      mesh.heTwin.byteLength +
      mesh.heNext.byteLength +
      mesh.heFace.byteLength +
      mesh.heEdge.byteLength +
      mesh.heUv.byteLength +
      mesh.edgeHalfEdge.byteLength +
      mesh.edgeFlags.byteLength +
      mesh.faceHalfEdge.byteLength +
      mesh.faceMaterial.byteLength +
      64
    );
  }
  if (patch.type === 'replace-base-mesh') {
    const mesh = patch.mesh;
    return (
      patch.nodeId.length * 2 +
      mesh.positions.byteLength +
      mesh.vertexOut.byteLength +
      mesh.heOrigin.byteLength +
      mesh.heTwin.byteLength +
      mesh.heNext.byteLength +
      mesh.heFace.byteLength +
      mesh.heEdge.byteLength +
      mesh.heUv.byteLength +
      mesh.edgeHalfEdge.byteLength +
      mesh.edgeFlags.byteLength +
      mesh.faceHalfEdge.byteLength +
      mesh.faceMaterial.byteLength +
      64
    );
  }
  if (patch.type === 'set-node-double-sided') {
    return 32 + patch.nodeId.length * 2;
  }
  if (patch.type === 'set-node-surface-shading') {
    return 24 + patch.nodeId.length * 2;
  }
  const mesh = patch.node.mesh;
  return (
    patch.node.name.length * 2 +
    patch.node.id.length * 2 +
    mesh.positions.byteLength +
    mesh.vertexOut.byteLength +
    mesh.heOrigin.byteLength +
    mesh.heTwin.byteLength +
    mesh.heNext.byteLength +
    mesh.heFace.byteLength +
    mesh.heEdge.byteLength +
    mesh.heUv.byteLength +
    mesh.edgeHalfEdge.byteLength +
    mesh.edgeFlags.byteLength +
    mesh.faceHalfEdge.byteLength +
    mesh.faceMaterial.byteLength +
    96
  );
}
export { snapshotNode };
