import { describe, expect, it } from 'vitest';
import { Matrix4 } from 'three';
import { createGridMesh } from '../geometry/primitives';
import {
  proportionalFalloffWeight,
  proportionalInfluence
} from './proportionalEditing';

function vertexAt(
  mesh: ReturnType<typeof createGridMesh>,
  x: number,
  y: number
): number {
  for (let vertex = 0; vertex < mesh.vertexCount; vertex += 1) {
    const position = mesh.getVertexPosition(vertex);
    if (Math.abs(position[0] - x) < 1e-6 && Math.abs(position[1] - y) < 1e-6) {
      return vertex;
    }
  }
  throw new Error(`No vertex at ${x}, ${y}`);
}

describe('proportional editing weights', () => {
  it('uses smooth, linear, and sharp falloff curves', () => {
    expect(proportionalFalloffWeight(0.25, 'smooth')).toBeCloseTo(0.15625);
    expect(proportionalFalloffWeight(0.25, 'linear')).toBeCloseTo(0.25);
    expect(proportionalFalloffWeight(0.25, 'sharp')).toBeCloseTo(0.0625);
    expect(proportionalFalloffWeight(-1, 'linear')).toBe(0);
    expect(proportionalFalloffWeight(2, 'linear')).toBe(1);
  });

  it('uses the nearest selected vertex within the straight-line radius', () => {
    const mesh = createGridMesh(4, 4);
    const center = vertexAt(mesh, 0, 0);
    const influence = proportionalInfluence(
      mesh,
      [center],
      1.5,
      'linear',
      false
    );
    expect(influence.vertices).toHaveLength(9);
    expect(influence.weights[influence.vertices.indexOf(center)]).toBe(1);
    const edgeNeighbor = influence.vertices.indexOf(vertexAt(mesh, 1, 0));
    const diagonal = influence.vertices.indexOf(vertexAt(mesh, 1, 1));
    expect(influence.weights[edgeNeighbor]).toBeCloseTo(1 - 1 / 1.5);
    expect(influence.weights[diagonal]).toBeCloseTo(1 - Math.SQRT2 / 1.5);
  });

  it('uses edge-path distance when connected-only is enabled', () => {
    const mesh = createGridMesh(4, 4);
    const center = vertexAt(mesh, 0, 0);
    const influence = proportionalInfluence(
      mesh,
      [center],
      1.5,
      'linear',
      true
    );
    expect(influence.vertices).toHaveLength(5);
    expect(influence.weights[influence.vertices.indexOf(vertexAt(mesh, 1, 1))])
      .toBeUndefined();
    expect(
      influence.weights[influence.vertices.indexOf(vertexAt(mesh, 1, 0))]
    ).toBeCloseTo(1 - 1 / 1.5);
  });

  it('keeps selected vertices at full weight when the radius is zero', () => {
    const mesh = createGridMesh(4, 4);
    const center = vertexAt(mesh, 0, 0);
    expect(
      proportionalInfluence(mesh, [center], 0, 'smooth', false)
    ).toEqual({ vertices: [center], weights: [1] });
  });

  it('measures the radius in world space when a node is scaled', () => {
    const mesh = createGridMesh(4, 4);
    const center = vertexAt(mesh, 0, 0);
    const influence = proportionalInfluence(
      mesh,
      [center],
      3,
      'linear',
      false,
      new Matrix4().makeScale(2, 2, 2)
    );
    expect(influence.vertices).toHaveLength(9);
    expect(
      influence.weights[influence.vertices.indexOf(vertexAt(mesh, 1, 0))]
    ).toBeCloseTo(1 - 2 / 3);
  });
});
