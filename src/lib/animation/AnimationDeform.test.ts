import { describe, expect, it } from 'vitest';
import { createPrimitiveMesh } from '../geometry/primitives';
import {
  applyDeformToMesh,
  DeformTrack,
  NEUTRAL_DEFORM
} from './AnimationDeform';

describe('animation deformation', () => {
  it('interpolates keyed deformation values', () => {
    const track = new DeformTrack('node-1', 'z', 'deform-1');
    track.setKey(0, { ...NEUTRAL_DEFORM, twist: 0, stretch: 1 });
    track.setKey(10, { ...NEUTRAL_DEFORM, twist: 90, stretch: 2 });
    const middle = track.evaluate(5);
    expect(middle?.twist).toBeCloseTo(45);
    expect(middle?.stretch).toBeCloseTo(1.5);
    track.setKey(20, { ...NEUTRAL_DEFORM, twist: 0, stretch: 1 });
    track.setKey(10, { ...NEUTRAL_DEFORM, twist: 90, stretch: 2 }, 'step');
    expect(track.evaluate(15)?.twist).toBe(90);
  });

  it('leaves neutral meshes untouched and deforms non-neutral meshes', () => {
    const mesh = createPrimitiveMesh('cube');
    expect(applyDeformToMesh(mesh, 'z', NEUTRAL_DEFORM)).toBe(mesh);
    const twisted = applyDeformToMesh(mesh, 'z', {
      ...NEUTRAL_DEFORM,
      twist: 45,
      stretch: 1.5
    });
    expect(twisted.vertexCount).toBe(mesh.vertexCount);
    expect(Array.from(twisted.positions)).not.toEqual(Array.from(mesh.positions));
  });

  it('round-trips track snapshots', () => {
    const track = new DeformTrack('node-1', 'x', 'deform-1');
    track.setKey(4, { twist: 12, stretch: 1.2, bend: -8, taper: 0.8 }, 'step');
    const restored = DeformTrack.fromSnapshot(track.snapshot());
    expect(restored.axis).toBe('x');
    expect(restored.evaluate(4)).toEqual({
      twist: 12,
      stretch: 1.2,
      bend: -8,
      taper: 0.8
    });
  });
});
