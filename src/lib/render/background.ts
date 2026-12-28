/**
 * Document-level world background.
 *
 * Solid and gradient backgrounds are screen-space. A skybox is a procedural
 * world-space environment projected from the view direction. The generated
 * image is linear-filtered; retro color depth and dithering remain Render
 * effects.
 */

/** Supported document background modes. */
export type SceneBackgroundMode = 'solid' | 'gradient' | 'skybox';

/** Complete, serializable document background configuration. */
export interface SceneBackground {
  readonly mode: SceneBackgroundMode;
  /** Solid-mode colour. */
  readonly solid: string;
  /** Screen-space gradient colours, top and bottom. */
  readonly gradientTop: string;
  readonly gradientBottom: string;
  /** World-space procedural sky colours. */
  readonly skyTop: string;
  readonly skyHorizon: string;
  readonly skyGround: string;
  /** 0–1 cloud density in the lower sky. */
  readonly cloudCoverage: number;
}

/** Values controlled by the sky style selector. */
type SkyStyleValues = Pick<
  SceneBackground,
  'skyTop' | 'skyHorizon' | 'skyGround' | 'cloudCoverage'
>;

/** One named palette for the procedural sky. */
export interface SkyboxPreset {
  readonly id: string;
  readonly label: string;
  readonly values: SkyStyleValues;
}

/**
 * Curated sky palettes. Selecting one fills the existing sky fields; editing
 * any of those fields makes the current sky Custom.
 */
export const SKYBOX_PRESETS = [
  {
    id: 'clear-day',
    label: 'Clear day',
    values: {
      skyTop: '#6ba8df',
      skyHorizon: '#e8f0ee',
      skyGround: '#9fc2a5',
      cloudCoverage: 0.35
    }
  },
  {
    id: 'golden-hour',
    label: 'Golden hour',
    values: {
      skyTop: '#3f6b9e',
      skyHorizon: '#f2b374',
      skyGround: '#786b58',
      cloudCoverage: 0.3
    }
  },
  {
    id: 'dusk',
    label: 'Dusk',
    values: {
      skyTop: '#24294f',
      skyHorizon: '#cf6f70',
      skyGround: '#35303d',
      cloudCoverage: 0.24
    }
  },
  {
    id: 'night',
    label: 'Night',
    values: {
      skyTop: '#070b1a',
      skyHorizon: '#1c2a44',
      skyGround: '#0a1018',
      cloudCoverage: 0.12
    }
  },
  {
    id: 'overcast',
    label: 'Overcast',
    values: {
      skyTop: '#738597',
      skyHorizon: '#c9d2d8',
      skyGround: '#7d8786',
      cloudCoverage: 0.78
    }
  }
] as const satisfies readonly SkyboxPreset[];

/** Stable ids for the built-in sky palettes. */
export type SkyboxPresetId = (typeof SKYBOX_PRESETS)[number]['id'];

/** Default environment preserves the existing dark canvas. */
export const DEFAULT_SCENE_BACKGROUND: SceneBackground = {
  mode: 'solid',
  solid: '#121214',
  gradientTop: '#304b67',
  gradientBottom: '#121214',
  ...SKYBOX_PRESETS[0].values
};

/** Equirectangular sky resolution, generated once per background change. */
export const SKYBOX_TEXTURE_WIDTH = 512;
export const SKYBOX_TEXTURE_HEIGHT = 256;

