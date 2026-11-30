/** Canvas origin at which a frozen clone source is drawn for a dirty region. */
export interface CloneSourceDrawOrigin {
  readonly x: number;
  readonly y: number;
}

/**
 * Compute the translated source origin for a dirty destination rectangle.
 *
 * Source texel `S` must land at destination `S + offset`, so the source canvas
 * is drawn at `offset - regionOrigin` inside a region-sized scratch canvas.
 */
export function cloneSourceDrawOrigin(
  offsetX: number,
  offsetY: number,
  regionX: number,
  regionY: number
): CloneSourceDrawOrigin {
  return {
    x: offsetX - regionX,
    y: offsetY - regionY
  };
}
