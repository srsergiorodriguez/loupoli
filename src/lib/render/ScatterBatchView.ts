import {
  BufferAttribute,
  BufferGeometry,
  Color,
  Group,
  InstancedMesh,
  Matrix4,
  type Material
} from 'three';
import type { MeshNode } from '../scene/MeshNode';
import type { ShadingMode } from '../editor/types';
import type { SurfaceSnapshot } from './MeshNodeView';

/** One instance matrix and tint in a scatter batch. */
export interface ScatterBatchInstance {
  readonly id: string;
  readonly matrix: Matrix4;
  readonly color: string;
}

/** Create one batch material for the current shading mode/material source. */
export type ScatterBatchMaterialFactory = (
  source: MeshNode,
  mode: ShadingMode
) => Material;

/** Refresh uniforms on a cached batch material after mode/fog/PS1 changes. */
export type ScatterBatchMaterialConfigurator = (
  material: Material,
  source: MeshNode,
  mode: ShadingMode
) => void;

/**
 * One GPU-instanced surface for a set of scatter nodes.
 *
 * Node views remain responsible for wire overlays, picking, and selection.
 * This view hides their shaded triangle meshes and draws the shared evaluated
 * surface once with per-instance transforms and tints.
 */
export class ScatterBatchView {
  readonly group = new Group();
  private geometry: BufferGeometry | null = null;
  private mesh: InstancedMesh | null = null;
  private material: Material | null = null;
  private capacity = 0;
  private sourceKey = '';
  private materialKey = '';

  constructor() {
    this.group.name = 'loupoli-scatter-batch';
  }

  /**
   * Reconcile the batch with the current source view and instance transforms.
   * Returns false when this batch cannot be rendered safely.
   */
  sync(
    sourceView: {
      readonly surfaceRevision: number;
      readonly surfaceShadingStyle: SurfaceSnapshot['shading'];
      getSurfaceSnapshot(): SurfaceSnapshot;
    },
    source: MeshNode,
    mode: ShadingMode,
    instances: readonly ScatterBatchInstance[],
    materialKey: string,
    createMaterial: ScatterBatchMaterialFactory,
    configureMaterial: ScatterBatchMaterialConfigurator
  ): boolean {
    if (mode === 'wireframe' || instances.length === 0) {
      this.group.visible = false;
      return mode !== 'wireframe';
    }
    this.group.visible = true;
    const nextSourceKey = `${sourceView.surfaceRevision}:${sourceView.surfaceShadingStyle}`;
    if (this.geometry === null || nextSourceKey !== this.sourceKey) {
      this.rebuildGeometry(sourceView.getSurfaceSnapshot());
      this.sourceKey = nextSourceKey;
    }
    if (this.material === null || materialKey !== this.materialKey) {
      this.material?.dispose();
      this.material = createMaterial(source, mode);
      this.materialKey = materialKey;
      if (this.mesh) {
        this.mesh.material = this.material;
      }
    }
    configureMaterial(this.material!, source, mode);

    if (
      this.mesh === null ||
      this.material === null ||
      this.capacity < instances.length
    ) {
      this.recreateMesh(instances.length);
    }
    const mesh = this.mesh;
    if (!mesh || !this.material) {
      return false;
    }
    mesh.material = this.material;
    mesh.count = instances.length;
    for (let index = 0; index < instances.length; index += 1) {
      mesh.setMatrixAt(index, instances[index].matrix);
      mesh.setColorAt(index, new Color(instances[index].color));
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) {
      mesh.instanceColor.needsUpdate = true;
    }
    return true;
  }

  /** Current instance capacity; exposed for renderer diagnostics/tests. */
  get instanceCapacity(): number {
    return this.capacity;
  }

  dispose(): void {
    this.mesh?.dispose();
    this.mesh = null;
    this.geometry?.dispose();
    this.geometry = null;
    this.material?.dispose();
    this.material = null;
    this.group.clear();
  }

  private rebuildGeometry(snapshot: SurfaceSnapshot): void {
    this.geometry?.dispose();
    const geometry = new BufferGeometry();
    geometry.setAttribute(
      'position',
      new BufferAttribute(snapshot.positions, 3)
    );
    geometry.setAttribute('normal', new BufferAttribute(snapshot.normals, 3));
    geometry.setAttribute('uv', new BufferAttribute(snapshot.uvs, 2));
    geometry.setAttribute('color', new BufferAttribute(snapshot.colors, 3));
    geometry.computeBoundingSphere();
    this.geometry = geometry;
    this.mesh?.dispose();
    this.mesh = null;
    this.capacity = 0;
  }

  private recreateMesh(count: number): void {
    if (!this.geometry || !this.material) {
      return;
    }
    this.mesh?.dispose();
    const capacity = Math.max(1, count);
    const mesh = new InstancedMesh(this.geometry, this.material, capacity);
    mesh.name = 'loupoli-scatter-surface';
    mesh.count = count;
    mesh.frustumCulled = false;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.capacity = capacity;
    this.mesh = mesh;
    this.group.add(mesh);
  }
}
