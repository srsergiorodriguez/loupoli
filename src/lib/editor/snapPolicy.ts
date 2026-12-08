import { snapScalar, snapScaleFactor } from '../render/gizmoMath';
import { snapRotationRadians } from './transformPivot';
import { snapActionAmount } from './actionSnapping';
import type { MeshActionKind } from './types';

/** One session snapshot of the independent snapping increments. */
export interface SnapPolicySettings {
  readonly enabled: boolean;
  readonly worldStep: number;
  readonly uvStep: number;
  readonly rotationStep: number;
  readonly scaleStep: number;
}

/** Resolve one vector with independent world, UV, rotation, scale, and texel snap rules. */
export interface SnapPoint {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/**
 * One pointer-transform snap policy.
 *
 * Grid position uses the world step in 3D, UV position uses the normalized UV
 * step, rotations use degrees, scaling uses its own factor, and texture-space
 * placement rounds to whole texels. Typed numeric values intentionally do not
 * pass through this policy, so exact entry stays exact.
 */
export class SnapPolicy {
  constructor(private readonly settings: SnapPolicySettings) {}

  /** Whether any pointer-driven snapping is active. */
  get enabled(): boolean {
    return this.settings.enabled;
  }

  /** Snap one world-space scalar. */
  world(value: number): number {
    return this.settings.enabled
      ? snapScalar(value, this.settings.worldStep)
      : value;
  }

  /** Snap every component of a world-space point. */
  worldPoint(point: SnapPoint): SnapPoint {
    if (!this.settings.enabled) {
      return point;
    }
    return {
      x: this.world(point.x),
      y: this.world(point.y),
      z: this.world(point.z)
    };
  }

  /** Snap a pointer-driven Action Dock amount. */
  action(kind: MeshActionKind, value: number): number {
    return snapActionAmount(
      kind,
      value,
      this.settings.enabled,
      this.settings.worldStep
    );
  }

  /** Snap one normalized UV component. */
  uv(value: number): number {
    return this.settings.enabled
      ? snapScalar(value, this.settings.uvStep)
      : value;
  }

  /** Snap an angle in radians to the configured degree increment. */
  rotation(radians: number): number {
    return snapRotationRadians(
      radians,
      this.settings.rotationStep,
      this.settings.enabled
    );
  }

  /** Snap a positive scale factor to the configured increment. */
  scale(factor: number): number {
    return snapScaleFactor(
      factor,
      this.settings.scaleStep,
      this.settings.enabled
    );
  }

  /** Snap texture-space placement to whole texels when snapping is active. */
  texel(value: number): number {
    return this.settings.enabled ? snapScalar(value, 1) : value;
  }
}
