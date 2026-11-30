import type { HalfEdgeMesh } from '../geometry/HalfEdgeMesh';

/** Local axis used by twist, stretch, bend, and taper deformation. */
export type DeformAxis = 'x' | 'y' | 'z';

/** Interpolated deformation values. Neutral is 0° twist/bend and 1× stretch/taper. */
export interface DeformValues {
  readonly twist: number;
  readonly stretch: number;
  readonly bend: number;
  readonly taper: number;
}

/** Neutral deformation used when no key or track is active. */
export const NEUTRAL_DEFORM: DeformValues = {
  twist: 0,
  stretch: 1,
  bend: 0,
  taper: 1
};

/** One deformation keyframe with all four animated properties. */
export interface DeformKeyframeSnapshot extends DeformValues {
  readonly frame: number;
  readonly interpolation: 'linear' | 'step';
}

/** Serializable deformation track for one mesh node. */
export interface DeformTrackSnapshot {
  readonly id: string;
  readonly targetId: string;
  readonly axis: DeformAxis;
  readonly keyframes: readonly DeformKeyframeSnapshot[];
}

/** Validate a deformation axis. */
export function normalizeDeformAxis(value: unknown): DeformAxis {
  return value === 'x' || value === 'y' ? value : 'z';
}

/** Validate and clamp one deformation state. */
export function normalizeDeformValues(
  value: Partial<DeformValues>
): DeformValues {
  const finite = (input: unknown, fallback: number): number =>
    typeof input === 'number' && Number.isFinite(input) ? input : fallback;
  return {
    twist: finite(value.twist, 0),
    stretch: Math.max(0.05, Math.min(20, finite(value.stretch, 1))),
    bend: finite(value.bend, 0),
    taper: Math.max(0.05, Math.min(20, finite(value.taper, 1)))
  };
}

/** Whether deformation is the identity. */
export function deformValuesNeutral(values: DeformValues): boolean {
  return (
    Math.abs(values.twist) < 1e-9 &&
    Math.abs(values.bend) < 1e-9 &&
    Math.abs(values.stretch - 1) < 1e-9 &&
    Math.abs(values.taper - 1) < 1e-9
  );
}

function rotateAroundAxis(
  point: [number, number, number],
  center: readonly [number, number, number],
  axisIndex: 0 | 1 | 2,
  angle: number
): void {
  const x = point[axisIndex] - center[axisIndex];
  const u = (axisIndex + 1) % 3;
  const v = (axisIndex + 2) % 3;
  const a = point[u] - center[u];
  const b = point[v] - center[v];
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  point[u] = center[u] + a * cos - b * sin;
  point[v] = center[v] + a * sin + b * cos;
  point[axisIndex] = center[axisIndex] + x;
}

/** Apply one deformation state to a mesh without changing topology or UVs. */
export function applyDeformToMesh(
  mesh: HalfEdgeMesh,
  axis: DeformAxis,
  values: DeformValues
): HalfEdgeMesh {
  if (deformValuesNeutral(values)) {
    return mesh;
  }
  const axisIndex = axis === 'x' ? 0 : axis === 'y' ? 1 : 2;
  const u = (axisIndex + 1) % 3;
  const v = (axisIndex + 2) % 3;
  const bounds = mesh.getBounds();
  const center: [number, number, number] = [
    (bounds.min[0] + bounds.max[0]) / 2,
    (bounds.min[1] + bounds.max[1]) / 2,
    (bounds.min[2] + bounds.max[2]) / 2
  ];
  const span = Math.max(1e-6, bounds.max[axisIndex] - bounds.min[axisIndex]);
  const positions = mesh.positions.slice();
  const twistRadians = (values.twist * Math.PI) / 180;
  const bendRadians = (values.bend * Math.PI) / 180;

  for (let vertex = 0; vertex < mesh.vertexCount; vertex += 1) {
    const offset = vertex * 3;
    const point: [number, number, number] = [
      positions[offset],
      positions[offset + 1],
      positions[offset + 2]
    ];
    const originalAxis = point[axisIndex];
    const t = (originalAxis - center[axisIndex]) / span;

    // Stretch is a simple axis-aligned scale at the object midpoint.
    point[axisIndex] =
      center[axisIndex] + (point[axisIndex] - center[axisIndex]) * values.stretch;

    // Taper scales the two perpendicular coordinates from one end to the other.
    const taperFactor = 1 + (values.taper - 1) * (t + 0.5);
    point[u] = center[u] + (point[u] - center[u]) * taperFactor;
    point[v] = center[v] + (point[v] - center[v]) * taperFactor;

    if (Math.abs(twistRadians) > 1e-9) {
      rotateAroundAxis(point, center, axisIndex, twistRadians * t);
    }

    if (Math.abs(bendRadians) > 1e-9) {
      const radius = span / bendRadians;
      const theta = ((point[u] - center[u]) / span) * bendRadians;
      point[u] = center[u] + Math.sin(theta) * radius;
      point[v] =
        center[v] +
        (1 - Math.cos(theta)) * radius +
        (point[v] - center[v]);
    }

    positions[offset] = point[0];
    positions[offset + 1] = point[1];
    positions[offset + 2] = point[2];
  }
  return mesh.withPositions(positions);
}