const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;
const BACKGROUND_MODES: readonly SceneBackgroundMode[] = [
  'solid',
  'gradient',
  'skybox'
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readColor(
  value: unknown,
  fallback: string,
  label: string
): string {
  if (value === undefined) {
    return fallback;
  }
  if (typeof value !== 'string' || !HEX_COLOR.test(value)) {
    throw new Error(`${label} must be a six-digit hex color.`);
  }
  return value.toLowerCase();
}

/**
 * Merge and validate a background patch.
 *
 * Unknown fields are rejected: recipes, serialized projects, and UI patches
 * should agree on the exact environment shape.
 */
export function normalizeSceneBackground(
  value: unknown,
  fallback: SceneBackground = DEFAULT_SCENE_BACKGROUND
): SceneBackground {
  if (value === undefined) {
    return { ...fallback };
  }
  if (!isRecord(value)) {
    throw new Error('Background must be an object.');
  }
  const allowed = new Set([
    'mode',
    'solid',
    'gradientTop',
    'gradientBottom',
    'skyTop',
    'skyHorizon',
    'skyGround',
    'cloudCoverage'
  ]);
  for (const key of Object.keys(value)) {
    if (!allowed.has(key)) {
      throw new Error(`Unknown background field "${key}".`);
    }
  }
  const mode = value.mode ?? fallback.mode;
  if (
    typeof mode !== 'string' ||
    !(BACKGROUND_MODES as readonly string[]).includes(mode)
  ) {
    throw new Error('Background mode must be "solid", "gradient", or "skybox".');
  }
  const cloudCoverage =
    value.cloudCoverage === undefined
      ? fallback.cloudCoverage
      : value.cloudCoverage;
  if (
    typeof cloudCoverage !== 'number' ||
    !Number.isFinite(cloudCoverage) ||
    cloudCoverage < 0 ||
    cloudCoverage > 1
  ) {
    throw new Error('Cloud coverage must be between 0 and 1.');
  }
  return {
    mode: mode as SceneBackgroundMode,
    solid: readColor(value.solid, fallback.solid, 'Solid background'),
    gradientTop: readColor(
      value.gradientTop,
      fallback.gradientTop,
      'Gradient top'
    ),
    gradientBottom: readColor(
      value.gradientBottom,
      fallback.gradientBottom,
      'Gradient bottom'
    ),
    skyTop: readColor(value.skyTop, fallback.skyTop, 'Sky top'),
    skyHorizon: readColor(
      value.skyHorizon,
      fallback.skyHorizon,
      'Sky horizon'
    ),
    skyGround: readColor(value.skyGround, fallback.skyGround, 'Sky ground'),
    cloudCoverage
  };
}

/** Stable cache key for a background configuration. */
export function sceneBackgroundKey(background: SceneBackground): string {
  return [
    background.mode,
    background.solid,
    background.gradientTop,
    background.gradientBottom,
    background.skyTop,
    background.skyHorizon,
    background.skyGround,
    background.cloudCoverage
  ].join('|');
}

/** Identify the built-in sky palette matching the current sky fields. */
export function skyboxPresetFor(
  background: SceneBackground
): SkyboxPresetId | 'custom' {
  const preset = SKYBOX_PRESETS.find(
    ({ values }) =>
      values.skyTop === background.skyTop &&
      values.skyHorizon === background.skyHorizon &&
      values.skyGround === background.skyGround &&
      values.cloudCoverage === background.cloudCoverage
  );
  return preset?.id ?? 'custom';
}

/** Parse a six-digit hex color into sRGB bytes. */
export function hexToRgbBytes(value: string): [number, number, number] {
  return [
    parseInt(value.slice(1, 3), 16),
    parseInt(value.slice(3, 5), 16),
    parseInt(value.slice(5, 7), 16)
  ];
}

function mixBytes(
  a: readonly [number, number, number],
  b: readonly [number, number, number],
  t: number
): [number, number, number] {
  const amount = Math.max(0, Math.min(1, t));
  return [
    a[0] + (b[0] - a[0]) * amount,
    a[1] + (b[1] - a[1]) * amount,
    a[2] + (b[2] - a[2]) * amount
  ];
}

/** A single fallback colour for letterbox bars and render-preview padding. */
export function backgroundFallbackColor(background: SceneBackground): string {
  if (background.mode === 'solid') {
    return background.solid;
  }
  if (background.mode === 'gradient') {
    const [r, g, b] = mixBytes(
      hexToRgbBytes(background.gradientTop),
      hexToRgbBytes(background.gradientBottom),
      0.5
    );
    return `#${[r, g, b]
      .map((channel) => Math.round(channel).toString(16).padStart(2, '0'))
      .join('')}`;
  }
  return background.skyHorizon;
}

/** Screen-space gradient sample in sRGB bytes. `t` runs from top (0) to bottom (1). */
export function sampleGradientScreen(
  background: SceneBackground,
  t: number
): [number, number, number] {
  return mixBytes(
    hexToRgbBytes(background.gradientTop),
    hexToRgbBytes(background.gradientBottom),
    t
  );
}

/** Raw equirectangular sky image in canvas row order (top = zenith). */
export interface SkyboxImage {
  readonly width: number;
  readonly height: number;
  readonly data: Uint8ClampedArray;
}

interface CloudBlob {
  readonly u: number;
  readonly latitude: number;
  readonly radiusU: number;
  readonly radiusLatitude: number;
}

function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function wrapDeltaU(a: number, b: number): number {
  let delta = Math.abs(a - b);
  if (delta > 0.5) {
    delta = 1 - delta;
  }
  return delta;
}

function buildClouds(
  coverage: number
): CloudBlob[] {
  if (coverage <= 0) {
    return [];
  }
  const random = seededRandom(0x5a17c1);
  const clusters = Math.max(1, Math.round(coverage * 11));
  const blobs: CloudBlob[] = [];
  for (let cluster = 0; cluster < clusters; cluster += 1) {
    const centerU = random();
    const centerLatitude = 0.12 + random() * 0.9;
    const radiusU = 0.075 + random() * 0.075;
    const radiusLatitude = 0.1 + random() * 0.08;
    const lobes = 2 + Math.floor(random() * 3);
    blobs.push({
      u: centerU,
      latitude: centerLatitude,
      radiusU,
      radiusLatitude
    });
    for (let lobe = 1; lobe < lobes; lobe += 1) {
      blobs.push({
        u: centerU + (random() - 0.5) * radiusU * 1.4,
        latitude:
          centerLatitude + (random() - 0.5) * radiusLatitude * 0.75,
        radiusU: radiusU * (0.55 + random() * 0.35),
        radiusLatitude: radiusLatitude * (0.6 + random() * 0.35)
      });
    }
  }
  return blobs;
}

/**
 * Build the procedural equirectangular sky used by the viewport and final
 * renders. Top row is the zenith; image u wraps around the horizon.
 */
export function buildSkyboxImage(
  background: SceneBackground
): SkyboxImage {
  const width = SKYBOX_TEXTURE_WIDTH;
  const height = SKYBOX_TEXTURE_HEIGHT;
  const data = new Uint8ClampedArray(width * height * 4);
  const top = hexToRgbBytes(background.skyTop);
  const horizon = hexToRgbBytes(background.skyHorizon);
  const ground = hexToRgbBytes(background.skyGround);
  const cloudColor = hexToRgbBytes('#fff8eb');
  const clouds = buildClouds(background.cloudCoverage);

  for (let y = 0; y < height; y += 1) {
    const latitude = Math.PI * (0.5 - (y + 0.5) / height);
    const sinLatitude = Math.sin(latitude);
    const seaLevel = sinLatitude >= 0;
    for (let x = 0; x < width; x += 1) {
      const u = (x + 0.5) / width;
      let color: [number, number, number];
      if (seaLevel) {
        const amount = Math.pow(Math.max(0, sinLatitude), 0.6);
        color = mixBytes(horizon, top, amount);
      } else {
        const amount = Math.pow(Math.max(0, -sinLatitude), 0.55);
        color = mixBytes(horizon, ground, amount);
      }

      if (seaLevel && clouds.length > 0) {
        let coverage = 0;
        for (const blob of clouds) {
          const du =
            wrapDeltaU(u, ((blob.u % 1) + 1) % 1) / blob.radiusU;
          if (du >= 1) {
            continue;
          }
          const latDelta = (latitude - blob.latitude) / blob.radiusLatitude;
          const distance = du * du + latDelta * latDelta;
          if (distance < 1) {
            coverage = Math.max(coverage, Math.min(1, (1 - distance) * 4));
          }
        }
        if (coverage > 0) {
          color = mixBytes(color, cloudColor, coverage);
        }
      }

      const offset = (y * width + x) * 4;
      data[offset] = color[0];
      data[offset + 1] = color[1];
      data[offset + 2] = color[2];
      data[offset + 3] = 255;
    }
  }

  return { width, height, data };
}

/**
 * Sample the generated sky from a **source** (Y-up equirectangular) direction.
 *
 * The renderer converts world Z-up directions to this source space as
 * `(x, y, z) → (x, z, -y)`, matching its world-space equirect background.
 */
export function sampleSkyboxImage(
  image: SkyboxImage,
  sourceX: number,
  sourceY: number,
  sourceZ: number
): [number, number, number] {
  const y = Math.max(-1, Math.min(1, sourceY));
  const u = Math.atan2(sourceZ, sourceX) / (Math.PI * 2) + 0.5;
  const v = Math.asin(y) / Math.PI + 0.5;

  // Bilinear sampling with wrapping across the seam and clamped poles. This
  // matches the linear-filtered equirect texture used by the WebGL viewport.
  const fx = u * image.width - 0.5;
  const fy = (1 - v) * image.height - 0.5;
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const tx = fx - x0;
  const ty = fy - y0;
  const xa = ((x0 % image.width) + image.width) % image.width;
  const xb = (xa + 1) % image.width;
  const ya = Math.max(0, Math.min(image.height - 1, y0));
  const yb = Math.max(0, Math.min(image.height - 1, y0 + 1));
  const topLeft = (ya * image.width + xa) * 4;
  const topRight = (ya * image.width + xb) * 4;
  const bottomLeft = (yb * image.width + xa) * 4;
  const bottomRight = (yb * image.width + xb) * 4;

  const sample = (channel: number): number => {
    const top =
      image.data[topLeft + channel] * (1 - tx) +
      image.data[topRight + channel] * tx;
    const bottom =
      image.data[bottomLeft + channel] * (1 - tx) +
      image.data[bottomRight + channel] * tx;
    return top * (1 - ty) + bottom * ty;
  };

  return [sample(0), sample(1), sample(2)];
}
