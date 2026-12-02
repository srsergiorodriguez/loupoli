import { describe, expect, it } from 'vitest';
import {
  createCubeMesh,
  createGridMesh,
  createQuadSphereMesh
} from './primitives';
import { bevelEdge, bevelEdges, faceBevelEdgeIndices } from './bevel';
import { HalfEdgeMesh } from './HalfEdgeMesh';

function signedVolume(mesh: HalfEdgeMesh): number {
  let volume = 0;
  for (let face = 0; face < mesh.faceCount; face += 1) {
    const start = mesh.faceHalfEdge[face];
    let current = start;
    const points: [number, number, number][] = [];
    do {
      const vertex = mesh.heOrigin[current];
      const offset = vertex * 3;
      points.push([
        mesh.positions[offset],
        mesh.positions[offset + 1],
        mesh.positions[offset + 2]
      ]);
      current = mesh.heNext[current];
    } while (current !== start);
    for (let index = 1; index + 1 < points.length; index += 1) {
      const a = points[0];
      const b = points[index];
      const c = points[index + 1];
      volume +=
        (a[0] * (b[1] * c[2] - b[2] * c[1]) +
          a[1] * (b[2] * c[0] - b[0] * c[2]) +
          a[2] * (b[0] * c[1] - b[1] * c[0])) /
        6;
    }
  }
  return volume;
}

