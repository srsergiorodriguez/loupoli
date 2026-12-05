import { describe, expect, it } from 'vitest';
import { SceneAnimation } from './SceneAnimation';
import type { NodeTransform } from './MeshNode';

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
});
