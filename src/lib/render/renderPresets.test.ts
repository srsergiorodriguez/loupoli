import { describe, expect, it } from 'vitest';
import {
  OUTPUT_RESOLUTION_PRESETS,
  VIRTUAL_RESOLUTION_PRESETS,
  resolutionPresetById,
  resolutionPresetValue
} from './renderPresets';

describe('render resolution presets', () => {
  it('keeps every preset inside the renderer limits', () => {
    for (const preset of [
      ...VIRTUAL_RESOLUTION_PRESETS,
      ...OUTPUT_RESOLUTION_PRESETS
    ]) {
      expect(preset.width).toBeGreaterThan(0);
      expect(preset.height).toBeGreaterThan(0);
      expect(preset.width).toBeLessThanOrEqual(4096);
      expect(preset.height).toBeLessThanOrEqual(4096);
      expect(preset.label).toContain('×');
    }
    expect(new Set(VIRTUAL_RESOLUTION_PRESETS.map((item) => item.id)).size).toBe(
      VIRTUAL_RESOLUTION_PRESETS.length
    );
    expect(new Set(OUTPUT_RESOLUTION_PRESETS.map((item) => item.id)).size).toBe(
      OUTPUT_RESOLUTION_PRESETS.length
    );
  });

  it('matches current dimensions and falls back to custom', () => {
    expect(resolutionPresetValue(VIRTUAL_RESOLUTION_PRESETS, 320, 240)).toBe(
      'ps1-4-3'
    );
    expect(resolutionPresetValue(OUTPUT_RESOLUTION_PRESETS, 1920, 1080)).toBe(
      '1080p'
    );
    expect(resolutionPresetValue(OUTPUT_RESOLUTION_PRESETS, 1234, 567)).toBe(
      'custom'
    );
    expect(resolutionPresetById(OUTPUT_RESOLUTION_PRESETS, '1080p')).toEqual({
      id: '1080p',
      label: '1080p · 1920 × 1080',
      width: 1920,
      height: 1080
    });
  });
});
