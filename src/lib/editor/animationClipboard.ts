import type {
  AnimationClip,
  AnimationInterpolation,
  AnimationTargetKind
} from '../scene/SceneAnimation';
import type { NodeTransform } from '../scene/MeshNode';
import type { DeformAxis, DeformValues } from '../animation/AnimationDeform';

/** One detached keyframe held by the animation clipboard. */
export interface AnimationKeyClipboardEntry {
  readonly kind:
    | 'transform'
    | 'shape'
    | 'mesh'
    | 'deform'
    | 'texture'
    | 'camera'
    | 'light';
  readonly targetId: string;
  readonly targetKind: AnimationTargetKind | 'camera' | 'light';
  readonly shapeKeyId: string | null;
  readonly offsetFrame: number;
  readonly interpolation: AnimationInterpolation;
  readonly transform?: NodeTransform;
  readonly weight?: number;
  readonly vertexIndices?: readonly number[];
  readonly values?: readonly number[];
  readonly cameraPosition?: readonly [number, number, number];
  readonly cameraTarget?: readonly [number, number, number];
  readonly cameraFov?: number;
  readonly lightPosition?: readonly [number, number, number];
  readonly lightDirection?: readonly [number, number, number];
  readonly lightIntensity?: number;
  readonly textureId?: string | null;
  readonly deformAxis?: DeformAxis;
  readonly deformValues?: DeformValues;
}

/** Minimal key reference accepted by the clipboard builder. */
export interface AnimationKeyClipboardReference {
  readonly trackId: string;
  readonly frame: number;
}

/**
 * Copy selected transform and shape-weight keys from one clip.
 *
 * Offsets are relative to the earliest selected key, so pasting at a playhead
 * preserves the spacing between keys even when the selection spans tracks.
 */
export function buildAnimationKeyClipboard(
  clip: AnimationClip,
  references: readonly AnimationKeyClipboardReference[]
): AnimationKeyClipboardEntry[] {
  const selected = new Map<
    string,
    Omit<AnimationKeyClipboardEntry, 'offsetFrame'> & { frame: number }
  >();
  for (const reference of references) {
    const track = clip.tracks.find((item) => item.id === reference.trackId);
    if (track) {
      const key = track.keyframes.find((item) => item.frame === reference.frame);
      if (!key) {
        continue;
      }
      selected.set(`${track.id}:${key.frame}`, {
        kind: 'transform',
        targetId: track.targetId,
        targetKind: track.targetKind,
        shapeKeyId: null,
        frame: key.frame,
        interpolation: key.interpolation,
        transform: key.transform
      });
      continue;
    }
    const cameraTrack = clip.cameraTracks.find(
      (item) => item.id === reference.trackId
    );
    if (cameraTrack) {
      const key = cameraTrack.keyframes.find(
        (item) => item.frame === reference.frame
      );
      if (key) {
        selected.set(`${cameraTrack.id}:${key.frame}`, {
          kind: 'camera',
          targetId: cameraTrack.targetId,
          targetKind: 'camera',
          shapeKeyId: null,
          frame: key.frame,
          interpolation: key.interpolation,
          cameraPosition: [...key.position] as [number, number, number],
          cameraTarget: [...key.target] as [number, number, number],
          cameraFov: key.fov
        });
      }
      continue;
    }
    const lightTrack = clip.lightTracks.find(
      (item) => item.id === reference.trackId
    );
    if (lightTrack) {
      const key = lightTrack.keyframes.find(
        (item) => item.frame === reference.frame
      );
      if (key) {
        selected.set(`${lightTrack.id}:${key.frame}`, {
          kind: 'light',
          targetId: lightTrack.targetId,
          targetKind: 'light',
          shapeKeyId: null,
          frame: key.frame,
          interpolation: key.interpolation,
          lightPosition: [...key.position] as [number, number, number],
          lightDirection: [...key.direction] as [number, number, number],
          lightIntensity: key.intensity
        });
      }
      continue;
    }
    const textureTrack = clip.textureTracks.find(
      (item) => item.id === reference.trackId
    );
    if (textureTrack) {
      const key = textureTrack.keyframes.find(
        (item) => item.frame === reference.frame
      );
      if (key) {
        selected.set(`${textureTrack.id}:${key.frame}`, {
          kind: 'texture',
          targetId: textureTrack.targetId,
          targetKind: 'node',
          shapeKeyId: null,
          frame: key.frame,
          interpolation: key.interpolation,
          textureId: key.textureId
        });
      }
      continue;
    }
    const meshTrack = clip.meshTracks.find(
      (item) => item.id === reference.trackId
    );
    if (meshTrack) {
      const key = meshTrack.keyframes.find(
        (item) => item.frame === reference.frame
      );
      if (key) {
        selected.set(`${meshTrack.id}:${key.frame}`, {
          kind: 'mesh',
          targetId: meshTrack.targetId,
          targetKind: 'node',
          shapeKeyId: null,
          frame: key.frame,
          interpolation: key.interpolation,
          vertexIndices: [...meshTrack.vertexIndices],
          values: Array.from(key.values)
        });
      }
      continue;
    }
    const deformTrack = clip.deformTracks.find(
      (item) => item.id === reference.trackId
    );
    const deformKey = deformTrack?.keyframes.find(
      (item) => item.frame === reference.frame
    );
    if (deformTrack && deformKey) {
      selected.set(`${deformTrack.id}:${deformKey.frame}`, {
        kind: 'deform',
        targetId: deformTrack.targetId,
        targetKind: 'node',
        shapeKeyId: null,
        frame: deformKey.frame,
        interpolation: deformKey.interpolation,
        deformAxis: deformTrack.axis,
        deformValues: {
          twist: deformKey.twist,
          stretch: deformKey.stretch,
          bend: deformKey.bend,
          taper: deformKey.taper
        }
      });
      continue;
    }
    const weightTrack = clip.weightTracks.find(
      (item) => item.id === reference.trackId
    );
    const weightKey = weightTrack?.keyframes.find(
      (item) => item.frame === reference.frame
    );
    if (weightTrack && weightKey) {
      selected.set(`${weightTrack.id}:${weightKey.frame}`, {
        kind: 'shape',
        targetId: weightTrack.targetId,
        targetKind: 'node',
        shapeKeyId: weightTrack.shapeKeyId,
        frame: weightKey.frame,
        interpolation: weightKey.interpolation,
        weight: weightKey.weight
      });
    }
  }
  const entries = [...selected.values()];
  if (entries.length === 0) {
    return [];
  }
  const firstFrame = Math.min(...entries.map((entry) => entry.frame));
  return entries
    .map(({ frame, ...entry }) => ({
      ...entry,
      offsetFrame: frame - firstFrame
    }))
    .sort((a, b) => a.offsetFrame - b.offsetFrame);
}

/** Clamp the paste anchor so the first key lands inside the destination clip. */
export function animationPasteBase(
  clip: AnimationClip,
  requestedFrame: number
): number {
  return Math.max(clip.startFrame, Math.round(requestedFrame));
}

/** Destination end frame required to show every pasted key. */
export function animationPasteEndFrame(
  clip: AnimationClip,
  targetFrames: readonly number[]
): number {
  return Math.max(clip.endFrame, ...targetFrames);
}
