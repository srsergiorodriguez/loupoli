import {
  BatchedMesh,
  BufferAttribute,
  BufferGeometry,
  Group,
  Matrix4,
  type Material,
  type Object3D
} from 'three';
import type {
  MeshNodeView,
  SurfaceSnapshot
} from './MeshNodeView';

/** Upper bound for duplicated vertex buffers in the static batch cache. */
const MAX_BATCHED_SURFACE_VERTICES = 250_000;

interface StaticBatchEntry {
  readonly view: MeshNodeView;
  readonly batch: BatchedMesh;
  readonly material: Material;
  readonly geometryId: number;
  readonly instanceId: number;
  readonly reservedVertexCount: number;
  readonly matrix: Matrix4;
  revision: number;
  visible: boolean;
}

/** Build a temporary geometry around one node's current render buffers. */
function surfaceGeometry(snapshot: SurfaceSnapshot): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute(
    'position',
    new BufferAttribute(snapshot.positions, 3)
  );
  geometry.setAttribute('normal', new BufferAttribute(snapshot.normals, 3));
  geometry.setAttribute('uv', new BufferAttribute(snapshot.uvs, 2));
  geometry.setAttribute('color', new BufferAttribute(snapshot.colors, 3));
  return geometry;
}

/**
 * Batches ordinary opaque node surfaces by their current material.
 *
 * Each node occupies one instance in a three.js BatchedMesh and keeps its own
 * geometry, transform, and visibility. Selection outlines, wire overlays, and
 * picking remain on the per-node views. The batcher is intentionally limited
 * to simple, front-sided opaque surfaces; it excludes references, scatter
 * surfaces, outline effects, and geometry rendered with separate overlay paths.
 */
export class StaticSurfaceBatcher {
  readonly group = new Group();
  private readonly entries = new Map<string, StaticBatchEntry>();
  private readonly batches: BatchedMesh[] = [];
  private views: readonly MeshNodeView[] = [];
  private allowed = false;
  private activeNodeId: string | null = null;
  private suspended = 0;

  constructor() {
    this.group.name = 'loupoli-static-surfaces';
    this.group.visible = false;
  }

  /** Number of material batches currently allocated. */
  get batchCount(): number {
    return this.batches.length;
  }

  /** Number of node surfaces represented by the current batches. */
  get batchedNodeCount(): number {
    return this.entries.size;
  }

  /** Reconcile batches with the current models and shading state. */
  sync(
    views: readonly MeshNodeView[],
    allowed: boolean,
    activeNodeId: string | null = null,
    updateMatrices = true
  ): void {
    this.views = views;
    this.allowed = allowed;
    this.activeNodeId = activeNodeId;
    if (this.suspended > 0) {
      return;
    }
    const eligible: MeshNodeView[] = [];
    let vertexBudget = 0;
    for (const view of views) {
      if (allowed && this.canBatch(view)) {
        eligible.push(view);
        vertexBudget += view.boundMesh.triangleVertexCount;
      }
    }
    if (allowed && vertexBudget > MAX_BATCHED_SURFACE_VERTICES) {
      eligible.length = 0;
    }
    let rebuild = !allowed && this.entries.size > 0;
    if (allowed) {
      if (eligible.length !== this.entries.size) {
        rebuild = true;
      } else {
        for (const view of eligible) {
          const entry = this.entries.get(view.node.id);
          if (
            !entry ||
            entry.view !== view ||
            entry.material !== view.batchSurfaceMaterial
          ) {
            rebuild = true;
            break;
          }
        }
      }
    }
    if (rebuild) {
      this.rebuild(eligible);
    } else if (!this.updateEntries(eligible)) {
      this.rebuild(eligible);
    }
    for (const view of views) {
      view.setStaticBatched(
        this.entries.has(view.node.id) &&
          view.node.id !== this.activeNodeId
      );
    }
    this.group.visible = allowed && this.batches.length > 0;
    this.updateTransforms(updateMatrices);
  }

  /** Switch the direct-rendered active node without reconciling the scene. */
  setActiveNode(activeNodeId: string | null): void {
    if (this.activeNodeId === activeNodeId) {
      return;
    }
    const previousId = this.activeNodeId;
    this.activeNodeId = activeNodeId;
    if (this.suspended > 0) {
      return;
    }
    const previous =
      previousId !== null ? this.entries.get(previousId) : undefined;
    const next =
      activeNodeId !== null ? this.entries.get(activeNodeId) : undefined;
    if (previous) {
      if (!this.updateEntry(previous.view, previous)) {
        this.sync(this.views, this.allowed, activeNodeId, false);
        return;
      }
      previous.view.setStaticBatched(true);
      this.updateEntryVisibility(previous);
    }
    if (next) {
      next.view.setStaticBatched(false);
      this.updateEntryVisibility(next);
    }
    if (this.batches.length > 0) {
      this.group.visible = this.allowed;
    }
  }

  /** Refresh one node after a direct geometry edit. */
  refreshNode(view: MeshNodeView): void {
    if (this.suspended > 0 || !this.allowed) {
      return;
    }
    if (view.node.id === this.activeNodeId) {
      return;
    }
    const entry = this.entries.get(view.node.id);
    if (!entry || entry.view !== view) {
      return;
    }
    if (!this.updateEntry(view, entry)) {
      this.sync(this.views, this.allowed, this.activeNodeId, false);
    }
  }
  /** Temporarily route surfaces back through node views for clean renders. */
  suspend(): void {
    this.suspended += 1;
    if (this.suspended !== 1) {
      return;
    }
    this.group.visible = false;
    for (const view of this.views) {
      view.setStaticBatched(false);
    }
  }

