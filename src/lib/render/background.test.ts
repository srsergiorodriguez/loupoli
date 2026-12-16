import { describe, expect, it } from 'vitest';
import {
  backgroundFallbackColor,
  buildSkyboxImage,
  DEFAULT_SCENE_BACKGROUND,
  normalizeSceneBackground,
  sampleGradientScreen,
  sampleSkyboxImage,
  SKYBOX_TEXTURE_HEIGHT,
  SKYBOX_TEXTURE_WIDTH
} from './background';

describe('document environment background', () => {
  it('validates and normalizes background fields', () => {
    expect(normalizeSceneBackground(undefined)).toEqual({
      ...DEFAULT_SCENE_BACKGROUND
    });
    const gradient = normalizeSceneBackground({
      mode: 'gradient',
      gradientTop: '#AABBCC',
      gradientBottom: '#112233'
    });
    expect(gradient.mode).toBe('gradient');
    expect(gradient.gradientTop).toBe('#aabbcc');
    expect(gradient.gradientBottom).toBe('#112233');
    expect(gradient.solid).toBe(DEFAULT_SCENE_BACKGROUND.solid);
    expect(() =>
      normalizeSceneBackground({ mode: 'skybox', cloudCoverage: 2 })
    ).toThrow(/Cloud coverage/);
    expect(() =>
      normalizeSceneBackground({ mode: 'skybox', skyTop: 'red' })
    ).toThrow(/hex color/);
    expect(() =>
      normalizeSceneBackground({ mode: 'unknown' })
    ).toThrow(/mode/);
  });

  it('samples screen gradients and supplies a letterbox fallback', () => {
    const background = normalizeSceneBackground({
      mode: 'gradient',
      gradientTop: '#000000',
      gradientBottom: '#ffffff'
    });
    expect(sampleGradientScreen(background, 0)).toEqual([0, 0, 0]);
    expect(sampleGradientScreen(background, 1)).toEqual([255, 255, 255]);
    expect(backgroundFallbackColor(background)).toBe('#808080');
    expect(
      backgroundFallbackColor(
        normalizeSceneBackground({ mode: 'skybox', skyHorizon: '#abcdef' })
      )
    ).toBe('#abcdef');
  });

  it('generates a deterministic low-resolution sky image', () => {
    const background = normalizeSceneBackground({
      mode: 'skybox',
      cloudCoverage: 0.4
    });
    const first = buildSkyboxImage(background);
    const second = buildSkyboxImage(background);
    expect(first.width).toBe(SKYBOX_TEXTURE_WIDTH);
    expect(first.height).toBe(SKYBOX_TEXTURE_HEIGHT);
    expect(first.data).toEqual(second.data);
    expect(sampleSkyboxImage(first, 0, 1, 0)[0]).toBe(
      Math.round(Math.round(parseInt(background.skyTop.slice(1, 3), 16) / 255 * 31) / 31 * 255)
    );
    expect(sampleSkyboxImage(first, 0, -1, 0)[0]).toBe(
      Math.round(Math.round(parseInt(background.skyGround.slice(1, 3), 16) / 255 * 31) / 31 * 255)
    );
    const clear = buildSkyboxImage({ ...background, cloudCoverage: 0 });
    expect(clear.data).not.toEqual(first.data);
  });
});
