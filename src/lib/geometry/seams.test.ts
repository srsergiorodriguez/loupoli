import { describe, expect, it } from 'vitest';
import { createCubeMesh, createGridMesh } from './primitives';
import { angleSeamCandidates, faceBoundarySeamCandidates } from './seams';

describe('seam candidates', () => {
  it('marks only the internal border of a selected face region', () => {
    const mesh = createCubeMesh(2);
    const selected = new Set([0]);
    const edges = faceBoundarySeamCandidates(mesh, selected);
    expect(edges).toHaveLength(4);
    for (const edge of edges) {
      const halfEdge = mesh.edgeHalfEdge[edge];
      const first = mesh.heFace[halfEdge];
      const second = mesh.heFace[mesh.heTwin[halfEdge]];
      expect(selected.has(first)).not.toBe(selected.has(second));
    }
    expect(faceBoundarySeamCandidates(mesh, new Set([0, 1, 2, 3, 4, 5]))).toHaveLength(0);
  });

  it('skips open boundaries and existing seams for face boundaries', () => {
    const grid = createGridMesh(2, 2);
    expect(faceBoundarySeamCandidates(grid, new Set([0]))).toHaveLength(2);
    const cube = createCubeMesh(2);
    const first = faceBoundarySeamCandidates(cube, new Set([0]));
    cube.setEdgeSeam(first[0], true);
    expect(faceBoundarySeamCandidates(cube, new Set([0]))).toEqual(first.slice(1));
  });

  it('marks sharp edges and skips coplanar and already marked edges', () => {
    const cube = createCubeMesh(2);
    expect(angleSeamCandidates(cube, 90)).toHaveLength(12);
    expect(angleSeamCandidates(cube, 90.1)).toHaveLength(0);
    cube.setEdgeSeam(0, true);
    expect(angleSeamCandidates(cube, 60)).toHaveLength(11);
    const grid = createGridMesh(2, 2);
    expect(angleSeamCandidates(grid, 1)).toHaveLength(0);
  });

  it('limits angle seams to sharp edges between selected faces', () => {
    const cube = createCubeMesh(2);
    const halfEdge = cube.faceHalfEdge[0];
    const neighbor = cube.heFace[cube.heTwin[halfEdge]];
    expect(neighbor).toBeGreaterThanOrEqual(0);
    expect(angleSeamCandidates(cube, 60, new Set([0, neighbor]))).toHaveLength(1);
    expect(angleSeamCandidates(cube, 60, new Set([0]))).toHaveLength(0);
  });
});
