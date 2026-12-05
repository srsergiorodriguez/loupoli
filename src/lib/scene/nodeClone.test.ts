import { describe, expect, it } from 'vitest';
import { createCubeMesh } from '../geometry/primitives';
import { MeshNode } from './MeshNode';
import { cloneMeshNode } from './nodeClone';

describe('cloneMeshNode', () => {
  it('copies node-local document state without sharing the mesh', () => {
    const source = new MeshNode(createCubeMesh(1), 'cube', 'Cube');
    source.doubleSided = true;
    source.surfaceShading = 'smooth';
    source.textureOwned = true;
    source.instanceColor = '#ff0000';
    source.addShapeKey('Wide');
    const copy = cloneMeshNode(source, {
      name: 'Cube Bake',
      textureId: 'texture-bake',
      textureOwned: true,
      scatterBatchId: null
    });

    expect(copy.id).not.toBe(source.id);
    expect(copy.name).toBe('Cube Bake');
    expect(copy.textureId).toBe('texture-bake');
    expect(copy.textureOwned).toBe(true);
    expect(copy.doubleSided).toBe(true);
    expect(copy.surfaceShading).toBe('smooth');
    expect(copy.instanceColor).toBe('#ff0000');
    expect(copy.scatterBatchId).toBeNull();
    expect(copy.linkGroupId).toBeNull();
    expect(copy.shapeKeys).toHaveLength(1);
    expect(copy.shapeKeys[0].targetPositions).not.toBe(
      source.shapeKeys[0].targetPositions
    );
    expect(copy.mesh).not.toBe(source.mesh);
  });
});
