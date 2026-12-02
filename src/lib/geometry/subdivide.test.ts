import { describe, expect, it } from 'vitest';
import { HalfEdgeMesh } from './HalfEdgeMesh';
import { faceBevelEdgeIndices } from './bevel';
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

  it('applies multiple cuts to a selected face and its neighbors', () => {
    const cube = createCubeMesh(1);
    const detailed = subdivideMeshDetailed(cube, {
      faces: new Set([0]),
      cuts: 2
    });
    const result = detailed.mesh;
    expect(result.faceCount).toBe(14);
    expect(result.vertexCount).toBe(20);
    expect(result.boundaryEdgeCount).toBe(0);
    expect(detailed.faces).toHaveLength(9);
    expect(() => result.validate()).not.toThrow();
    for (let face = 0; face < result.faceCount; face += 1) {
      const count = result.faceVertexCount(face);
      expect(count).toBeGreaterThanOrEqual(4);
      if (detailed.faces.includes(face)) {
        expect(count).toBe(4);
      }
    }
  });

  it('splits every quad into a complete grid across the mesh', () => {
    const cube = createCubeMesh(1);
    const result = subdivideMeshDetailed(cube, {
      cuts: 2
    }).mesh;
    expect(result.faceCount).toBe(54);
    expect(result.vertexCount).toBe(56);
    expect(result.boundaryEdgeCount).toBe(0);
    expect(() => result.validate()).not.toThrow();
    for (let face = 0; face < result.faceCount; face += 1) {
      expect(result.faceVertexCount(face)).toBe(4);
    }
  });

  it('subdivides a triangle with ring quads instead of a center fan', () => {
    const triangle = HalfEdgeMesh.fromPolygons([
      {
        material: 0,
        corners: [
          { position: [0, 0, 0], uv: [0, 0] },
          { position: [1, 0, 0], uv: [1, 0] },
          { position: [0, 1, 0], uv: [0, 1] }
        ]
      }
    ]);
    const result = subdivideMeshDetailed(triangle, { cuts: 2 }).mesh;
    expect(result.faceCount).toBe(19);
    expect(result.boundaryEdgeCount).toBe(9);
    expect(() => result.validate()).not.toThrow();
    for (let face = 0; face < result.faceCount; face += 1) {
      expect(result.faceVertexCount(face)).toBeGreaterThanOrEqual(4);
    }
  });

  it('bends smooth cut points outward instead of collapsing inward', () => {
    const cube = createCubeMesh(2);
    const linear = subdivideMeshDetailed(cube, {
      cuts: 1,
      smoothness: 0
    }).mesh;
    const smooth = subdivideMeshDetailed(cube, {
      cuts: 1,
      smoothness: 1
    }).mesh;
    const maxAbs = (mesh: typeof linear): number => {
      let value = 0;
      for (let vertex = 0; vertex < mesh.vertexCount; vertex += 1) {
        const position = mesh.getVertexPosition(vertex);
        value = Math.max(
          value,
          Math.abs(position[0]),
          Math.abs(position[1]),
          Math.abs(position[2])
        );
      }
      return value;
    };
    expect(maxAbs(linear)).toBeCloseTo(1, 6);
    expect(maxAbs(smooth)).toBeGreaterThan(1.4);
    const twoCuts = subdivideMeshDetailed(cube, {
      cuts: 2,
      smoothness: 1
    }).mesh;
    expect(() => twoCuts.validate()).not.toThrow();
    expect(maxAbs(twoCuts)).toBeGreaterThan(1.3);
    for (let vertex = 0; vertex < cube.vertexCount; vertex += 1) {
      const source = cube.getVertexPosition(vertex);
      let found = false;
      for (let candidate = 0; candidate < smooth.vertexCount; candidate += 1) {
        const position = smooth.getVertexPosition(candidate);
        if (
          Math.abs(position[0] - source[0]) < 1e-6 &&
          Math.abs(position[1] - source[1]) < 1e-6 &&
          Math.abs(position[2] - source[2]) < 1e-6
        ) {
          found = true;
          break;
        }
      }
      expect(found).toBe(true);
    }
  });

  it('does not deform a flat face when smoothness is applied', () => {
    const quad = HalfEdgeMesh.fromPolygons([
      {
        material: 0,
        corners: [
          { position: [0, 0, 0], uv: [0, 0] },
          { position: [1, 0, 0], uv: [1, 0] },
          { position: [1, 1, 0], uv: [1, 1] },
          { position: [0, 1, 0], uv: [0, 1] }
        ]
      }
    ]);
    const linear = subdivideMeshDetailed(quad, {
      cuts: 1,
      smoothness: 0
    }).mesh;
    const smooth = subdivideMeshDetailed(quad, {
      cuts: 1,
      smoothness: 1
    }).mesh;
    expect(smooth.vertexCount).toBe(linear.vertexCount);
    for (let vertex = 0; vertex < smooth.vertexCount; vertex += 1) {
      const a = smooth.getVertexPosition(vertex);
      const b = linear.getVertexPosition(vertex);
      expect(a[0]).toBeCloseTo(b[0], 6);
      expect(a[1]).toBeCloseTo(b[1], 6);
      expect(a[2]).toBeCloseTo(b[2], 6);
    }
  });

  it('smooths new points without moving original corners', () => {
    const cube = createCubeMesh(1);
    const linear = subdivideMeshDetailed(cube, {
      faces: new Set([0]),
      cuts: 2,
      smoothness: 0
    }).mesh;
    const smooth = subdivideMeshDetailed(cube, {
      faces: new Set([0]),
      cuts: 2,
      smoothness: 1
    }).mesh;
    smooth.validate();
    expect(smooth.faceCount).toBe(linear.faceCount);
    const sourcePositions = Array.from(
      { length: cube.vertexCount },
      (_, vertex) => cube.getVertexPosition(vertex)
    );
    for (const position of sourcePositions) {
      let found = false;
      for (let vertex = 0; vertex < smooth.vertexCount; vertex += 1) {
        const candidate = smooth.getVertexPosition(vertex);
        if (
          Math.abs(candidate[0] - position[0]) < 1e-7 &&
          Math.abs(candidate[1] - position[1]) < 1e-7 &&
          Math.abs(candidate[2] - position[2]) < 1e-7
        ) {
          found = true;
          break;
        }
      }
      expect(found).toBe(true);
    }
    let moved = false;
    for (let vertex = 0; vertex < smooth.vertexCount && !moved; vertex += 1) {
      const a = smooth.getVertexPosition(vertex);
      const b = linear.getVertexPosition(vertex);
      moved =
        Math.abs(a[0] - b[0]) > 1e-6 ||
        Math.abs(a[1] - b[1]) > 1e-6 ||
        Math.abs(a[2] - b[2]) > 1e-6;
    }
    expect(moved).toBe(true);
  });

  it('carries a selected seam edge onto every child segment', () => {
    const cube = createCubeMesh(1);
    cube.setEdgeSeam(0, true);
    const result = subdivideMeshDetailed(cube, {
      edges: new Set([0]),
      cuts: 2
    }).mesh;
    let seams = 0;
    for (let edge = 0; edge < result.edgeCount; edge += 1) {
      if (result.isEdgeSeam(edge)) {
        seams += 1;
      }
    }
    expect(seams).toBe(3);
  });

  it('keeps selected-face seams through multiple smoothed cuts', () => {
    const cube = createCubeMesh(1);
    const edge = faceBevelEdgeIndices(cube, [0])[0];
    cube.setEdgeSeam(edge, true);
    const result = subdivideMeshDetailed(cube, {
      faces: new Set([0]),
      cuts: 2,
      smoothness: 1
    }).mesh;
    let seams = 0;
    for (let index = 0; index < result.edgeCount; index += 1) {
      if (result.isEdgeSeam(index)) {
        seams += 1;
      }
    }
    expect(seams).toBe(3);
  });

  it('keeps every seam when cuts are applied to all edges', () => {
    const cube = createCubeMesh(1);
    cube.setEdgeSeam(0, true);
    cube.setEdgeSeam(5, true);
    const result = subdivideMeshDetailed(cube, { cuts: 2 }).mesh;
    let seams = 0;
    for (let index = 0; index < result.edgeCount; index += 1) {
      if (result.isEdgeSeam(index)) {
        seams += 1;
      }
    }
    expect(seams).toBe(6);
  });

  it('splits a fully seamed mesh without dropping any seam', () => {
    const cube = createCubeMesh(1);
    for (let edge = 0; edge < cube.edgeCount; edge += 1) {
      cube.setEdgeSeam(edge, true);
    }
    const result = subdivideMeshDetailed(cube, { cuts: 2 }).mesh;
    let seams = 0;
    for (let index = 0; index < result.edgeCount; index += 1) {
      if (result.isEdgeSeam(index)) {
        seams += 1;
      }
    }
    expect(seams).toBe(cube.edgeCount * 3);
  });

  it('does not lose a seam on an edge outside the selected face', () => {
    const cube = createCubeMesh(1);
    const selected = new Set(faceBevelEdgeIndices(cube, [0]));
    const outside = Array.from(
      { length: cube.edgeCount },
      (_, edge) => edge
    ).find((edge) => !selected.has(edge));
    expect(outside).toBeGreaterThanOrEqual(0);
    cube.setEdgeSeam(outside as number, true);
    const result = subdivideMeshDetailed(cube, {
      faces: new Set([0]),
      cuts: 2
    }).mesh;
    let seams = 0;
    for (let index = 0; index < result.edgeCount; index += 1) {
      if (result.isEdgeSeam(index)) {
        seams += 1;
      }
    }
    expect(seams).toBe(1);
  });

  it('carries a boundary seam through repeated cuts', () => {
    const quad = HalfEdgeMesh.fromPolygons([
      {
        material: 0,
        corners: [
          { position: [0, 0, 0], uv: [0, 0] },
          { position: [1, 0, 0], uv: [1, 0] },
          { position: [1, 1, 0], uv: [1, 1] },
          { position: [0, 1, 0], uv: [0, 1] }
        ]
      }
    ]);
    quad.setEdgeSeam(0, true);
    const result = subdivideMeshDetailed(quad, { cuts: 2 }).mesh;
    let seams = 0;
    for (let edge = 0; edge < result.edgeCount; edge += 1) {
      if (result.isEdgeSeam(edge)) seams += 1;
    }
    expect(seams).toBe(3);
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
