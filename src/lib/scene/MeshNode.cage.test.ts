import { describe, expect, it } from 'vitest';
import { createCubeMesh } from '../geometry/primitives';
import {
  createModifier,
  evaluateModifiers,
  type GridArrayModifier,
  type MirrorModifier,
  type Modifier,
  type SubdivisionModifier
} from '../geometry/modifiers';
import { MeshNode } from './MeshNode';

function makeNode(modifiers: readonly Modifier[] = []): MeshNode {
  const base = createCubeMesh(1);
  const positions = new Float32Array(base.positions);
  for (let index = 0; index < positions.length; index += 3) {
    positions[index] += 0.8;
  }
  const node = new MeshNode(
    base.withPositions(positions),
    'cube',
    'Cube'
  );
  node.setModifiers(modifiers);
  return node;
}

describe('MeshNode subdivision cage', () => {
  it('uses the geometry modifiers above the first subdivision as the cage', () => {
    const mirror = createModifier('mirror') as MirrorModifier;
    const subdivision = createModifier('subdivision') as SubdivisionModifier;
    const node = makeNode([mirror, subdivision]);
    const cage = node.getSubdivisionCageMesh();

    expect(cage).not.toBeNull();
    expect(cage?.error).toBeNull();
    expect(cage?.modifiersActive).toBe(true);
    const mirrorOnly = evaluateModifiers(node.mesh, [mirror]);
    expect(cage?.mesh.vertexCount).toBe(mirrorOnly.vertexCount);
    expect(cage?.mesh.edgeCount).toBe(mirrorOnly.edgeCount);
    expect(cage?.mesh.faceCount).toBe(mirrorOnly.faceCount);

    const evaluated = node.getEvaluatedMesh();
    expect(evaluated.error).toBeNull();
    expect(evaluated.mesh.faceCount).toBe(
      evaluateModifiers(node.mesh, [mirror, subdivision]).faceCount
    );
    expect(evaluated.mesh.faceCount).toBeGreaterThan(
      cage?.mesh.faceCount ?? 0
    );
  });

  it('maps the generated mirror copies back to every source base vertex', () => {
    const mirror = createModifier('mirror') as MirrorModifier;
    const subdivision = createModifier('subdivision') as SubdivisionModifier;
    const node = makeNode([mirror, subdivision]);
    const cage = node.getSubdivisionCageMesh();
    expect(cage?.provenance).not.toBeNull();

    const counts = new Map<number, number>();
    for (const base of cage?.provenance?.vertexBase ?? []) {
      counts.set(base, (counts.get(base) ?? 0) + 1);
    }
    for (let vertex = 0; vertex < node.mesh.vertexCount; vertex += 1) {
      expect(counts.get(vertex)).toBe(2);
    }
  });

  it('keeps generated array copies in the cage', () => {
    const grid = createModifier('grid-array') as GridArrayModifier;
    const subdivision = createModifier('subdivision') as SubdivisionModifier;
    const node = makeNode([grid, subdivision]);
    const cage = node.getSubdivisionCageMesh();

    expect(cage?.error).toBeNull();
    expect(cage?.mesh.faceCount).toBe(
      evaluateModifiers(node.mesh, [grid]).faceCount
    );
    expect(node.getEvaluatedMesh().mesh.faceCount).toBe(
      evaluateModifiers(node.mesh, [grid, subdivision]).faceCount
    );
  });

  it('stops at the first enabled subdivision and ignores modifiers after it', () => {
    const mirror = createModifier('mirror') as MirrorModifier;
    const subdivision = createModifier('subdivision') as SubdivisionModifier;
    const grid = createModifier('grid-array') as GridArrayModifier;
    const disabled = { ...subdivision, enabled: false };
    const bare = makeNode([subdivision]);
    expect(bare.getSubdivisionCageMesh()?.mesh).toBe(bare.mesh);
    expect(bare.getSubdivisionCageMesh()?.modifiersActive).toBe(false);

    const node = makeNode([mirror, disabled, subdivision, grid]);
    const cage = node.getSubdivisionCageMesh();
    expect(cage?.error).toBeNull();
    expect(cage?.mesh.faceCount).toBe(
      evaluateModifiers(node.mesh, [mirror]).faceCount
    );
    expect(node.getEvaluatedMesh().mesh.faceCount).toBe(
      evaluateModifiers(node.mesh, [mirror, subdivision, grid]).faceCount
    );
  });

  it('has no cage without an enabled subdivision and caches revisions', () => {
    const mirror = createModifier('mirror') as MirrorModifier;
    const subdivision = createModifier('subdivision') as SubdivisionModifier;
    expect(makeNode().getSubdivisionCageMesh()).toBeNull();
    expect(makeNode([mirror]).getSubdivisionCageMesh()).toBeNull();
    expect(
      makeNode([mirror, { ...subdivision, enabled: false }])
        .getSubdivisionCageMesh()
    ).toBeNull();

    const node = makeNode([mirror, subdivision]);
    const first = node.getSubdivisionCageMesh();
    expect(node.getSubdivisionCageMesh()).toBe(first);

    const position = node.mesh.getVertexPosition(0);
    node.mesh.setVertexPosition(0, [
      position[0] + 0.1,
      position[1],
      position[2]
    ]);
    const afterMesh = node.getSubdivisionCageMesh();
    expect(afterMesh).not.toBe(first);
    expect(afterMesh?.mesh).not.toBe(first?.mesh);

    node.setModifiers([{ ...mirror, axis: 'y' }, subdivision]);
    expect(node.getSubdivisionCageMesh()).not.toBe(afterMesh);
  });
});
