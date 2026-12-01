import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { CameraRig } from './CameraRig';

describe('CameraRig projection modes', () => {
  it('preserves framing while switching to orthographic', () => {
    const rig = new CameraRig();
    rig.setAspect(2);
    const before = rig.getPosition();
    rig.setProjection('orthographic');
    expect(rig.mode).toBe('orthographic');
    expect(rig.camera).toBe(rig.orthographic);
    expect(rig.getPosition().distanceTo(before)).toBeLessThan(1e-9);
    expect(rig.orthographic.right - rig.orthographic.left).toBeGreaterThan(
      rig.orthographic.top - rig.orthographic.bottom
    );
  });

  it('updates the orthographic frustum on zoom and aspect changes', () => {
    const rig = new CameraRig();
    rig.setAspect(1);
    rig.setProjection('orthographic');
    const height = rig.orthographic.top - rig.orthographic.bottom;
    rig.zoom(0.5);
    expect(rig.orthographic.top - rig.orthographic.bottom).toBeCloseTo(
      height * 0.5,
      5
    );
    rig.setAspect(2);
    expect(rig.orthographic.right - rig.orthographic.left).toBeCloseTo(
      (rig.orthographic.top - rig.orthographic.bottom) * 2,
      5
    );
  });

  it('pans and frames with orthographic world units', () => {
    const rig = new CameraRig();
    rig.setAspect(1);
    rig.setViewportHeight(1000);
    rig.setProjection('orthographic');
    const target = rig.getTarget(new Vector3());
    rig.pan(100, 0);
    expect(rig.getTarget().distanceTo(target)).toBeGreaterThan(0);
    rig.frame({
      isEmpty: () => false,
      getCenter: (out: Vector3) => out.set(0, 0, 0),
      getBoundingSphere: (out: { radius: number; center: Vector3 }) => {
        out.radius = 2;
        out.center.set(0, 0, 0);
        return out;
      }
    } as never);
    expect(rig.orthographic.top).toBeGreaterThan(0);
  });
});
