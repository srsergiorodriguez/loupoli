import { describe, expect, it } from 'vitest';
import { applyDefaultSeams } from './defaultSeams';
import {
  createConeMesh,
  createCubeMesh,
  createCylinderMesh,
  createDiscMesh,
  createGridMesh,
  createPyramidMesh,
  createQuadSphereMesh,
  createTorusMesh,
  createWedgeMesh,
  defaultPrimitiveParameters
} from './primitives';
import { extractUvCharts } from './uvCharts';
import { unwrapUvCharts } from './lscm';
import { unwrapDefaultPrimitive } from './defaultUvs';

describe('default primitive seams', () => {
  it('cuts a cube into one six-face cross-net chart', () => {
    const cube = createCubeMesh(2);
    applyDefaultSeams(cube, 'cube');
    const charts = extractUvCharts(cube);
    expect(charts).toHaveLength(1);
    expect(charts[0].faces).toHaveLength(6);
    expect(() => unwrapUvCharts(cube, charts)).not.toThrow();
  });

  it('cuts a quadsphere into six patch charts', () => {
    const sphere = createQuadSphereMesh(1.25, 2);
    applyDefaultSeams(sphere, 'quadsphere');
    const charts = extractUvCharts(sphere);
    expect(charts).toHaveLength(6);
    expect(() => unwrapUvCharts(sphere, charts)).not.toThrow();
  });

  it('splits cylinder caps and cuts the side into two strips', () => {
    const cylinder = createCylinderMesh(1, 2, 12);
    applyDefaultSeams(cylinder, 'cylinder');
    const charts = extractUvCharts(cylinder);
    expect(charts).toHaveLength(4);
    expect(() => unwrapUvCharts(cylinder, charts)).not.toThrow();
  });

  it('seams only the grid perimeter and keeps one chart', () => {
    const grid = createGridMesh(4, 4);
    applyDefaultSeams(grid, 'grid');
    expect(extractUvCharts(grid)).toHaveLength(1);
    let boundaryCount = 0;
    for (let edge = 0; edge < grid.edgeCount; edge += 1) {
      const halfEdge = grid.edgeHalfEdge[edge];
      const twin = grid.heTwin[halfEdge];
      const boundary = twin < 0 || grid.heFace[twin] < 0;
      if (boundary) {
        boundaryCount += 1;
        expect(grid.isEdgeSeam(edge)).toBe(true);
      } else {
        expect(grid.isEdgeSeam(edge)).toBe(false);
      }
    }
    expect(boundaryCount).toBeGreaterThan(0);
  });

  it('separates cone caps and splits the side intersection', () => {
    const cone = createConeMesh(1, 2, 12);
    applyDefaultSeams(cone, 'cone', defaultPrimitiveParameters('cone'));
    expect(extractUvCharts(cone)).toHaveLength(3);
    expect(() => unwrapUvCharts(cone, extractUvCharts(cone))).not.toThrow();

    const frustum = createConeMesh(1, 2, 12, 0.5);
    applyDefaultSeams(frustum, 'cone', {
      ...defaultPrimitiveParameters('cone'),
      topRadius: 0.5
    });
    expect(extractUvCharts(frustum)).toHaveLength(4);
    expect(() => unwrapUvCharts(frustum, extractUvCharts(frustum))).not.toThrow();
  });

  it('cuts a torus into one unwrapped chart', () => {
    const torus = createTorusMesh(1, 0.35, 12, 8);
    applyDefaultSeams(torus, 'torus', {
      majorRadius: 1,
      minorRadius: 0.35,
      majorSegments: 12,
      minorSegments: 8
    });
    const charts = extractUvCharts(torus);
    expect(charts).toHaveLength(1);
    expect(unwrapDefaultPrimitive(torus, 'torus')).toBe(true);
  });

  it('keeps a disc as one planar chart and splits wedge and pyramid bands', () => {
    const disc = createDiscMesh(1, 12);
    applyDefaultSeams(disc, 'disc');
    expect(extractUvCharts(disc)).toHaveLength(1);
    expect(() => unwrapUvCharts(disc, extractUvCharts(disc))).not.toThrow();

    const wedge = createWedgeMesh(2, 2, 2);
    applyDefaultSeams(wedge, 'wedge');
    expect(extractUvCharts(wedge)).toHaveLength(4);
    expect(() => unwrapUvCharts(wedge, extractUvCharts(wedge))).not.toThrow();

    const pyramid = createPyramidMesh(2, 2, 2);
    applyDefaultSeams(pyramid, 'pyramid');
    expect(extractUvCharts(pyramid)).toHaveLength(3);
    expect(() => unwrapUvCharts(pyramid, extractUvCharts(pyramid))).not.toThrow();
  });
});
