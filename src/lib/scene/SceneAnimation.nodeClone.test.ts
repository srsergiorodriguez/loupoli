import { describe, expect, it } from 'vitest';
import { SceneAnimation } from './SceneAnimation';
import type { NodeTransform } from './MeshNode';
import { createModulator } from './AnimationModulators';

const transform = (x: number): NodeTransform => ({
  position: [x, 0, 0],
  rotation: [0, 0, 0],
  scale: [1, 1, 1]
});

describe('AnimationClip.cloneNodeTracks', () => {
  it('copies transform and shape tracks into every clip with fresh ids', () => {
    const animation = new SceneAnimation();
    const clipA = animation.activeClip;
    animation.ensureTrack('source', 'node').setKey(0, transform(1));
    animation.ensureWeightTrack('source', 'shape-1').setKey(8, 0.75);
    const clipB = animation.createClip('Second');
    clipB.ensureTrack('source', 'node').setKey(4, transform(4));

    animation.cloneNodeTracks('source', 'copy', false);

    expect(animation.clips).toHaveLength(2);
    for (const clip of [clipA, clipB]) {
      const copied = clip.getTrack('copy');
      expect(copied).not.toBeNull();
      expect(copied?.id).not.toBe(clip.getTrack('source')?.id);
    }
    expect(clipA.getWeightTrack('copy', 'shape-1')?.evaluate(8)).toBe(0.75);
    expect(clipB.getWeightTrack('copy', 'shape-1')).toBeNull();
    expect(clipA.getWeightTrack('copy', 'shape-1')?.id).not.toBe(
      clipA.getWeightTrack('source', 'shape-1')?.id
    );
  });

  it('clones mesh-motion tracks and node-targeted modulators', () => {
    const animation = new SceneAnimation();
    const clip = animation.activeClip;
    const mesh = animation.ensureMeshTrack('source');
    const base = new Float32Array([0, 0, 0]);
    const posed = new Float32Array([1, 2, 3]);
    expect(mesh.setPoseKey(0, base, posed)).toBe(true);
    clip.modulators.push(createModulator('lfo', 'node', 'source'));

    animation.cloneNodeTracks('source', 'copy', false);

    expect(clip.getMeshTrack('copy')?.vertexIndices).toEqual([0]);
    expect([...clip.getMeshTrack('copy')?.evaluate(0) ?? []]).toEqual([
      1, 2, 3
    ]);
    expect(
      clip.modulators.some(
        (modulator) =>
          modulator.targetKind === 'node' && modulator.targetId === 'copy'
      )
    ).toBe(true);
  });
});
