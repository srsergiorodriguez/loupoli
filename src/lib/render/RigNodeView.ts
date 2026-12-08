import {
  AnimationMixer,
  Box3,
  Color,
  DataTexture,
  Group,
  LoopRepeat,
  Material,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  RGBAFormat,
  UnsignedByteType,
  Object3D,
  SkinnedMesh,
  Texture,
  Vector3,
  type AnimationAction,
  type AnimationClip
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { ShadingMode } from '../editor/types';
import type { MeshNode, NodeTransform } from '../scene/MeshNode';
import type { RigAsset } from '../scene/RigAsset';
import type { FogSettings } from './fog';
import {
  applyPs1Fog,
  createSkinnedPs1Material,
  type Ps1Uniforms
} from './materials';

interface MaterialVariants {
  readonly imported: Material | Material[];
  readonly baseMaps: readonly (Texture | null)[];
  readonly lit: Material | Material[];
  readonly solid: Material | Material[];
  readonly unlit: Material | Material[];
  readonly ps1: Material | Material[];
  readonly wire: Material | Material[];
}

/**
 * One render-only skinned glTF instance.
 *
 * The imported scene is never converted to DCEL. Its proxy mesh only supplies
 * scene bounds and transforms; this view owns the skinned hierarchy, mixer, and
 * material variants used by the viewport and final renderer.
 */
export class RigNodeView {
  readonly group = new Group();
  readonly node: MeshNode;
  private readonly asset: RigAsset;
  private readonly onReady: () => void;
  private readonly onError: (message: string) => void;
  private readonly variants: MaterialVariants[] = [];
  private readonly importedRoots: Object3D[] = [];
  private readonly wireMeshes: SkinnedMesh[] = [];
  private readonly sourceMeshes: SkinnedMesh[] = [];
  private readonly wireMaterial: MeshBasicMaterial;
  private root: Object3D | null = null;
  private localBounds: Box3 | null = null;
  private mixer: AnimationMixer | null = null;
  private clips: readonly AnimationClip[] = [];
  private action: AnimationAction | null = null;
  private actionClip: number | null = null;
  private clipIndex: number | null = null;
  private time = 0;
  private mode: ShadingMode = 'lit';
  private materialMode: 'source' | 'loupoli' = 'loupoli';
  private ps1Snap = false;
  private ps1Affine = false;
  private ps1Resolution: readonly [number, number] = [320, 240];
  private textureOverride: Texture | null = null;
  private fog: FogSettings | null = null;
  private readonly whiteTexture = new DataTexture(
    new Uint8Array([255, 255, 255, 255]),
    1,
    1,
    RGBAFormat,
    UnsignedByteType
  );
  private visible = true;
  private loaded = false;
  private disposed = false;

  constructor(
    node: MeshNode,
    asset: RigAsset,
    onReady: () => void,
    onError: (message: string) => void,
    wireColor = new Color(0xd8d4c8)
  ) {
    this.node = node;
    this.asset = asset;
    this.onReady = onReady;
    this.onError = onError;
    this.group.name = `loupoli-rig-${node.id}`;
    this.whiteTexture.needsUpdate = true;
    this.wireMaterial = new MeshBasicMaterial({
      color: wireColor.clone(),
      wireframe: true,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      fog: false,
      toneMapped: false
    });
    this.group.visible = false;
    this.setTransform(node.transform);
    void this.load();
  }

  /** Imported scene hierarchy, once parsing finishes. */
  get ready(): boolean {
    return this.loaded;
  }

  /** Stable asset id used by the renderer to detect replacement. */
  get assetId(): string {
    return this.asset.id;
  }

  /** Apply one source transform. */
  setTransform(transform: NodeTransform): void {
    this.group.position.set(...transform.position);
    this.group.rotation.set(...transform.rotation);
    this.group.scale.set(...transform.scale);
    this.group.updateMatrixWorld(true);
  }

  /** Apply visibility without touching the imported material state. */
  setVisible(visible: boolean): void {
    this.visible = visible;
    this.group.visible = visible && this.loaded && this.node.visible;
  }

  /** Switch render materials between source PBR and loupoli-compatible modes. */
  setMaterialMode(mode: 'source' | 'loupoli'): void {
    if (this.materialMode === mode) {
      return;
    }
    this.materialMode = mode;
    if (this.loaded) {
      this.applyMaterials();
    }
  }

  /** Switch the viewport shading family. */
  setShadingMode(mode: ShadingMode): void {
    if (this.mode === mode) {
      return;
    }
    this.mode = mode;
    if (this.loaded) {
      this.applyMaterials();
    }
  }

  /** Override every imported base map with a loupoli texture asset. */
  setTextureOverride(texture: Texture | null): void {
    if (this.textureOverride === texture) {
      return;
    }
    this.textureOverride = texture;
    for (const variant of this.variants) {
      const lit = Array.isArray(variant.lit) ? variant.lit : [variant.lit];
      const unlit = Array.isArray(variant.unlit)
        ? variant.unlit
        : [variant.unlit];
      const ps1 = Array.isArray(variant.ps1) ? variant.ps1 : [variant.ps1];
      const count = Math.max(lit.length, unlit.length, ps1.length);
      for (let index = 0; index < count; index += 1) {
        const map = texture ?? variant.baseMaps[index] ?? null;
        const litMaterial = lit[index];
        if (litMaterial instanceof MeshLambertMaterial) {
          litMaterial.map = map;
          litMaterial.needsUpdate = true;
        }
        const unlitMaterial = unlit[index];
        if (unlitMaterial instanceof MeshBasicMaterial) {
          unlitMaterial.map = map;
          unlitMaterial.needsUpdate = true;
        }
        const ps1Material = ps1[index] as
          | { uniforms?: Ps1Uniforms }
          | undefined;
        if (ps1Material?.uniforms) {
          ps1Material.uniforms.uMap.value = map ?? this.whiteTexture;
        }
      }
    }
  }

  /** Apply the viewport's PS1 toggles to every unlit material variant. */
  setPs1Options(
    snap: boolean,
    affine: boolean,
    resolution: readonly [number, number] = [320, 240]
  ): void {
    this.ps1Snap = snap;
    this.ps1Affine = affine;
    this.ps1Resolution = [resolution[0], resolution[1]];
    for (const variant of this.variants) {
      const materials = Array.isArray(variant.ps1)
        ? variant.ps1
        : [variant.ps1];
      for (const material of materials) {
        if (!(material as { uniforms?: unknown }).uniforms) {
          continue;
        }
        const uniforms = material as unknown as { uniforms: Ps1Uniforms };
        uniforms.uniforms.uSnapEnabled.value = snap ? 1 : 0;
        uniforms.uniforms.uAffineEnabled.value = affine ? 1 : 0;
        uniforms.uniforms.uSnapResolution.value.set(
          Math.max(1, resolution[0]),
          Math.max(1, resolution[1])
        );
      }
    }
  }

  /** Apply document fog to the unlit material variant. */
  setFog(fog: FogSettings): void {
    this.fog = { ...fog };
    for (const variant of this.variants) {
      const materials = Array.isArray(variant.ps1)
        ? variant.ps1
        : [variant.ps1];
      for (const material of materials) {
        if ((material as { uniforms?: unknown }).uniforms) {
          applyPs1Fog(
            material as unknown as Parameters<typeof applyPs1Fog>[0],
            fog
          );
        }
      }
    }
  }

  /** Set the active imported clip and absolute clip time. */
  setPose(clipIndex: number | null, time: number): void {
    this.clipIndex = clipIndex;
    this.time = time;
    if (!this.loaded || this.mixer === null) {
      return;
    }
    if (clipIndex === null) {
      this.mixer.stopAllAction();
      this.action = null;
      this.actionClip = null;
      return;
    }
    if (this.action === null || this.actionClip !== clipIndex) {
      this.mixer.stopAllAction();
      const clip = this.clips[clipIndex];
      if (!clip) {
        this.action = null;
        this.actionClip = null;
        return;
      }
      this.action = this.mixer.clipAction(clip);
      this.action.setLoop(LoopRepeat, Infinity);
      this.action.clampWhenFinished = false;
      this.action.reset().play();
      this.actionClip = clipIndex;
    }
    this.mixer.setTime(Math.max(0, time));
    this.root?.updateMatrixWorld(true);
  }

  /** Append current-pose world triangles for the offline shadow tracer. */
  collectWorldTriangles(positions: number[]): void {
    const point = new Vector3();
    for (const mesh of this.sourceMeshes) {
      const geometry = mesh.geometry;
      const position = geometry.getAttribute('position');
      if (!position) {
        continue;
      }
      mesh.updateWorldMatrix(true, false);
      const index = geometry.index;
      const count = index ? index.count : position.count;
      for (let corner = 0; corner + 2 < count; corner += 3) {
        for (let offset = 0; offset < 3; offset += 1) {
          const vertex = index
            ? index.getX(corner + offset)
            : corner + offset;
          mesh.getVertexPosition(vertex, point);
          point.applyMatrix4(mesh.matrixWorld);
          positions.push(point.x, point.y, point.z);
        }
      }
    }
  }

  /** Recompute tight bounds from the current skinned pose. */
  private measurePoseBounds(): void {
    const box = new Box3();
    const point = new Vector3();
    this.group.updateMatrixWorld(true);
    const inverse = this.group.matrixWorld.clone().invert();
    for (const mesh of this.sourceMeshes) {
      const geometry = mesh.geometry;
      const position = geometry.getAttribute('position');
      if (!position) {
        continue;
      }
      mesh.updateWorldMatrix(true, false);
      for (let vertex = 0; vertex < position.count; vertex += 1) {
        mesh.getVertexPosition(vertex, point);
        point.applyMatrix4(mesh.matrixWorld).applyMatrix4(inverse);
        box.expandByPoint(point);
      }
    }
    if (box.isEmpty()) {
      return;
    }
    this.localBounds = box;
  }

  /** World bounds used by framing and shadow fitting. */
  getWorldBounds(): Box3 {
    const box = new Box3();
    if (this.localBounds) {
      box.copy(this.localBounds);
    } else {
      const min = this.asset.bounds.min;
      const max = this.asset.bounds.max;
      box.min.set(min[0], min[1], min[2]);
      box.max.set(max[0], max[1], max[2]);
    }
    box.applyMatrix4(this.group.matrixWorld);
    return box;
  }

  /** Dispose every imported geometry, material, and texture. */
  dispose(): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    this.mixer?.stopAllAction();
    this.mixer = null;
    this.action = null;
    this.group.removeFromParent();
    this.group.clear();
    const textures = new Set<Texture>();
    const disposeMaterial = (material: Material): void => {
      for (const value of Object.values(material)) {
        if (value instanceof Texture) {
          textures.add(value);
        }
      }
      material.dispose();
    };
    for (const root of this.importedRoots) {
      root.traverse((object) => {
        if (!(object instanceof Mesh)) {
          return;
        }
        object.geometry.dispose();
        const materials = Array.isArray(object.material)
          ? object.material
          : [object.material];
        for (const material of materials) {
          disposeMaterial(material);
        }
      });
    }
    for (const variant of this.variants) {
      const imported = Array.isArray(variant.imported)
        ? variant.imported
        : [variant.imported];
      for (const material of [...imported, variant.lit, variant.solid, variant.unlit, variant.ps1, variant.wire]) {
        const list = Array.isArray(material) ? material : [material];
        for (const entry of list) {
          if (!this.importedRoots.some((root) => this.hasMaterial(root, entry))) {
            disposeMaterial(entry);
          }
        }
      }
    }
    for (const texture of textures) {
      texture.dispose();
    }
    this.whiteTexture.dispose();
    this.wireMaterial.dispose();
    this.wireMeshes.length = 0;
  }

  private hasMaterial(root: Object3D, material: Material): boolean {
    let found = false;
    root.traverse((object) => {
      if (!(object instanceof Mesh)) {
        return;
      }
      const materials = Array.isArray(object.material)
        ? object.material
        : [object.material];
      if (materials.includes(material)) {
        found = true;
      }
    });
    return found;
  }

  private async load(): Promise<void> {
    try {
      const data = this.asset.bytes.buffer.slice(
        this.asset.bytes.byteOffset,
        this.asset.bytes.byteOffset + this.asset.bytes.byteLength
      ) as ArrayBuffer;
      const gltf = await new GLTFLoader().parseAsync(data, '');
      if (this.disposed) {
        return;
      }
      const root = gltf.scene;
      root.rotation.x = Math.PI / 2;
      root.updateMatrixWorld(true);
      this.clips = gltf.animations;
      this.importedRoots.push(root);
      this.root = root;
      this.group.add(root);
      this.buildVariants(root);
      this.buildWireOverlays(root);
      this.mixer = new AnimationMixer(root);
      this.loaded = true;
      this.group.visible = this.visible && this.node.visible;
      this.applyMaterials();
      if (this.textureOverride) {
        this.setTextureOverride(this.textureOverride);
      }
      this.setPs1Options(this.ps1Snap, this.ps1Affine, this.ps1Resolution);
      if (this.fog) {
        this.setFog(this.fog);
      }
      if (this.clipIndex !== null) {
        this.action = null;
        this.actionClip = null;
        this.setPose(this.clipIndex, this.time);
      }
      this.measurePoseBounds();
      this.onReady();
    } catch (error) {
      if (!this.disposed) {
        this.onError(
          error instanceof Error ? error.message : String(error)
        );
      }
    }
  }

  private buildVariants(root: Object3D): void {
    root.traverse((object) => {
      if (!(object instanceof SkinnedMesh)) {
        return;
      }
      object.castShadow = true;
      object.receiveShadow = true;
      // Skinned bounds change every frame; the hidden proxy handles framing.
      object.frustumCulled = false;
      const materials = Array.isArray(object.material)
        ? object.material
        : [object.material];
      const lit: Material[] = [];
      const solid: Material[] = [];
      const unlit: Material[] = [];
      const ps1: Material[] = [];
      const wire: Material[] = [];
      for (const source of materials) {
        const base = source as Material & {
          color?: Color;
          map?: Texture | null;
          transparent?: boolean;
          opacity?: number;
          alphaTest?: number;
          side?: number;
        };
        lit.push(
          new MeshLambertMaterial({
            color: base.color?.clone() ?? new Color(0xc8c2ad),
            map: base.map ?? null,
            transparent: base.transparent === true,
            opacity: base.opacity ?? 1,
            alphaTest: base.alphaTest ?? 0,
            side: base.side ?? 0,
            fog: true
          })
        );
        solid.push(
          new MeshLambertMaterial({
            color: base.color?.clone() ?? new Color(0xc8c2ad),
            transparent: base.transparent === true,
            opacity: base.opacity ?? 1,
            fog: true
          })
        );
        unlit.push(
          new MeshBasicMaterial({
            color: base.color?.clone() ?? new Color(0xffffff),
            map: base.map ?? null,
            transparent: base.transparent === true,
            opacity: base.opacity ?? 1,
            alphaTest: base.alphaTest ?? 0,
            side: base.side ?? 0,
            fog: true,
            toneMapped: false
          })
        );
        const ps1Material = createSkinnedPs1Material(
          base.map ?? this.whiteTexture,
          base.color?.clone() ?? new Color(1, 1, 1)
        );
        ps1Material.side = base.side ?? 0;
        ps1Material.transparent = base.transparent === true;
        const uniforms = ps1Material.uniforms as unknown as Ps1Uniforms;
        uniforms.uAlphaCutoff.value = base.alphaTest ?? 0;
        uniforms.uAlphaBlend.value = base.transparent === true ? 1 : 0;
        ps1.push(ps1Material);
        wire.push(
          new MeshBasicMaterial({
            color: new Color(0xd8d4c8),
            wireframe: true,
            fog: false,
            toneMapped: false
          })
        );
      }
      object.userData.loupoliImportedMaterials = materials;
      this.variants.push({
        imported: materials.length === 1 ? materials[0] : materials,
        baseMaps: materials.map((material) => (material as { map?: Texture | null }).map ?? null),
        lit: lit.length === 1 ? lit[0] : lit,
        solid: solid.length === 1 ? solid[0] : solid,
        unlit: unlit.length === 1 ? unlit[0] : unlit,
        ps1: ps1.length === 1 ? ps1[0] : ps1,
        wire: wire.length === 1 ? wire[0] : wire
      });
      object.userData.loupoliVariants = this.variants[this.variants.length - 1];
      this.sourceMeshes.push(object);
    });
  }

  /** Build skinned wire twins for Texture + Wire without changing topology. */
  private buildWireOverlays(root: Object3D): void {
    const skinned: SkinnedMesh[] = [];
    root.traverse((object) => {
      if (object instanceof SkinnedMesh) {
        skinned.push(object);
      }
    });
    for (const source of skinned) {
      const parent = source.parent;
      if (!parent) {
        continue;
      }
      const wire = new SkinnedMesh(source.geometry, this.wireMaterial);
      wire.name = `${source.name || 'rig'}-wire`;
      wire.bind(source.skeleton, source.bindMatrix);
      wire.bindMode = source.bindMode;
      wire.position.copy(source.position);
      wire.quaternion.copy(source.quaternion);
      wire.scale.copy(source.scale);
      wire.matrixAutoUpdate = true;
      wire.frustumCulled = false;
      wire.renderOrder = source.renderOrder + 1;
      wire.visible = false;
      parent.add(wire);
      this.wireMeshes.push(wire);
    }
  }

  private applyMaterials(): void {
    this.root?.traverse((object) => {
      if (!(object instanceof SkinnedMesh)) {
        return;
      }
      const variants = object.userData.loupoliVariants as
        | MaterialVariants
        | undefined;
      if (!variants) {
        return;
      }
      if (this.materialMode === 'source' && this.mode === 'lit') {
        object.material = variants.imported;
        return;
      }
      if (this.mode === 'wireframe') {
        object.material = variants.wire;
      } else if (this.mode === 'solid') {
        object.material = variants.solid;
      } else if (this.mode === 'lit') {
        object.material = variants.lit;
      } else if (this.mode === 'texture-wire') {
        object.material = variants.ps1;
      } else {
        object.material = variants.ps1;
      }
    });
    for (const wire of this.wireMeshes) {
      wire.visible = this.mode === 'texture-wire';
    }
  }
}
