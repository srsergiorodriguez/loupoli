import { describe, expect, it } from 'vitest';
import { HalfEdgeMesh } from './HalfEdgeMesh';
import { createCubeMesh, createGridMesh } from './primitives';
import {
  MAX_SUBDIVISION_LEVELS,
  subdivideCatmullClark
} from './subdivision';
import {
  createModifier,
  evaluateModifiersWithProvenance,
  validateModifier
} from './modifiers';

function identity(mesh: ReturnType<typeof createCubeMesh>) {
  return evaluateModifiersWithProvenance(mesh, []);
}

describe('Catmull-Clark subdivision', () => {
  it('turns a cube into a closed quad surface', () => {
    const cube = createCubeMesh(2);
    const result = subdivideCatmullClark(cube, identity(cube).provenance, 1);
    expect(result.mesh.faceCount).toBe(24);
    expect(result.mesh.vertexCount).toBe(26);
    expect(result.mesh.boundaryEdgeCount).toBe(0);
    expect(() => result.mesh.validate()).not.toThrow();
    for (let face = 0; face < result.mesh.faceCount; face += 1) {
      expect(result.mesh.faceVertexCount(face)).toBe(4);
    }
  });

  it('supports two levels and keeps a closed quad surface', () => {
    const cube = createCubeMesh(2);
    const result = subdivideCatmullClark(cube, identity(cube).provenance, 2);
    expect(result.mesh.faceCount).toBe(96);
    expect(result.mesh.vertexCount).toBe(98);
    expect(result.mesh.boundaryEdgeCount).toBe(0);
    expect(() => result.mesh.validate()).not.toThrow();
    for (let face = 0; face < result.mesh.faceCount; face += 1) {
      expect(result.mesh.faceVertexCount(face)).toBe(4);
    }
  });

  it('keeps an open grid boundary and its sized quads', () => {
    const grid = createGridMesh(4, 4);
    const sourceBoundary = Array.from(
      { length: grid.vertexCount },
      (_, vertex) => grid.getVertexPosition(vertex)
    );
    const result = subdivideCatmullClark(grid, identity(grid).provenance, 1);
    expect(result.mesh.faceCount).toBe(64);
    expect(result.mesh.boundaryEdgeCount).toBe(32);
    expect(() => result.mesh.validate()).not.toThrow();
    for (const position of sourceBoundary) {
      expect(
        Array.from({ length: result.mesh.vertexCount }, (_, vertex) =>
          result.mesh.getVertexPosition(vertex)
        ).some(
          (candidate) =>
            Math.abs(candidate[0] - position[0]) < 1e-6 &&
            Math.abs(candidate[1] - position[1]) < 1e-6 &&
            Math.abs(candidate[2] - position[2]) < 1e-6
        )
      ).toBe(true);
    }
  });

  it('converts triangles and n-gons into boundary quads', () => {
    const triangle = HalfEdgeMesh.fromPolygons([
      {
        material: 2,
        corners: [
          { position: [0, 0, 0], uv: [0, 0] },
          { position: [1, 0, 0], uv: [1, 0] },
          { position: [0, 1, 0], uv: [0, 1] }
        ]
      }
    ]);
    const triangleResult = subdivideCatmullClark(
      triangle,
      identity(triangle).provenance,
      1
    );
    expect(triangleResult.mesh.faceCount).toBe(3);
    expect(triangleResult.mesh.vertexCount).toBe(7);
    expect(triangleResult.mesh.boundaryEdgeCount).toBe(6);
    expect(triangleResult.mesh.faceMaterial[0]).toBe(2);
    for (let face = 0; face < triangleResult.mesh.faceCount; face += 1) {
      expect(triangleResult.mesh.faceVertexCount(face)).toBe(4);
    }

    const pentagon = HalfEdgeMesh.fromPolygons([
      {
        material: 1,
        corners: [
          { position: [0, 0, 0], uv: [0.5, 0] },
          { position: [1, 0, 0], uv: [1, 0.4] },
          { position: [0.8, 0.8, 0], uv: [0.8, 1] },
          { position: [0.2, 1, 0], uv: [0.2, 1] },
          { position: [0, 0.4, 0], uv: [0, 0.4] }
        ]
      }
    ]);
    const pentagonResult = subdivideCatmullClark(
      pentagon,
      identity(pentagon).provenance,
      1
    );
    expect(pentagonResult.mesh.faceCount).toBe(5);
    expect(pentagonResult.mesh.vertexCount).toBe(11);
    expect(pentagonResult.mesh.boundaryEdgeCount).toBe(10);
    expect(pentagonResult.mesh.faceMaterial[0]).toBe(1);
  });

  it('subdivides UVs per face and keeps them finite', () => {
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
    const result = subdivideCatmullClark(quad, identity(quad).provenance, 1);
    expect(result.mesh.faceCount).toBe(4);
    expect(result.mesh.vertexCount).toBe(9);
    expect(result.mesh.boundaryEdgeCount).toBe(8);
    const uvs = Array.from(result.mesh.heUv);
    expect(uvs.every((value) => Number.isFinite(value))).toBe(true);
    expect(uvs).toContainEqual(0.5);
    for (let halfEdge = 0; halfEdge < result.mesh.halfEdgeCount; halfEdge += 1) {
      const uv = result.mesh.getCornerUv(halfEdge);
      expect(uv[0]).toBeGreaterThanOrEqual(0);
      expect(uv[0]).toBeLessThanOrEqual(1);
      expect(uv[1]).toBeGreaterThanOrEqual(0);
      expect(uv[1]).toBeLessThanOrEqual(1);
    }
  });

  it('carries a seam through two levels and caps oversized output', () => {
    const cube = createCubeMesh(2);
    cube.setEdgeSeam(0, true);
    const result = evaluateModifiersWithProvenance(cube, [
      validateModifier({
        id: 'subdivision-seam-levels',
        type: 'subdivision',
        enabled: true,
        levels: 2
      })
    ]);
    let seamCount = 0;
    for (let edge = 0; edge < result.mesh.edgeCount; edge += 1) {
      if (result.mesh.isEdgeSeam(edge)) {
        seamCount += 1;
      }
    }
    expect(seamCount).toBeGreaterThan(0);

    const grid = createGridMesh(80, 80);
    expect(() =>
      subdivideCatmullClark(grid, identity(grid).provenance, 2)
    ).toThrow(/face limit/i);
  });

  it('rejects levels outside the simplified range', () => {
    const cube = createCubeMesh(1);
    expect(() =>
      subdivideCatmullClark(cube, identity(cube).provenance, 0)
    ).toThrow(/levels/i);
    expect(() =>
      subdivideCatmullClark(
        cube,
        identity(cube).provenance,
        MAX_SUBDIVISION_LEVELS + 1
      )
    ).toThrow(/levels/i);
  });
});

