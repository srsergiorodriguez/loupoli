/** Distance-fog mode used by the viewport and final renderer. */
export type FogMode = 'linear' | 'exp2';

/** Serializable scene fog settings. */
export interface FogSettings {
  readonly enabled: boolean;
  readonly color: string;
  readonly mode: FogMode;
  readonly near: number;
  readonly far: number;
  readonly density: number;
}

/** Fog defaults keep legacy projects visually unchanged until enabled. */
export const DEFAULT_FOG: FogSettings = {
  enabled: false,
  color: '#20242a',
  mode: 'linear',
  near: 4,
  far: 28,
  density: 0.08
};

function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? value
    : fallback;
}

/** Validate and clamp one serialized fog configuration. */
export function normalizeFog(value: unknown): FogSettings {
  const raw = (typeof value === 'object' && value !== null
    ? value
    : {}) as Partial<FogSettings>;
  const color =
    typeof raw.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(raw.color)
      ? raw.color
      : DEFAULT_FOG.color;
  const near = Math.max(0, finite(raw.near, DEFAULT_FOG.near));
  const far = Math.max(near + 0.01, finite(raw.far, DEFAULT_FOG.far));
  const density = Math.max(0.0001, finite(raw.density, DEFAULT_FOG.density));
  return {
    enabled: raw.enabled === true,
    color,
    mode: raw.mode === 'exp2' ? 'exp2' : 'linear',
    near,
    far,
    density
  };
}

/** Fog blend amount for one camera-space distance. 0 clear, 1 fully fogged. */
export function fogAmount(distance: number, settings: FogSettings): number {
  if (!settings.enabled || !Number.isFinite(distance) || distance <= 0) {
    return 0;
  }
  if (settings.mode === 'exp2') {
    const density = Math.max(0.0001, settings.density);
    return 1 - Math.exp(-density * density * distance * distance);
  }
  return Math.max(
    0,
    Math.min(1, (distance - settings.near) / (settings.far - settings.near))
  );
}
