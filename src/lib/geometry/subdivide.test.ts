import { describe, expect, it } from 'vitest';
import { createCubeMesh, createGridMesh } from './primitives';
import { subdivideMesh, subdivideMeshDetailed } from './subdivide';

describe('subdivideMesh', () => {
  it('splits a closed cube into uniform quads without opening it', () => {
    const cube = createCubeMesh(1);
    const result = subdivideMesh(cube);
    expect(result.vertexCount).toBe(26);
    expect(result.faceCount).toBe(24);
    expect(result.boundaryEdgeCount).toBe(0);
    for (let face = 0; face < result.faceCount; face += 1) {
      expect(result.faceVertexCount(face)).toBe(4);
    }
    expect(() => result.validate()).not.toThrow();
  });

  it('keeps an open grid manifold and preserves its boundary', () => {
    const grid = createGridMesh(4, 4);
    const result = subdivideMesh(grid);
    expect(result.faceCount).toBe(64);
    expect(result.boundaryEdgeCount).toBe(32);
    expect(() => result.validate()).not.toThrow();
  });

  it('splits a selected face without poking it into triangle fans', () => {
    const cube = createCubeMesh(1);
    const detailed = subdivideMeshDetailed(cube, { faces: new Set([0]) });
    const result = detailed.mesh;
    expect(result.vertexCount).toBe(13);
    expect(result.faceCount).toBe(9);
    expect(result.boundaryEdgeCount).toBe(0);
    expect(() => result.validate()).not.toThrow();
    expect(detailed.faces).toHaveLength(4);
    for (let face = 0; face < result.faceCount; face += 1) {
      expect(result.faceVertexCount(face)).toBeGreaterThanOrEqual(4);
      if (detailed.faces.includes(face)) {
        expect(result.faceVertexCount(face)).toBe(4);
      }
    }
  });

  it('splits selected edges and inserts the midpoint into both adjacent faces', () => {
    const cube = createCubeMesh(1);
    const detailed = subdivideMeshDetailed(cube, { edges: new Set([0]) });
    const result = detailed.mesh;
    expect(result.vertexCount).toBe(9);
    expect(result.faceCount).toBe(6);
    expect(result.boundaryEdgeCount).toBe(0);
    expect(() => result.validate()).not.toThrow();
    expect(detailed.faces).toHaveLength(0);
    for (let face = 0; face < result.faceCount; face += 1) {
      expect(result.faceVertexCount(face)).toBeGreaterThanOrEqual(4);
    }
  });

  it('carries a selected seam edge onto both child edges', () => {
    const cube = createCubeMesh(1);
    cube.setEdgeSeam(0, true);
    const result = subdivideMeshDetailed(cube, { edges: new Set([0]) }).mesh;
    let seams = 0;
    for (let edge = 0; edge < result.edgeCount; edge += 1) {
      if (result.isEdgeSeam(edge)) {
        seams += 1;
      }
    }
    expect(seams).toBe(2);
  });

  it('carries seams onto split child edges', () => {
    const cube = createCubeMesh(1);
    const seam = cube.edgeHalfEdge[0];
    cube.setEdgeSeam(cube.heEdge[seam], true);
    const result = subdivideMesh(cube);
    let seams = 0;
    for (let edge = 0; edge < result.edgeCount; edge += 1) {
      if (result.isEdgeSeam(edge)) {
        seams += 1;
      }
    }
    expect(seams).toBeGreaterThanOrEqual(2);
  });
});
