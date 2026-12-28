import type { Vec3 } from '../geometry/HalfEdgeMesh';
import type { NodeTransform } from './MeshNode';
import {
  createModulatorId,
  normalizeModulator,
  type AnimationModulatorSnapshot
} from './AnimationModulators';
import {
  DeformTrack,
  type DeformTrackSnapshot
} from '../animation/AnimationDeform';

/** Documents that can carry transform animation. */
export type AnimationTargetKind = 'node' | 'group';

/** Interpolation applied after a keyframe. */
export type AnimationInterpolation = 'step' | 'linear';

/** Independently keyable parts of a transform. */
export type TransformChannel = 'position' | 'rotation' | 'scale';

/** Canonical channel order used by snapshots and keying sets. */
export const TRANSFORM_CHANNELS: readonly TransformChannel[] = [
  'position',
  'rotation',
  'scale'
];

/** Normalize an unknown channel list, defaulting legacy keys to all channels. */
export function normalizeTransformChannels(value: unknown): TransformChannel[] {
  if (!Array.isArray(value)) {
    return [...TRANSFORM_CHANNELS];
  }
  const seen = new Set<TransformChannel>();
  for (const entry of value) {
    if (entry === 'position' || entry === 'rotation' || entry === 'scale') {
      seen.add(entry);
    }
  }
  if (seen.size === 0) {
    throw new Error('A transform key needs at least one channel.');
  }
  return TRANSFORM_CHANNELS.filter((channel) => seen.has(channel));
}

/** One keyed transform at an integer frame. */
export interface AnimationKeyframe {
  readonly frame: number;
  readonly transform: NodeTransform;
  readonly interpolation: AnimationInterpolation;
  /** Channels written by this key. Missing means all channels for legacy keys. */
  readonly channels?: readonly TransformChannel[];
}

/** One animated target and its ordered keyframes. */
export interface AnimationTrackSnapshot {
  readonly id: string;
  readonly targetId: string;
  readonly targetKind: AnimationTargetKind;
  readonly keyframes: readonly AnimationKeyframe[];
}

/** One keyed shape-key weight at an integer frame. */
export interface ShapeWeightKeyframe {
  readonly frame: number;
  readonly weight: number;
  readonly interpolation: AnimationInterpolation;
}

/** One shape-key weight track. */
export interface ShapeWeightTrackSnapshot {
  readonly id: string;
  readonly targetId: string;
  readonly shapeKeyId: string;
  readonly keyframes: readonly ShapeWeightKeyframe[];
}

/** One keyed texture-asset binding at an integer frame. */
export interface TextureAnimationKeyframeSnapshot {
  readonly frame: number;
  readonly textureId: string | null;
  readonly interpolation: AnimationInterpolation;
}

/** One node's texture-swap animation track. */
export interface TextureAnimationTrackSnapshot {
  readonly id: string;
  readonly targetId: string;
  readonly keyframes: readonly TextureAnimationKeyframeSnapshot[];
}

/** One keyed mesh-motion pose at an integer frame. */
export interface MeshMotionKeyframeSnapshot {
  readonly frame: number;
  /** Flat deltas in `vertexIndices` order, three values per vertex. */
  readonly values: readonly number[];
  readonly interpolation: AnimationInterpolation;
}

/** One node's animated vertex deltas. */
export interface MeshMotionTrackSnapshot {
  readonly id: string;
  readonly targetId: string;
  readonly vertexIndices: readonly number[];
  readonly keyframes: readonly MeshMotionKeyframeSnapshot[];
}

/** One camera pose used by animation. */
export interface CameraPose {
  readonly position: Vec3;
  readonly target: Vec3;
  readonly fov: number;
  readonly projection?: 'perspective' | 'orthographic';
  /** Vertical orthographic view size in scene meters. */
  readonly orthoScale?: number;
}

/** One keyed camera pose. */
export interface CameraAnimationKeyframeSnapshot {
  readonly frame: number;
  readonly position: Vec3;
  readonly target: Vec3;
  readonly fov: number;
  readonly interpolation: AnimationInterpolation;
}

/** One camera animation track. */
export interface CameraAnimationTrackSnapshot {
  readonly id: string;
  readonly targetId: string;
  readonly keyframes: readonly CameraAnimationKeyframeSnapshot[];
}

/** One light pose used by animation. */
export interface LightPose {
  readonly position: Vec3;
  readonly direction: Vec3;
  readonly intensity: number;
}

/** One keyed light pose. */
export interface LightAnimationKeyframeSnapshot {
  readonly frame: number;
  readonly position: Vec3;
  readonly direction: Vec3;
  readonly intensity: number;
  readonly interpolation: AnimationInterpolation;
}

/** One light animation track. */
export interface LightAnimationTrackSnapshot {
  readonly id: string;
  readonly targetId: string;
  readonly keyframes: readonly LightAnimationKeyframeSnapshot[];
}

/** One audio placement attached to an animation clip. */
export interface AudioClipSnapshot {
  readonly assetId: string;
  readonly startFrame: number;
  readonly trimStart: number;
  readonly trimEnd: number;
  readonly gain: number;
  readonly muted: boolean;
}

/** Normalize and clone one clip audio placement. */
export function normalizeAudioClip(
  value: AudioClipSnapshot,
  duration: number
): AudioClipSnapshot {
  if (
    typeof value.assetId !== 'string' ||
    value.assetId.length === 0 ||
    !Number.isFinite(duration) ||
    duration <= 0
  ) {
    throw new Error('Audio clip placement is invalid.');
  }
  const trimStart = Math.max(
    0,
    Math.min(duration, Number.isFinite(value.trimStart) ? value.trimStart : 0)
  );
  const trimEnd = Math.max(
    trimStart + 0.01,
    Math.min(
      duration,
      Number.isFinite(value.trimEnd) ? value.trimEnd : duration
    )
  );
  const gain = Number.isFinite(value.gain)
    ? Math.max(0, Math.min(2, value.gain))
    : 1;
  return {
    assetId: value.assetId,
    startFrame: Number.isInteger(value.startFrame)
      ? Math.max(0, value.startFrame)
      : 0,
    trimStart,
    trimEnd,
    gain,
    muted: value.muted === true
  };
}

/** One independently named animation clip. */
export interface AnimationClipSnapshot {
  readonly id: string;
  readonly name: string;
  readonly startFrame: number;
  readonly endFrame: number;
  readonly tracks: readonly AnimationTrackSnapshot[];
  readonly weightTracks?: readonly ShapeWeightTrackSnapshot[];
  readonly textureTracks?: readonly TextureAnimationTrackSnapshot[];
  readonly meshTracks?: readonly MeshMotionTrackSnapshot[];
  readonly cameraTracks?: readonly CameraAnimationTrackSnapshot[];
  readonly lightTracks?: readonly LightAnimationTrackSnapshot[];
  readonly deformTracks?: readonly DeformTrackSnapshot[];
  readonly modulators?: readonly AnimationModulatorSnapshot[];
  readonly audio?: AudioClipSnapshot | null;
}

/**
 * Complete serializable animation state.
 *
 * Legacy v4 files store a flat start/end/tracks set; v5 stores clips. Decode
 * normalizes both forms, and the encoder always writes clips.
 */
export interface AnimationSnapshot {
  readonly fps: number;
  readonly clips?: readonly AnimationClipSnapshot[];
  readonly activeClipId?: string;
  readonly startFrame?: number;
  readonly endFrame?: number;
  readonly tracks?: readonly AnimationTrackSnapshot[];
  readonly weightTracks?: readonly ShapeWeightTrackSnapshot[];
}

