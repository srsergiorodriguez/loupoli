import type { Vec3 } from '../geometry/HalfEdgeMesh';
import {
  createPrimitiveMesh,
  normalizePrimitiveParameters,
  PRIMITIVE_LABELS,
  type PrimitiveKind
} from '../geometry/primitives';
import { applyDefaultSeams } from '../geometry/defaultSeams';
import { unwrapDefaultPrimitive } from '../geometry/defaultUvs';
import { MeshNode, type NodeSummary } from './MeshNode';
import { SceneGroup, type GroupSummary } from './SceneGroup';
import {
  createCameraId,
  SceneCamera,
  type CameraSummary
} from './SceneCamera';
import { AudioAsset } from '../audio/AudioAsset';
import { SceneAnimation } from './SceneAnimation';
import { RigAsset, type RigAssetSummary } from './RigAsset';
import { SceneAnnotations } from './SceneAnnotations';
import {
  DEFAULT_AMBIENT_OCCLUSION,
  type AmbientOcclusionSettings
} from '../lighting/ao';
import { DEFAULT_FOG, type FogSettings } from '../render/fog';
import {
  DEFAULT_SCENE_BACKGROUND,
  type SceneBackground
} from '../render/background';
import {
  createLightId,
  SceneLight,
  type LightKind,
  type LightSummary
} from './SceneLight';

/**
 * The document's object collection.
 *
 * The document owns topology-bearing nodes, groups, lights, and render cameras.
 * Active object, selection, navigation camera, and UI state are session state and
 * deliberately do not belong here.
 */
export class SceneDocument {
  readonly nodes: MeshNode[] = [];
  readonly groups: SceneGroup[] = [];
  readonly lights: SceneLight[] = [];
  readonly cameras: SceneCamera[] = [];
  readonly audioAssets: AudioAsset[] = [];
  readonly animation = new SceneAnimation();
  readonly annotations = new SceneAnnotations();
  readonly rigAssets: RigAsset[] = [];
  ambientColor = '#ffffff';
  ambientIntensity = 0.22;
  ambientOcclusion: AmbientOcclusionSettings = {
    ...DEFAULT_AMBIENT_OCCLUSION
  };
  fog: FogSettings = { ...DEFAULT_FOG };
  background: SceneBackground = { ...DEFAULT_SCENE_BACKGROUND };

  /** Construct the default first-run scene from the real primitive path. */
  static createDefault(
    kind: PrimitiveKind = 'quadsphere',
    textureId: string | null = null,
    parameters?: unknown
  ): SceneDocument {
    const document = new SceneDocument();
    const resolved =
      kind === 'imported' || kind === 'reference'
        ? undefined
        : normalizePrimitiveParameters(kind, parameters);
    const mesh = createPrimitiveMesh(kind, resolved);
    applyDefaultSeams(mesh, kind, resolved);
    unwrapDefaultPrimitive(mesh, kind);
    document.insertNode(
      new MeshNode(mesh, kind, PRIMITIVE_LABELS[kind], undefined, textureId)
    );
    document.insertLight(SceneLight.sun());
    document.insertCamera(SceneCamera.default());
    return document;
  }

  /** Find a node by stable id. */
  getNode(id: string | null): MeshNode | undefined {
    if (id === null) {
      return undefined;
    }
    return this.nodes.find((node) => node.id === id);
  }

  /** Find one imported rigged asset by id. */
  getRigAsset(id: string | null): RigAsset | null {
    if (id === null) {
      return null;
    }
    return this.rigAssets.find((asset) => asset.id === id) ?? null;
  }

  /** Insert one project-level rig asset. */
  insertRigAsset(asset: RigAsset): void {
    if (this.getRigAsset(asset.id)) {
      throw new Error('A rigged asset with that id already exists.');
    }
    this.rigAssets.push(asset);
  }

  /** Remove one rig asset and detach any nodes that reference it. */
  removeRigAsset(id: string): RigAsset | null {
    const index = this.rigAssets.findIndex((asset) => asset.id === id);
    if (index < 0) {
      return null;
    }
    const [asset] = this.rigAssets.splice(index, 1);
    for (const node of this.nodes) {
      if (node.rig?.assetId === id) {
        node.setRig(null);
      }
    }
    return asset;
  }

