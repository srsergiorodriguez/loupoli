import { describe, expect, it } from 'vitest';
import { HalfEdgeMesh, type MeshFaceSpec } from './HalfEdgeMesh';
import { createCubeMesh, createGridMesh, createQuadSphereMesh } from './primitives';
import {
  bridgeSelectedEdges,
  deleteSelectedElements,
  extrudeFaceRegion,
  extrudeSelectedEdges,
  extrudeSelectedFaces,
  fillSelectedBoundaryLoops,
  gridFillBoundaryLoop,
  triangulatedFillBoundaryLoops,
  insetSelectedFace,
  insetSelectedFaces,
  knifeFacesByPlane,
  loopCutFromEdge,
  mergeSelectedVertices
} from './topology';

/** Build a flat square ring whose inner eight-edge rim is a two-by-two grid. */
function makeRoundedHoleRing(): { ring: HalfEdgeMesh; holeEdge: number } {
  const outer = [
    [-2, -2], [0, -2], [2, -2], [2, 0],
    [2, 2], [0, 2], [-2, 2], [-2, 0]
  ] as const;
  const inner = [
    [-1, -1], [0, -1], [1, -1], [1, 0],
    [1, 1], [0, 1], [-1, 1], [-1, 0]
  ] as const;
  const faces: MeshFaceSpec[] = [];
  for (let i = 0; i < 8; i += 1) {
    const next = (i + 1) % 8;
    faces.push({
      corners: [
        { position: [outer[i][0], outer[i][1], 0], uv: [0, 0] },
        { position: [outer[next][0], outer[next][1], 0], uv: [1, 0] },
        { position: [inner[next][0], inner[next][1], 0], uv: [1, 1] },
        { position: [inner[i][0], inner[i][1], 0], uv: [0, 1] }
      ],
      material: 3
    });
  }
  const ring = HalfEdgeMesh.fromPolygons(faces);
  for (let edge = 0; edge < ring.edgeCount; edge += 1) {
    const halfEdge = ring.edgeHalfEdge[edge];
    if (
      ring.heFace[halfEdge] !== -1 &&
      ring.heFace[ring.heTwin[halfEdge]] !== -1
    ) {
      continue;
    }
    const boundary =
      ring.heFace[halfEdge] === -1 ? halfEdge : ring.heTwin[halfEdge];
    const a = ring.heOrigin[boundary];
    const b = ring.heOrigin[ring.heNext[boundary]];
    if (
      Math.abs(ring.positions[a * 3]) <= 1.01 &&
      Math.abs(ring.positions[a * 3 + 1]) <= 1.01 &&
      Math.abs(ring.positions[b * 3]) <= 1.01 &&
      Math.abs(ring.positions[b * 3 + 1]) <= 1.01
    ) {
      return { ring, holeEdge: edge };
    }
  }
  throw new Error('Test ring has no inner boundary edge.');
}

