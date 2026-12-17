import { describe, expect, it } from 'vitest';
import { HalfEdgeMesh, type MeshFaceSpec } from './HalfEdgeMesh';
import {
  PRIMITIVE_KINDS,
  createBoxMesh,
  createConeMesh,
  createCubeMesh,
  createCylinderMesh,
  createDiscMesh,
  createGridMesh,
  createPrimitiveMesh,
  createPyramidMesh,
  createQuadSphereMesh,
  createTorusMesh,
  createWedgeMesh,
  estimatePrimitiveFaceCount,
  normalizePrimitiveParameters,
  primitiveCatalog
} from './primitives';

describe('createCubeMesh', () => {
  it('creates a closed quad cube with shared topology', () => {
    const mesh = createCubeMesh(2);

    expect(mesh.vertexCount).toBe(8);
    expect(mesh.edgeCount).toBe(12);
    expect(mesh.faceCount).toBe(6);
    expect(mesh.halfEdgeCount).toBe(24);
    expect(mesh.triangleCount).toBe(12);
    expect(mesh.triangleVertexCount).toBe(36);
    expect(mesh.getBounds().min).toEqual([-1, -1, -1]);
    expect(mesh.getBounds().max).toEqual([1, 1, 1]);
    expect(() => mesh.validate()).not.toThrow();
  });

  it('winds every face so its normal points away from the center', () => {
    const mesh = createCubeMesh(2);

    for (let face = 0; face < mesh.faceCount; face += 1) {
      const normal = mesh.computeFaceNormal(face);
      let cx = 0;
      let cy = 0;
      let cz = 0;
      let current = mesh.faceHalfEdge[face];
      const start = current;
      let count = 0;

      do {
        const vertex = mesh.heOrigin[current] * 3;
        cx += mesh.positions[vertex];
        cy += mesh.positions[vertex + 1];
        cz += mesh.positions[vertex + 2];
        count += 1;
        current = mesh.heNext[current];
      } while (current !== start);

      cx /= count;
      cy /= count;
      cz /= count;
      expect(normal[0] * cx + normal[1] * cy + normal[2] * cz).toBeGreaterThan(0);
    }
  });

  it('writes reusable flat-shaded triangle and edge buffers', () => {
    const mesh = createCubeMesh(2);
    const positions = new Float32Array(mesh.triangleVertexCount * 3);
    const normals = new Float32Array(mesh.triangleVertexCount * 3);
    const uvs = new Float32Array(mesh.triangleVertexCount * 2);
    const edges = new Float32Array(mesh.edgeCount * 6);

    mesh.writeTriangleData(positions, normals, uvs);
    mesh.writeEdgePositions(edges);

    expect(positions.every(Number.isFinite)).toBe(true);
    expect(normals.every(Number.isFinite)).toBe(true);
    expect(uvs.every(Number.isFinite)).toBe(true);
    expect(edges.every(Number.isFinite)).toBe(true);
    expect(new Set(Array.from(normals))).toContain(1);
  });

  it('moves a vertex without invalidating topology', () => {
    const mesh = createCubeMesh(2);
    const beforeRevision = mesh.meshRevision;
    const beforeGeometryRevision = mesh.geometryRevision;

    mesh.setVertexPosition(0, [-2.5, -1, -1]);
    expect(mesh.meshRevision).toBe(beforeRevision + 1);
    expect(mesh.geometryRevision).toBe(beforeGeometryRevision + 1);
    expect(mesh.getVertexPosition(0)).toEqual([-2.5, -1, -1]);
    expect(() => mesh.validate()).not.toThrow();

    const bounds = mesh.getBounds();
    expect(bounds.min[0]).toBe(-2.5);
  });

  it('keeps the geometry revision stable for UV and seam edits', () => {
    const mesh = createCubeMesh(2);
    const geometryRevision = mesh.geometryRevision;
    const revision = mesh.meshRevision;
    const currentUv = mesh.getCornerUv(0);

    mesh.setCornerUv(0, [currentUv[0] + 0.25, currentUv[1] - 0.25]);
    expect(mesh.meshRevision).toBe(revision + 1);
    expect(mesh.geometryRevision).toBe(geometryRevision);

    const edge = Array.from(mesh.edgeFlags).findIndex(
      (flags) => (flags & 1) === 0
    );
    expect(edge).toBeGreaterThanOrEqual(0);
    mesh.setEdgeSeam(edge, true);
    expect(mesh.meshRevision).toBe(revision + 2);
    expect(mesh.geometryRevision).toBe(geometryRevision);
  });

  it('bilinearly tessellates bent quads while preserving the DCEL quad', () => {
    const mesh = createCubeMesh(2);
    const planarTriangleCount = mesh.triangleCount;
    const original = mesh.getVertexPosition(0);

    mesh.setVertexPosition(0, [-1.6, -0.7, -1.1]);
    expect(mesh.faceCount).toBe(6);
    expect(mesh.edgeCount).toBe(12);
    expect(mesh.topologyTriangleCount).toBe(planarTriangleCount);
    expect(mesh.triangleCount).toBeGreaterThan(planarTriangleCount);
    expect(() => mesh.validate()).not.toThrow();

    const positions = new Float32Array(mesh.triangleVertexCount * 3);
    const normals = new Float32Array(mesh.triangleVertexCount * 3);
    const uvs = new Float32Array(mesh.triangleVertexCount * 2);
    mesh.writeTriangleData(positions, normals, uvs);
    expect(positions.every(Number.isFinite)).toBe(true);
    expect(normals.every(Number.isFinite)).toBe(true);
    expect(uvs.every(Number.isFinite)).toBe(true);

    mesh.setVertexPosition(0, original);
    expect(mesh.triangleCount).toBe(planarTriangleCount);
  });

  it('rejects zero or negative sizes', () => {
    expect(() => createCubeMesh(0)).toThrow(/positive/);
    expect(() => createCubeMesh(-1)).toThrow(/positive/);
  });

  it('creates explicit boundary loops for an open quad', () => {
    const openQuad: MeshFaceSpec = {
      corners: [
        { position: [-1, -1, 0], uv: [0, 0] },
        { position: [1, -1, 0], uv: [1, 0] },
        { position: [1, 1, 0], uv: [1, 1] },
        { position: [-1, 1, 0], uv: [0, 1] }
      ]
    };

    const mesh = HalfEdgeMesh.fromPolygons([openQuad]);
    expect(mesh.vertexCount).toBe(4);
    expect(mesh.edgeCount).toBe(4);
    expect(mesh.faceCount).toBe(1);
    expect(mesh.halfEdgeCount).toBe(8);
    expect(mesh.heFace.filter((face) => face === -1).length).toBe(4);
    expect(() => mesh.validate()).not.toThrow();
  });
});

