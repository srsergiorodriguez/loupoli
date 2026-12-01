import { describe, expect, it } from 'vitest';
import { createCubeMesh } from '../geometry/primitives';
import {
  buildUvTopology,
  meshEdgesForUvCorners,
  pickUvElement,
  selectUvCornersInPolygon
} from './uvElements';
import { computeUvProjection } from './uvView';

const mesh = createCubeMesh(2);
const topology = buildUvTopology(mesh);
const projection = computeUvProjection(mesh, 400, 400);

describe('UV element topology', () => {
  it('derives one chart, four UV points, four overlapping UV edges, and six faces', () => {
    expect(topology.charts).toHaveLength(1);
    expect(topology.vertices).toHaveLength(4);
    expect(topology.edges).toHaveLength(4);
    expect(topology.faces).toHaveLength(6);
    expect(topology.chartCorners[0]).toHaveLength(24);
  });

  it('keeps split UV points distinct within one chart', () => {
    const split = createCubeMesh(2);
    split.setCornerUv(split.faceHalfEdge[0], [2, 2]);
    const splitTopology = buildUvTopology(split);
    expect(splitTopology.charts).toHaveLength(1);
    expect(splitTopology.vertices).toHaveLength(5);
    expect(splitTopology.vertices.some((group) => group.uv[0] === 2)).toBe(true);
  });

  it('maps selected UV edge corners to unique DCEL edges', () => {
    const edge = topology.edges[0];
    const mapped = meshEdgesForUvCorners(mesh, edge.corners);
    expect(mapped.length).toBeGreaterThan(0);
    expect(new Set(mapped).size).toBe(mapped.length);
    expect([...mapped].sort((a, b) => a - b)).toEqual(mapped);
    for (const dcelEdge of mapped) {
      expect(dcelEdge).toBeGreaterThanOrEqual(0);
      expect(dcelEdge).toBeLessThan(mesh.edgeCount);
    }
    expect(meshEdgesForUvCorners(mesh, [-1, mesh.halfEdgeCount])).toEqual([]);
  });

  it('selects all corners inside a full-canvas lasso', () => {
    const polygon = [
      { x: 0, y: 0 },
      { x: 400, y: 0 },
      { x: 400, y: 400 },
      { x: 0, y: 400 }
    ];
    expect(
      selectUvCornersInPolygon(mesh, topology, 'vertex', polygon, projection)
    ).toHaveLength(24);
    expect(
      selectUvCornersInPolygon(mesh, topology, 'island', polygon, projection)
    ).toHaveLength(24);
    expect(
      selectUvCornersInPolygon(mesh, topology, 'face', [], projection)
    ).toHaveLength(0);
  });

  it('selects a face by containment and an island through that face', () => {
    const face = topology.faces[0];
    const points = face.corners.map((corner) =>
      mesh.getCornerUv(corner)
    );
    const center = points.reduce(
      (sum, point) => [sum[0] + point[0], sum[1] + point[1]],
      [0, 0]
    ).map((value) => value / points.length) as [number, number];
    const screen = {
      x: projection.offsetX + center[0] * projection.scale,
      y: projection.height - projection.offsetY - center[1] * projection.scale
    };
    const hit = pickUvElement(
      mesh,
      topology,
      'face',
      screen.x,
      screen.y,
      projection
    );
    expect(hit?.kind).toBe('face');
    expect(hit?.corners.length).toBeGreaterThanOrEqual(3);
    const island = pickUvElement(
      mesh,
      topology,
      'island',
      screen.x,
      screen.y,
      projection
    );
    expect(island?.corners).toHaveLength(24);
  });
});