describe('destructive element deletion', () => {
  it('removes selected faces and leaves valid boundary loops', () => {
    const mesh = createQuadSphereMesh(1.25, 2);
    const next = deleteSelectedElements(mesh, 'face', [0, 2]);

    expect(next.faceCount).toBe(mesh.faceCount - 2);
    expect(next.boundaryEdgeCount).toBeGreaterThan(0);
    expect(() => next.validate()).not.toThrow();
  });

  it('removes all faces incident to selected vertices and edges', () => {
    const sphere = createQuadSphereMesh(1.25, 2);
    const vertexMesh = deleteSelectedElements(sphere, 'vertex', [0]);
    expect(vertexMesh.faceCount).toBeLessThan(sphere.faceCount);
    expect(() => vertexMesh.validate()).not.toThrow();

    const cube = createCubeMesh(2);
    const edgeMesh = deleteSelectedElements(cube, 'edge', [0]);
    expect(edgeMesh.faceCount).toBe(cube.faceCount - 2);
    expect(edgeMesh.boundaryEdgeCount).toBeGreaterThan(0);
    expect(() => edgeMesh.validate()).not.toThrow();
  });


  it('merges selected vertices toward their centroid', () => {
    const grid = createGridMesh(4, 2);
    const beforeVertices = grid.vertexCount;
    const merged = mergeSelectedVertices(grid, [0, 1]);
    expect(merged.vertexCount).toBeLessThan(beforeVertices);
    expect(merged.faceCount).toBeLessThanOrEqual(grid.faceCount);
    expect(() => merged.validate()).not.toThrow();
    expect(() => mergeSelectedVertices(grid, [0])).toThrow(/two vertices/);
  });

  it('fills a selected boundary loop with one n-gon', () => {
    const cube = createCubeMesh(2);
    const open = deleteSelectedElements(cube, 'face', [0]);
    const boundary: number[] = [];
    for (let edge = 0; edge < open.edgeCount; edge += 1) {
      const halfEdge = open.edgeHalfEdge[edge];
      if (
        open.heFace[halfEdge] === -1 ||
        open.heFace[open.heTwin[halfEdge]] === -1
      ) {
        boundary.push(edge);
      }
    }
    expect(boundary.length).toBe(4);
    // Selecting one rim edge identifies the whole hole.
    const filled = fillSelectedBoundaryLoops(open, [boundary[0]]);
    expect(filled.faces).toHaveLength(1);
    expect(filled.mesh.faceCount).toBe(cube.faceCount);
    expect(filled.mesh.boundaryEdgeCount).toBe(0);
    expect(() => filled.mesh.validate()).not.toThrow();

    const face = filled.faces[0];
    const normal = filled.mesh.computeFaceNormal(face);
    const start = filled.mesh.faceHalfEdge[face];
    const first = filled.mesh.heOrigin[start] * 3;
    const center = [
      filled.mesh.positions[first],
      filled.mesh.positions[first + 1],
      filled.mesh.positions[first + 2]
    ];
    expect(normal[2]).toBeLessThan(0);
    expect(center[2]).toBeCloseTo(-1);
  });

  it('inherits the adjacent face material on a filled cap', () => {
    const cube = createCubeMesh(2);
    const open = deleteSelectedElements(cube, 'face', [0]);
    open.faceMaterial.fill(3);
    const filled = fillSelectedBoundaryLoops(open, [
      (() => {
        for (let edge = 0; edge < open.edgeCount; edge += 1) {
          const halfEdge = open.edgeHalfEdge[edge];
          if (
            open.heFace[halfEdge] === -1 ||
            open.heFace[open.heTwin[halfEdge]] === -1
          ) {
            return edge;
          }
        }
        return -1;
      })()
    ]);
    expect(filled.mesh.faceMaterial[filled.faces[0]]).toBe(3);
  });

  it('grid-fills a four-sided boundary with a quad grid', () => {
    const cube = createCubeMesh(2);
    const open = deleteSelectedElements(cube, 'face', [0]);
    let boundary = -1;
    for (let edge = 0; edge < open.edgeCount; edge += 1) {
      const halfEdge = open.edgeHalfEdge[edge];
      if (
        open.heFace[halfEdge] === -1 ||
        open.heFace[open.heTwin[halfEdge]] === -1
      ) {
        boundary = edge;
        break;
      }
    }
    const filled = gridFillBoundaryLoop(open, [boundary]);
    expect(filled.faces).toHaveLength(1);
    expect(filled.mesh.faceCount).toBe(cube.faceCount);
    expect(filled.mesh.vertexCount).toBe(cube.vertexCount);
    expect(filled.mesh.boundaryEdgeCount).toBe(0);
    expect(() => filled.mesh.validate()).not.toThrow();
  });

  it('adds interior vertices for a subdivided rectangular rim', () => {
    const { ring, holeEdge } = makeRoundedHoleRing();
    const filled = gridFillBoundaryLoop(ring, [holeEdge]);
    expect(filled.faces).toHaveLength(4);
    expect(filled.mesh.faceCount).toBe(12);
    expect(filled.mesh.vertexCount).toBe(17);
    expect(filled.mesh.boundaryEdgeCount).toBe(8);
    expect(() => filled.mesh.validate()).not.toThrow();
    for (const face of filled.faces) {
      expect(filled.mesh.faceMaterial[face]).toBe(3);
      const normal = filled.mesh.computeFaceNormal(face);
      expect(normal[2]).toBeGreaterThan(0);
    }
  });

  it('triangulates an irregular boundary without adding vertices', () => {
    const { ring, holeEdge } = makeRoundedHoleRing();
    const filled = triangulatedFillBoundaryLoops(ring, [holeEdge]);
    expect(filled.faces).toHaveLength(6);
    expect(filled.mesh.faceCount).toBe(14);
    expect(filled.mesh.vertexCount).toBe(16);
    expect(filled.mesh.boundaryEdgeCount).toBe(8);
    expect(() => filled.mesh.validate()).not.toThrow();
    for (const face of filled.faces) {
      expect(filled.mesh.faceMaterial[face]).toBe(3);
      expect(filled.mesh.computeFaceNormal(face)[2]).toBeGreaterThan(0);
    }
  });

  it('ear-clips a concave boundary', () => {
    const points = [
      [0, 0], [2, 0], [2, 1], [1, 1], [1, 2], [0, 2]
    ] as const;
    const mesh = HalfEdgeMesh.fromPolygons([
      {
        corners: points.map(([x, y]) => ({
          position: [x, y, 0] as const,
          uv: [x / 2, y / 2] as const
        }))
      }
    ]);
    const filled = triangulatedFillBoundaryLoops(mesh, [0]);
    expect(filled.faces).toHaveLength(4);
    expect(filled.mesh.faceCount).toBe(5);
    expect(filled.mesh.boundaryEdgeCount).toBe(0);
    expect(() => filled.mesh.validate()).not.toThrow();
    for (const face of filled.faces) {
      expect(Math.abs(filled.mesh.computeFaceNormal(face)[2])).toBeGreaterThan(0);
    }
  });

  it('triangulates a single closed perimeter with one triangle per ear', () => {
    const cube = createCubeMesh(2);
    const open = deleteSelectedElements(cube, 'face', [0]);
    let boundary = -1;
    for (let edge = 0; edge < open.edgeCount; edge += 1) {
      const halfEdge = open.edgeHalfEdge[edge];
      if (
        open.heFace[halfEdge] === -1 ||
        open.heFace[open.heTwin[halfEdge]] === -1
      ) {
        boundary = edge;
        break;
      }
    }
    const filled = triangulatedFillBoundaryLoops(open, [boundary]);
    expect(filled.faces).toHaveLength(2);
    expect(filled.mesh.faceCount).toBe(7);
    expect(filled.mesh.vertexCount).toBe(8);
    expect(filled.mesh.boundaryEdgeCount).toBe(0);
    expect(() => filled.mesh.validate()).not.toThrow();
  });

  it('rejects grid filling a boundary without four corners', () => {
    const octagon: MeshFaceSpec = {
      corners: Array.from({ length: 8 }, (_, index) => {
        const angle = (index / 8) * Math.PI * 2;
        return {
          position: [Math.cos(angle), Math.sin(angle), 0] as const,
          uv: [0.5 + Math.cos(angle) * 0.5, 0.5 + Math.sin(angle) * 0.5] as const
        };
      })
    };
    const mesh = HalfEdgeMesh.fromPolygons([octagon]);
    expect(() => gridFillBoundaryLoop(mesh, [0])).toThrow(
      /exactly four corners/
    );
  });

  it('fills multiple separate boundary loops in one operation', () => {
    const cube = createCubeMesh(2);
    const open = deleteSelectedElements(cube, 'face', [2, 4]);
    const boundary: number[] = [];
    for (let edge = 0; edge < open.edgeCount; edge += 1) {
      const halfEdge = open.edgeHalfEdge[edge];
      if (
        open.heFace[halfEdge] === -1 ||
        open.heFace[open.heTwin[halfEdge]] === -1
      ) {
        boundary.push(edge);
      }
    }
    expect(boundary).toHaveLength(8);
    const filled = fillSelectedBoundaryLoops(open, boundary);
    expect(filled.faces).toHaveLength(2);
    expect(filled.mesh.faceCount).toBe(cube.faceCount);
    expect(filled.mesh.boundaryEdgeCount).toBe(0);
    expect(() => filled.mesh.validate()).not.toThrow();
  });

  it('preserves boundary seams and assigns planar UVs to a filled face', () => {
    const cube = createCubeMesh(2);
    const open = deleteSelectedElements(cube, 'face', [0]);
    let boundaryEdge = -1;
    for (let edge = 0; edge < open.edgeCount; edge += 1) {
      const halfEdge = open.edgeHalfEdge[edge];
      if (
        open.heFace[halfEdge] === -1 ||
        open.heFace[open.heTwin[halfEdge]] === -1
      ) {
        boundaryEdge = edge;
        break;
      }
    }
    expect(boundaryEdge).toBeGreaterThanOrEqual(0);
    open.setEdgeSeam(boundaryEdge, true);
    const filled = fillSelectedBoundaryLoops(open, [boundaryEdge]);
    expect(filled.mesh.isEdgeSeam(boundaryEdge)).toBe(true);
    const face = filled.faces[0];
    let count = 0;
    let current = filled.mesh.faceHalfEdge[face];
    const start = current;
    do {
      const uv = filled.mesh.heUv;
      expect(uv[current * 2]).toBeGreaterThanOrEqual(0);
      expect(uv[current * 2]).toBeLessThanOrEqual(1);
      expect(uv[current * 2 + 1]).toBeGreaterThanOrEqual(0);
      expect(uv[current * 2 + 1]).toBeLessThanOrEqual(1);
      count += 1;
      current = filled.mesh.heNext[current];
    } while (current !== start);
    expect(count).toBe(4);
  });

  it('rejects filling without a boundary edge', () => {
    const cube = createCubeMesh(2);
    expect(() => fillSelectedBoundaryLoops(cube, [0])).toThrow(
      /boundary edges/
    );
  });

  it('bridges two boundary edges with a new quad', () => {
    const quad = (z: number): MeshFaceSpec => ({
      corners: [
        { position: [0, 0, z], uv: [0, 0] },
        { position: [1, 0, z], uv: [1, 0] },
        { position: [1, 1, z], uv: [1, 1] },
        { position: [0, 1, z], uv: [0, 1] }
      ]
    });
    const open = HalfEdgeMesh.fromPolygons([quad(0), quad(1)]);
    const boundaryEdges: number[] = [];
    for (let edge = 0; edge < open.edgeCount; edge += 1) {
      const halfEdge = open.edgeHalfEdge[edge];
      if (
        open.heFace[halfEdge] === -1 ||
        open.heFace[open.heTwin[halfEdge]] === -1
      ) {
        boundaryEdges.push(edge);
      }
    }
    expect(boundaryEdges.length).toBe(8);
    const bridged = bridgeSelectedEdges(open, [
      boundaryEdges[0],
      boundaryEdges[5]
    ]);
    expect(bridged.faceCount).toBe(3);
    expect(() => bridged.validate()).not.toThrow();
    expect(() =>
      bridgeSelectedEdges(open, [0, 1])
    ).toThrow(/boundary edges/);
  });



  it('bridges two closed boundary loops with a multi-segment strip', () => {
    const quad = (z: number): MeshFaceSpec => ({
      corners: [
        { position: [0, 0, z], uv: [0, 0] },
        { position: [1, 0, z], uv: [1, 0] },
        { position: [1, 1, z], uv: [1, 1] },
        { position: [0, 1, z], uv: [0, 1] }
      ]
    });
    const open = HalfEdgeMesh.fromPolygons([quad(0), quad(1)]);
    const boundaryEdges: number[] = [];
    for (let edge = 0; edge < open.edgeCount; edge += 1) {
      const halfEdge = open.edgeHalfEdge[edge];
      if (
        open.heFace[halfEdge] === -1 ||
        open.heFace[open.heTwin[halfEdge]] === -1
      ) {
        boundaryEdges.push(edge);
      }
    }
    expect(boundaryEdges).toHaveLength(8);
    const bridged = bridgeSelectedEdges(open, boundaryEdges);
    expect(bridged.faceCount).toBe(6);
    expect(() => bridged.validate()).not.toThrow();
  });

  it('extrudes one face into a closed cap with side walls', () => {
    const cube = createCubeMesh(1);
    const result = extrudeSelectedFaces(cube, [0], 0.5);
    expect(result.faceCount).toBe(cube.faceCount + 4);
    expect(result.vertexCount).toBe(cube.vertexCount + 4);
    expect(result.boundaryEdgeCount).toBe(0);
    expect(() => result.validate()).not.toThrow();
  });

  it('extrudes a multi-face region with boundary side walls', () => {
    const grid = createGridMesh(2, 2);
    const result = extrudeSelectedFaces(grid, [0, 1], 0.25);
    expect(result.faceCount).toBeGreaterThan(grid.faceCount);
    expect(() => result.validate()).not.toThrow();
  });

  it('extrudes a face inward with negative distance', () => {
    const cube = createCubeMesh(1);
    const result = extrudeSelectedFaces(cube, [0], -0.5);
    expect(result.faceCount).toBe(cube.faceCount + 4);
    expect(result.vertexCount).toBe(cube.vertexCount + 4);
    expect(result.boundaryEdgeCount).toBe(0);
    expect(() => result.validate()).not.toThrow();
  });

  it('extrudes a boundary edge into a new quad strip', () => {
    const grid = createGridMesh(2, 2);
    const boundary: number[] = [];
    for (let edge = 0; edge < grid.edgeCount; edge += 1) {
      const halfEdge = grid.edgeHalfEdge[edge];
      if (grid.heFace[halfEdge] === -1 || grid.heFace[grid.heTwin[halfEdge]] === -1) {
        boundary.push(edge);
      }
    }
    expect(boundary.length).toBeGreaterThan(0);
    const result = extrudeSelectedEdges(grid, [boundary[0]], 0.25);
    expect(result.faceCount).toBe(grid.faceCount + 1);
    expect(result.vertexCount).toBe(grid.vertexCount + 2);
    expect(() => result.validate()).not.toThrow();
  });

  it('extrudes a connected boundary edge chain as one strip', () => {
    const grid = createGridMesh(2, 2);
    const boundary: number[] = [];
    for (let edge = 0; edge < grid.edgeCount; edge += 1) {
      const halfEdge = grid.edgeHalfEdge[edge];
      if (grid.heFace[halfEdge] === -1 || grid.heFace[grid.heTwin[halfEdge]] === -1) {
        boundary.push(edge);
      }
    }
    let pair: [number, number] | null = null;
    for (let i = 0; i < boundary.length && !pair; i += 1) {
      const [a, b] = grid.getEdgeVertices(boundary[i]);
      for (let j = i + 1; j < boundary.length; j += 1) {
        const [c, d] = grid.getEdgeVertices(boundary[j]);
        if (a === c || a === d || b === c || b === d) {
          pair = [boundary[i], boundary[j]];
          break;
        }
      }
    }
    expect(pair).not.toBeNull();
    const result = extrudeSelectedEdges(grid, pair!, 0.2);
    expect(result.faceCount).toBe(grid.faceCount + 2);
    expect(() => result.validate()).not.toThrow();
  });

  it('reports the new cap faces from a face extrusion', () => {
    const cube = createCubeMesh(1);
    const result = extrudeFaceRegion(cube, [0], 0.25);
    expect(result.capFaces).toHaveLength(1);
    expect(result.capFaces[0]).toBeGreaterThanOrEqual(0);
    expect(result.capFaces[0]).toBeLessThan(result.mesh.faceCount);
  });

  it('preserves unrelated seams when deleting a face', () => {
    const grid = createGridMesh(3, 3);
    let boundary = -1;
    for (let edge = 0; edge < grid.edgeCount; edge += 1) {
      const halfEdge = grid.edgeHalfEdge[edge];
      if (grid.heFace[halfEdge] === -1 || grid.heFace[grid.heTwin[halfEdge]] === -1) {
        boundary = edge;
        break;
      }
    }
    expect(boundary).toBeGreaterThanOrEqual(0);
    grid.setEdgeSeam(boundary, true);
    const result = deleteSelectedElements(grid, 'face', [grid.faceCount - 1]);
    expect(
      Array.from({ length: result.edgeCount }, (_, index) =>
        result.isEdgeSeam(index)
      )
    ).toContain(true);
  });

  it('preserves a seam through a loop cut', () => {
    const cube = createCubeMesh(1);
    const edge = 0;
    cube.setEdgeSeam(edge, true);
    const result = loopCutFromEdge(cube, edge);
    expect(
      Array.from({ length: result.edgeCount }, (_, index) =>
        result.isEdgeSeam(index)
      )
    ).toContain(true);
  });

  it('carries a boundary seam through face extrusion', () => {
    const cube = createCubeMesh(1);
    const start = cube.faceHalfEdge[0];
    cube.setEdgeSeam(cube.heEdge[start], true);
    const result = extrudeSelectedFaces(cube, [0], 0.25);
    expect(
      Array.from({ length: result.edgeCount }, (_, index) =>
        result.isEdgeSeam(index)
      )
    ).toContain(true);
  });

  it('carries a boundary seam through inset', () => {
    const cube = createCubeMesh(1);
    const start = cube.faceHalfEdge[0];
    cube.setEdgeSeam(cube.heEdge[start], true);
    const faceVertices = (face: number): Set<number> => {
      const result = new Set<number>();
      const start = cube.faceHalfEdge[face];
      let halfEdge = start;
      do {
        result.add(cube.heOrigin[halfEdge]);
        halfEdge = cube.heNext[halfEdge];
      } while (halfEdge !== start);
      return result;
    };
    let nonAdjacent: [number, number] | null = null;
    let adjacent: [number, number] | null = null;
    for (let a = 0; a < cube.faceCount; a += 1) {
      for (let b = a + 1; b < cube.faceCount; b += 1) {
        const shared = [...faceVertices(a)].some((vertex) =>
          faceVertices(b).has(vertex)
        );
        if (shared && !adjacent) adjacent = [a, b];
        if (!shared && !nonAdjacent) nonAdjacent = [a, b];
      }
    }
    expect(nonAdjacent).not.toBeNull();
    expect(adjacent).not.toBeNull();
    const individual = insetSelectedFaces(cube, nonAdjacent!, 0.2);
    individual.validate();
    expect(individual.faceCount).toBe(cube.faceCount + 8);
    expect(individual.boundaryEdgeCount).toBe(0);
    expect(() => insetSelectedFaces(cube, adjacent!, 0.2)).toThrow(
      /do not share/
    );
    const result = insetSelectedFace(cube, 0, 0.2);
    expect(
      Array.from({ length: result.edgeCount }, (_, index) =>
        result.isEdgeSeam(index)
      )
    ).toContain(true);
  });

  it('carries a boundary seam through edge extrusion', () => {
    const grid = createGridMesh(2, 2);
    let boundary = -1;
    for (let edge = 0; edge < grid.edgeCount; edge += 1) {
      const halfEdge = grid.edgeHalfEdge[edge];
      if (grid.heFace[halfEdge] === -1 || grid.heFace[grid.heTwin[halfEdge]] === -1) {
        boundary = edge;
        break;
      }
    }
    expect(boundary).toBeGreaterThanOrEqual(0);
    grid.setEdgeSeam(boundary, true);
    const result = extrudeSelectedEdges(grid, [boundary], 0.25);
    expect(
      Array.from({ length: result.edgeCount }, (_, index) =>
        result.isEdgeSeam(index)
      )
    ).toContain(true);
  });

  it('rejects edge extrusion on an interior edge', () => {
    const cube = createCubeMesh(1);
    expect(() => extrudeSelectedEdges(cube, [0], 0.25)).toThrow(
      /boundary edges/
    );
  });

  it('knifes a mesh with a plane and stays manifold', () => {
    const cube = createCubeMesh(2);
    const result = knifeFacesByPlane(cube, [0, 0, 0], [1, 0, 0]);
    result.validate();
    expect(result.boundaryEdgeCount).toBe(0);
    expect(result.faceCount).toBeGreaterThan(cube.faceCount);
    expect(() =>
      knifeFacesByPlane(cube, [10, 0, 0], [1, 0, 0])
    ).toThrow(/does not cross/);
  });

  it('insets one face into an inner face and ring', () => {
    const cube = createCubeMesh(1);
    const result = insetSelectedFace(cube, 0, 0.2);
    expect(result.faceCount).toBe(cube.faceCount + 4);
    expect(result.vertexCount).toBe(cube.vertexCount + 4);
    expect(result.boundaryEdgeCount).toBe(0);
    expect(() => result.validate()).not.toThrow();
  });


  it('cuts a quad edge loop through a closed cube', () => {
    const cube = createCubeMesh(1);
    const result = loopCutFromEdge(cube, 0);
    expect(result.faceCount).toBe(cube.faceCount + 4);
    expect(result.vertexCount).toBe(cube.vertexCount + 4);
    expect(result.boundaryEdgeCount).toBe(0);
    expect(() => result.validate()).not.toThrow();
  });

  it('keeps a cube loop-cut plane coherent while sliding', () => {
    const cube = createCubeMesh(2);
    const cut = loopCutFromEdge(cube, 0, 0.3);
    const cutVertices: number[] = [];
    for (let vertex = 0; vertex < cut.vertexCount; vertex += 1) {
      const y = cut.getVertexPosition(vertex)[1];
      if (Math.abs(y) < 0.999) {
        cutVertices.push(y);
      }
    }
    expect(cutVertices).toHaveLength(4);
    expect(cutVertices.every((y) => Math.abs(y + 0.4) < 1e-5)).toBe(true);
    expect(() => cut.validate()).not.toThrow();
  });

  it('cuts a loop through an open quad grid', () => {
    const grid = createGridMesh(2, 2);
    const result = loopCutFromEdge(grid, 0);
    expect(result.faceCount).toBeGreaterThan(grid.faceCount);
    expect(result.vertexCount).toBeGreaterThan(grid.vertexCount);
    expect(() => result.validate()).not.toThrow();
  });

  it('slides a loop cut to a non-midpoint position', () => {
    const cube = createQuadSphereMesh(1.25, 2);
    const result = loopCutFromEdge(cube, 0, 0.3);
    expect(result.faceCount).toBe(32);
    expect(result.vertexCount).toBe(34);
    expect(() => result.validate()).not.toThrow();
    expect(() => loopCutFromEdge(cube, 0, 0)).toThrow(/between 0 and 1/);
    expect(() => loopCutFromEdge(cube, 0, 1)).toThrow(/between 0 and 1/);
  });

  it('preserves open grid topology and rejects deleting every face', () => {
    const grid = createGridMesh(4, 2);
    const next = deleteSelectedElements(grid, 'face', [0, 1]);
    expect(next.faceCount).toBe(grid.faceCount - 2);
    expect(next.boundaryEdgeCount).toBeGreaterThan(0);
    expect(() => next.validate()).not.toThrow();

    const allFaces = Array.from({ length: grid.faceCount }, (_, i) => i);
    expect(() => deleteSelectedElements(grid, 'face', allFaces)).toThrow(
      /every face/
    );
    expect(() => deleteSelectedElements(grid, 'face', [])).toThrow(
      /No elements/
    );
  });
});
