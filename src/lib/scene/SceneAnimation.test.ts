import { describe, expect, it } from 'vitest';
import { AnimationClip, AnimationTrack, SceneAnimation } from './SceneAnimation';
import type { NodeTransform } from './MeshNode';

function transform(x: number): NodeTransform {
  return {
    position: [x, 0, 0],
    rotation: [0, 0, 0],
    scale: [1, 1, 1]
  };
}

describe('SceneAnimation', () => {
  it('evaluates linear and step transform keys', () => {
    const animation = new SceneAnimation();
    const track = animation.ensureTrack('node-1', 'node');
    track.setKey(0, transform(0), 'linear');
    track.setKey(10, transform(10), 'linear');
    expect(track.evaluate(5)?.position[0]).toBeCloseTo(5);
    expect(track.evaluate(-2)?.position[0]).toBe(0);
    expect(track.evaluate(20)?.position[0]).toBe(10);
    track.setKey(4, transform(4), 'step');
    expect(track.evaluate(8)?.position[0]).toBe(4);
  });

  it('keys and evaluates transform channels independently', () => {
    const animation = new SceneAnimation();
    const track = animation.ensureTrack('node-1', 'node');
    const fallback: NodeTransform = {
      position: [100, 0, 0],
      rotation: [0, 0, 0],
      scale: [2, 2, 2]
    };
    const start: NodeTransform = {
      position: [0, 0, 0],
      rotation: [0, 0, 0],
      scale: [2, 2, 2]
    };
    const end: NodeTransform = {
      position: [10, 0, 0],
      rotation: [0, 0, 90],
      scale: [2, 2, 2]
    };
    track.setKey(0, start, 'linear', ['position', 'rotation']);
    track.setKey(10, end, 'linear', ['position', 'rotation']);
    const middle = track.evaluate(5, fallback);
    expect(middle?.position[0]).toBeCloseTo(5);
    expect(middle?.rotation[2]).toBeCloseTo(45);
    expect(middle?.scale).toEqual([2, 2, 2]);
    const early = track.evaluate(2, fallback);
    expect(early?.position[0]).toBeCloseTo(2);
    expect(early?.rotation[2]).toBeCloseTo(18);
    expect(early?.scale).toEqual([2, 2, 2]);
    expect(track.keyframes[0].channels).toEqual(['position', 'rotation']);
    expect(track.keyframes[1].channels).toEqual(['position', 'rotation']);
  });

  it('treats legacy keys without channel metadata as full transforms', () => {
    const track = AnimationTrack.fromSnapshot({
      id: 'legacy-track',
      targetId: 'node-1',
      targetKind: 'node',
      keyframes: [
        {
          frame: 0,
          transform: transform(2),
          interpolation: 'linear'
        }
      ]
    });
    expect(track.keyframes[0].channels).toEqual([
      'position',
      'rotation',
      'scale'
    ]);
  });

  it('preserves channels that are not part of a partial key edit', () => {
    const animation = new SceneAnimation();
    const track = animation.ensureTrack('node-1', 'node');
    track.setKey(
      0,
      {
        position: [1, 2, 3],
        rotation: [0, 0, 10],
        scale: [2, 2, 2]
      },
      'linear',
      ['position', 'rotation']
    );
    track.setKey(
      0,
      {
        position: [9, 9, 9],
        rotation: [0, 0, 40],
        scale: [4, 4, 4]
      },
      'linear',
      ['rotation']
    );
    const key = track.keyframes[0];
    expect(key.channels).toEqual(['position', 'rotation']);
    expect(key.transform.position).toEqual([1, 2, 3]);
    expect(key.transform.rotation[2]).toBe(40);
  });

  it('snapshots and restores tracks without sharing transform arrays', () => {
    const animation = new SceneAnimation();
    const track = animation.ensureTrack('group-1', 'group');
    track.setKey(2, transform(2));
    const snapshot = animation.snapshot();
    const restored = SceneAnimation.fromSnapshot(snapshot);
    const key = restored.getTrack('group-1')?.keyframes[0];
    expect(key?.frame).toBe(2);
    if (key) {
      key.transform.position[0] = 9;
      expect(track.keyframes[0].transform.position[0]).toBe(2);
    }
  });

  it('keeps an explicit default mesh pose and expands it when vertices move', () => {
    const animation = new SceneAnimation();
    const track = animation.ensureMeshTrack('node-1');
    const base = new Float32Array(9);
    const posed = base.slice();
    expect(track.setPoseKey(0, base, posed, 'linear')).toBe(true);
    expect(track.keyframes).toHaveLength(1);
    expect(track.keyframes[0].values).toHaveLength(0);
    expect(track.vertexIndices).toEqual([]);

    posed[0] = 1;
    expect(track.setPoseKey(12, base, posed, 'linear')).toBe(true);
    expect(track.vertexIndices).toEqual([0]);
    expect(track.keyframes[0].values).toHaveLength(3);
    expect([...track.keyframes[0].values]).toEqual([0, 0, 0]);
    expect([...track.evaluate(0) ?? []]).toEqual([0, 0, 0]);
    expect([...track.evaluate(12) ?? []]).toEqual([1, 0, 0]);
  });

  it('evaluates and snapshots shape-weight tracks with linear and step keys', () => {
    const animation = new SceneAnimation();
    const track = animation.ensureWeightTrack('node-1', 'shape-1');
    track.setKey(0, 0, 'linear');
    track.setKey(10, 1, 'linear');
    expect(track.evaluate(5)).toBeCloseTo(0.5);
    expect(track.evaluate(10)).toBe(1);
    track.setKey(4, 0.25, 'step');
    expect(track.evaluate(8)).toBe(0.25);
    const snapshot = animation.snapshot();
    const restored = SceneAnimation.fromSnapshot(snapshot);
    expect(restored.getWeightTrack('node-1', 'shape-1')?.keyframes).toHaveLength(3);
    expect(restored.weightTracks).toHaveLength(1);
  });
});

  it('manages independent clips with active state and fresh duplicate ids', () => {
    const animation = new SceneAnimation();
    const first = animation.activeClip;
    const firstTrack = animation.ensureTrack('node-1', 'node');
    firstTrack.setKey(0, transform(1));

    const second = animation.createClip('Walk');
    animation.ensureTrack('node-1', 'node').setKey(12, transform(8));
    expect(animation.activeClipId).toBe(second.id);
    expect(animation.tracks).toHaveLength(1);

    const duplicate = animation.duplicateClip();
    expect(duplicate?.name).toBe('Walk Copy');
    expect(duplicate?.tracks[0].id).not.toBe(second.tracks[0].id);
    expect(duplicate?.tracks[0].keyframes[0].transform.position[0]).toBe(8);

    animation.setActiveClip(first.id);
    expect(animation.startFrame).toBe(first.startFrame);
    const snapshot = animation.snapshot();
    const restored = SceneAnimation.fromSnapshot(snapshot);
    expect(restored.clips.map((clip) => clip.name)).toEqual([
      'Animation 1',
      'Walk',
      'Walk Copy'
    ]);
    expect(restored.activeClipId).toBe(first.id);
    expect(restored.getTrack('node-1')?.keyframes[0].transform.position[0]).toBe(1);

    expect(restored.removeClip(second.id)).toBe(true);
    expect(restored.clips).toHaveLength(2);
  });

  it('migrates a legacy flat animation into a single clip', () => {
    const legacy = SceneAnimation.fromSnapshot({
      fps: 30,
      startFrame: 4,
      endFrame: 20,
      tracks: [
        {
          id: 'track-1',
          targetId: 'group-1',
          targetKind: 'group',
          keyframes: [
            {
              frame: 4,
              transform: transform(3),
              interpolation: 'linear'
            }
          ]
        }
      ],
      weightTracks: []
    });
    expect(legacy.clips).toHaveLength(1);
    expect(legacy.clips[0].id).toBe('clip-1');
    expect(legacy.clips[0].name).toBe('Animation 1');
    expect(legacy.startFrame).toBe(4);
    expect(legacy.endFrame).toBe(20);
    expect(legacy.fps).toBe(30);
    expect(legacy.getTrack('group-1')?.keyframes).toHaveLength(1);
    expect(SceneAnimation.fromSnapshot(legacy.snapshot()).clips).toHaveLength(1);
  });

  it('duplicates texture tracks with fresh track ids', () => {
    const animation = new SceneAnimation();
    const track = animation.ensureTextureTrack('node-1');
    track.setKey(0, 'texture-a');
    track.setKey(8, 'texture-b');
    const copy = animation.duplicateClip();
    expect(copy).not.toBeNull();
    const duplicated = copy?.getTextureTrack('node-1');
    expect(duplicated).not.toBeNull();
    expect(duplicated?.id).not.toBe(track.id);
    expect(duplicated?.keyframes.map((key) => key.textureId)).toEqual([
      'texture-a',
      'texture-b'
    ]);
  });

  it('evaluates Step texture-swap tracks', () => {
    const clip = new AnimationClip('Textures', 'clip-textures');
    const track = clip.ensureTextureTrack('node-1');
    track.setKey(0, 'texture-a');
    track.setKey(12, 'texture-b');
    track.setKey(24, null);
    expect(track.evaluate(0)).toBe('texture-a');
    expect(track.evaluate(6)).toBe('texture-a');
    expect(track.evaluate(12)).toBe('texture-b');
    expect(track.evaluate(20)).toBe('texture-b');
    expect(track.evaluate(24)).toBeNull();
    const restored = AnimationClip.fromSnapshot(clip.snapshot());
    expect(restored.getTextureTrack('node-1')?.keyframes).toHaveLength(3);
    expect(restored.getTextureTrack('node-1')?.evaluate(13)).toBe('texture-b');
  });

  it('evaluates and snapshots camera and light animation tracks', () => {
    const clip = new AnimationClip('Shot', 'clip-shot');
    const camera = clip.ensureCameraTrack('camera-1');
    camera.setKey(0, { position: [0, 0, 4], target: [0, 0, 0], fov: 40 });
    camera.setKey(10, { position: [10, 0, 4], target: [10, 0, 0], fov: 60 });
    expect(camera.evaluate(5)?.position).toEqual([5, 0, 4]);
    expect(camera.evaluate(5)?.fov).toBe(50);
    camera.setInterpolation(0, 'step');
    expect(camera.evaluate(5)?.position).toEqual([0, 0, 4]);

    const light = clip.ensureLightTrack('light-1');
    light.setKey(0, {
      position: [0, 0, 4],
      direction: [0, 0, -1],
      intensity: 1
    });
    light.setKey(10, {
      position: [10, 0, 4],
      direction: [0, 0, -1],
      intensity: 5
    });
    expect(light.evaluate(5)?.position).toEqual([5, 0, 4]);
    expect(light.evaluate(5)?.intensity).toBe(3);

    const restored = AnimationClip.fromSnapshot(clip.snapshot());
    expect(restored.cameraTracks).toHaveLength(1);
    expect(restored.lightTracks).toHaveLength(1);
    expect(restored.getCameraTrack('camera-1')?.evaluate(5)?.fov).toBe(40);
    expect(restored.getLightTrack('light-1')?.evaluate(5)?.intensity).toBe(3);
  });

  it('treats texture-only clips as playable content', () => {
    const animation = new SceneAnimation();
    expect(animation.hasActiveContent()).toBe(false);
    const track = animation.ensureTextureTrack('node-1');
    track.setKey(0, 'texture-a');
    track.setKey(12, 'texture-b');
    expect(animation.hasActiveContent()).toBe(true);
  });

  it('removes texture animation references across clips', () => {
    const animation = new SceneAnimation();
    const first = animation.activeClip;
    first.ensureTextureTrack('node-1').setKey(0, 'texture-a');
    first.ensureTextureTrack('node-2').setKey(0, 'texture-b');
    const second = new AnimationClip('Second', 'clip-second');
    second.ensureTextureTrack('node-1').setKey(4, 'texture-a');
    animation.clips.push(second);
    expect(animation.removeTextureReferences('texture-a')).toBe(2);
    expect(first.getTextureTrack('node-1')).toBeNull();
    expect(first.getTextureTrack('node-2')?.keyframes).toHaveLength(1);
    expect(second.getTextureTrack('node-1')).toBeNull();
    expect(second.textureTracks).toHaveLength(0);
  });

  it('treats an audio-only clip as playable and clears asset references', () => {
    const animation = new SceneAnimation();
    const clip = animation.activeClip;
    clip.audio = {
      assetId: 'audio-1',
      startFrame: 4,
      trimStart: 0.5,
      trimEnd: 4.5,
      gain: 0.75,
      muted: false
    };
    expect(animation.hasActiveContent()).toBe(true);
    const restored = AnimationClip.fromSnapshot(clip.snapshot());
    expect(restored.audio).toEqual(clip.audio);
    expect(restored.snapshot().audio).toEqual(clip.audio);
    expect(animation.removeAudioReferences('audio-1')).toBe(1);
    expect(clip.audio).toBeNull();
    expect(animation.hasActiveContent()).toBe(false);
  });
