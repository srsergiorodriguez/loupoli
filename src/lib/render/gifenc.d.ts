declare module 'gifenc' {
  export type GifencColorFormat = 'rgb565' | 'rgb444' | 'rgba4444';

  export interface GifencQuantizeOptions {
    readonly format?: GifencColorFormat;
    readonly clearAlpha?: boolean;
    readonly clearAlphaColor?: number;
    readonly clearAlphaThreshold?: number;
    readonly oneBitAlpha?: boolean | number;
    readonly useSqrt?: boolean;
  }

  export type GifencPalette = number[][];

  export function quantize(
    rgba: Uint8Array | Uint8ClampedArray,
    maxColors: number,
    options?: GifencQuantizeOptions
  ): GifencPalette;

  export function applyPalette(
    rgba: Uint8Array | Uint8ClampedArray,
    palette: GifencPalette,
    format?: GifencColorFormat
  ): Uint8Array;

  export interface GifencFrameOptions {
    readonly palette?: GifencPalette;
    readonly transparent?: boolean;
    readonly transparentIndex?: number;
    readonly delay?: number;
    readonly repeat?: number;
    readonly dispose?: number;
    readonly first?: boolean;
  }

  export interface GifencEncoder {
    writeFrame(
      index: Uint8Array,
      width: number,
      height: number,
      options?: GifencFrameOptions
    ): void;
    finish(): void;
    bytes(): Uint8Array;
    bytesView(): Uint8Array;
    reset(): void;
  }

  export function GIFEncoder(options?: {
    readonly auto?: boolean;
    readonly initialCapacity?: number;
  }): GifencEncoder;
}
