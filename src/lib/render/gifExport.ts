import {
  applyPalette,
  GIFEncoder,
  quantize,
  type GifencEncoder,
  type GifencPalette
} from 'gifenc';

/** Maximum source frames accepted by animated GIF export. */
export const GIF_MAX_FRAMES = 1200;

/** Maximum palette size supported by GIF89a. */
export const GIF_MAX_COLORS = 256;

/** One indexed GIF frame, ready to pass to `writeFrame`. */
export interface GifEncodedFrame {
  readonly index: Uint8Array;
  readonly palette: GifencPalette;
  readonly transparent: boolean;
  readonly transparentIndex: number;
  readonly dispose: number;
}

/**
 * Per-frame GIF delay, rounded through cumulative centisecond boundaries so
 * arbitrary frame rates do not accumulate timing drift.
 */
export function gifFrameDelayMilliseconds(
  frameIndex: number,
  fps: number
): number {
  const safeFps = Math.max(1, fps);
  const before = Math.round((frameIndex * 100) / safeFps);
  const after = Math.round(((frameIndex + 1) * 100) / safeFps);
  return Math.max(1, after - before) * 10;
}

/**
 * Convert one RGBA frame to a 256-color indexed GIF frame.
 *
 * Opaque output uses RGB565 quantization. Transparent output uses one-bit
 * alpha; all transparent pixels are remapped to one palette index so only a
 * single GIF transparent-color slot is used. Each frame gets its own local
 * palette for better color fidelity across changing frames.
 */
export function encodeGifFrame(
  rgba: Uint8Array | Uint8ClampedArray,
  transparentBackground: boolean
): GifEncodedFrame {
  if (rgba.length % 4 !== 0) {
    throw new Error('GIF frame data must contain RGBA pixels.');
  }
  let hasTransparency = false;
  if (transparentBackground) {
    for (let index = 3; index < rgba.length; index += 4) {
      if (rgba[index] < 128) {
        hasTransparency = true;
        break;
      }
    }
  }
  if (!hasTransparency) {
    const palette = quantize(rgba, GIF_MAX_COLORS);
    return {
      index: applyPalette(rgba, palette),
      palette,
      transparent: false,
      transparentIndex: 0,
      dispose: 1
    };
  }

  // Leave one palette slot available in case quantize does not emit an alpha
  // zero entry for this particular frame.
  const palette = quantize(rgba, GIF_MAX_COLORS - 1, {
    format: 'rgba4444',
    oneBitAlpha: true
  });
  let transparentIndex = palette.findIndex(
    (color) => color.length > 3 && color[3] < 128
  );
  if (transparentIndex < 0) {
    transparentIndex = palette.length;
    palette.push([0, 0, 0, 0]);
  }
  const index = applyPalette(rgba, palette, 'rgba4444');
  for (let pixel = 0; pixel < index.length; pixel += 1) {
    if (rgba[pixel * 4 + 3] < 128) {
      index[pixel] = transparentIndex;
    }
  }
  return {
    index,
    palette,
    transparent: true,
    transparentIndex,
    dispose: 2
  };
}

/** Create the encoder stream used for one looping animated GIF. */
export function createGifEncoder(): GifencEncoder {
  return GIFEncoder({ initialCapacity: 64 * 1024 });
}

/** Write one indexed frame with the shared looping-animation conventions. */
export function writeGifFrame(
  encoder: GifencEncoder,
  frame: GifEncodedFrame,
  width: number,
  height: number,
  delayMs: number
): void {
  encoder.writeFrame(frame.index, width, height, {
    palette: frame.palette,
    transparent: frame.transparent,
    transparentIndex: frame.transparentIndex,
    delay: delayMs,
    repeat: 0,
    dispose: frame.dispose
  });
}
