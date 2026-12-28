import { describe, expect, it } from 'vitest';
import { createCubeMesh } from '../geometry/primitives';
import {
  createModifier,
  type NoiseDisplaceModifier,
  type WaveModifier
} from '../geometry/modifiers';
import { MeshNode } from './MeshNode';

describe('MeshNode geometry modulation', () => {
  it('applies ephemeral modifier fields without changing the base modifier', () => {
    const wave = createModifier('wave') as WaveModifier;
    const node = new MeshNode(createCubeMesh(1), 'cube', 'Cube');
    node.setModifiers([wave]);
    const before = node.getEvaluatedMesh().mesh.positions.slice();

    expect(
      node.setModifierParameterOverrides(
        new Map([[wave.id, { amplitude: wave.amplitude + 0.5 }]])
      )
    ).toBe(true);
    const changed = node.getEvaluatedMesh().mesh;
    expect(node.modifiers[0]).toEqual(wave);
    expect(Array.from(changed.positions)).not.toEqual(Array.from(before));

    node.setModifierParameterOverrides(null);
    expect(Array.from(node.getEvaluatedMesh().mesh.positions)).toEqual(
      Array.from(before)
    );
  });

  it('uses animation time for Wave evaluation and invalidates the cached mesh', () => {
    const wave: WaveModifier = {
      ...(createModifier('wave') as WaveModifier),
      amplitude: 0.4,
      speed: 1,
      phase: 0.25,
      falloff: 0
    };
    const node = new MeshNode(createCubeMesh(1), 'cube', 'Cube');
    node.setModifiers([wave]);
    const start = Array.from(node.getEvaluatedMesh().mesh.positions);
    expect(node.setModifierEvaluationSeconds(0)).toBe(false);
    expect(node.setModifierEvaluationSeconds(0.125)).toBe(true);
    const later = Array.from(node.getEvaluatedMesh().mesh.positions);
    expect(later).not.toEqual(start);
    node.setModifierEvaluationSeconds(0);
    expect(Array.from(node.getEvaluatedMesh().mesh.positions)).toEqual(start);
  });

  it('supports modulating Noise Displace evolution', () => {
    const noise = createModifier('noise-displace') as NoiseDisplaceModifier;
    const node = new MeshNode(createCubeMesh(1), 'cube', 'Cube');
    node.setModifiers([noise]);
    const before = Array.from(node.getEvaluatedMesh().mesh.positions);
    node.setModifierParameterOverrides(
      new Map([[noise.id, { evolution: 2.5 }]])
    );
    expect(Array.from(node.getEvaluatedMesh().mesh.positions)).not.toEqual(
      before
    );
  });
});
