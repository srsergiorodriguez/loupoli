import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  TextureAsset,
  TextureAssetCommand,
  textureAssetStatesEqual,
  withFreshTextureLayerIds
} from './TextureAsset';

class FakeContext {
  globalAlpha = 1;
  fillStyle = '';
  clearRect(): void {}
  fillRect(): void {}
  putImageData(): void {}
  save(): void {}
  restore(): void {}
  translate(): void {}
  rotate(): void {}
  drawImage(): void {}
  getImageData(): ImageData {
    return { data: new Uint8ClampedArray([12, 34, 56, 255]) } as ImageData;
  }
}

class FakeCanvas {
  width = 0;
  height = 0;
  readonly context = new FakeContext();
  getContext(): FakeContext {
    return this.context;
  }
  async convertToBlob(): Promise<Blob> {
    return new Blob([new Uint8Array([9, 9, 9])], { type: 'image/png' });
  }
}

class FakeOffscreenCanvas extends FakeCanvas {}

describe('TextureAsset', () => {
  beforeEach(() => {
    vi.stubGlobal('OffscreenCanvas', FakeOffscreenCanvas);
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(async () => ({ close() {} }))
    );
    vi.stubGlobal('document', {
      createElement: () => new FakeCanvas()
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('switches sampling filters without touching layers', () => {
    const stack = new TextureAsset({
      id: 'filter-test',
      name: 'Filter',
      width: 64,
      height: 64,
      filter: 'nearest',
      checkerA: '#000000',
      checkerB: '#ffffff'
    });
    expect(stack.textureFilter).toBe('nearest');
    expect(stack.setFilter('linear')).toBe(true);
    expect(stack.textureFilter).toBe('linear');
    expect(stack.layerCount).toBe(1);
  });

  it('starts with a solid base and adds a layer', () => {
    const stack = new TextureAsset({
      id: 'test-asset',
      name: 'Test',
      width: 64,
      height: 64,
      checkerA: '#000000',
      checkerB: '#ffffff'
    });
    expect(stack.layerCount).toBe(1);
    expect(stack.summaries()[0].pattern).toBe('solid');
    expect(stack.summaries()[0].name).toBe('Base');
    expect(stack.addLayer()).toBe(true);
    expect(stack.layerCount).toBe(2);
    expect(stack.activeLayerId).toBe(stack.summaries()[1].id);
    expect(stack.summaries()[1].opacity).toBe(1);
    stack.dispose();
  });

  it('rasterizes a placed bitmap transform as one raster layer', () => {
    const stack = new TextureAsset({
      id: 'placement-test',
      name: 'Placement',
      width: 64,
      height: 64,
      checkerA: '#000000',
      checkerB: '#000000'
    });
    const bitmap = { width: 20, height: 10 } as ImageBitmap;
    expect(
      stack.importBitmapLayer(bitmap, 'Placed image', {
        x: 32,
        y: 30,
        width: 20,
        height: 10,
        rotation: 0.25
      }, { opacity: 0.55, blendMode: 'screen' })
    ).toBe(true);
    expect(stack.layerCount).toBe(2);
    expect(stack.summaries()[1].kind).toBe('raster');
    expect(stack.summaries()[1].name).toBe('Placed image');
    expect(stack.summaries()[1].opacity).toBe(0.55);
    expect(stack.summaries()[1].blendMode).toBe('screen');
    stack.dispose();
  });

  it('undoes and redoes a metadata transition', () => {
    const stack = new TextureAsset({
      id: 'test-asset',
      name: 'Test',
      width: 64,
      height: 64,
      checkerA: '#000000',
      checkerB: '#ffffff'
    });
    const before = stack.snapshot();
    stack.addLayer();
    stack.setColor(stack.activeLayerId as string, '#ff0000');
    stack.setOpacity(stack.activeLayerId as string, 0.25);
    const after = stack.snapshot();
    expect(textureAssetStatesEqual(before, after)).toBe(false);

    const command = new TextureAssetCommand(stack, before, after, 'Texture edit');
    command.undo();
    expect(stack.layerCount).toBe(1);
    expect(stack.snapshot()).toEqual(before);
    command.execute();
    expect(stack.layerCount).toBe(2);
    expect(stack.snapshot()).toEqual(after);
    stack.dispose();
  });

  it('renames and changes a blend mode with undo', () => {
    const stack = new TextureAsset({
      id: 'test-asset',
      name: 'Test',
      width: 64,
      height: 64,
      checkerA: '#000000',
      checkerB: '#ffffff'
    });
    const before = stack.snapshot();
    stack.addLayer();
    const id = stack.activeLayerId as string;
    expect(stack.setName(id, 'Ink')).toBe(true);
    expect(stack.setBlendMode(id, 'multiply')).toBe(true);
    expect(stack.summaries()[1].name).toBe('Ink');
    expect(stack.summaries()[1].blendMode).toBe('multiply');
    const after = stack.snapshot();
    const command = new TextureAssetCommand(stack, before, after, 'Layer edit');
    command.undo();
    expect(stack.layerCount).toBe(1);
    command.execute();
    expect(stack.activeLayerId).toBe(id);
    expect(stack.summaries()[1].name).toBe('Ink');
    stack.dispose();
  });

  it('reorders, hides, and caps layers', () => {
    const stack = new TextureAsset({
      id: 'test-asset',
      name: 'Test',
      width: 64,
      height: 64,
      checkerA: '#000000',
      checkerB: '#ffffff'
    });
    const base = stack.summaries()[0];
    stack.addLayer();
    const top = stack.summaries()[1];
    expect(stack.moveLayer(top.id, -1)).toBe(true);
    expect(stack.summaries()[0].id).toBe(top.id);
    stack.addLayer('Middle');
    const middle = stack.summaries()[1];
    const latest = stack.summaries()[2];
    expect(stack.moveLayerTo(latest.id, middle.id, true)).toBe(true);
    expect(stack.summaries()[1].id).toBe(latest.id);
    expect(stack.summaries()[2].id).toBe(middle.id);
    expect(stack.setVisible(base.id, false)).toBe(true);
    expect(stack.summaries().find((layer) => layer.id === base.id)?.visible).toBe(false);
    while (stack.addLayer()) {
      // fill to the cap
    }
    expect(stack.layerCount).toBe(8);
    stack.dispose();
  });

  it('supports transparent layers and alpha modes', () => {
    const stack = new TextureAsset({
      id: 'alpha-test',
      name: 'Alpha',
      width: 64,
      height: 64
    });
    expect(stack.textureAlphaMode).toBe('opaque');
    expect(stack.rename('Stone Atlas')).toBe(true);
    expect(stack.name).toBe('Stone Atlas');
    expect(stack.addLayer('Transparent', 'transparent')).toBe(true);
    expect(stack.summaries().at(-1)?.pattern).toBe('transparent');
    expect(stack.setAlphaMode('cutout')).toBe(true);
    expect(stack.textureAlphaMode).toBe('cutout');
    stack.dispose();
  });

  it('samples a composited texture pixel', () => {
    const stack = new TextureAsset({
      id: 'sample-test',
      name: 'Sample',
      width: 32,
      height: 32,
      checkerA: '#000000',
      checkerB: '#000000'
    });
    expect(stack.sampleComposite(0, 0)).toEqual({
      r: 12,
      g: 34,
      b: 56,
      a: 1
    });
    expect(stack.sampleComposite(-1, 0)).toBeNull();
    stack.dispose();
  });

  it('reuses imported layer PNGs until pixels or fill metadata change', async () => {
    const stack = new TextureAsset({
      id: 'cache-test',
      name: 'Cache',
      width: 64,
      height: 64,
      checkerA: '#000000',
      checkerB: '#ffffff'
    });
    const basePng = new Uint8Array([1, 2, 3]);
    const paintPng = new Uint8Array([4, 5, 6]);
    await stack.importData({
      width: 64,
      height: 64,
      activeId: 'base',
      layers: [
        {
          id: 'base',
          name: 'Base',
          visible: true,
          opacity: 1,
          color: '#c8c2ad',
          pattern: 'solid',
          blendMode: 'normal',
          kind: 'fill',
          role: 'color',
          png: basePng
        },
        {
          id: 'paint',
          name: 'Paint',
          visible: true,
          opacity: 1,
          color: '#ffffff',
          pattern: 'solid',
          blendMode: 'normal',
          kind: 'raster',
          role: 'color',
          png: paintPng
        }
      ]
    });
    const convert = vi.spyOn(FakeCanvas.prototype, 'convertToBlob');

    const first = await stack.exportData();
    expect(first.layers[0].png).toBe(basePng);
    expect(first.layers[1].png).toBe(paintPng);
    expect(convert).not.toHaveBeenCalled();

    // Metadata changes that cannot affect pixels must keep the cache.
    stack.setOpacity('paint', 0.5);
    await stack.exportData();
    expect(convert).not.toHaveBeenCalled();

    // A fill pattern change invalidates only that fill layer.
    stack.setPattern('base', 'checker');
    await stack.exportData();
    expect(convert).toHaveBeenCalledTimes(1);

    // A raster pixel change invalidates only that raster layer.
    stack.setLayerPixels('paint', {
      width: 64,
      height: 64,
      data: new Uint8ClampedArray(64 * 64 * 4)
    } as ImageData);
    const third = await stack.exportData();
    expect(convert).toHaveBeenCalledTimes(2);
    expect(third.layers[1].png).not.toBe(paintPng);
    stack.dispose();
  });

  it('rejects removed texture effect layer kinds', async () => {
    const stack = new TextureAsset({
      id: 'legacy-effect-test',
      name: 'Legacy',
      width: 64,
      height: 64,
      checkerA: '#000000',
      checkerB: '#ffffff'
    });
    await expect(
      stack.importData({
        width: 64,
        height: 64,
        activeId: 'legacy',
        layers: [
          {
            id: 'legacy',
            name: 'Posterize',
            visible: true,
            opacity: 1,
            color: '#ffffff',
            pattern: 'solid',
            blendMode: 'normal',
            kind: 'effect' as unknown as 'fill',
            role: 'color',
            png: new Uint8Array([1, 2, 3])
          }
        ]
      })
    ).rejects.toThrow('no longer supported');
    stack.dispose();
  });
});
  it('remaps layer ids when cloning texture data', () => {
    const data = {
      width: 8,
      height: 8,
      activeId: 'texlayer-source',
      layers: [
        {
          id: 'texlayer-source',
          name: 'Base',
          visible: true,
          opacity: 1,
          color: '#ffffff',
          pattern: 'solid' as const,
          blendMode: 'normal' as const,
          kind: 'fill' as const,
          role: 'color' as const,
          png: new Uint8Array([1, 2, 3])
        }
      ]
    };
    const copy = withFreshTextureLayerIds(data);
    expect(copy.layers[0].id).not.toBe(data.layers[0].id);
    expect(copy.activeId).toBe(copy.layers[0].id);
    expect(copy.layers[0].png).toBe(data.layers[0].png);
  });