  /** Restore the interactive batch state after a clean render finishes. */
  resume(
    views: readonly MeshNodeView[],
    allowed: boolean,
    activeNodeId: string | null = this.activeNodeId,
    updateMatrices = false
  ): void {
    if (this.suspended === 0) {
      return;
    }
    this.suspended -= 1;
    if (this.suspended > 0) {
      return;
    }
    this.sync(views, allowed, activeNodeId, updateMatrices);
  }

  /** Release every batch and detach from the viewport scene. */
  dispose(): void {
    this.clearBatches();
    this.entries.clear();
    this.group.removeFromParent();
  }

  private canBatch(view: MeshNodeView): boolean {
    if (
      view.isReference ||
      view.doubleSidedStyle ||
      view.hasOutlineSurface ||
      view.node.scatterBatchId !== null ||
      view.boundMesh.triangleVertexCount === 0
    ) {
      return false;
    }
    return !view.batchSurfaceMaterial.transparent;
  }

  private rebuild(eligible: readonly MeshNodeView[]): void {
    this.clearBatches();
    this.entries.clear();
    if (eligible.length === 0) {
      return;
    }
    const groups = new Map<Material, MeshNodeView[]>();
    for (const view of eligible) {
      const material = view.batchSurfaceMaterial;
      const list = groups.get(material) ?? [];
      list.push(view);
      groups.set(material, list);
    }
    for (const [material, groupViews] of groups) {
      let totalVertices = 0;
      const snapshots = groupViews.map((view) => {
        const snapshot = view.getSurfaceSnapshot();
        totalVertices += snapshot.positions.length / 3;
        return snapshot;
      });
      if (totalVertices === 0) {
        continue;
      }
      const batch = new BatchedMesh(
        groupViews.length,
        totalVertices,
        0,
        material
      );
      batch.name = `loupoli-static-batch-${material.name || material.uuid}`;
      batch.frustumCulled = false;
      batch.perObjectFrustumCulled = false;
      batch.sortObjects = false;
      batch.castShadow = true;
      batch.receiveShadow = true;
      for (let index = 0; index < groupViews.length; index += 1) {
        const view = groupViews[index];
        const snapshot = snapshots[index];
        const geometry = surfaceGeometry(snapshot);
        const vertexCount = snapshot.positions.length / 3;
        const geometryId = batch.addGeometry(geometry);
        const instanceId = batch.addInstance(geometryId);
        geometry.dispose();
        const world = view.worldMatrix;
        const visible =
          this.isViewVisible(view) && view.node.id !== this.activeNodeId;
        batch.setMatrixAt(instanceId, world);
        batch.setVisibleAt(instanceId, visible);
        this.entries.set(view.node.id, {
          view,
          batch,
          material,
          geometryId,
          instanceId,
          reservedVertexCount: vertexCount,
          matrix: world.clone(),
          revision: view.batchDataRevision,
          visible
        });
      }
      this.batches.push(batch);
      this.group.add(batch);
    }
  }

  private clearBatches(): void {
    for (const batch of this.batches) {
      this.group.remove(batch);
      batch.dispose();
    }
    this.batches.length = 0;
  }

  private updateEntries(eligible: readonly MeshNodeView[]): boolean {
    for (const view of eligible) {
      if (view.node.id === this.activeNodeId) {
        continue;
      }
      const entry = this.entries.get(view.node.id);
      if (!entry || entry.view !== view) {
        return false;
      }
      if (!this.updateEntry(view, entry)) {
        return false;
      }
    }
    return true;
  }

  private updateEntry(view: MeshNodeView, entry: StaticBatchEntry): boolean {
    if (view.batchDataRevision === entry.revision) {
      return true;
    }
    const snapshot = view.getSurfaceSnapshot();
    if (snapshot.positions.length / 3 > entry.reservedVertexCount) {
      return false;
    }
    const geometry = surfaceGeometry(snapshot);
    try {
      entry.batch.setGeometryAt(entry.geometryId, geometry);
    } catch {
      geometry.dispose();
      return false;
    }
    geometry.dispose();
    entry.revision = view.batchDataRevision;
    return true;
  }

  private updateTransforms(updateMatrices: boolean): void {
    for (const entry of this.entries.values()) {
      if (updateMatrices) {
        const world = entry.view.worldMatrix;
        if (!entry.matrix.equals(world)) {
          entry.batch.setMatrixAt(entry.instanceId, world);
          entry.matrix.copy(world);
        }
      }
      this.updateEntryVisibility(entry);
    }
  }

  private updateEntryVisibility(entry: StaticBatchEntry): void {
    const visible =
      this.isViewVisible(entry.view) &&
      entry.view.node.id !== this.activeNodeId;
    if (visible !== entry.visible) {
      entry.batch.setVisibleAt(entry.instanceId, visible);
      entry.visible = visible;
    }
  }

  private isViewVisible(view: MeshNodeView): boolean {
    let object: Object3D | null = view.group;
    while (object) {
      if (!object.visible) {
        return false;
      }
      object = object.parent;
    }
    return true;
  }
}