describe('subdivision modifier integration', () => {
  it('registers a validated one-level modifier', () => {
    const modifier = createModifier('subdivision');
    expect(modifier.type).toBe('subdivision');
    expect(validateModifier(modifier)).toMatchObject({
      type: 'subdivision',
      levels: 1,
      enabled: true
    });
    expect(() =>
      validateModifier({
        id: 'subdivision-three',
        type: 'subdivision',
        enabled: true,
        levels: 3
      })
    ).toThrow(/levels/i);
  });

  it('carries materials and authored seams into evaluated edges', () => {
    const cube = createCubeMesh(2);
    cube.setEdgeSeam(0, true);
    cube.faceMaterial[0] = 2;
    const result = evaluateModifiersWithProvenance(cube, [
      validateModifier({
        id: 'subdivision-test',
        type: 'subdivision',
        enabled: true,
        levels: 1
      })
    ]);
    expect(result.mesh.faceCount).toBe(24);
    expect(result.mesh.isEdgeSeam(0) || result.mesh.isEdgeSeam(1)).toBe(true);
    let seamCount = 0;
    for (let edge = 0; edge < result.mesh.edgeCount; edge += 1) {
      if (result.mesh.isEdgeSeam(edge)) {
        seamCount += 1;
      }
    }
    expect(seamCount).toBeGreaterThan(0);
    expect(
      Array.from({ length: result.mesh.faceCount }, (_, face) =>
        result.mesh.faceMaterial[face]
      )
    ).toContain(2);
  });

  it('maps generated child faces and base vertices through provenance', () => {
    const cube = createCubeMesh(2);
    const result = evaluateModifiersWithProvenance(cube, [
      validateModifier({
        id: 'subdivision-provenance',
        type: 'subdivision',
        enabled: true,
        levels: 2
      })
    ]);
    expect(result.provenance.faceBase).toHaveLength(result.mesh.faceCount);
    expect(result.provenance.vertexBase).toHaveLength(result.mesh.vertexCount);
    expect(result.provenance.edgeBase).toHaveLength(result.mesh.edgeCount);
    expect(
      [...result.provenance.faceBase].every(
        (face) => face >= 0 && face < cube.faceCount
      )
    ).toBe(true);
    expect(
      [...result.provenance.vertexBase].some((vertex) => vertex >= 0)
    ).toBe(true);
  });
});