describe('primitives', () => {
  it('creates a closed all-quad QuadSphere', () => {
    const mesh = createQuadSphereMesh(1.25, 2);

    expect(mesh.faceCount).toBe(24);
    expect(mesh.vertexCount).toBe(26);
    expect(mesh.edgeCount).toBe(48);
    expect(mesh.topologyTriangleCount).toBe(48);
    expect(mesh.heFace.every((face) => face >= 0)).toBe(true);
    expect(() => mesh.validate()).not.toThrow();

    for (let face = 0; face < mesh.faceCount; face += 1) {
      const normal = mesh.computeFaceNormal(face);
      let cx = 0;
      let cy = 0;
      let cz = 0;
      let current = mesh.faceHalfEdge[face];
      const start = current;
      do {
        const vertex = mesh.heOrigin[current] * 3;
        cx += mesh.positions[vertex];
        cy += mesh.positions[vertex + 1];
        cz += mesh.positions[vertex + 2];
        current = mesh.heNext[current];
      } while (current !== start);
      expect(normal[0] * cx + normal[1] * cy + normal[2] * cz).toBeGreaterThan(0);
    }
  });

  it('creates a closed cylinder with quad sides and n-gon caps', () => {
    const mesh = createCylinderMesh(1, 2, 8);

    expect(mesh.faceCount).toBe(10);
    expect(mesh.vertexCount).toBe(16);
    expect(mesh.edgeCount).toBe(24);
    expect(mesh.heFace.every((face) => face >= 0)).toBe(true);
    expect(() => mesh.validate()).not.toThrow();

    const faceSizes = new Set<number>();
    for (let face = 0; face < mesh.faceCount; face += 1) {
      faceSizes.add(mesh.faceVertexCount(face));
      const normal = mesh.computeFaceNormal(face);
      let cx = 0;
      let cy = 0;
      let cz = 0;
      let current = mesh.faceHalfEdge[face];
      const start = current;
      let count = 0;
      do {
        const vertex = mesh.heOrigin[current] * 3;
        cx += mesh.positions[vertex];
        cy += mesh.positions[vertex + 1];
        cz += mesh.positions[vertex + 2];
        count += 1;
        current = mesh.heNext[current];
      } while (current !== start);
      expect(normal[0] * cx + normal[1] * cy + normal[2] * cz).toBeGreaterThan(0);
    }
    expect(faceSizes).toEqual(new Set([4, 8]));
  });

  it('creates an open grid with closed boundary loops', () => {
    const mesh = createGridMesh(4, 4);

    expect(mesh.faceCount).toBe(16);
    expect(mesh.vertexCount).toBe(25);
    expect(mesh.edgeCount).toBe(40);
    expect(mesh.halfEdgeCount).toBe(80);
    expect(mesh.heFace.filter((face) => face === -1).length).toBe(16);
    expect(() => mesh.validate()).not.toThrow();

    let boundaryStart = -1;
    for (let h = 0; h < mesh.halfEdgeCount; h += 1) {
      if (mesh.heFace[h] === -1) {
        boundaryStart = h;
        break;
      }
    }
    expect(boundaryStart).toBeGreaterThanOrEqual(0);

    let current = boundaryStart;
    let boundaryCount = 0;
    do {
      expect(mesh.heFace[current]).toBe(-1);
      current = mesh.heNext[current];
      boundaryCount += 1;
    } while (current !== boundaryStart);
    expect(boundaryCount).toBe(16);
  });

  it('creates an independently dimensioned box', () => {
    const mesh = createBoxMesh(4, 2, 6);
    expect(mesh.vertexCount).toBe(8);
    expect(mesh.edgeCount).toBe(12);
    expect(mesh.faceCount).toBe(6);
    expect(mesh.getBounds().min).toEqual([-2, -1, -3]);
    expect(mesh.getBounds().max).toEqual([2, 1, 3]);
    expect(() => mesh.validate()).not.toThrow();
  });

  it('creates a closed cone and cone frustum', () => {
    const cone = createConeMesh(1, 2, 8);
    expect(cone.faceCount).toBe(9);
    expect(cone.vertexCount).toBe(9);
    expect(cone.heFace.every((face) => face >= 0)).toBe(true);
    expect(() => cone.validate()).not.toThrow();
    expect(cone.faceVertexCount(0)).toBe(3);
    expect(cone.faceVertexCount(cone.faceCount - 1)).toBe(8);

    const frustum = createConeMesh(1, 2, 8, 0.5);
    expect(frustum.faceCount).toBe(10);
    expect(frustum.vertexCount).toBe(16);
    expect(frustum.faceVertexCount(0)).toBe(4);
    expect(() => frustum.validate()).not.toThrow();
  });

  it('creates a closed torus with outward normals', () => {
    const majorRadius = 1;
    const minorRadius = 0.35;
    const majorSegments = 8;
    const minorSegments = 4;
    const torus = createTorusMesh(
      majorRadius,
      minorRadius,
      majorSegments,
      minorSegments
    );
    expect(torus.faceCount).toBe(majorSegments * minorSegments);
    expect(torus.vertexCount).toBe(majorSegments * minorSegments);
    expect(torus.heFace.every((face) => face >= 0)).toBe(true);
    expect(() => torus.validate()).not.toThrow();

    for (let face = 0; face < torus.faceCount; face += 1) {
      const major = Math.floor(face / minorSegments) / majorSegments;
      const minor = (face % minorSegments) / minorSegments;
      const tubeCenter: [number, number, number] = [
        Math.cos(major * Math.PI * 2) * majorRadius,
        Math.sin(major * Math.PI * 2) * majorRadius,
        0
      ];
      const normal = torus.computeFaceNormal(face);
      let cx = 0;
      let cy = 0;
      let cz = 0;
      let current = torus.faceHalfEdge[face];
      const start = current;
      let count = 0;
      do {
        const vertex = torus.heOrigin[current] * 3;
        cx += torus.positions[vertex];
        cy += torus.positions[vertex + 1];
        cz += torus.positions[vertex + 2];
        count += 1;
        current = torus.heNext[current];
      } while (current !== start);
      cx /= count;
      cy /= count;
      cz /= count;
      const dot =
        normal[0] * (cx - tubeCenter[0]) +
        normal[1] * (cy - tubeCenter[1]) +
        normal[2] * (cz - tubeCenter[2]);
      expect(dot).toBeGreaterThan(0);
      expect(minor).toBeGreaterThanOrEqual(0);
    }
  });

  it('creates a flat disc, wedge, and square pyramid', () => {
    const disc = createDiscMesh(2, 6);
    expect(disc.faceCount).toBe(1);
    expect(disc.vertexCount).toBe(6);
    expect(disc.computeFaceNormal(0)).toEqual([0, 0, 1]);
    expect(() => disc.validate()).not.toThrow();

    const wedge = createWedgeMesh(2, 3, 4);
    expect(wedge.faceCount).toBe(5);
    expect(wedge.vertexCount).toBe(6);
    expect(wedge.heFace.every((face) => face >= 0)).toBe(true);
    expect(() => wedge.validate()).not.toThrow();

    const pyramid = createPyramidMesh(2, 3, 4);
    expect(pyramid.faceCount).toBe(5);
    expect(pyramid.vertexCount).toBe(5);
    expect(pyramid.heFace.every((face) => face >= 0)).toBe(true);
    expect(() => pyramid.validate()).not.toThrow();
  });

  it('winds every convex cap and side outward from the center', () => {
    const meshes = [
      createConeMesh(1, 2, 12),
      createConeMesh(1, 2, 12, 0.4),
      createWedgeMesh(2, 3, 4),
      createPyramidMesh(2, 3, 4)
    ];
    for (const mesh of meshes) {
      for (let face = 0; face < mesh.faceCount; face += 1) {
        const normal = mesh.computeFaceNormal(face);
        let cx = 0;
        let cy = 0;
        let cz = 0;
        let current = mesh.faceHalfEdge[face];
        const start = current;
        let count = 0;
        do {
          const vertex = mesh.heOrigin[current] * 3;
          cx += mesh.positions[vertex];
          cy += mesh.positions[vertex + 1];
          cz += mesh.positions[vertex + 2];
          count += 1;
          current = mesh.heNext[current];
        } while (current !== start);
        cx /= count;
        cy /= count;
        cz /= count;
        expect(normal[0] * cx + normal[1] * cy + normal[2] * cz).toBeGreaterThan(0);
      }
    }
  });

  it('exposes and validates initialization parameters', () => {
    expect(PRIMITIVE_KINDS).toHaveLength(9);
    expect(primitiveCatalog().map(({ kind }) => kind)).toEqual(PRIMITIVE_KINDS);
    expect(
      normalizePrimitiveParameters('cube', { width: 4, height: 6 })
    ).toEqual({ width: 4, depth: 2, height: 6 });
    expect(
      normalizePrimitiveParameters('cylinder', { segments: 8 })
    ).toEqual({ radius: 1, height: 2, segments: 8 });
    expect(() =>
      normalizePrimitiveParameters('cone', { topRadius: -1 })
    ).toThrow(/top radius/i);
    expect(() =>
      normalizePrimitiveParameters('cylinder', { segments: 2.5 })
    ).toThrow(/integer/);
    expect(() =>
      normalizePrimitiveParameters('cube', { radius: 1 })
    ).toThrow(/no parameter/);
    expect(() => createPrimitiveMesh('cylinder', { segments: 2 })).toThrow(
      /between/
    );
    expect(estimatePrimitiveFaceCount('torus')).toBe(128);
    expect(
      estimatePrimitiveFaceCount('grid', { columns: 8, rows: 6 })
    ).toBe(48);
  });
});