let deformTrackSequence = 0;

function createDeformTrackId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  deformTrackSequence += 1;
  return `deform-track-${deformTrackSequence}`;
}

/** One node's keyed twist/stretch/bend/taper animation. */
export class DeformTrack {
  readonly id: string;
  readonly targetId: string;
  private selectedAxis: DeformAxis;
  private frames: DeformKeyframeSnapshot[] = [];

  constructor(
    targetId: string,
    axis: DeformAxis = 'z',
    id = createDeformTrackId()
  ) {
    this.targetId = targetId;
    this.selectedAxis = axis;
    this.id = id;
  }

  /** Restore one track from serialized data. */
  static fromSnapshot(snapshot: DeformTrackSnapshot): DeformTrack {
    const track = new DeformTrack(
      snapshot.targetId,
      normalizeDeformAxis(snapshot.axis),
      snapshot.id
    );
    track.frames = snapshot.keyframes
      .map((key) => ({
        frame: Math.max(0, Math.round(key.frame)),
        ...normalizeDeformValues(key),
        interpolation:
          key.interpolation === 'step'
            ? ('step' as const)
            : ('linear' as const)
      }))
      .sort((a, b) => a.frame - b.frame);
    return track;
  }

  /** Current deformation axis, shared by every key in the track. */
  get axis(): DeformAxis {
    return this.selectedAxis;
  }

  /** Change the axis without invalidating the keyed values. */
  setAxis(axis: DeformAxis): void {
    this.selectedAxis = normalizeDeformAxis(axis);
  }

  /** Ordered read-only keyframes. */
  get keyframes(): readonly DeformKeyframeSnapshot[] {
    return this.frames;
  }

  /** Add or replace all deformation values at one frame. */
  setKey(
    frame: number,
    values: DeformValues,
    interpolation: 'linear' | 'step' = 'linear'
  ): void {
    const key: DeformKeyframeSnapshot = {
      frame: Math.max(0, Math.round(frame)),
      ...normalizeDeformValues(values),
      interpolation
    };
    const existing = this.frames.findIndex((item) => item.frame === key.frame);
    if (existing >= 0) {
      this.frames[existing] = key;
    } else {
      this.frames.push(key);
      this.frames.sort((a, b) => a.frame - b.frame);
    }
  }

  /** Remove one frame key. */
  removeKey(frame: number): void {
    this.frames = this.frames.filter((key) => key.frame !== frame);
  }

  /** Change interpolation on one existing key. */
  setInterpolation(
    frame: number,
    interpolation: 'linear' | 'step'
  ): boolean {
    const key = this.frames.find((item) => item.frame === frame);
    if (!key) {
      return false;
    }
    (key as { interpolation: 'linear' | 'step' }).interpolation = interpolation;
    return true;
  }

  /** Evaluate the interpolated deformation, or null when no key exists. */
  evaluate(frame: number): DeformValues | null {
    if (this.frames.length === 0) {
      return null;
    }
    const clone = (key: DeformKeyframeSnapshot): DeformValues => ({
      twist: key.twist,
      stretch: key.stretch,
      bend: key.bend,
      taper: key.taper
    });
    if (frame <= this.frames[0].frame) {
      return clone(this.frames[0]);
    }
    const last = this.frames[this.frames.length - 1];
    if (frame >= last.frame) {
      return clone(last);
    }
    for (let index = 0; index < this.frames.length - 1; index += 1) {
      const a = this.frames[index];
      const b = this.frames[index + 1];
      if (frame < a.frame || frame > b.frame) {
        continue;
      }
      if (a.interpolation === 'step' || a.frame === b.frame) {
        return clone(a);
      }
      const t = (frame - a.frame) / (b.frame - a.frame);
      return {
        twist: a.twist + (b.twist - a.twist) * t,
        stretch: a.stretch + (b.stretch - a.stretch) * t,
        bend: a.bend + (b.bend - a.bend) * t,
        taper: a.taper + (b.taper - a.taper) * t
      };
    }
    return clone(last);
  }

  /** Detached snapshot for commands, autosave, and saves. */
  snapshot(): DeformTrackSnapshot {
    return {
      id: this.id,
      targetId: this.targetId,
      axis: this.selectedAxis,
      keyframes: this.frames.map((key) => ({ ...key }))
    };
  }
}
