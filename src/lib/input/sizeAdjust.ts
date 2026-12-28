/**
 * Step multiplier for a held brush-size key.
 *
 * The first four keydowns move by 1 texel. Each further group of four repeats
 * doubles the step, reaching 32 texels. This keeps a single tap precise while
 * making a held key useful across the full 1–512 texel range.
 */
export function acceleratedSizeStep(repeats: number): number {
  const count = Number.isFinite(repeats)
    ? Math.max(0, Math.floor(repeats))
    : 0;
  return 2 ** Math.min(5, Math.floor(count / 4));
}
