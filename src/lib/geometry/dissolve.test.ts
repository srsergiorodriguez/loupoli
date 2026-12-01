import { describe, expect, it } from 'vitest';
import { createCubeMesh, createGridMesh } from './primitives';
import {
  dissolveSelectedEdges,
  dissolveSelectedFaces,
  dissolveSelectedVertices
} from './dissolve';

describe('dissolve', () => {
  it('merges the two faces around an interior edge', () => {
    const cube = createCubeMesh(2);
    const result = dissolveSelectedEdges(cube, [0]);
    expect(result.faces).toHaveLength(1);
    expect(result.mesh.faceCount).toBe(5);
    expect(result.mesh.vertexCount).toBe(8);
    expect(result.mesh.boundaryEdgeCount).toBe(0);
    expect(result.mesh.faceVertexCount(result.faces[0])).toBe(6);
    expect(() => result.mesh.validate()).not.toThrow();
  });

  it('dissolves an interior vertex and its surrounding face fan', () => {
    const cube = createCubeMesh(2);
    const result = dissolveSelectedVertices(cube, [0]);
    expect(result.faces).toHaveLength(1);
    expect(result.mesh.faceCount).toBe(4);
    expect(result.mesh.vertexCount).toBe(7);
    expect(result.mesh.boundaryEdgeCount).toBe(0);
    expect(result.mesh.faceVertexCount(result.faces[0])).toBe(6);
    expect(() => result.mesh.validate()).not.toThrow();
  });

  it('dissolves a connected face selection into one face', () => {
    const cube = createCubeMesh(2);
    const result = dissolveSelectedFaces(cube, [2, 3]);
    expect(result.faces).toHaveLength(1);
    expect(result.mesh.faceCount).toBe(5);
    expect(result.mesh.vertexCount).toBe(8);
    expect(result.mesh.boundaryEdgeCount).toBe(0);
    expect(result.mesh.faceVertexCount(result.faces[0])).toBe(6);
    expect(() => result.mesh.validate()).not.toThrow();
  });

  it('dissolves separate face regions independently', () => {
    const grid = createGridMesh(4, 4);
    const result = dissolveSelectedFaces(grid, [0, 1, 4, 5, 10, 11, 14, 15]);
    expect(result.faces).toHaveLength(2);
    expect(result.mesh.faceCount).toBe(10);
    expect(() => result.mesh.validate()).not.toThrow();
  });

  it('rejects a face region that would create a hole', () => {
    const cube = createCubeMesh(2);
    expect(() => dissolveSelectedFaces(cube, [2, 3, 4, 5])).toThrow(/hole/);
  });

  it('rejects boundary edges, boundary vertices, and mixed materials', () => {
    const grid = createGridMesh(4, 4);
    expect(() => dissolveSelectedEdges(grid, [0])).toThrow(/interior/);
    expect(() => dissolveSelectedVertices(grid, [0])).toThrow(/interior/);
    const cube = createCubeMesh(2);
    cube.faceMaterial[2] = 1;
    cube.faceMaterial[3] = 2;
    expect(() => dissolveSelectedFaces(cube, [2, 3])).toThrow(
      /different materials/
    );
  });

  it('preserves surviving seams and per-corner UVs', () => {
    const cube = createCubeMesh(2);
    cube.setEdgeSeam(0, true);
    const result = dissolveSelectedEdges(cube, [1]);
    expect(result.mesh.isEdgeSeam(0)).toBe(true);
    for (const face of result.faces) {
      const start = result.mesh.faceHalfEdge[face];
      let current = start;
      do {
        expect(result.mesh.getCornerUv(current)[0]).toBeGreaterThanOrEqual(0);
        expect(result.mesh.getCornerUv(current)[0]).toBeLessThanOrEqual(1);
        expect(result.mesh.getCornerUv(current)[1]).toBeGreaterThanOrEqual(0);
        expect(result.mesh.getCornerUv(current)[1]).toBeLessThanOrEqual(1);
        current = result.mesh.heNext[current];
      } while (current !== start);
    }
  });
});