let nextTrackNumber = 1;
let nextWeightTrackNumber = 1;
let nextTextureTrackNumber = 1;
let nextClipNumber = 1;
let nextMeshTrackNumber = 1;
let nextCameraTrackNumber = 1;
let nextLightTrackNumber = 1;

/** Create a stable animation track id. */
export function createAnimationTrackId(): string {
  const id = `track-${nextTrackNumber}`;
  nextTrackNumber += 1;
  return id;
}

/** Create a stable shape-weight track id. */
export function createShapeWeightTrackId(): string {
  const id = `weight-track-${nextWeightTrackNumber}`;
  nextWeightTrackNumber += 1;
  return id;
}

/** Create a stable texture animation track id. */
export function createTextureAnimationTrackId(): string {
  const id = `texture-track-${nextTextureTrackNumber}`;
  nextTextureTrackNumber += 1;
  return id;
}

/** Create a stable animation clip id. */
export function createAnimationClipId(): string {
  const id = `clip-${nextClipNumber}`;
  nextClipNumber += 1;
  return id;
}

/** Create a stable camera animation track id. */
export function createCameraAnimationTrackId(): string {
  const id = `camera-track-${nextCameraTrackNumber}`;
  nextCameraTrackNumber += 1;
  return id;
}

/** Create a stable light animation track id. */
export function createLightAnimationTrackId(): string {
  const id = `light-track-${nextLightTrackNumber}`;
  nextLightTrackNumber += 1;
  return id;
}

/** Create a stable mesh-motion track id. */
export function createMeshMotionTrackId(): string {
  const id = `mesh-track-${nextMeshTrackNumber}`;
  nextMeshTrackNumber += 1;
  return id;
}

function cloneVec3(value: readonly [number, number, number]): [number, number, number] {
  return [value[0], value[1], value[2]];
}

