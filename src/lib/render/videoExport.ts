/** Video formats exposed by the Render workspace. */
export type VideoFormat = 'webm' | 'mp4';

const CANDIDATES: Record<VideoFormat, readonly string[]> = {
  webm: [
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm'
  ],
  mp4: [
    'video/mp4;codecs=avc1.42E01E',
    'video/mp4;codecs=avc1',
    'video/mp4'
  ]
};

/** Return the first MediaRecorder MIME type supported by this WebView. */
export function videoMimeFor(format: VideoFormat): string | null {
  if (typeof MediaRecorder === 'undefined') {
    return null;
  }
  for (const mime of CANDIDATES[format]) {
    if (MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return null;
}

/** File extension for a supported video format. */
export function videoExtension(format: VideoFormat): string {
  return format;
}

/** Maximum encoded frames for one video export. */
export const MAX_VIDEO_FRAMES = 1200;

/** Maximum user-selectable animation loops. */
export const MAX_VIDEO_REPEATS = 20;

/** Resolved source/output frame counts for one repeated video export. */
export interface VideoLoopPlan {
  readonly sourceFrames: number;
  readonly requestedRepeats: number;
  readonly repeats: number;
  readonly outputFrames: number;
  readonly limited: boolean;
}

/** Clamp loop repeats to both the user bound and the output-frame budget. */
export function planVideoLoops(
  sourceFrames: number,
  requestedRepeats: number
): VideoLoopPlan {
  const source = Math.max(1, Math.round(sourceFrames));
  const requested = Math.max(
    1,
    Math.min(MAX_VIDEO_REPEATS, Math.round(requestedRepeats))
  );
  const maxRepeats = Math.max(1, Math.floor(MAX_VIDEO_FRAMES / source));
  const repeats = Math.min(requested, maxRepeats);
  return {
    sourceFrames: source,
    requestedRepeats: requested,
    repeats,
    outputFrames: source * repeats,
    limited: repeats < requested
  };
}

/** Human-readable format name. */
export function videoLabel(format: VideoFormat): string {
  return format === 'webm' ? 'WebM' : 'MP4';
}