  /** Replace imported rig assets on project load or recovery. */
  replaceRigAssets(assets: readonly RigAsset[]): void {
    this.rigAssets.length = 0;
    for (const asset of assets) {
      this.rigAssets.push(asset);
    }
  }

  /** Reactive-safe rig asset metadata. */
  rigAssetSummaries(): RigAssetSummary[] {
    return this.rigAssets.map((asset) => asset.summary());
  }

  /** Find a group by stable id. */
  getGroup(id: string | null): SceneGroup | undefined {
    if (id === null) {
      return undefined;
    }
    return this.groups.find((group) => group.id === id);
  }

  /** Find a light by stable id. */
  getLight(id: string | null): SceneLight | undefined {
    if (id === null) {
      return undefined;
    }
    return this.lights.find((light) => light.id === id);
  }

  /** Create the next uniquely named light without inserting it. */
  createLight(kind: LightKind): SceneLight {
    const base = kind === 'directional' ? 'Sun' : 'Lamp';
    let index = 1;
    const names = new Set(this.lights.map((light) => light.name));
    let name = index === 1 ? base : `${base} ${index}`;
    while (names.has(name)) {
      index += 1;
      name = index === 1 ? base : `${base} ${index}`;
    }
    return new SceneLight({
      id: createLightId(),
      name,
      kind,
      color: kind === 'directional' ? '#fff4e0' : '#ffe0bd',
      intensity: kind === 'directional' ? 2.2 : 3.5,
      enabled: true,
      castShadows: true,
      shadowSoftness: 0.35,
      position: kind === 'point' ? [0, 0, 4] : [4, 4, 8],
      direction: [0, 0, -1]
    });
  }

  /** Insert a light at a specific index, clamped to the collection. */
  insertLight(light: SceneLight, index = this.lights.length): void {
    if (this.getLight(light.id)) {
      throw new Error(`Scene already contains light ${light.id}.`);
    }
    const clamped = Math.max(0, Math.min(index, this.lights.length));
    this.lights.splice(clamped, 0, light);
  }

  /** Remove a light and return its prior index for localized undo. */
  removeLight(id: string): { light: SceneLight; index: number } | null {
    const index = this.lights.findIndex((light) => light.id === id);
    if (index < 0) {
      return null;
    }
    const [light] = this.lights.splice(index, 1);
    return { light, index };
  }

  /** Replace the light collection, used by project load and recovery. */
  replaceLights(lights: readonly SceneLight[]): void {
    this.lights.length = 0;
    for (const light of lights) {
      this.lights.push(light);
    }
  }

  /** Reactive-safe light summaries. */
  lightSummaries(): LightSummary[] {
    return this.lights.map((light) => light.snapshot());
  }

  /** Find one render camera by id. */
  getCamera(id: string | null): SceneCamera | null {
    if (id === null) {
      return null;
    }
    return this.cameras.find((camera) => camera.id === id) ?? null;
  }

  /** Create a uniquely named camera without inserting it. */
  createCamera(name = `Camera ${this.cameras.length + 1}`): SceneCamera {
    const names = new Set(this.cameras.map((camera) => camera.name));
    let candidate = name;
    let index = 2;
    while (names.has(candidate)) {
      candidate = `${name} ${index}`;
      index += 1;
    }
    return new SceneCamera({
      id: createCameraId(),
      name: candidate,
      position: [4, -6, 4],
      target: [0, 0, 0],
      fov: 42
    });
  }

  /** Insert one camera at a stable index. */
  insertCamera(camera: SceneCamera, index = this.cameras.length): void {
    if (this.getCamera(camera.id)) {
      throw new Error(`Scene already contains camera ${camera.id}.`);
    }
    const clamped = Math.max(0, Math.min(index, this.cameras.length));
    this.cameras.splice(clamped, 0, camera);
  }

  /** Remove one camera and return its prior index for localized undo. */
  removeCamera(id: string): { camera: SceneCamera; index: number } | null {
    const index = this.cameras.findIndex((camera) => camera.id === id);
    if (index < 0) {
      return null;
    }
    const [camera] = this.cameras.splice(index, 1);
    return { camera, index };
  }

  /** Replace the camera collection, used by project load and recovery. */
  replaceCameras(cameras: readonly SceneCamera[]): void {
    this.cameras.length = 0;
    for (const camera of cameras) {
      this.cameras.push(camera);
    }
  }

