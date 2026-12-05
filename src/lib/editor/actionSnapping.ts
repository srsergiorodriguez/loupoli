import type { MeshActionKind } from './types';

/** Fractional snap increment for actions whose value is a percentage. */
export const ACTION_PERCENT_SNAP = 0.05;

/**
 * Snap a pointer-driven one-shot action amount.
 *
 * World-space actions use the active grid step, while normalized actions
 * (inset, loop cut, loop slide) use a 5% increment. Typed exact values bypass
 * this helper.
 */
export function snapActionAmount(
  kind: MeshActionKind,
  value: number,
  enabled: boolean,
  worldStep: number
): number {
  if (!enabled) {
    return value;
  }
  const step =
    kind === 'extrude' || kind === 'bevel'
      ? Math.max(1e-6, worldStep)
      : ACTION_PERCENT_SNAP;
  return Math.round(value / step) * step;
}