describe('edge bevel', () => {
  it('chamfers one cube edge into a valid closed mesh', () => {
    const source = createCubeMesh(2);
    const result = bevelEdge(source, 0, 0.25);
    result.mesh.validate();
    expect(result.mesh.faceCount).toBe(source.faceCount + 1);
    expect(result.mesh.vertexCount).toBe(source.vertexCount + 2);
    expect(result.mesh.boundaryEdgeCount).toBe(0);
    expect(result.mesh.faceVertexCount(result.chamferFace)).toBe(4);
    const startPosition = source.getVertexPosition(
      source.heOrigin[source.edgeHalfEdge[0]]
    );
    const endPosition = source.getVertexPosition(
      source.heOrigin[source.heNext[source.edgeHalfEdge[0]]]
    );
    for (let vertex = 0; vertex < result.mesh.vertexCount; vertex += 1) {
      const p = result.mesh.getVertexPosition(vertex);
      expect(
        Math.hypot(
          p[0] - startPosition[0],
          p[1] - startPosition[1],
          p[2] - startPosition[2]
        )
      ).toBeGreaterThan(1e-5);
      expect(
        Math.hypot(
          p[0] - endPosition[0],
          p[1] - endPosition[1],
          p[2] - endPosition[2]
        )
      ).toBeGreaterThan(1e-5);
    }
    const volume = signedVolume(result.mesh);
    expect(volume).toBeGreaterThan(7);
    expect(volume).toBeLessThan(8);
  });

  it('creates multiple profile segments without invalid topology', () => {
    const source = createCubeMesh(2);
    const single = bevelEdges(source, [0], 0.08).mesh;
    const segmented = bevelEdges(source, [0], 0.08, {
      segments: 3,
      profile: 0.5
    }).mesh;
    expect(segmented.faceCount).toBe(single.faceCount + 4);
    expect(segmented.faceCount).toBeGreaterThan(6);
    const flat = bevelEdges(source, [0], 0.08, {
      segments: 3,
      profile: 0
    }).mesh;
    expect(flat.faceCount).toBe(segmented.faceCount);
  });

  it('collects every edge included in a face selection', () => {
    const source = createCubeMesh(2);
    const first = faceBevelEdgeIndices(source, [0]);
    const second = faceBevelEdgeIndices(source, [1]);
    expect(first).toHaveLength(4);
    expect(second).toHaveLength(4);
    expect(faceBevelEdgeIndices(source, [0, 1])).toEqual(
      [...new Set([...first, ...second])].sort((a, b) => a - b)
    );
    const result = bevelEdges(source, first, 0.18);
    result.mesh.validate();
    expect(result.mesh.boundaryEdgeCount).toBe(0);
    expect(result.faces.length).toBeGreaterThan(0);
    const shared = bevelEdges(source, faceBevelEdgeIndices(source, [0, 1]), 0.12);
    shared.mesh.validate();
    expect(shared.mesh.boundaryEdgeCount).toBe(0);
    expect(shared.faces.length).toBeGreaterThan(0);
    expect(faceBevelEdgeIndices(source, [-1, source.faceCount])).toEqual([]);
  });

  it('generalizes to every edge of a cube with vertex caps', () => {
    const source = createCubeMesh(2);
    const all = Array.from({ length: source.edgeCount }, (_, edge) => edge);
    const result = bevelEdges(source, all, 0.18);
    result.mesh.validate();
    expect(result.mesh.boundaryEdgeCount).toBe(0);
    expect(result.mesh.faceCount).toBe(26);
    expect(result.mesh.vertexCount).toBe(24);
    expect(result.faces).toHaveLength(20);
    const volume = signedVolume(result.mesh);
    expect(volume).toBeGreaterThan(7);
    expect(volume).toBeLessThan(8);
  });

  it('bevels connected edges with arbitrary valence endpoints', () => {
    const source = createCubeMesh(2);
    const result = bevelEdges(source, [0, 1], 0.12);
    result.mesh.validate();
    expect(result.mesh.boundaryEdgeCount).toBe(0);
    expect(result.faces).toHaveLength(2);
  });

  it('keeps the single-edge result compatible', () => {
    const source = createCubeMesh(2);
    const result = bevelEdges(source, [0], 0.25);
    result.mesh.validate();
    expect(result.mesh.faceCount).toBe(source.faceCount + 1);
    expect(result.mesh.vertexCount).toBe(source.vertexCount + 2);
    expect(result.mesh.boundaryEdgeCount).toBe(0);
    const volume = signedVolume(result.mesh);
    expect(volume).toBeGreaterThan(7);
    expect(volume).toBeLessThan(8);
  });

  it('bevels every cube edge independently', () => {
    const source = createCubeMesh(2);
    for (let edge = 0; edge < source.edgeCount; edge += 1) {
      const result = bevelEdge(source, edge, 0.12);
      result.mesh.validate();
      expect(result.mesh.boundaryEdgeCount).toBe(0);
    }
  });

  it('bevels an edge at higher-valence endpoints', () => {
    const source = createQuadSphereMesh(1.25, 2);
    const degree = (vertex: number): number => {
      const start = source.vertexOut[vertex];
      let current = start;
      let count = 0;
      do {
        count += 1;
        let previous = current;
        while (source.heNext[previous] !== current) {
          previous = source.heNext[previous];
        }
        current = source.heTwin[previous];
      } while (current !== start && count <= source.halfEdgeCount);
      return count;
    };
    let target = -1;
    for (let edge = 0; edge < source.edgeCount; edge += 1) {
      const halfEdge = source.edgeHalfEdge[edge];
      const a = source.heOrigin[halfEdge];
      const b = source.heOrigin[source.heNext[halfEdge]];
      if (degree(a) > 3 && degree(b) > 3) {
        target = edge;
        break;
      }
    }
    expect(target).toBeGreaterThanOrEqual(0);
    const result = bevelEdges(source, [target], 0.08);
    result.mesh.validate();
    expect(result.mesh.boundaryEdgeCount).toBe(0);
    expect(result.faces.length).toBeGreaterThanOrEqual(1);
  });

  it('preserves seams on surviving and shortened edges', () => {
    const source = createCubeMesh(2);
    const edgeHalf = source.edgeHalfEdge[0];
    const start = source.heOrigin[edgeHalf];
    const end = source.heOrigin[source.heNext[edgeHalf]];
    let adjacent = -1;
    let far = -1;
    for (let edge = 1; edge < source.edgeCount; edge += 1) {
      const half = source.edgeHalfEdge[edge];
      const a = source.heOrigin[half];
      const b = source.heOrigin[source.heNext[half]];
      if (a === start || a === end || b === start || b === end) {
        if (adjacent < 0) adjacent = edge;
      } else if (far < 0) {
        far = edge;
      }
    }
    expect(adjacent).toBeGreaterThanOrEqual(0);
    expect(far).toBeGreaterThanOrEqual(0);
    source.setEdgeSeam(adjacent, true);
    source.setEdgeSeam(far, true);
    const result = bevelEdges(source, [0], 0.25).mesh;
    let seams = 0;
    for (let edge = 0; edge < result.edgeCount; edge += 1) {
      if (result.isEdgeSeam(edge)) seams += 1;
    }
    expect(seams).toBe(2);
  });

  it('propagates a beveled seam edge to both chamfer boundaries', () => {
    const source = createCubeMesh(2);
    source.setEdgeSeam(0, true);
    const result = bevelEdges(source, [0], 0.25).mesh;
    let seams = 0;
    for (let edge = 0; edge < result.edgeCount; edge += 1) {
      if (result.isEdgeSeam(edge)) seams += 1;
    }
    expect(seams).toBe(2);
  });

  it('preserves seams through a face bevel', () => {
    const source = createCubeMesh(2);
    const faceEdges = faceBevelEdgeIndices(source, [0]);
    const beveledSeam = faceEdges[0];
    const untouchedSeam = Array.from(
      { length: source.edgeCount },
      (_, edge) => edge
    ).find((edge) => !faceEdges.includes(edge));
    expect(untouchedSeam).toBeGreaterThanOrEqual(0);
    source.setEdgeSeam(beveledSeam, true);
    source.setEdgeSeam(untouchedSeam as number, true);
    const result = bevelEdges(source, faceEdges, 0.18).mesh;
    let seams = 0;
    for (let edge = 0; edge < result.edgeCount; edge += 1) {
      if (result.isEdgeSeam(edge)) seams += 1;
    }
    // The beveled seam becomes both long chamfer boundaries; the untouched
    // seam survives on its shortened edge.
    expect(seams).toBe(3);
  });

  it('preserves an unselected seam shortened at both endpoints', () => {
    const source = HalfEdgeMesh.fromPolygons([
      {
        material: 0,
        corners: [
          { position: [0, 0, 0], uv: [0, 0] },
          { position: [0, 1, 0], uv: [1, 0] },
          { position: [1, 0, 0], uv: [0, 1] }
        ]
      },
      {
        material: 0,
        corners: [
          { position: [0, 0, 0], uv: [0, 0] },
          { position: [1, 0, 0], uv: [1, 0] },
          { position: [0, 0, 1], uv: [0, 1] }
        ]
      },
      {
        material: 0,
        corners: [
          { position: [0, 0, 0], uv: [0, 0] },
          { position: [0, 0, 1], uv: [1, 0] },
          { position: [0, 1, 0], uv: [0, 1] }
        ]
      },
      {
        material: 0,
        corners: [
          { position: [1, 0, 0], uv: [0, 0] },
          { position: [0, 1, 0], uv: [1, 0] },
          { position: [0, 0, 1], uv: [0, 1] }
        ]
      }
    ]);
    const vertexAt = (x: number, y: number, z: number): number => {
      for (let vertex = 0; vertex < source.vertexCount; vertex += 1) {
        const p = source.getVertexPosition(vertex);
        if (p[0] === x && p[1] === y && p[2] === z) {
          return vertex;
        }
      }
      return -1;
    };
    const edgeBetween = (a: number, b: number): number => {
      for (let edge = 0; edge < source.edgeCount; edge += 1) {
        const half = source.edgeHalfEdge[edge];
        const from = source.heOrigin[half];
        const to = source.heOrigin[source.heNext[half]];
        if ((from === a && to === b) || (from === b && to === a)) {
          return edge;
        }
      }
      return -1;
    };
    const a = vertexAt(0, 0, 0);
    const b = vertexAt(1, 0, 0);
    const c = vertexAt(0, 1, 0);
    const ab = edgeBetween(a, b);
    const ac = edgeBetween(a, c);
    const bc = edgeBetween(b, c);
    expect(ab).toBeGreaterThanOrEqual(0);
    expect(ac).toBeGreaterThanOrEqual(0);
    expect(bc).toBeGreaterThanOrEqual(0);
    source.setEdgeSeam(bc, true);
    const result = bevelEdges(source, [ab, ac], 0.05).mesh;
    let seams = 0;
    for (let edge = 0; edge < result.edgeCount; edge += 1) {
      if (result.isEdgeSeam(edge)) seams += 1;
    }
    expect(seams).toBe(1);
  });

  it('keeps every face-bevel seam as two chamfer boundaries', () => {
    const source = createCubeMesh(2);
    const faceEdges = faceBevelEdgeIndices(source, [0]);
    for (const edge of faceEdges) {
      source.setEdgeSeam(edge, true);
    }
    const result = bevelEdges(source, faceEdges, 0.18).mesh;
    let seams = 0;
    for (let edge = 0; edge < result.edgeCount; edge += 1) {
      if (result.isEdgeSeam(edge)) seams += 1;
    }
    expect(seams).toBe(8);
  });

  it('conserves one seam for every single-edge bevel pairing', () => {
    const base = createCubeMesh(2);
    for (let beveled = 0; beveled < base.edgeCount; beveled += 1) {
      for (let seam = 0; seam < base.edgeCount; seam += 1) {
        const source = createCubeMesh(2);
        source.setEdgeSeam(seam, true);
        const result = bevelEdges(source, [beveled], 0.1).mesh;
        let seams = 0;
        for (let edge = 0; edge < result.edgeCount; edge += 1) {
          if (result.isEdgeSeam(edge)) seams += 1;
        }
        expect(seams, `bevel ${beveled}, seam ${seam}`).toBe(
          seam === beveled ? 2 : 1
        );
      }
    }
  });

  it('rejects boundary edges and excessive amounts', () => {
    const cube = createCubeMesh(2);
    expect(() => bevelEdge(cube, 0, 0)).toThrow(/positive/);
    expect(() => bevelEdge(cube, 0, 10)).toThrow(/too large/);
    const grid = createGridMesh(4, 4);
    expect(() => bevelEdge(grid, 0, 0.1)).toThrow(/interior/);
  });
});
