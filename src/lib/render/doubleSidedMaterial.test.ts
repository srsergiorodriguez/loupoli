import { describe, expect, it } from 'vitest';
import {
  MeshBasicMaterial,
  ShaderMaterial,
  Texture,
  Vector4
} from 'three';
import { doubleSidedMaterialClone } from './MeshNodeView';

describe('doubleSidedMaterialClone', () => {
  it('shares the source map instead of cloning a texture snapshot', () => {
    const texture = new Texture();
    const material = new MeshBasicMaterial({ map: texture });
    const clone = doubleSidedMaterialClone(material) as MeshBasicMaterial;
    expect(clone).not.toBe(material);
    expect(clone.map).toBe(texture);
  });

  it('shares the PS1 uMap texture uniform', () => {
    const texture = new Texture();
    const material = new ShaderMaterial({
      uniforms: {
        uMap: { value: texture },
        uSnapResolution: { value: new Vector4(320, 240, 0, 0) }
      }
    });
    const clone = doubleSidedMaterialClone(material) as ShaderMaterial;
    expect(clone.uniforms.uMap.value).toBe(texture);
    expect(clone.uniforms.uSnapResolution).not.toBe(
      material.uniforms.uSnapResolution
    );
  });
});