/** Copy a transform so keyframes never share mutable arrays. */
export function cloneAnimationTransform(transform: NodeTransform): NodeTransform {
  return {
    position: cloneVec3(transform.position),
    rotation: cloneVec3(transform.rotation),
    scale: cloneVec3(transform.scale)
  };
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function interpolateTransform(
  a: NodeTransform,
  b: NodeTransform,
  t: number
): NodeTransform {
  return {
    position: [
      lerp(a.position[0], b.position[0], t),
      lerp(a.position[1], b.position[1], t),
      lerp(a.position[2], b.position[2], t)
    ],
    rotation: [
      lerp(a.rotation[0], b.rotation[0], t),
      lerp(a.rotation[1], b.rotation[1], t),
      lerp(a.rotation[2], b.rotation[2], t)
    ],
    scale: [
      lerp(a.scale[0], b.scale[0], t),
      lerp(a.scale[1], b.scale[1], t),
      lerp(a.scale[2], b.scale[2], t)
    ]
  };
}

/** One target's ordered transform keys. */
export class AnimationTrack {
  readonly id: string;
  readonly targetId: string;
  readonly targetKind: AnimationTargetKind;
  private frames: AnimationKeyframe[] = [];

  constructor(
    targetId: string,
    targetKind: AnimationTargetKind,
    id = createAnimationTrackId()
  ) {
    this.id = id;
    this.targetId = targetId;
    this.targetKind = targetKind;
  }

  /** Restore one track from serialized data. */
  static fromSnapshot(snapshot: AnimationTrackSnapshot): AnimationTrack {
    const track = new AnimationTrack(
      snapshot.targetId,
      snapshot.targetKind,
      snapshot.id
    );
    track.frames = snapshot.keyframes
      .map((key) => ({
        frame: key.frame,
        transform: cloneAnimationTransform(key.transform),
        interpolation: key.interpolation,
        channels: normalizeTransformChannels(key.channels)
      }))
      .sort((a, b) => a.frame - b.frame);
    return track;
  }

  /** Ordered read-only keys. */
  get keyframes(): readonly AnimationKeyframe[] {
    return this.frames;
  }

  /** Add or replace the key at one frame. */
  setKey(
    frame: number,
    transform: NodeTransform,
    interpolation: AnimationInterpolation = 'linear',
    channels: readonly TransformChannel[] = TRANSFORM_CHANNELS
  ): void {
    const nextChannels = normalizeTransformChannels(channels);
    const nextSet = new Set(nextChannels);
    const existing = this.frames.findIndex((item) => item.frame === frame);
    let mergedTransform = cloneAnimationTransform(transform);
    let mergedChannels = nextSet;
    if (existing >= 0) {
      const previous = this.frames[existing];
      const previousChannels = normalizeTransformChannels(previous.channels);
      mergedChannels = new Set([...previousChannels, ...nextChannels]);
      // Preserve channels not included in this edit so a rotation key does not
      // silently overwrite a previously keyed position at the same frame.
      for (const channel of previousChannels) {
        if (!nextSet.has(channel)) {
          mergedTransform[channel] = previous.transform[channel].slice() as Vec3;
        }
      }
    }
    const key: AnimationKeyframe = {
      frame,
      transform: mergedTransform,
      interpolation,
      channels: TRANSFORM_CHANNELS.filter((channel) =>
        mergedChannels.has(channel)
      )
    };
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

  /** Evaluate the pose at a frame with clamping at either end. */
  evaluate(
    frame: number,
    fallback?: NodeTransform
  ): NodeTransform | null {
    if (this.frames.length === 0) {
      return null;
    }
    const allChannels = this.frames.every(
      (key) =>
        normalizeTransformChannels(key.channels).length ===
        TRANSFORM_CHANNELS.length
    );
    if (allChannels) {
      if (frame <= this.frames[0].frame) {
        return cloneAnimationTransform(this.frames[0].transform);
      }
      const last = this.frames[this.frames.length - 1];
      if (frame >= last.frame) {
        return cloneAnimationTransform(last.transform);
      }
      for (let i = 0; i < this.frames.length - 1; i += 1) {
        const a = this.frames[i];
        const b = this.frames[i + 1];
        if (frame >= a.frame && frame <= b.frame) {
          if (a.interpolation === 'step' || b.frame === a.frame) {
            return cloneAnimationTransform(a.transform);
          }
          const t = (frame - a.frame) / (b.frame - a.frame);
          return interpolateTransform(a.transform, b.transform, t);
        }
      }
      return cloneAnimationTransform(last.transform);
    }
    const result = cloneAnimationTransform(
      fallback ?? this.frames[0].transform
    );
    for (const channel of TRANSFORM_CHANNELS) {
      const keys = this.frames.filter((key) =>
        normalizeTransformChannels(key.channels).includes(channel)
      );
      if (keys.length === 0) {
        result[channel] = result[channel].slice() as Vec3;
        continue;
      }
      if (frame <= keys[0].frame) {
        result[channel] = keys[0].transform[channel].slice() as Vec3;
        continue;
      }
      const last = keys[keys.length - 1];
      if (frame >= last.frame) {
        result[channel] = last.transform[channel].slice() as Vec3;
        continue;
      }
      let value = result[channel].slice() as Vec3;
      for (let i = 0; i < keys.length - 1; i += 1) {
        const a = keys[i];
        const b = keys[i + 1];
        if (frame >= a.frame && frame <= b.frame) {
          if (a.interpolation === 'step' || b.frame === a.frame) {
            value = a.transform[channel].slice() as Vec3;
          } else {
            const t = (frame - a.frame) / (b.frame - a.frame);
            const interpolated = interpolateTransform(
              a.transform,
              b.transform,
              t
            );
            value = interpolated[channel].slice() as Vec3;
          }
          break;
        }
      }
      result[channel] = value;
    }
    return result;
  }

  /** Detached snapshot for commands, journal patches, and saves. */
  snapshot(): AnimationTrackSnapshot {
    return {
      id: this.id,
      targetId: this.targetId,
      targetKind: this.targetKind,
      keyframes: this.frames.map((key) => ({
        frame: key.frame,
        transform: cloneAnimationTransform(key.transform),
        interpolation: key.interpolation,
        channels: normalizeTransformChannels(key.channels)
      }))
    };
  }
}

/** One shape key's animated weight track. */
export class ShapeWeightTrack {
  readonly id: string;
  readonly targetId: string;
  readonly shapeKeyId: string;
  private frames: ShapeWeightKeyframe[] = [];

  constructor(
    targetId: string,
    shapeKeyId: string,
    id = createShapeWeightTrackId()
  ) {
    this.targetId = targetId;
    this.shapeKeyId = shapeKeyId;
    this.id = id;
  }

  /** Restore one track from serialized data. */
  static fromSnapshot(snapshot: ShapeWeightTrackSnapshot): ShapeWeightTrack {
    const track = new ShapeWeightTrack(
      snapshot.targetId,
      snapshot.shapeKeyId,
      snapshot.id
    );
    track.frames = snapshot.keyframes
      .map((key) => ({
        frame: key.frame,
        weight: Math.max(0, Math.min(1, key.weight)),
        interpolation: key.interpolation
      }))
      .sort((a, b) => a.frame - b.frame);
    return track;
  }

  /** Ordered read-only keys. */
  get keyframes(): readonly ShapeWeightKeyframe[] {
    return this.frames;
  }

  /** Add or replace the key at one frame. */
  setKey(
    frame: number,
    weight: number,
    interpolation: AnimationInterpolation = 'linear'
  ): void {
    const key: ShapeWeightKeyframe = {
      frame,
      weight: Math.max(0, Math.min(1, weight)),
      interpolation
    };
    const existing = this.frames.findIndex((item) => item.frame === frame);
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

  /** Evaluate the weight at a frame with clamping at either end. */
  evaluate(frame: number): number | null {
    if (this.frames.length === 0) {
      return null;
    }
    if (frame <= this.frames[0].frame) {
      return this.frames[0].weight;
    }
    const last = this.frames[this.frames.length - 1];
    if (frame >= last.frame) {
      return last.weight;
    }
    for (let i = 0; i < this.frames.length - 1; i += 1) {
      const a = this.frames[i];
      const b = this.frames[i + 1];
      if (frame >= a.frame && frame <= b.frame) {
        if (a.interpolation === 'step' || b.frame === a.frame) {
          return a.weight;
        }
        const t = (frame - a.frame) / (b.frame - a.frame);
        return a.weight + (b.weight - a.weight) * t;
      }
    }
    return last.weight;
  }

  /** Detached snapshot for commands, journal patches, and saves. */
  snapshot(): ShapeWeightTrackSnapshot {
    return {
      id: this.id,
      targetId: this.targetId,
      shapeKeyId: this.shapeKeyId,
      keyframes: this.frames.map((key) => ({ ...key }))
    };
  }
}

/** One node's Step-interpolated texture-asset swaps. */
export class TextureAnimationTrack {
  readonly id: string;
  readonly targetId: string;
  private frames: TextureAnimationKeyframeSnapshot[] = [];

  constructor(targetId: string, id = createTextureAnimationTrackId()) {
    this.targetId = targetId;
    this.id = id;
  }

  /** Restore a track from serialized data. */
  static fromSnapshot(
    snapshot: TextureAnimationTrackSnapshot
  ): TextureAnimationTrack {
    const track = new TextureAnimationTrack(snapshot.targetId, snapshot.id);
    track.frames = snapshot.keyframes
      .map((key) => ({
        frame: key.frame,
        textureId: key.textureId,
        interpolation: 'step' as const
      }))
      .sort((a, b) => a.frame - b.frame);
    return track;
  }

  /** Ordered read-only keys. */
  get keyframes(): readonly TextureAnimationKeyframeSnapshot[] {
    return this.frames;
  }

  /** Add or replace the texture held from one frame onward. */
  setKey(
    frame: number,
    textureId: string | null,
    interpolation: AnimationInterpolation = 'step'
  ): void {
    void interpolation;
    const key: TextureAnimationKeyframeSnapshot = {
      frame: Math.round(frame),
      textureId,
      interpolation: 'step'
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

  /** Return the held texture at a frame; null is a valid unassigned key. */
  evaluate(frame: number): string | null {
    if (this.frames.length === 0) {
      return null;
    }
    let active = this.frames[0];
    for (const key of this.frames) {
      if (key.frame > frame) {
        break;
      }
      active = key;
    }
    return active.textureId;
  }

  /** Detached snapshot for commands, journal patches, and saves. */
  snapshot(): TextureAnimationTrackSnapshot {
    return {
      id: this.id,
      targetId: this.targetId,
      keyframes: this.frames.map((key) => ({ ...key }))
    };
  }
}

/** One node's sparse, interpolated vertex-position animation. */
export class MeshMotionTrack {
  readonly id: string;
  readonly targetId: string;
  private indices: number[] = [];
  private frames: {
    frame: number;
    values: Float32Array;
    interpolation: AnimationInterpolation;
  }[] = [];

  constructor(targetId: string, id = createMeshMotionTrackId()) {
    this.targetId = targetId;
    this.id = id;
  }

  /** Restore a track from serialized vertex indices and delta arrays. */
  static fromSnapshot(snapshot: MeshMotionTrackSnapshot): MeshMotionTrack {
    const track = new MeshMotionTrack(snapshot.targetId, snapshot.id);
    track.indices = [...snapshot.vertexIndices].sort((a, b) => a - b);
    const expected = track.indices.length * 3;
    track.frames = snapshot.keyframes
      .map((key) => {
        if (key.values.length !== expected) {
          throw new Error('Mesh-motion keyframe has the wrong value count.');
        }
        return {
          frame: key.frame,
          values: new Float32Array(key.values),
          interpolation: key.interpolation
        };
      })
      .sort((a, b) => a.frame - b.frame);
    return track;
  }

  /** Stable sorted vertex indices covered by every key. */
  get vertexIndices(): readonly number[] {
    return this.indices;
  }

  /** Ordered read-only keys. */
  get keyframes(): readonly {
    readonly frame: number;
    readonly values: Float32Array;
    readonly interpolation: AnimationInterpolation;
  }[] {
    return this.frames;
  }

  /** Expand every existing pose when a new vertex enters the track. */
  private expandTo(nextIndices: readonly number[]): void {
    const oldPositions = new Map<number, number>();
    this.indices.forEach((vertex, position) => oldPositions.set(vertex, position));
    for (const key of this.frames) {
      const next = new Float32Array(nextIndices.length * 3);
      nextIndices.forEach((vertex, position) => {
        const old = oldPositions.get(vertex);
        if (old === undefined) {
          return;
        }
        next[position * 3] = key.values[old * 3];
        next[position * 3 + 1] = key.values[old * 3 + 1];
        next[position * 3 + 2] = key.values[old * 3 + 2];
      });
      key.values = next;
    }
    this.indices = [...nextIndices];
  }

  /** Merge new vertices into the stable set. */
  private includeVertices(vertices: Iterable<number>): void {
    const union = new Set(this.indices);
    for (const vertex of vertices) {
      union.add(vertex);
    }
    if (union.size === this.indices.length) {
      return;
    }
    this.expandTo([...union].sort((a, b) => a - b));
  }

  /** Insert a full pose, capturing deltas from base to posed positions. */
  setPoseKey(
    frame: number,
    basePositions: Float32Array,
    posedPositions: Float32Array,
    interpolation: AnimationInterpolation = 'linear'
  ): boolean {
    if (basePositions.length !== posedPositions.length) {
      throw new Error('Mesh-motion pose sizes do not match.');
    }
    const values = new Float32Array(basePositions.length);
    const moved: number[] = [];
    for (let vertex = 0; vertex < basePositions.length / 3; vertex += 1) {
      for (let axis = 0; axis < 3; axis += 1) {
        const offset = vertex * 3 + axis;
        const delta = posedPositions[offset] - basePositions[offset];
        values[offset] = delta;
      }
      if (
        Math.abs(values[vertex * 3]) > 1e-6 ||
        Math.abs(values[vertex * 3 + 1]) > 1e-6 ||
        Math.abs(values[vertex * 3 + 2]) > 1e-6
      ) {
        moved.push(vertex);
      }
    }
    this.includeVertices(moved);
    const packed = new Float32Array(this.indices.length * 3);
    this.indices.forEach((vertex, position) => {
      packed[position * 3] = values[vertex * 3];
      packed[position * 3 + 1] = values[vertex * 3 + 1];
      packed[position * 3 + 2] = values[vertex * 3 + 2];
    });
    const key = {
      frame: Math.round(frame),
      values: packed,
      interpolation
    };
    const existing = this.frames.findIndex((item) => item.frame === key.frame);
    if (existing >= 0) {
      this.frames[existing] = key;
    } else {
      this.frames.push(key);
      this.frames.sort((a, b) => a.frame - b.frame);
    }
    return true;
  }

  /** Insert a key from explicit sparse vertex deltas (used by paste). */
  setDeltasKey(
    frame: number,
    deltas: ReadonlyMap<number, readonly [number, number, number]>,
    interpolation: AnimationInterpolation = 'linear'
  ): boolean {
    this.includeVertices(deltas.keys());
    const values = new Float32Array(this.indices.length * 3);
    this.indices.forEach((vertex, position) => {
      const delta = deltas.get(vertex);
      if (delta) {
        values[position * 3] = delta[0];
        values[position * 3 + 1] = delta[1];
        values[position * 3 + 2] = delta[2];
      }
    });
    const key = {
      frame: Math.round(frame),
      values,
      interpolation
    };
    const existing = this.frames.findIndex((item) => item.frame === key.frame);
    if (existing >= 0) {
      this.frames[existing] = key;
    } else {
      this.frames.push(key);
      this.frames.sort((a, b) => a.frame - b.frame);
    }
    return true;
  }

  /** Change the interpolation of one key. */
  setInterpolation(
    frame: number,
    interpolation: AnimationInterpolation
  ): boolean {
    const key = this.frames.find((item) => item.frame === frame);
    if (!key) {
      return false;
    }
    key.interpolation = interpolation;
    return true;
  }

  /** Remove one key, clearing the vertex set when the track becomes empty. */
  removeKey(frame: number): void {
    this.frames = this.frames.filter((key) => key.frame !== frame);
    if (this.frames.length === 0) {
      this.indices = [];
    }
  }

  /** Evaluate interpolated deltas, or null when the track has no keys. */
  evaluate(frame: number): Float32Array | null {
    if (this.frames.length === 0) {
      return null;
    }
    const make = (values: Float32Array): Float32Array => values.slice();
    if (frame <= this.frames[0].frame) {
      return make(this.frames[0].values);
    }
    const last = this.frames[this.frames.length - 1];
    if (frame >= last.frame) {
      return make(last.values);
    }
    for (let index = 0; index < this.frames.length - 1; index += 1) {
      const a = this.frames[index];
      const b = this.frames[index + 1];
      if (frame >= a.frame && frame <= b.frame) {
        if (a.interpolation === 'step' || b.frame === a.frame) {
          return make(a.values);
        }
        const t = (frame - a.frame) / (b.frame - a.frame);
        const values = new Float32Array(a.values.length);
        for (let value = 0; value < values.length; value += 1) {
          values[value] = a.values[value] + (b.values[value] - a.values[value]) * t;
        }
        return values;
      }
    }
    return make(last.values);
  }

  /** Detached snapshot for commands and saves. */
  snapshot(): MeshMotionTrackSnapshot {
    return {
      id: this.id,
      targetId: this.targetId,
      vertexIndices: [...this.indices],
      keyframes: this.frames.map((key) => ({
        frame: key.frame,
        values: Array.from(key.values),
        interpolation: key.interpolation
      }))
    };
  }
}

function lerpNumber(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpVec3(a: Vec3, b: Vec3, t: number): Vec3 {
  return [
    lerpNumber(a[0], b[0], t),
    lerpNumber(a[1], b[1], t),
    lerpNumber(a[2], b[2], t)
  ];
}

function normalizeDirection(value: Vec3): Vec3 {
  const length = Math.hypot(value[0], value[1], value[2]);
  return length > 1e-8
    ? [value[0] / length, value[1] / length, value[2] / length]
    : [0, 0, -1];
}

/** One camera's keyed position, target, and field of view. */
export class CameraAnimationTrack {
  readonly id: string;
  readonly targetId: string;
  private frames: CameraAnimationKeyframeSnapshot[] = [];

  constructor(targetId: string, id = createCameraAnimationTrackId()) {
    this.targetId = targetId;
    this.id = id;
  }

  /** Restore a camera track from serialized data. */
  static fromSnapshot(
    snapshot: CameraAnimationTrackSnapshot
  ): CameraAnimationTrack {
    const track = new CameraAnimationTrack(snapshot.targetId, snapshot.id);
    track.frames = snapshot.keyframes
      .map((key) => ({
        frame: key.frame,
        position: [...key.position] as Vec3,
        target: [...key.target] as Vec3,
        fov: key.fov,
        interpolation: key.interpolation
      }))
      .sort((a, b) => a.frame - b.frame);
    return track;
  }

  /** Ordered read-only keys. */
  get keyframes(): readonly CameraAnimationKeyframeSnapshot[] {
    return this.frames;
  }

  /** Add or replace a camera key. */
  setKey(
    frame: number,
    pose: CameraPose,
    interpolation: AnimationInterpolation = 'linear'
  ): void {
    const key: CameraAnimationKeyframeSnapshot = {
      frame: Math.round(frame),
      position: [...pose.position] as Vec3,
      target: [...pose.target] as Vec3,
      fov: pose.fov,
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

  removeKey(frame: number): void {
    this.frames = this.frames.filter((key) => key.frame !== frame);
  }

  setInterpolation(
    frame: number,
    interpolation: AnimationInterpolation
  ): boolean {
    const key = this.frames.find((item) => item.frame === frame);
    if (!key) {
      return false;
    }
    const mutable = key as { interpolation: AnimationInterpolation };
    mutable.interpolation = interpolation;
    return true;
  }

  /** Evaluate the camera pose at a frame. */
  evaluate(frame: number): CameraPose | null {
    if (this.frames.length === 0) {
      return null;
    }
    const clone = (key: CameraAnimationKeyframeSnapshot): CameraPose => ({
      position: [...key.position] as Vec3,
      target: [...key.target] as Vec3,
      fov: key.fov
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
      if (frame >= a.frame && frame <= b.frame) {
        if (a.interpolation === 'step' || b.frame === a.frame) {
          return clone(a);
        }
        const t = (frame - a.frame) / (b.frame - a.frame);
        return {
          position: lerpVec3(a.position, b.position, t),
          target: lerpVec3(a.target, b.target, t),
          fov: lerpNumber(a.fov, b.fov, t)
        };
      }
    }
    return clone(last);
  }

  snapshot(): CameraAnimationTrackSnapshot {
    return {
      id: this.id,
      targetId: this.targetId,
      keyframes: this.frames.map((key) => ({
        frame: key.frame,
        position: [...key.position] as Vec3,
        target: [...key.target] as Vec3,
        fov: key.fov,
        interpolation: key.interpolation
      }))
    };
  }
}

/** One light's keyed position, direction, and intensity. */
export class LightAnimationTrack {
  readonly id: string;
  readonly targetId: string;
  private frames: LightAnimationKeyframeSnapshot[] = [];

  constructor(targetId: string, id = createLightAnimationTrackId()) {
    this.targetId = targetId;
    this.id = id;
  }

  static fromSnapshot(
    snapshot: LightAnimationTrackSnapshot
  ): LightAnimationTrack {
    const track = new LightAnimationTrack(snapshot.targetId, snapshot.id);
    track.frames = snapshot.keyframes
      .map((key) => ({
        frame: key.frame,
        position: [...key.position] as Vec3,
        direction: normalizeDirection(key.direction),
        intensity: Math.max(0, key.intensity),
        interpolation: key.interpolation
      }))
      .sort((a, b) => a.frame - b.frame);
    return track;
  }

  get keyframes(): readonly LightAnimationKeyframeSnapshot[] {
    return this.frames;
  }

  setKey(
    frame: number,
    pose: LightPose,
    interpolation: AnimationInterpolation = 'linear'
  ): void {
    const key: LightAnimationKeyframeSnapshot = {
      frame: Math.round(frame),
      position: [...pose.position] as Vec3,
      direction: normalizeDirection(pose.direction),
      intensity: Math.max(0, pose.intensity),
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

  removeKey(frame: number): void {
    this.frames = this.frames.filter((key) => key.frame !== frame);
  }

  setInterpolation(
    frame: number,
    interpolation: AnimationInterpolation
  ): boolean {
    const key = this.frames.find((item) => item.frame === frame);
    if (!key) {
      return false;
    }
    (key as { interpolation: AnimationInterpolation }).interpolation =
      interpolation;
    return true;
  }

  evaluate(frame: number): LightPose | null {
    if (this.frames.length === 0) {
      return null;
    }
    const clone = (key: LightAnimationKeyframeSnapshot): LightPose => ({
      position: [...key.position] as Vec3,
      direction: [...key.direction] as Vec3,
      intensity: key.intensity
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
      if (frame >= a.frame && frame <= b.frame) {
        if (a.interpolation === 'step' || b.frame === a.frame) {
          return clone(a);
        }
        const t = (frame - a.frame) / (b.frame - a.frame);
        return {
          position: lerpVec3(a.position, b.position, t),
          direction: normalizeDirection(lerpVec3(a.direction, b.direction, t)),
          intensity: lerpNumber(a.intensity, b.intensity, t)
        };
      }
    }
    return clone(last);
  }

  snapshot(): LightAnimationTrackSnapshot {
    return {
      id: this.id,
      targetId: this.targetId,
      keyframes: this.frames.map((key) => ({
        frame: key.frame,
        position: [...key.position] as Vec3,
        direction: [...key.direction] as Vec3,
        intensity: key.intensity,
        interpolation: key.interpolation
      }))
    };
  }
}

/** One named animation clip containing every supported track type. */
export class AnimationClip {
  readonly id: string;
  name: string;
  startFrame = 0;
  endFrame = 48;
  readonly tracks: AnimationTrack[] = [];
  readonly weightTracks: ShapeWeightTrack[] = [];
  readonly textureTracks: TextureAnimationTrack[] = [];
  readonly meshTracks: MeshMotionTrack[] = [];
  readonly cameraTracks: CameraAnimationTrack[] = [];
  readonly lightTracks: LightAnimationTrack[] = [];
  readonly deformTracks: DeformTrack[] = [];
  readonly modulators: AnimationModulatorSnapshot[] = [];
  audio: AudioClipSnapshot | null = null;

  constructor(
    name = 'Animation 1',
    id = createAnimationClipId(),
    startFrame = 0,
    endFrame = 48
  ) {
    this.name = name;
    this.id = id;
    this.startFrame = Math.max(0, Math.round(startFrame));
    this.endFrame = Math.max(this.startFrame + 1, Math.round(endFrame));
  }

  /** Restore one clip from serialized data. */
  static fromSnapshot(snapshot: AnimationClipSnapshot): AnimationClip {
    const clip = new AnimationClip(
      snapshot.name,
      snapshot.id,
      snapshot.startFrame,
      snapshot.endFrame
    );
    clip.tracks.push(...snapshot.tracks.map(AnimationTrack.fromSnapshot));
    clip.weightTracks.push(
      ...(snapshot.weightTracks ?? []).map(ShapeWeightTrack.fromSnapshot)
    );
    clip.textureTracks.push(
      ...(snapshot.textureTracks ?? []).map(TextureAnimationTrack.fromSnapshot)
    );
    clip.meshTracks.push(
      ...(snapshot.meshTracks ?? []).map(MeshMotionTrack.fromSnapshot)
    );
    clip.cameraTracks.push(
      ...(snapshot.cameraTracks ?? []).map(CameraAnimationTrack.fromSnapshot)
    );
    clip.lightTracks.push(
      ...(snapshot.lightTracks ?? []).map(LightAnimationTrack.fromSnapshot)
    );
    clip.deformTracks.push(
      ...(snapshot.deformTracks ?? []).map(DeformTrack.fromSnapshot)
    );
    clip.modulators.push(
      ...(snapshot.modulators ?? []).map((modulator) =>
        normalizeModulator(modulator)
      )
    );
    if (snapshot.audio) {
      clip.audio = { ...snapshot.audio };
    }
    return clip;
  }

  /** Find one transform track by target. */
  getTrack(targetId: string): AnimationTrack | null {
    return this.tracks.find((track) => track.targetId === targetId) ?? null;
  }

  /** Find or create one transform track for a target. */
  ensureTrack(
    targetId: string,
    targetKind: AnimationTargetKind
  ): AnimationTrack {
    const existing = this.getTrack(targetId);
    if (existing) {
      if (existing.targetKind !== targetKind) {
        throw new Error('Animation target kind does not match its track.');
      }
      return existing;
    }
    const track = new AnimationTrack(targetId, targetKind);
    this.tracks.push(track);
    return track;
  }

  /** Find the weight track for one node/shape-key pair. */
  getWeightTrack(targetId: string, shapeKeyId: string): ShapeWeightTrack | null {
    return (
      this.weightTracks.find(
        (track) =>
          track.targetId === targetId && track.shapeKeyId === shapeKeyId
      ) ?? null
    );
  }

  /** Find or create one shape-weight track. */
  ensureWeightTrack(targetId: string, shapeKeyId: string): ShapeWeightTrack {
    const existing = this.getWeightTrack(targetId, shapeKeyId);
    if (existing) {
      return existing;
    }
    const track = new ShapeWeightTrack(targetId, shapeKeyId);
    this.weightTracks.push(track);
    return track;
  }

  /** Remove one shape-weight track. */
  removeWeightTrack(targetId: string, shapeKeyId: string): void {
    const index = this.weightTracks.findIndex(
      (track) =>
        track.targetId === targetId && track.shapeKeyId === shapeKeyId
    );
    if (index >= 0) {
      this.weightTracks.splice(index, 1);
    }
  }

  /** Find one texture track for a node. */
  getTextureTrack(targetId: string): TextureAnimationTrack | null {
    return (
      this.textureTracks.find((track) => track.targetId === targetId) ?? null
    );
  }

  /** Find or create one texture track for a node. */
  ensureTextureTrack(targetId: string): TextureAnimationTrack {
    const existing = this.getTextureTrack(targetId);
    if (existing) {
      return existing;
    }
    const track = new TextureAnimationTrack(targetId);
    this.textureTracks.push(track);
    return track;
  }

  /** Remove one texture track. */
  removeTextureTrack(targetId: string): void {
    const index = this.textureTracks.findIndex(
      (track) => track.targetId === targetId
    );
    if (index >= 0) {
      this.textureTracks.splice(index, 1);
    }
  }

  /** Find one mesh-motion track for a node. */
  getMeshTrack(targetId: string): MeshMotionTrack | null {
    return (
      this.meshTracks.find((track) => track.targetId === targetId) ?? null
    );
  }

  /** Find or create one mesh-motion track for a node. */
  ensureMeshTrack(targetId: string): MeshMotionTrack {
    const existing = this.getMeshTrack(targetId);
    if (existing) {
      return existing;
    }
    const track = new MeshMotionTrack(targetId);
    this.meshTracks.push(track);
    return track;
  }

  /** Remove one mesh-motion track. */
  removeMeshTrack(targetId: string): void {
    const index = this.meshTracks.findIndex(
      (track) => track.targetId === targetId
    );
    if (index >= 0) {
      this.meshTracks.splice(index, 1);
    }
  }

  /** Find one camera track. */
  getCameraTrack(targetId: string): CameraAnimationTrack | null {
    return (
      this.cameraTracks.find((track) => track.targetId === targetId) ?? null
    );
  }

  /** Find or create one camera track. */
  ensureCameraTrack(targetId: string): CameraAnimationTrack {
    const existing = this.getCameraTrack(targetId);
    if (existing) {
      return existing;
    }
    const track = new CameraAnimationTrack(targetId);
    this.cameraTracks.push(track);
    return track;
  }

  removeCameraTrack(targetId: string): void {
    const index = this.cameraTracks.findIndex(
      (track) => track.targetId === targetId
    );
    if (index >= 0) {
      this.cameraTracks.splice(index, 1);
    }
  }

  /** Find one light track. */
  getLightTrack(targetId: string): LightAnimationTrack | null {
    return this.lightTracks.find((track) => track.targetId === targetId) ?? null;
  }

  /** Find or create one light track. */
  ensureLightTrack(targetId: string): LightAnimationTrack {
    const existing = this.getLightTrack(targetId);
    if (existing) {
      return existing;
    }
    const track = new LightAnimationTrack(targetId);
    this.lightTracks.push(track);
    return track;
  }

  removeLightTrack(targetId: string): void {
    const index = this.lightTracks.findIndex(
      (track) => track.targetId === targetId
    );
    if (index >= 0) {
      this.lightTracks.splice(index, 1);
    }
  }

  /** Find one deformation track for a node. */
  getDeformTrack(targetId: string): DeformTrack | null {
    return this.deformTracks.find((track) => track.targetId === targetId) ?? null;
  }

  /** Find or create one deformation track for a node. */
  ensureDeformTrack(targetId: string): DeformTrack {
    const existing = this.getDeformTrack(targetId);
    if (existing) {
      return existing;
    }
    const track = new DeformTrack(targetId);
    this.deformTracks.push(track);
    return track;
  }

  /** Remove one deformation track. */
  removeDeformTrack(targetId: string): void {
    const index = this.deformTracks.findIndex(
      (track) => track.targetId === targetId
    );
    if (index >= 0) {
      this.deformTracks.splice(index, 1);
    }
  }

  /** Remove a transform track by target id. */
  removeTrack(targetId: string): void {
    const index = this.tracks.findIndex((track) => track.targetId === targetId);
    if (index >= 0) {
      this.tracks.splice(index, 1);
    }
  }

  /** Whether this clip contains any animatable data. */
  hasContent(): boolean {
    return (
      this.tracks.length > 0 ||
      this.weightTracks.length > 0 ||
      this.textureTracks.length > 0 ||
      this.meshTracks.length > 0 ||
      this.cameraTracks.length > 0 ||
      this.lightTracks.length > 0 ||
      this.deformTracks.length > 0 ||
      this.modulators.some((modulator) => modulator.enabled) ||
      this.audio !== null
    );
  }

  /** Remove every texture key that references one asset. */
  removeTextureReferences(textureId: string): number {
    let removed = 0;
    for (const track of [...this.textureTracks]) {
      for (const key of [...track.keyframes]) {
        if (key.textureId === textureId) {
          track.removeKey(key.frame);
          removed += 1;
        }
      }
      if (track.keyframes.length === 0) {
        this.removeTextureTrack(track.targetId);
      }
    }
    return removed;
  }

  /** Detached snapshot for commands and persistence. */
  /**
   * Clone every node-scoped track and modulator to a new node id.
   *
   * Shape keys keep their ids because node clones preserve them. Texture
   * tracks are optional because a bake copy binds a different atlas.
   */
  cloneNodeTracks(
    sourceNodeId: string,
    targetNodeId: string,
    includeTextureTracks = true
  ): void {
    const transformTracks = this.tracks.filter(
      (track) => track.targetId === sourceNodeId
    );
    for (const track of transformTracks) {
      this.tracks.push(
        AnimationTrack.fromSnapshot({
          ...track.snapshot(),
          targetId: targetNodeId,
          id: createAnimationTrackId()
        })
      );
    }
    const weightTracks = this.weightTracks.filter(
      (track) => track.targetId === sourceNodeId
    );
    for (const track of weightTracks) {
      this.weightTracks.push(
        ShapeWeightTrack.fromSnapshot({
          ...track.snapshot(),
          targetId: targetNodeId,
          id: createShapeWeightTrackId()
        })
      );
    }
    if (includeTextureTracks) {
      const textureTracks = this.textureTracks.filter(
        (track) => track.targetId === sourceNodeId
      );
      for (const track of textureTracks) {
        this.textureTracks.push(
          TextureAnimationTrack.fromSnapshot({
            ...track.snapshot(),
            targetId: targetNodeId,
            id: createTextureAnimationTrackId()
          })
        );
      }
    }
    const meshTracks = this.meshTracks.filter(
      (track) => track.targetId === sourceNodeId
    );
    for (const track of meshTracks) {
      this.meshTracks.push(
        MeshMotionTrack.fromSnapshot({
          ...track.snapshot(),
          targetId: targetNodeId,
          id: createMeshMotionTrackId()
        })
      );
    }
    const deformTracks = this.deformTracks.filter(
      (track) => track.targetId === sourceNodeId
    );
    for (const track of deformTracks) {
      this.deformTracks.push(
        DeformTrack.fromSnapshot({
          ...track.snapshot(),
          targetId: targetNodeId,
          id: `deform-track-copy-${createAnimationTrackId()}`
        })
      );
    }
    const modulators = this.modulators.filter(
      (modulator) =>
        modulator.targetId === sourceNodeId &&
        (modulator.targetKind === 'node' ||
          modulator.targetKind === 'modifier' ||
          modulator.targetKind === 'shape-key')
    );
    for (const modulator of modulators) {
      this.modulators.push({
        ...modulator,
        id: createModulatorId(),
        targetId: targetNodeId
      });
    }
  }

  snapshot(): AnimationClipSnapshot {
    return {
      id: this.id,
      name: this.name,
      startFrame: this.startFrame,
      endFrame: this.endFrame,
      tracks: this.tracks.map((track) => track.snapshot()),
      weightTracks: this.weightTracks.map((track) => track.snapshot()),
      textureTracks: this.textureTracks.map((track) => track.snapshot()),
      meshTracks: this.meshTracks.map((track) => track.snapshot()),
      cameraTracks: this.cameraTracks.map((track) => track.snapshot()),
      lightTracks: this.lightTracks.map((track) => track.snapshot()),
      deformTracks: this.deformTracks.map((track) => track.snapshot()),
      modulators: this.modulators.map((modulator) => ({ ...modulator })),
      ...(this.audio ? { audio: { ...this.audio } } : {})
    };
  }
}

/** Approximate retained bytes for one animation snapshot. */
export function estimateAnimationSnapshotBytes(
  snapshot: AnimationSnapshot
): number {
  if (snapshot.clips) {
    return snapshot.clips.reduce(
      (bytes, clip) =>
        bytes +
        128 +
        (clip.audio ? 128 : 0) +
        (clip.modulators?.length ?? 0) * 320 +
        clip.tracks.reduce(
          (sum, track) => sum + 96 + track.keyframes.length * 128,
          0
        ) +
        (clip.weightTracks ?? []).reduce(
          (sum, track) => sum + 96 + track.keyframes.length * 48,
          0
        ) +
        (clip.textureTracks ?? []).reduce(
          (sum, track) => sum + 96 + track.keyframes.length * 64,
          0
        ) +
        (clip.meshTracks ?? []).reduce(
          (sum, track) =>
            sum +
            96 +
            track.vertexIndices.length * 8 +
            track.keyframes.reduce(
              (keyBytes, key) => keyBytes + 64 + key.values.length * 8,
              0
            ),
          0
        ) +
        (clip.cameraTracks ?? []).reduce(
          (sum, track) => sum + 96 + track.keyframes.length * 96,
          0
        ) +
        (clip.lightTracks ?? []).reduce(
          (sum, track) => sum + 96 + track.keyframes.length * 96,
          0
        ) +
        (clip.deformTracks ?? []).reduce(
          (sum, track) => sum + 80 + track.keyframes.length * 64,
          0
        ),
      64
    );
  }
  return 512;
}

/** Document-level animation clips and shared frame rate. */
export class SceneAnimation {
  fps = 24;
  readonly clips: AnimationClip[] = [];
  activeClipId: string;

  constructor(createDefault = true) {
    if (createDefault) {
      const clip = new AnimationClip();
      this.clips.push(clip);
      this.activeClipId = clip.id;
    } else {
      this.activeClipId = '';
    }
  }

  /** Restore v5 clips or migrate a flat v4 animation. */
  static fromSnapshot(snapshot: AnimationSnapshot): SceneAnimation {
    const animation = new SceneAnimation(false);
    animation.clips.length = 0;
    animation.fps =
      Number.isFinite(snapshot.fps) && snapshot.fps >= 1
        ? snapshot.fps
        : 24;
    if (Array.isArray(snapshot.clips) && snapshot.clips.length > 0) {
      animation.clips.push(
        ...snapshot.clips.map(AnimationClip.fromSnapshot)
      );
    } else {
      const legacy = new AnimationClip(
        'Animation 1',
        'clip-1',
        snapshot.startFrame ?? 0,
        snapshot.endFrame ?? 48
      );
      legacy.tracks.push(
        ...(snapshot.tracks ?? []).map(AnimationTrack.fromSnapshot)
      );
      legacy.weightTracks.push(
        ...(snapshot.weightTracks ?? []).map(ShapeWeightTrack.fromSnapshot)
      );
      animation.clips.push(legacy);
    }
    animation.activeClipId =
      animation.clips.find((clip) => clip.id === snapshot.activeClipId)?.id ??
      animation.clips[0].id;
    return animation;
  }

  /** Find one clip by id. */
  getClip(id: string): AnimationClip | null {
    return this.clips.find((clip) => clip.id === id) ?? null;
  }

  /** The currently edited clip. */
  get activeClip(): AnimationClip {
    return (
      this.clips.find((clip) => clip.id === this.activeClipId) ??
      this.clips[0]
    );
  }

  /** Switch the active clip. Callers must publish and re-evaluate the pose. */
  setActiveClip(id: string): boolean {
    if (!this.clips.some((clip) => clip.id === id) || id === this.activeClipId) {
      return false;
    }
    this.activeClipId = id;
    return true;
  }

  /** Add an empty clip and make it active. */
  createClip(name = `Animation ${this.clips.length + 1}`): AnimationClip {
    const clip = new AnimationClip(name);
    this.clips.push(clip);
    this.activeClipId = clip.id;
    return clip;
  }

  /** Duplicate a clip with fresh track ids and make it active. */
  duplicateClip(id = this.activeClipId): AnimationClip | null {
    const source = this.clips.find((clip) => clip.id === id);
    if (!source) {
      return null;
    }
    const copy = AnimationClip.fromSnapshot({
      ...source.snapshot(),
      id: createAnimationClipId(),
      name: `${source.name} Copy`.slice(0, 64)
    });
    const tracks = copy.tracks.splice(0);
    copy.tracks.push(
      ...tracks.map((track) =>
        AnimationTrack.fromSnapshot({
          ...track.snapshot(),
          id: createAnimationTrackId()
        })
      )
    );
    const weightTracks = copy.weightTracks.splice(0);
    copy.weightTracks.push(
      ...weightTracks.map((track) =>
        ShapeWeightTrack.fromSnapshot({
          ...track.snapshot(),
          id: createShapeWeightTrackId()
        })
      )
    );
    const textureTracks = copy.textureTracks.splice(0);
    copy.textureTracks.push(
      ...textureTracks.map((track) =>
        TextureAnimationTrack.fromSnapshot({
          ...track.snapshot(),
          id: createTextureAnimationTrackId()
        })
      )
    );
    const meshTracks = copy.meshTracks.splice(0);
    copy.meshTracks.push(
      ...meshTracks.map((track) =>
        MeshMotionTrack.fromSnapshot({
          ...track.snapshot(),
          id: createMeshMotionTrackId()
        })
      )
    );
    const cameraTracks = copy.cameraTracks.splice(0);
    copy.cameraTracks.push(
      ...cameraTracks.map((track) =>
        CameraAnimationTrack.fromSnapshot({
          ...track.snapshot(),
          id: createCameraAnimationTrackId()
        })
      )
    );
    const lightTracks = copy.lightTracks.splice(0);
    copy.lightTracks.push(
      ...lightTracks.map((track) =>
        LightAnimationTrack.fromSnapshot({
          ...track.snapshot(),
          id: createLightAnimationTrackId()
        })
      )
    );
    const deformTracks = copy.deformTracks.splice(0);
    copy.deformTracks.push(
      ...deformTracks.map((track) =>
        DeformTrack.fromSnapshot({
          ...track.snapshot(),
          id: `deform-track-copy-${createAnimationTrackId()}`
        })
      )
    );
    copy.modulators.splice(0, copy.modulators.length,
      ...copy.modulators.map((modulator) => ({
        ...modulator,
        id: createModulatorId()
      }))
    );
    this.clips.push(copy);
    this.activeClipId = copy.id;
    return copy;
  }

  /**
   * Clone every node-scoped animation track to a new node id.
   *
   * Shape keys keep their ids because node clones preserve them. Texture
   * tracks are optional because a bake copy binds a different atlas.
   */
  cloneNodeTracks(
    sourceNodeId: string,
    targetNodeId: string,
    includeTextureTracks = true
  ): void {
    for (const clip of this.clips) {
      clip.cloneNodeTracks(sourceNodeId, targetNodeId, includeTextureTracks);
    }
  }

  /** Rename a clip. */
  renameClip(id: string, name: string): boolean {
    const clip = this.clips.find((item) => item.id === id);
    const trimmed = name.trim();
    if (!clip || trimmed.length === 0 || trimmed.length > 64) {
      return false;
    }
    clip.name = trimmed;
    return true;
  }

  /** Delete a clip, keeping at least one. */
  removeClip(id: string): boolean {
    if (this.clips.length <= 1) {
      return false;
    }
    const index = this.clips.findIndex((clip) => clip.id === id);
    if (index < 0) {
      return false;
    }
    this.clips.splice(index, 1);
    if (this.activeClipId === id) {
      this.activeClipId =
        this.clips[Math.min(index, this.clips.length - 1)].id;
    }
    return true;
  }

  /** Total number of keyframes across all clips. */
  totalKeyframes(): number {
    return this.clips.reduce(
      (total, clip) =>
        total +
        clip.tracks.reduce(
          (count, track) => count + track.keyframes.length,
          0
        ) +
        clip.weightTracks.reduce(
          (count, track) => count + track.keyframes.length,
          0
        ) +
        clip.textureTracks.reduce(
          (count, track) => count + track.keyframes.length,
          0
        ) +
        clip.meshTracks.reduce(
          (count, track) => count + track.keyframes.length,
          0
        ) +
        clip.cameraTracks.reduce(
          (count, track) => count + track.keyframes.length,
          0
        ) +
        clip.lightTracks.reduce(
          (count, track) => count + track.keyframes.length,
          0
        ) +
        clip.deformTracks.reduce(
          (count, track) => count + track.keyframes.length,
          0
        ),
      0
    );
  }

  /** Whether the active clip has any track that can play. */
  hasActiveContent(): boolean {
    return this.activeClip.hasContent();
  }

  /** Clear every clip placement or modulator referencing one audio asset. */
  removeAudioReferences(assetId: string): number {
    let removed = 0;
    for (const clip of this.clips) {
      for (const modulator of clip.modulators) {
        if (modulator.audioAssetId === assetId) {
          (modulator as { audioAssetId: string }).audioAssetId = '';
        }
      }
    }
    for (const clip of this.clips) {
      if (clip.audio?.assetId === assetId) {
        clip.audio = null;
        removed += 1;
      }
    }
    return removed;
  }

  /** Remove texture keys referencing one asset from every clip. */
  removeTextureReferences(textureId: string): number {
    let removed = 0;
    for (const clip of this.clips) {
      removed += clip.removeTextureReferences(textureId);
    }
    return removed;
  }

  /** Proxy: active clip start. */
  get startFrame(): number {
    return this.activeClip.startFrame;
  }

  /** Proxy: active clip end. */
  get endFrame(): number {
    return this.activeClip.endFrame;
  }

  /** Proxy: active clip transform tracks. */
  get tracks(): readonly AnimationTrack[] {
    return this.activeClip.tracks;
  }

  /** Proxy: active clip shape-weight tracks. */
  get weightTracks(): readonly ShapeWeightTrack[] {
    return this.activeClip.weightTracks;
  }

  /** Proxy: active clip texture-swap tracks. */
  get textureTracks(): readonly TextureAnimationTrack[] {
    return this.activeClip.textureTracks;
  }

  /** Proxy: one texture track for a node. */
  getTextureTrack(targetId: string): TextureAnimationTrack | null {
    return this.activeClip.getTextureTrack(targetId);
  }

  /** Proxy: find or create a texture track for a node. */
  ensureTextureTrack(targetId: string): TextureAnimationTrack {
    return this.activeClip.ensureTextureTrack(targetId);
  }

  /** Proxy: remove one texture track for a node. */
  removeTextureTrack(targetId: string): void {
    this.activeClip.removeTextureTrack(targetId);
  }

  /** Proxy: active clip mesh-motion tracks. */
  get meshTracks(): readonly MeshMotionTrack[] {
    return this.activeClip.meshTracks;
  }

  /** Proxy: active clip camera tracks. */
  get cameraTracks(): readonly CameraAnimationTrack[] {
    return this.activeClip.cameraTracks;
  }

  /** Proxy: active clip light tracks. */
  get lightTracks(): readonly LightAnimationTrack[] {
    return this.activeClip.lightTracks;
  }

  /** Find one deformation track for a node. */
  getDeformTrack(targetId: string): DeformTrack | null {
    return this.activeClip.getDeformTrack(targetId);
  }

  /** Find or create one deformation track for a node. */
  ensureDeformTrack(targetId: string): DeformTrack {
    return this.activeClip.ensureDeformTrack(targetId);
  }

  /** Remove one deformation track for a node. */
  removeDeformTrack(targetId: string): void {
    this.activeClip.removeDeformTrack(targetId);
  }

  /** Proxy: active clip deformation tracks. */
  get deformTracks(): readonly DeformTrack[] {
    return this.activeClip.deformTracks;
  }

  getTrack(targetId: string): AnimationTrack | null {
    return this.activeClip.getTrack(targetId);
  }

  ensureTrack(
    targetId: string,
    targetKind: AnimationTargetKind
  ): AnimationTrack {
    return this.activeClip.ensureTrack(targetId, targetKind);
  }

  getWeightTrack(targetId: string, shapeKeyId: string): ShapeWeightTrack | null {
    return this.activeClip.getWeightTrack(targetId, shapeKeyId);
  }

  ensureWeightTrack(targetId: string, shapeKeyId: string): ShapeWeightTrack {
    return this.activeClip.ensureWeightTrack(targetId, shapeKeyId);
  }

  removeWeightTrack(targetId: string, shapeKeyId: string): void {
    this.activeClip.removeWeightTrack(targetId, shapeKeyId);
  }

  removeTrack(targetId: string): void {
    this.activeClip.removeTrack(targetId);
  }

  getMeshTrack(targetId: string): MeshMotionTrack | null {
    return this.activeClip.getMeshTrack(targetId);
  }

  ensureMeshTrack(targetId: string): MeshMotionTrack {
    return this.activeClip.ensureMeshTrack(targetId);
  }

  removeMeshTrack(targetId: string): void {
    this.activeClip.removeMeshTrack(targetId);
  }

  getCameraTrack(targetId: string): CameraAnimationTrack | null {
    return this.activeClip.getCameraTrack(targetId);
  }

  ensureCameraTrack(targetId: string): CameraAnimationTrack {
    return this.activeClip.ensureCameraTrack(targetId);
  }

  removeCameraTrack(targetId: string): void {
    this.activeClip.removeCameraTrack(targetId);
  }

  getLightTrack(targetId: string): LightAnimationTrack | null {
    return this.activeClip.getLightTrack(targetId);
  }

  ensureLightTrack(targetId: string): LightAnimationTrack {
    return this.activeClip.ensureLightTrack(targetId);
  }

  removeLightTrack(targetId: string): void {
    this.activeClip.removeLightTrack(targetId);
  }

  replaceTracks(tracks: readonly AnimationTrack[]): void {
    this.activeClip.tracks.length = 0;
    this.activeClip.tracks.push(...tracks);
  }

  replaceWeightTracks(tracks: readonly ShapeWeightTrack[]): void {
    this.activeClip.weightTracks.length = 0;
    this.activeClip.weightTracks.push(...tracks);
  }

  /** Detached snapshot for commands and persistence. */
  snapshot(): AnimationSnapshot {
    return {
      fps: this.fps,
      activeClipId: this.activeClipId,
      clips: this.clips.map((clip) => clip.snapshot())
    };
  }

  /** Apply a complete animation snapshot, including clips. */
  apply(snapshot: AnimationSnapshot): void {
    const next = SceneAnimation.fromSnapshot(snapshot);
    this.fps = next.fps;
    this.clips.length = 0;
    this.clips.push(...next.clips);
    this.activeClipId = next.activeClipId;
  }
}
