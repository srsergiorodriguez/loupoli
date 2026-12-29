import { describe, expect, it } from 'vitest';
import {
  createGifEncoder,
  encodeGifFrame,
  gifFrameDelayMilliseconds,
  writeGifFrame
} from './gifExport';

describe('animated GIF export helpers', () => {
  it('accumulates centisecond delays without timing drift', () => {
    const delays = Array.from({ length: 24 }, (_, index) =>
      gifFrameDelayMilliseconds(index, 24)
    );
    expect(delays.every((delay) => delay > 0 && delay % 10 === 0)).toBe(true);
    expect(delays.reduce((total, delay) => total + delay, 0)).toBe(1000);
    expect(delays.some((delay) => delay === 40)).toBe(true);
    expect(delays.some((delay) => delay === 50)).toBe(true);
  });

  it('creates an opaque indexed frame and loops an animated GIF forever', () => {
    const rgba = new Uint8Array([
      255, 0, 0, 255,
      0, 255, 0, 255
    ]);
    const frame = encodeGifFrame(rgba, false);
    expect(frame.transparent).toBe(false);
    expect(frame.index).toHaveLength(2);
    expect(frame.dispose).toBe(1);
    expect(frame.palette.length).toBeLessThanOrEqual(256);
    for (const pixel of frame.index) {
      expect(pixel).toBeLessThan(frame.palette.length);
    }

    const encoder = createGifEncoder();
    writeGifFrame(encoder, frame, 2, 1, 40);
    writeGifFrame(encoder, frame, 2, 1, 40);
    encoder.finish();
    const bytes = encoder.bytes();
    const ascii = Buffer.from(bytes).toString('latin1');
    expect(ascii.startsWith('GIF89a')).toBe(true);
    expect(ascii).toContain('NETSCAPE2.0');
    expect(bytes.length).toBeGreaterThan(40);
  });

  it('uses one transparent palette index for transparent pixels', () => {
    const rgba = new Uint8Array([
      255, 0, 0, 255,
      10, 20, 30, 0,
      0, 0, 0, 0
    ]);
    const frame = encodeGifFrame(rgba, true);
    expect(frame.transparent).toBe(true);
    expect(frame.transparentIndex).toBeGreaterThanOrEqual(0);
    expect(frame.palette[frame.transparentIndex]?.[3]).toBe(0);
    expect(frame.index[1]).toBe(frame.transparentIndex);
    expect(frame.index[2]).toBe(frame.transparentIndex);
    expect(frame.dispose).toBe(2);
  });

  it('falls back to an opaque palette when transparent mode has no clear pixels', () => {
    const frame = encodeGifFrame(
      new Uint8Array([255, 0, 0, 255, 0, 255, 0, 255]),
      true
    );
    expect(frame.transparent).toBe(false);
    expect(frame.dispose).toBe(1);
  });
});
