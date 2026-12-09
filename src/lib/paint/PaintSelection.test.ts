import { describe, expect, it } from 'vitest';
import { createPrimitiveMesh } from '../geometry/primitives';
import { PaintSelection } from './PaintSelection';

function faceCenter(mesh: ReturnType<typeof createPrimitiveMesh>, face: number) {
  let u = 0;
  let v = 0;
  let count = 0;
  const start = mesh.faceHalfEdge[face];
  let halfEdge = start;
  do {
    u += mesh.heUv[halfEdge * 2];
    v += mesh.heUv[halfEdge * 2 + 1];
    count += 1;
    halfEdge = mesh.heNext[halfEdge];
  } while (halfEdge !== start);
  return { u: u / count, v: v / count };
}

describe('PaintSelection', () => {
  it('builds exact UV coverage and selects whole faces', () => {
    const mesh = createPrimitiveMesh('cube');
    const selection = new PaintSelection(128, 128);
    selection.ensureCoverage(mesh, 'node-1');
    expect(selection.stats.coverageTexels).toBeGreaterThan(0);
    selection.selectFaces(mesh, 'node-1', [0], 'replace');
    expect(selection.active).toBe(true);
    expect(selection.faces).toContain(0);
    expect(selection.stats.selectedTexels).toBeGreaterThan(0);
    expect(selection.stats.coveragePercent).toBeGreaterThan(0);
    selection.clear();
    expect(selection.active).toBe(false);
    expect(selection.faces).toHaveLength(0);
  });

  it('does not select a neighbouring face through a shared UV boundary', () => {
    const mesh = createPrimitiveMesh('grid');
    const selection = new PaintSelection(128, 128);
    selection.ensureCoverage(mesh, 'node-1');
    const before = new Set(selection.faces);
    expect(before.size).toBe(0);
    selection.selectFaces(mesh, 'node-1', [0], 'replace');
    expect(selection.faces).toContain(0);
    expect(selection.faces).toHaveLength(1);
    const adjacent = new Set<number>();
    const start = mesh.faceHalfEdge[0];
    let halfEdge = start;
    do {
      const neighbor = mesh.heFace[mesh.heTwin[halfEdge]];
      if (neighbor >= 0) adjacent.add(neighbor);
      halfEdge = mesh.heNext[halfEdge];
    } while (halfEdge !== start);
    expect(selection.faces.some((face) => adjacent.has(face))).toBe(false);
  });

  it('selects only texture regions covered by the active UV layout', () => {
    const mesh = createPrimitiveMesh('cube');
    const selection = new PaintSelection(128, 128);
    selection.selectRectangle(mesh, 'node-1', -20, -20, -1, -1, 'replace');
    expect(selection.active).toBe(false);
    selection.selectRectangle(mesh, 'node-1', 0, 0, 128, 128, 'replace');
    expect(selection.active).toBe(true);
    expect(selection.stats.selectedTexels).toBe(selection.stats.coverageTexels);
  });

  it('combines, subtracts, inverts, and selects all by coverage', () => {
    const mesh = createPrimitiveMesh('cube');
    const selection = new PaintSelection(128, 128);
    selection.ensureCoverage(mesh, 'node-1');
    const center = faceCenter(mesh, 0);
    selection.selectRectangle(
      mesh,
      'node-1',
      center.u * 128 - 10,
      (1 - center.v) * 128 - 10,
      center.u * 128 + 10,
      (1 - center.v) * 128 + 10,
      'replace'
    );
    const first = selection.stats.selectedTexels;
    expect(first).toBeGreaterThan(0);
    selection.selectRectangle(
      mesh,
      'node-1',
      center.u * 128 - 10,
      (1 - center.v) * 128 - 10,
      center.u * 128 + 10,
      (1 - center.v) * 128 + 10,
      'add'
    );
    expect(selection.stats.selectedTexels).toBe(first);
    selection.selectRectangle(
      mesh,
      'node-1',
      center.u * 128 - 10,
      (1 - center.v) * 128 - 10,
      center.u * 128 + 10,
      (1 - center.v) * 128 + 10,
      'subtract'
    );
    expect(selection.active).toBe(false);
    selection.selectAll(mesh, 'node-1');
    expect(selection.stats.selectedTexels).toBe(selection.stats.coverageTexels);
    selection.invert(mesh, 'node-1');
    expect(selection.active).toBe(false);
  });

  it('reports whether a point is inside the active selection', () => {
    const mesh = createPrimitiveMesh('cube');
    const selection = new PaintSelection(128, 128);
    expect(selection.containsTexture(64, 64)).toBe(true);
    const center = faceCenter(mesh, 0);
    selection.selectRectangle(
      mesh,
      'node-1',
      center.u * 128 - 8,
      (1 - center.v) * 128 - 8,
      center.u * 128 + 8,
      (1 - center.v) * 128 + 8,
      'replace'
    );
    expect(selection.containsTexture(center.u * 128, (1 - center.v) * 128)).toBe(
      true
    );
    expect(selection.containsTexture(2, 2)).toBe(false);
  });

  it('invalidates a selection when the mesh or UV revision changes', () => {
    const mesh = createPrimitiveMesh('cube');
    const selection = new PaintSelection(64, 64);
    selection.selectAll(mesh, 'node-1');
    expect(selection.active).toBe(true);
    mesh.setVertexPosition(0, [0.2, 0.2, 0.2]);
    selection.ensureCoverage(mesh, 'node-1');
    expect(selection.active).toBe(false);
  });

  it('finds the faces under a texture point', () => {
    const mesh = createPrimitiveMesh('cube');
    const selection = new PaintSelection(128, 128);
    const center = faceCenter(mesh, 0);
    expect(
      selection.facesAt(mesh, center.u * 128, (1 - center.v) * 128)
    ).toContain(0);
  });
});
