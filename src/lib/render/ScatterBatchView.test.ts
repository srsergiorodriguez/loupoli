import { describe, expect, it } from 'vitest';
import { Color, Matrix4, MeshBasicMaterial } from 'three';
import type { MeshNode } from '../scene/MeshNode';
import { ScatterBatchView } from './ScatterBatchView';
import type { SurfaceSnapshot } from './MeshNodeView';

function snapshot(): SurfaceSnapshot {
  return {
    positions: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]),
    normals: new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1]),
    uvs: new Float32Array([0, 0, 1, 0, 0, 1]),
    colors: new Float32Array([1, 1, 1, 1, 1, 1, 1, 1, 1]),
    revision: 1,
    shading: 'flat'
  };
}

describe('ScatterBatchView', () => {
  it('updates instance matrices and per-instance colors', () => {
    const view = new ScatterBatchView();
    const data = snapshot();
    const source = {} as MeshNode;
    const sourceView = {
      get surfaceRevision() {
        return data.revision;
      },
      get surfaceShadingStyle() {
        return data.shading;
      },
      getSurfaceSnapshot: () => data
    };
    const matrix = new Matrix4().makeTranslation(2, 0, 0);
    const result = view.sync(
      sourceView,
      source,
      'lit',
      [
        { id: 'a', matrix, color: '#ffffff' },
        { id: 'b', matrix: new Matrix4().makeTranslation(4, 0, 0), color: '#ff0000' }
      ],
      'lit',
      () => new MeshBasicMaterial(),
      () => {}
    );
    expect(result).toBe(true);
    const mesh = view.group.children[0] as import('three').InstancedMesh;
    expect(mesh.count).toBe(2);
    const out = new Matrix4();
    mesh.getMatrixAt(1, out);
    expect(out.elements[12]).toBe(4);
    const color = new Color();
    mesh.getColorAt(1, color);
    expect(color.getHexString()).toBe('ff0000');

    expect(
      view.sync(
        sourceView,
        source,
        'wireframe',
        [{ id: 'a', matrix, color: '#ffffff' }],
        'wire',
        () => new MeshBasicMaterial(),
        () => {}
      )
    ).toBe(false);
    expect(view.group.visible).toBe(false);
    view.dispose();
  });
});