  /** Reactive-safe camera summaries. */
  cameraSummaries(): CameraSummary[] {
    return this.cameras.map((camera) => camera.snapshot());
  }

  /** Insert one project-level audio asset. */
  insertAudioAsset(asset: AudioAsset): void {
    if (this.audioAssets.some((item) => item.id === asset.id)) {
      throw new Error('An audio asset with that id already exists.');
    }
    this.audioAssets.push(asset);
  }

  /** Find one audio asset by id. */
  getAudioAsset(id: string): AudioAsset | null {
    return this.audioAssets.find((asset) => asset.id === id) ?? null;
  }

  /** Remove one audio asset and clear every clip placement that references it. */
  removeAudioAsset(id: string): AudioAsset | null {
    const index = this.audioAssets.findIndex((asset) => asset.id === id);
    if (index < 0) {
      return null;
    }
    const [asset] = this.audioAssets.splice(index, 1);
    this.animation.removeAudioReferences(id);
    return asset;
  }

  /** Replace all project-level audio assets on load or recovery. */
  replaceAudioAssets(assets: readonly AudioAsset[]): void {
    this.audioAssets.length = 0;
    for (const asset of assets) {
      this.audioAssets.push(asset);
    }
  }

  /** Replace all animation state on project load or recovery. */
  replaceAnimation(animation: SceneAnimation): void {
    this.animation.apply(animation.snapshot());
  }

  /** Whether the document has no editable objects. */
  get isEmpty(): boolean {
    return this.nodes.length === 0;
  }

  /** Replace the object collection, used by project load and recovery. */
  replaceNodes(nodes: readonly MeshNode[]): void {
    this.nodes.length = 0;
    for (const node of nodes) {
      this.nodes.push(node);
    }
    this.relinkLinkedGroups();
  }

  /** Replace the group collection, used by project load and recovery. */
  replaceGroups(groups: readonly SceneGroup[]): void {
    this.groups.length = 0;
    for (const group of groups) {
      this.groups.push(group);
    }
  }

  /** Insert a group at a specific index, clamped to the current collection. */
  insertGroup(group: SceneGroup, index = this.groups.length): void {
    if (this.getGroup(group.id)) {
      throw new Error(`Scene already contains group ${group.id}.`);
    }
    const clamped = Math.max(0, Math.min(index, this.groups.length));
    this.groups.splice(clamped, 0, group);
  }

  /** Remove a group and return its prior index. */
  removeGroup(id: string): { group: SceneGroup; index: number } | null {
    const index = this.groups.findIndex((group) => group.id === id);
    if (index < 0) {
      return null;
    }
    const [group] = this.groups.splice(index, 1);
    return { group, index };
  }

  /** Create the next uniquely named group without inserting it. */
  createGroup(): SceneGroup {
    let index = this.groups.length + 1;
    const names = new Set(this.groups.map((group) => group.name));
    let name = `Group ${index}`;
    while (names.has(name)) {
      index += 1;
      name = `Group ${index}`;
    }
    return new SceneGroup(name);
  }

  /** Insert a node at a specific index, clamped to the current collection. */
  insertNode(node: MeshNode, index = this.nodes.length): void {
    if (this.getNode(node.id)) {
      throw new Error(`Scene already contains node ${node.id}.`);
    }
    const clamped = Math.max(0, Math.min(index, this.nodes.length));
    this.nodes.splice(clamped, 0, node);
    if (node.linkGroupId !== null) {
      const peers = this.nodes.filter(
        (item) => item !== node && item.linkGroupId === node.linkGroupId
      );
      if (peers.length > 0) {
        MeshNode.linkNodes([...peers, node], node.linkGroupId);
      }
    }
  }

  /** Remove a node and return its prior index for localized undo. */
  removeNode(id: string): { node: MeshNode; index: number } | null {
    const index = this.nodes.findIndex((node) => node.id === id);
    if (index < 0) {
      return null;
    }
    const [node] = this.nodes.splice(index, 1);
    node.unlinkFromPeers();
    return { node, index };
  }

