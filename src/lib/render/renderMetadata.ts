import type {
  RenderCameraPose,
  RenderShadowMode,
  RenderShading,
  RenderUpscale
} from './renderSettings';
import {
  RENDER_ORTHOGRAPHIC_FAR,
  RENDER_ORTHOGRAPHIC_NEAR,
  RENDER_PERSPECTIVE_FAR,
  RENDER_PERSPECTIVE_NEAR
} from './renderSettings';
import {
  readPngText,
  writePngText
} from './pngMetadata';

/** Versioned JSON schema embedded in rendered still metadata. */
export const RENDER_CAMERA_METADATA_SCHEMA = 'loupoli.render-camera.v1';

/** Versioned schema for the JSON manifest shipped with a frame sequence. */
export const RENDER_MANIFEST_SCHEMA = 'loupoli.render-manifest.v1';

/** iTXt keyword used for the complete camera/render JSON in each PNG. */
export const RENDER_PNG_METADATA_KEYWORD = 'loupoli.camera';

/** Standard PNG comment keyword carrying the human-readable world note. */
export const RENDER_PNG_COMMENT_KEYWORD = 'Comment';

/** Plain-language conventions needed to reconstruct the camera elsewhere. */
export const RENDER_METADATA_COMMENT =
  'loupoli is Z-up, right-handed, and 1 unit = 1 meter. Camera up is +Z (0,0,1). Perspective verticalFovDegrees is the vertical field of view; orthographicHeight is the full vertical view height. aspect = virtualWidth / virtualHeight; the output image is fitted to that virtual aspect and may be letterboxed. near and far are the clean-render clip planes.';

/** One frame's portable camera and render description. */
export interface RenderCameraMetadata {
  readonly schema: typeof RENDER_CAMERA_METADATA_SCHEMA;
  readonly comment: string;
  readonly world: {
    readonly upAxis: 'z';
    readonly handedness: 'right';
    readonly unit: 'meter';
  };
  readonly camera: {
    readonly id: string | null;
    readonly name: string;
    readonly projection: 'perspective' | 'orthographic';
    readonly position: readonly [number, number, number];
    readonly target: readonly [number, number, number];
    readonly up: readonly [0, 0, 1];
    readonly verticalFovDegrees: number;
    readonly orthographicHeight: number;
    readonly near: number;
    readonly far: number;
  };
  readonly image: {
    readonly fileName: string;
    readonly format: 'png' | 'gif';
    readonly virtualWidth: number;
    readonly virtualHeight: number;
    readonly aspect: number;
    readonly outputWidth: number;
    readonly outputHeight: number;
    readonly upscale: RenderUpscale;
    readonly shading: RenderShading;
    readonly shadowMode: RenderShadowMode;
    readonly transparent: boolean;
  };
  readonly animation: {
    readonly clipId: string;
    readonly clipName: string;
    readonly frame: number;
    readonly fps: number;
    readonly timeSeconds: number;
  };
}

/** Inputs captured from the clean-render request actually evaluated. */
export interface RenderCameraMetadataInput {
  readonly camera: RenderCameraPose;
  readonly cameraId: string | null;
  readonly cameraName: string;
  readonly fileName: string;
  readonly virtualWidth: number;
  readonly virtualHeight: number;
  readonly outputWidth: number;
  readonly outputHeight: number;
  readonly upscale: RenderUpscale;
  readonly shading: RenderShading;
  readonly shadowMode: RenderShadowMode;
  readonly transparent: boolean;
  readonly clipId: string;
  readonly clipName: string;
  readonly frame: number;
  readonly fps: number;
}

/** JSON sidecar for a frame sequence, in frame order. */
export interface RenderMetadataManifest {
  readonly schema: typeof RENDER_MANIFEST_SCHEMA;
  readonly comment: string;
  readonly frames: readonly RenderCameraMetadata[];
}

/** Build one camera fingerprint from the values passed to the renderer. */
export function createRenderCameraMetadata(
  input: RenderCameraMetadataInput
): RenderCameraMetadata {
  const projection =
    input.camera.projection === 'orthographic'
      ? 'orthographic'
      : 'perspective';
  const fps = Math.max(1, input.fps);
  return {
    schema: RENDER_CAMERA_METADATA_SCHEMA,
    comment: RENDER_METADATA_COMMENT,
    world: {
      upAxis: 'z',
      handedness: 'right',
      unit: 'meter'
    },
    camera: {
      id: input.cameraId,
      name: input.cameraName,
      projection,
      position: [...input.camera.position] as [number, number, number],
      target: [...input.camera.target] as [number, number, number],
      up: [0, 0, 1],
      verticalFovDegrees: input.camera.fov,
      orthographicHeight: input.camera.orthoScale ?? 5,
      near:
        projection === 'orthographic'
          ? RENDER_ORTHOGRAPHIC_NEAR
          : RENDER_PERSPECTIVE_NEAR,
      far:
        projection === 'orthographic'
          ? RENDER_ORTHOGRAPHIC_FAR
          : RENDER_PERSPECTIVE_FAR
    },
    image: {
      fileName: input.fileName,
      format: input.fileName.toLowerCase().endsWith('.gif') ? 'gif' : 'png',
      virtualWidth: input.virtualWidth,
      virtualHeight: input.virtualHeight,
      aspect: input.virtualWidth / Math.max(1, input.virtualHeight),
      outputWidth: input.outputWidth,
      outputHeight: input.outputHeight,
      upscale: input.upscale,
      shading: input.shading,
      shadowMode: input.shadowMode,
      transparent: input.transparent
    },
    animation: {
      clipId: input.clipId,
      clipName: input.clipName,
      frame: input.frame,
      fps,
      timeSeconds: input.frame / fps
    }
  };
}

/** Readable JSON, shared verbatim by the sidecar and PNG iTXt chunk. */
export function renderMetadataJson(metadata: RenderCameraMetadata): string {
  return `${JSON.stringify(metadata, null, 2)}\n`;
}

/** Build the manifest that accompanies a PNG frame sequence. */
export function createRenderMetadataManifest(
  frames: readonly RenderCameraMetadata[]
): RenderMetadataManifest {
  return {
    schema: RENDER_MANIFEST_SCHEMA,
    comment: RENDER_METADATA_COMMENT,
    frames
  };
}

/** Readable JSON for a frame-sequence manifest. */
export function renderManifestJson(manifest: RenderMetadataManifest): string {
  return `${JSON.stringify(manifest, null, 2)}\n`;
}

/**
 * Add the complete camera JSON and a short human comment to a rendered PNG.
 * Existing pixels and unrelated chunks are preserved byte-for-byte.
 */
export function embedRenderCameraMetadata(
  pngBytes: Uint8Array,
  metadata: RenderCameraMetadata
): Uint8Array {
  return writePngText(pngBytes, [
    { keyword: RENDER_PNG_METADATA_KEYWORD, text: renderMetadataJson(metadata) },
    { keyword: RENDER_PNG_COMMENT_KEYWORD, text: RENDER_METADATA_COMMENT }
  ]);
}

/** Read the embedded camera metadata from one rendered PNG. */
export function readRenderCameraMetadata(
  pngBytes: Uint8Array
): RenderCameraMetadata | null {
  const text = readPngText(pngBytes, RENDER_PNG_METADATA_KEYWORD);
  if (!text) {
    return null;
  }
  try {
    const value = JSON.parse(text) as RenderCameraMetadata;
    return value?.schema === RENDER_CAMERA_METADATA_SCHEMA ? value : null;
  } catch {
    return null;
  }
}
