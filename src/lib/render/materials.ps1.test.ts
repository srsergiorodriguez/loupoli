import { Color, Texture } from 'three';
import { describe, expect, it } from 'vitest';
import { createPs1Material, createSkinnedPs1Material } from './materials';

describe('PS1 vertex snapping', () => {
  it('skips vertices at or behind the near plane', () => {
    const materials = [
      createPs1Material(new Texture()),
      createSkinnedPs1Material(new Texture(), new Color('#ffffff'))
    ];

    for (const material of materials) {
      expect(material.vertexShader).toContain(
        'uSnapEnabled > 0.5 && clip.w > 0.00001'
      );
      expect(material.vertexShader).toContain('vec2 ndc = clip.xy / clip.w;');
      expect(material.vertexShader).not.toContain('max(clip.w,');
    }
  });

  it('supports batched static surface transforms', () => {
    const material = createPs1Material(new Texture());
    expect(material.vertexShader).toContain(
      '#include <batching_pars_vertex>'
    );
    expect(material.vertexShader).toContain('#include <batching_vertex>');
    expect(material.vertexShader).toContain(
      'localPosition = batchingMatrix * localPosition;'
    );
  });
});
