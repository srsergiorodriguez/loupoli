import { describe, expect, it } from 'vitest';
import { displayedFaceToBase } from './selectionMapping';

describe('displayedFaceToBase', () => {
  it('uses display indices directly for a base-cage view', () => {
    expect(displayedFaceToBase(4, true, null)).toBe(4);
  });

  it('maps evaluated faces through provenance', () => {
    const map = new Int32Array([2, -1, 7]);
    expect(displayedFaceToBase(0, false, map)).toBe(2);
    expect(displayedFaceToBase(1, false, map)).toBeNull();
    expect(displayedFaceToBase(2, false, map)).toBe(7);
  });

  it('refuses to identity-map an evaluated face without provenance', () => {
    expect(displayedFaceToBase(3, false, null)).toBeNull();
  });
});
