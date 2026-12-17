import { describe, expect, it } from 'vitest';
import {
  LineBasicMaterial,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PerspectiveCamera,
  PointsMaterial,
  ShaderMaterial,
  Texture,
  Vector3
} from 'three';
import { createCubeMesh } from '../geometry/primitives';
import { MeshNode } from '../scene/MeshNode';
import { MeshNodeView } from './MeshNodeView';
import type { FrontWireTarget } from './FrontWireBatch';
import type { ViewportMaterials } from './materials';
import type { NodeViewSharedMaterials } from './MeshNodeView';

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

describe('MeshNodeView geometry snapping', () => {
  it('finds a projected vertex and rejects a far pointer', () => {
    const node = new MeshNode(createCubeMesh(2), 'cube', 'Cube');
    const created = materials();
    const view = new MeshNodeView(node, created.viewport, created.shared);
    const camera = new PerspectiveCamera(42, 1, 0.01, 100);
    camera.position.set(0, -6, 0);
    camera.up.set(0, 0, 1);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld(true);
    camera.updateProjectionMatrix();
    const vertex = node.mesh.getVertexPosition(0);
    const projected = new Vector3(...vertex).project(camera);
    const x = (projected.x * 0.5 + 0.5) * 500;
    const y = (-projected.y * 0.5 + 0.5) * 500;
    const hit = view.findSnapCandidate(
      camera,
      500,
      500,
      x,
      y,
      'auto'
    );
    expect(hit?.kind).toBe('vertex');
    expect(hit?.point.distanceTo(new Vector3(...vertex))).toBeLessThan(0.01);
    const half = node.mesh.edgeHalfEdge[0];
    const a = node.mesh.getVertexPosition(node.mesh.heOrigin[half]);
    const b = node.mesh.getVertexPosition(
      node.mesh.heOrigin[node.mesh.heNext[half]]
    );
    const midpoint = new Vector3(
      (a[0] + b[0]) / 2,
      (a[1] + b[1]) / 2,
      (a[2] + b[2]) / 2
    );
    const midProjected = midpoint.clone().project(camera);
    const midpointHit = view.findSnapCandidate(
      camera,
      500,
      500,
      (midProjected.x * 0.5 + 0.5) * 500,
      (-midProjected.y * 0.5 + 0.5) * 500,
      'midpoint'
    );
    expect(midpointHit?.kind).toBe('midpoint');
    expect(midpointHit?.point.distanceTo(midpoint)).toBeLessThan(0.01);
    expect(
      view.findSnapCandidate(camera, 500, 500, x + 100, y + 100, 'auto')
    ).toBeNull();
    view.dispose();
  });

  it('tracks rendered position revisions separately from UV edits', () => {
    const node = new MeshNode(createCubeMesh(2), 'cube', 'Cube');
    const created = materials();
    const view = new MeshNodeView(node, created.viewport, created.shared);
    const initial = view.renderedGeometryRevision;
    const uv = node.mesh.getCornerUv(0);

    node.mesh.setCornerUv(0, [uv[0] + 0.25, uv[1]]);
    view.refreshMesh();
    expect(view.renderedGeometryRevision).toBe(initial);

    const position = node.mesh.getVertexPosition(0);
    node.mesh.setVertexPosition(0, [
      position[0] + 0.1,
      position[1],
      position[2]
    ]);
    view.refreshMesh();
    expect(view.renderedGeometryRevision).toBeGreaterThan(initial);
    view.dispose();
  });

  it('collects only front-facing edges for Texture + Wire', () => {
    const node = new MeshNode(createCubeMesh(2), 'cube', 'Cube');
    const created = materials();
    const view = new MeshNodeView(node, created.viewport, created.shared);
    view.setShadingMode('texture-wire');
    const camera = new PerspectiveCamera(42, 1, 0.01, 100);
    camera.position.set(0, -6, 0);
    camera.up.set(0, 0, 1);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld(true);
    camera.updateProjectionMatrix();
    const collected: Vector3[] = [];
    const target: FrontWireTarget = {
      addEdge: (start) => {
        collected.push(start.clone());
      }
    };

    view.collectFrontWire(camera, target);
    expect(collected).toHaveLength(4);
    view.dispose();
  });
});
