import { describe, expect, it } from 'vitest';
import {
  LineBasicMaterial,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PointsMaterial,
  ShaderMaterial,
  Texture
} from 'three';
import { createCubeMesh } from '../geometry/primitives';
import { MeshNode } from '../scene/MeshNode';
import { MeshNodeView, type NodeViewSharedMaterials } from './MeshNodeView';
import { StaticSurfaceBatcher } from './StaticSurfaceBatcher';
import type { ViewportMaterials } from './materials';

function materials(): {
  viewport: ViewportMaterials;
  shared: NodeViewSharedMaterials;
} {
  const texture = new Texture();
  return {
    viewport: {
      solid: new MeshLambertMaterial(),
      lit: new MeshLambertMaterial(),
      ps1: new ShaderMaterial(),
      wire: new LineBasicMaterial(),
      wireOverlay: new LineBasicMaterial(),
      wireTube: new MeshBasicMaterial(),
      wireOverlayTube: new MeshBasicMaterial(),
      ps1Texture: texture,
      litTexture: texture
    },
    shared: {
      picking: new MeshBasicMaterial(),
      outlineMask: new MeshBasicMaterial(),
      vertex: new PointsMaterial(),
      selectedVertex: new PointsMaterial(),
      selectedEdge: new MeshBasicMaterial(),
      selectedOutline: new LineBasicMaterial(),
      previewLine: new LineBasicMaterial(),
      seam: new LineBasicMaterial(),
      seamEdge: new MeshBasicMaterial(),
      selectedFace: new MeshBasicMaterial()
    }
  };
}

describe('StaticSurfaceBatcher', () => {
  it('groups compatible nodes into material batches and supports suspension', () => {
    const created = materials();
    const first = new MeshNode(createCubeMesh(2), 'cube', 'First');
    const second = new MeshNode(createCubeMesh(2), 'cube', 'Second');
    const firstView = new MeshNodeView(
      first,
      created.viewport,
      created.shared
    );
    const secondView = new MeshNodeView(
      second,
      created.viewport,
      created.shared
    );
    const batcher = new StaticSurfaceBatcher();

    batcher.sync([firstView, secondView], true, first.id);
    expect(batcher.batchCount).toBe(1);
    expect(batcher.batchedNodeCount).toBe(2);
    expect(batcher.group.visible).toBe(true);
    const initialBatch = batcher.group.children[0];

    batcher.sync([firstView, secondView], true, first.id);
    expect(batcher.group.children[0]).toBe(initialBatch);

    const uv = second.mesh.getCornerUv(0);
    second.mesh.setCornerUv(0, [uv[0] + 0.1, uv[1]]);
    secondView.refreshMesh();
    batcher.refreshNode(secondView);
    expect(batcher.group.children[0]).toBe(initialBatch);

    first.mesh.setVertexPosition(0, [-2.5, -1, -1]);
    firstView.refreshMesh();
    batcher.refreshNode(firstView);
    expect(batcher.batchCount).toBe(1);
    expect(batcher.group.children[0]).toBe(initialBatch);

    batcher.sync([firstView, secondView], true, null);
    expect(batcher.batchedNodeCount).toBe(2);

    batcher.suspend();
    expect(batcher.group.visible).toBe(false);
    expect(batcher.batchCount).toBe(1);
    batcher.resume([firstView, secondView], true, first.id);
    expect(batcher.group.visible).toBe(true);

    batcher.sync([firstView, secondView], false);
    expect(batcher.batchCount).toBe(0);
    expect(batcher.batchedNodeCount).toBe(0);
    expect(batcher.group.visible).toBe(false);

    batcher.dispose();
    firstView.dispose();
    secondView.dispose();
  });

  it('excludes scatter nodes and rebuilds when eligibility changes', () => {
    const created = materials();
    const node = new MeshNode(createCubeMesh(2), 'cube', 'Scatter');
    const view = new MeshNodeView(node, created.viewport, created.shared);
    const batcher = new StaticSurfaceBatcher();

    batcher.sync([view], true);
    expect(batcher.batchedNodeCount).toBe(1);

    node.scatterBatchId = 'batch-1';
    batcher.sync([view], true);
    expect(batcher.batchedNodeCount).toBe(0);
    expect(batcher.batchCount).toBe(0);

    node.scatterBatchId = null;
    batcher.sync([view], true);
    expect(batcher.batchedNodeCount).toBe(1);
    expect(batcher.batchCount).toBe(1);

    batcher.dispose();
    view.dispose();
  });

  it('switches the active node without rebuilding material batches', () => {
    const created = materials();
    const first = new MeshNode(createCubeMesh(2), 'cube', 'First');
    const second = new MeshNode(createCubeMesh(2), 'cube', 'Second');
    const firstView = new MeshNodeView(
      first,
      created.viewport,
      created.shared
    );
    const secondView = new MeshNodeView(
      second,
      created.viewport,
      created.shared
    );
    const batcher = new StaticSurfaceBatcher();
    batcher.sync([firstView, secondView], true);
    const batch = batcher.group.children[0];

    batcher.setActiveNode(first.id);
    expect(batcher.batchCount).toBe(1);
    expect(batcher.group.children[0]).toBe(batch);

    batcher.setActiveNode(second.id);
    expect(batcher.batchCount).toBe(1);
    expect(batcher.group.children[0]).toBe(batch);

    batcher.setActiveNode(null);
    expect(batcher.batchCount).toBe(1);
    batcher.dispose();
    firstView.dispose();
    secondView.dispose();
  });
});
