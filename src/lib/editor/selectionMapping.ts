/**
 * Map one displayed face index back to an editable base face.
 *
 * A base-cage view uses base indices directly. An evaluated view needs a
 * provenance map; without one, treating the index as a base index would select
 * unrelated topology.
 */
export function displayedFaceToBase(
  face: number,
  displayIsBase: boolean,
  faceBase: Int32Array | null | undefined
): number | null {
  if (displayIsBase) {
    return face >= 0 ? face : null;
  }
  if (!faceBase) {
    return null;
  }
  const base = faceBase[face] ?? -1;
  return base >= 0 ? base : null;
}