  /** Reconnect nodes loaded or restored under the same linked-group id. */
  private relinkLinkedGroups(): void {
    const groups = new Map<string, MeshNode[]>();
    for (const node of this.nodes) {
      if (node.linkGroupId === null) {
        continue;
      }
      const list = groups.get(node.linkGroupId) ?? [];
      list.push(node);
      groups.set(node.linkGroupId, list);
    }
    for (const [groupId, nodes] of groups) {
      if (nodes.length > 1) {
        MeshNode.linkNodes(nodes, groupId);
      }
    }
  }

  /** Create a named primitive node without inserting it yet. */
  createNode(
    kind: PrimitiveKind,
    textureId: string | null = null,
    parameters?: unknown
  ): MeshNode {
    const base = PRIMITIVE_LABELS[kind];
    const counts = new Map<string, number>();
    for (const node of this.nodes) {
      const current = counts.get(node.primitive) ?? 0;
      counts.set(node.primitive, current + 1);
    }
    const index = (counts.get(kind) ?? 0) + 1;
    const name = index === 1 ? base : `${base} ${index}`;
    const resolved =
      kind === 'imported' || kind === 'reference'
        ? undefined
        : normalizePrimitiveParameters(kind, parameters);
    const mesh = createPrimitiveMesh(kind, resolved);
    applyDefaultSeams(mesh, kind, resolved);
    unwrapDefaultPrimitive(mesh, kind);
    return new MeshNode(mesh, kind, name, undefined, textureId);
  }

  /** Choose a node name that is not already present in the scene. */
  uniqueNodeName(base: string): string {
    const trimmed = base.trim().slice(0, 64) || 'Object';
    if (!this.nodes.some((node) => node.name === trimmed)) {
      return trimmed;
    }
    let index = 2;
    while (this.nodes.some((node) => node.name === `${trimmed} ${index}`)) {
      index += 1;
    }
    return `${trimmed} ${index}`;
  }

  /** Compute a non-overlapping local-space X placement for a new node. */
  placementFor(node: MeshNode, spacing = 1.5): Vec3 {
    if (this.nodes.length === 0) {
      return [0, 0, 0];
    }

    const newBounds = node.mesh.getBounds();
    let maxX = -Infinity;
    for (const existing of this.nodes) {
      const bounds = existing.mesh.getBounds();
      maxX = Math.max(
        maxX,
        existing.transform.position[0] + bounds.max[0],
        existing.transform.position[0] + bounds.min[0]
      );
    }
    return [maxX + spacing - newBounds.min[0], 0, 0];
  }

  /** Move one node to a final index in the scene collection. */
  moveNodeToIndex(id: string, index: number): boolean {
    const from = this.nodes.findIndex((node) => node.id === id);
    if (from < 0) {
      return false;
    }
    const [node] = this.nodes.splice(from, 1);
    const to = Math.max(0, Math.min(index, this.nodes.length));
    this.nodes.splice(to, 0, node);
    return from !== to;
  }

  /** Move one group to a final index in the group collection. */
  moveGroupToIndex(id: string, index: number): boolean {
    const from = this.groups.findIndex((group) => group.id === id);
    if (from < 0) {
      return false;
    }
    const [group] = this.groups.splice(from, 1);
    const to = Math.max(0, Math.min(index, this.groups.length));
    this.groups.splice(to, 0, group);
    return from !== to;
  }

  /** UI summaries for the outliner. */
  summaries(): NodeSummary[] {
    return this.nodes.map((node) => ({
      id: node.id,
      name: node.name,
      primitive: node.primitive,
      visible: node.visible,
      parentId: node.parentId,
      textureId: node.textureId,
      doubleSided: node.doubleSided,
      surfaceShading: node.surfaceShading,
      linked: node.linked,
      linkGroupSize: node.linkedGroupSize,
      reference: node.reference
        ? { opacity: node.reference.opacity, inFront: node.reference.inFront }
        : null,
      rig: node.rig
        ? {
            assetId: node.rig.assetId,
            clipBindings: { ...node.rig.clipBindings },
            materialMode: node.rig.materialMode
          }
        : null
    }));
  }

  /** UI summaries for groups in the outliner. */
  groupSummaries(): GroupSummary[] {
    return this.groups.map((group) => ({
      id: group.id,
      name: group.name,
      visible: group.visible,
      sourceGroupId: group.sourceGroupId,
      sourceGroupName:
        group.sourceGroupId !== null
          ? (this.getGroup(group.sourceGroupId)?.name ?? null)
          : null
    }));
  }
}
