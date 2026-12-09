/** One named virtual or output resolution choice. */
export interface ResolutionPreset {
  readonly id: string;
  readonly label: string;
  readonly width: number;
  readonly height: number;
}

/** Common internal render sizes, including PS1-era virtual resolutions. */
export const VIRTUAL_RESOLUTION_PRESETS: readonly ResolutionPreset[] = [
  { id: 'ps1-4-3', label: 'PS1 4:3 · 320 × 240', width: 320, height: 240 },
  { id: 'ps1-16-9', label: 'PS1 16:9 · 320 × 180', width: 320, height: 180 },
  { id: '480p', label: '480p · 640 × 360', width: 640, height: 360 },
  { id: '540p', label: '540p · 960 × 540', width: 960, height: 540 },
  { id: '720p', label: '720p · 1280 × 720', width: 1280, height: 720 },
  { id: '1080p', label: '1080p · 1920 × 1080', width: 1920, height: 1080 },
  { id: 'square-512', label: 'Square · 512 × 512', width: 512, height: 512 },
  { id: 'portrait-360', label: 'Portrait · 360 × 640', width: 360, height: 640 }
];

/** Common delivery image and video sizes. */
export const OUTPUT_RESOLUTION_PRESETS: readonly ResolutionPreset[] = [
  { id: '360p', label: '360p · 640 × 360', width: 640, height: 360 },
  { id: '720p', label: '720p · 1280 × 720', width: 1280, height: 720 },
  { id: '1080p', label: '1080p · 1920 × 1080', width: 1920, height: 1080 },
  { id: '1440p', label: '1440p · 2560 × 1440', width: 2560, height: 1440 },
  { id: '2160p', label: '4K · 3840 × 2160', width: 3840, height: 2160 },
  { id: 'square-1080', label: 'Square · 1080 × 1080', width: 1080, height: 1080 },
  { id: 'portrait-1080', label: 'Portrait · 1080 × 1920', width: 1080, height: 1920 }
];

/** Return the matching preset id, or `custom` when no preset matches. */
export function resolutionPresetValue(
  presets: readonly ResolutionPreset[],
  width: number,
  height: number
): string {
  return (
    presets.find(
      (preset) => preset.width === width && preset.height === height
    )?.id ?? 'custom'
  );
}

/** Find one resolution preset by id. */
export function resolutionPresetById(
  presets: readonly ResolutionPreset[],
  id: string
): ResolutionPreset | null {
  return presets.find((preset) => preset.id === id) ?? null;
}
