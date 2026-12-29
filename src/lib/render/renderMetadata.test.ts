import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { readPngText } from './pngMetadata';
import {
  createRenderCameraMetadata,
  createRenderMetadataManifest,
  embedRenderCameraMetadata,
  readRenderCameraMetadata,
  renderManifestJson,
  renderMetadataJson,
  RENDER_METADATA_COMMENT,
  RENDER_PNG_COMMENT_KEYWORD,
  type RenderCameraMetadataInput
} from './renderMetadata';

const base: RenderCameraMetadataInput = {
  camera: {
    position: [4, -6, 4],
    target: [0, 0, 0],
    fov: 42,
    projection: 'perspective',
    orthoScale: 5
  },
  cameraId: 'camera-1',
  cameraName: 'Camera',
  fileName: 'Scene-render.png',
  virtualWidth: 1280,
  virtualHeight: 720,
  outputWidth: 1920,
  outputHeight: 1080,
  upscale: 'smooth',
  shading: 'lit',
  shadowMode: 'pcf',
  transparent: false,
  clipId: 'clip-1',
  clipName: 'Animation 1',
  frame: 12,
  fps: 24
};

describe('render camera metadata', () => {
  it('records a perspective camera, virtual aspect, clip planes, and world conventions', () => {
    const metadata = createRenderCameraMetadata(base);
    expect(metadata.schema).toBe('loupoli.render-camera.v1');
    expect(metadata.comment).toBe(RENDER_METADATA_COMMENT);
    expect(metadata.comment).toContain('Z-up');
    expect(metadata.comment).toContain('vertical');
    expect(metadata.camera).toMatchObject({
      id: 'camera-1',
      projection: 'perspective',
      position: [4, -6, 4],
      target: [0, 0, 0],
      up: [0, 0, 1],
      verticalFovDegrees: 42,
      near: 0.01,
      far: 500
    });
    expect(metadata.image.aspect).toBeCloseTo(1280 / 720);
    expect(metadata.image).toMatchObject({
      format: 'png',
      virtualWidth: 1280,
      virtualHeight: 720,
      outputWidth: 1920,
      outputHeight: 1080,
      upscale: 'smooth'
    });
    expect(metadata.animation).toMatchObject({
      clipId: 'clip-1',
      frame: 12,
      fps: 24,
      timeSeconds: 0.5
    });
  });

  it('uses the orthographic view height and clip range for a parallel camera', () => {
    const metadata = createRenderCameraMetadata({
      ...base,
      camera: { ...base.camera, projection: 'orthographic', orthoScale: 8 }
    });
    expect(metadata.camera.projection).toBe('orthographic');
    expect(metadata.camera.orthographicHeight).toBe(8);
    expect(metadata.camera.near).toBe(0.01);
    expect(metadata.camera.far).toBe(1000);
  });

  it('marks GIF manifests as GIF image metadata', () => {
    const metadata = createRenderCameraMetadata({
      ...base,
      fileName: 'Scene.gif'
    });
    expect(metadata.image.format).toBe('gif');
  });

  it('embeds readable JSON and a comment in a PNG without losing the image', () => {
    const original = new Uint8Array(
      readFileSync(new URL('../../../public/favicon.png', import.meta.url))
    );
    const metadata = createRenderCameraMetadata(base);
    const embedded = embedRenderCameraMetadata(original, metadata);
    expect(embedded.length).toBeGreaterThan(original.length);
    expect(Array.from(embedded.subarray(0, 8))).toEqual(
      Array.from(original.subarray(0, 8))
    );
    expect(readRenderCameraMetadata(embedded)).toEqual(metadata);
    expect(readPngText(embedded, RENDER_PNG_COMMENT_KEYWORD)).toBe(
      metadata.comment
    );
    expect(readPngText(embedded, 'loupoli.camera')).toBe(
      renderMetadataJson(metadata)
    );
    expect(embedRenderCameraMetadata(embedded, metadata).length).toBe(
      embedded.length
    );
  });

  it('builds a frame-ordered manifest containing each embedded payload', () => {
    const metadata = createRenderCameraMetadata(base);
    const manifest = createRenderMetadataManifest([metadata]);
    expect(manifest.schema).toBe('loupoli.render-manifest.v1');
    expect(manifest.frames[0]).toEqual(metadata);
    expect(JSON.parse(renderManifestJson(manifest))).toEqual(manifest);
  });
});
