import {
  imageFitRect,
  type ImageFitOptions,
  type ImagePlacementTransform
} from './imageFit';
import {
  applyTextureEffect,
  createTextureEffect,
  normalizeTextureEffect,
  textureEffectLabel,
  textureEffectsEqual,
  type TextureEffect,
  type TextureEffectType
} from './effects';
import {
  CanvasTexture,
  LinearFilter,
  NearestFilter,
  SRGBColorSpace,
  type Texture
} from 'three';
import type { PaintSelectionClip } from '../paint/PaintSelection';
import { restoreUnselectedPixels } from '../paint/selectionClip';
import {
  bleedChangedPixels,
  type PaintBleedContext
} from '../paint/bleed';
import { cloneSourceDrawOrigin } from '../paint/clone';

/** A deterministic fill pattern for a texture layer. */
export type TextureLayerPattern = 'checker' | 'solid' | 'transparent';

/** Supported layer compositing modes. */
export type TextureBlendMode = 'normal' | 'multiply' | 'screen';

/** Authored content kind for one texture layer. */
export type TextureLayerKind = 'fill' | 'raster' | 'effect';

/** Whether an asset is a model texture or an editor-only reference image. */
export type TextureAssetRole = 'model' | 'reference';

/** How the asset's composite alpha is interpreted in 3D. */
export type TextureAlphaMode = 'opaque' | 'cutout' | 'blend';

/** Full-resolution composited alpha plane used by offline visibility rays. */
export interface TextureAlphaMask {
  readonly width: number;
  readonly height: number;
  readonly data: Uint8Array;
}

/** Future lighting/bake role for one texture layer. */
export type TextureLayerRole = 'color' | 'detail' | 'lighting';

/** Small, rune-safe summary of one texture layer. */
export interface TextureLayerSummary {
  readonly id: string;
  readonly name: string;
  readonly visible: boolean;
  readonly opacity: number;
  readonly color: string;
  readonly pattern: TextureLayerPattern;
  readonly blendMode: TextureBlendMode;
  readonly kind: TextureLayerKind;
  readonly role: TextureLayerRole;
  readonly effect?: TextureEffect | null;
}

/** Serializable metadata for the complete layer stack. */
export interface TextureAssetState {
  readonly layers: readonly TextureLayerSummary[];
  readonly activeId: string | null;
}

/** One layer and its binary PNG payload for project persistence. */
export interface TextureLayerRecord extends TextureLayerSummary {
  readonly png: Uint8Array;
}

/** A localized before/after pixel patch for one paint stroke. */
export interface TexturePaintPatch {
  readonly layerId: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly before: Uint8ClampedArray;
  readonly after: Uint8ClampedArray;
}

/** Project-level texture set with binary PNG chunks, never base64. */
export interface TextureAssetData {
  readonly width: number;
  readonly height: number;
  readonly activeId: string | null;
  readonly layers: readonly TextureLayerRecord[];
}

interface TextureLayer {
  readonly id: string;
  name: string;
  visible: boolean;
  opacity: number;
  color: string;
  pattern: TextureLayerPattern;
  blendMode: TextureBlendMode;
  kind: TextureLayerKind;
  role: TextureLayerRole;
  effect: TextureEffect | null;
  readonly canvas: OffscreenCanvas;
  readonly context: OffscreenCanvasRenderingContext2D;
  /**
   * Last encoded PNG bytes for this layer. Null means the bytes must be
   * regenerated from the canvas on the next export.
   */
  pngCache: Uint8Array | null;
}

let nextLayerNumber = 1;

function layerId(): string {
  const id = `texlayer-${nextLayerNumber}`;
  nextLayerNumber += 1;
  return id;
}

/**
 * Clone texture data with fresh layer IDs.
 *
 * Copies must not share layer identifiers with their source: the project
 * validator keeps layer IDs unique per asset, and paint/selection state refers
 * to them by ID.
 */
export function withFreshTextureLayerIds(
  data: TextureAssetData
): TextureAssetData {
  const remap = new Map<string, string>();
  const layers = data.layers.map((layer) => {
    const id = layerId();
    remap.set(layer.id, id);
    return { ...layer, id };
  });
  return {
    ...data,
    activeId:
      data.activeId === null ? null : (remap.get(data.activeId) ?? null),
    layers
  };
}

/** sRGB byte to linear-light lookup for composite math. */
const SRGB_TO_LINEAR = (() => {
  const table = new Float32Array(256);
  for (let i = 0; i < 256; i += 1) {
    const c = i / 255;
    table[i] = c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }
  return table;
})();

/** Linear-light value quantized to a display sRGB byte. */
const LINEAR_TO_SRGB = (() => {
  const table = new Uint8ClampedArray(256);
  for (let i = 0; i < 256; i += 1) {
    const c = i / 255;
    const srgb =
      c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055;
    table[i] = Math.round(srgb * 255);
  }
  return table;
})();

function createLayerCanvas(width: number, height: number): OffscreenCanvas {
  if (typeof OffscreenCanvas === 'undefined') {
    throw new Error('Texture layers require OffscreenCanvas support.');
  }
  return new OffscreenCanvas(width, height);
}

function sameState(a: TextureAssetState, b: TextureAssetState): boolean {
  if (a.activeId !== b.activeId || a.layers.length !== b.layers.length) {
    return false;
  }
  return a.layers.every((layer, index) => {
    const other = b.layers[index];
    return (
      layer.id === other.id &&
      layer.name === other.name &&
      layer.visible === other.visible &&
      layer.opacity === other.opacity &&
      layer.color === other.color &&
      layer.pattern === other.pattern &&
      layer.blendMode === other.blendMode &&
      layer.kind === other.kind &&
      layer.role === other.role &&
      textureEffectsEqual(layer.effect ?? null, other.effect ?? null)
    );
  });
}

/** Cached transparent PNG bytes used as the binary payload of effect layers. */
let blankLayerPngPromise: Promise<Uint8Array> | null = null;

function blankLayerPng(): Promise<Uint8Array> {
  blankLayerPngPromise ??= (async () => {
    const canvas = new OffscreenCanvas(1, 1);
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Unable to create the effect layer payload.');
    }
    context.clearRect(0, 0, 1, 1);
    const blob = await canvas.convertToBlob({ type: 'image/png' });
    return new Uint8Array(await blob.arrayBuffer());
  })();
  return blankLayerPngPromise;
}

/**
 * Project-level raster layer stack and single composite texture.
 *
 * Layers use OffscreenCanvas 2D contexts. The composite is an HTML canvas
 * wrapped in one CanvasTexture so the viewport uploads a single GPU texture,
 * never one texture per layer. This first pass stores deterministic fill
 * patterns; the same canvases are ready for projection paint later.
 */
export interface TextureAssetOptions {
  readonly id: string;
  name: string;
  readonly width: number;
  readonly height: number;
  readonly filter?: TextureFilter;
  readonly alphaMode?: TextureAlphaMode;
  readonly role?: TextureAssetRole;
  readonly checkerA?: string;
  readonly checkerB?: string;
}

/** Supported texture sampling filters. */
export type TextureFilter = 'nearest' | 'linear';

/** One named raster texture and its layer stack. */
export class TextureAsset {
  readonly id: string;
  name: string;
  readonly width: number;
  readonly height: number;
  readonly role: TextureAssetRole;
  readonly texture: CanvasTexture;
  private filter: TextureFilter;
  private alphaMode: TextureAlphaMode;
  private readonly layers: TextureLayer[] = [];
  private readonly archivedLayers = new Map<string, TextureLayer>();
  private readonly composite: HTMLCanvasElement;
  private readonly compositeContext: CanvasRenderingContext2D;
  private activeId: string | null = null;
  private paintLayerId: string | null = null;
  private paintSelection: PaintSelectionClip | null = null;
  private paintBleed: PaintBleedContext | null = null;
  private cloneScratchCanvas: OffscreenCanvas | null = null;
  private cloneScratchContext: OffscreenCanvasRenderingContext2D | null = null;
  private previewCanvas: OffscreenCanvas | null = null;
  private previewContext: OffscreenCanvasRenderingContext2D | null = null;
  private paintBounds: { minX: number; minY: number; maxX: number; maxY: number } | null = null;
  private readonly checkerA: string;
  private readonly checkerB: string;
  private revision = 0;
  private alphaMaskCache: TextureAlphaMask | null = null;

  /** Drop the cached PNG bytes after a committed pixel or fill change. */
  private invalidateLayerPng(layer: TextureLayer): void {
    layer.pngCache = null;
  }

  constructor(options: TextureAssetOptions) {
    const width = options.width;
    const height = options.height;
    this.id = options.id;
    this.name = options.name;
    this.width = width;
    this.height = height;
    this.role = options.role ?? 'model';
    this.filter = options.filter ?? 'nearest';
    this.alphaMode = options.alphaMode ?? 'opaque';
    this.checkerA = options.checkerA ?? '#263129';
    this.checkerB = options.checkerB ?? '#c8c2ad';
    this.composite = document.createElement('canvas');
    this.composite.width = width;
    this.composite.height = height;
    const context = this.composite.getContext('2d');
    if (!context) {
      throw new Error('Unable to create the texture composite context.');
    }
    this.compositeContext = context;
    this.texture = new CanvasTexture(this.composite);
    this.texture.name = 'loupoli-texture-composite';
    this.texture.colorSpace = SRGBColorSpace;
    this.applyFilter();
    this.texture.generateMipmaps = false;
    this.texture.anisotropy = 1;

    const base = this.createLayer('Base', 'solid', '#c8c2ad', 1);
    base.pattern = 'solid';
    this.layers.push(base);
    this.drawLayer(base);
    this.activeId = base.id;
    this.compositeLayers();
  }

  /** Composite image for the UV view background. */
  get image(): HTMLCanvasElement {
    return this.composite;
  }

  /** Number of layers currently in the stack. */
  get layerCount(): number {
    return this.layers.length;
  }

  /** Monotonic revision for diagnostics and snapshots. */
  get version(): number {
    return this.revision;
  }

  /** Current sampling filter. */
  get textureFilter(): TextureFilter {
    return this.filter;
  }

  /** Current 3D alpha interpretation. */
  get textureAlphaMode(): TextureAlphaMode {
    return this.alphaMode;
  }

  /** Rename the asset without touching pixel content. */
  rename(name: string): boolean {
    const trimmed = name.trim();
    if (trimmed.length === 0 || trimmed.length > 64 || trimmed === this.name) {
      return false;
    }
    this.name = trimmed;
    return true;
  }

  /** Change 3D alpha interpretation without touching pixels. */
  setAlphaMode(mode: TextureAlphaMode): boolean {
    if (this.alphaMode === mode) {
      return false;
    }
    this.alphaMode = mode;
    return true;
  }

  /** Change sampling without touching pixel content. */
  setFilter(filter: TextureFilter): boolean {
    if (this.filter === filter) {
      return false;
    }
    this.filter = filter;
    this.applyFilter();
    return true;
  }

  /** Active layer ID, if any. */
  get activeLayerId(): string | null {
    return this.activeId;
  }

  /** Deterministic metadata-only snapshots for commands and undo. */
  snapshot(): TextureAssetState {
    return {
      layers: this.layers.map((layer) => ({
        id: layer.id,
        name: layer.name,
        visible: layer.visible,
        opacity: layer.opacity,
        color: layer.color,
        pattern: layer.pattern,
        blendMode: layer.blendMode,
        kind: layer.kind,
        role: layer.role,
        effect: layer.effect
      })),
      activeId: this.activeId
    };
  }

  /** Read one composited texture pixel in sRGB bytes. */
  sampleComposite(
    x: number,
    y: number
  ): { r: number; g: number; b: number; a: number } | null {
    const px = Math.floor(x);
    const py = Math.floor(y);
    if (px < 0 || py < 0 || px >= this.width || py >= this.height) {
      return null;
    }
    const data = this.compositeContext.getImageData(px, py, 1, 1).data;
    return {
      r: data[0] ?? 0,
      g: data[1] ?? 0,
      b: data[2] ?? 0,
      a: (data[3] ?? 0) / 255
    };
  }

  /**
   * Read the composited alpha plane for cutout-aware offline shadow rays.
   *
   * The mask is cached until the next composite rebuild. It is intentionally
   * read in bulk; sampling one getImageData call per ray would stall painting.
   */
  getAlphaMask(): TextureAlphaMask {
    if (this.alphaMaskCache) {
      return this.alphaMaskCache;
    }
    const pixels = this.compositeContext.getImageData(
      0,
      0,
      this.width,
      this.height
    ).data;
    const data = new Uint8Array(this.width * this.height);
    for (let index = 0; index < data.length; index += 1) {
      data[index] = pixels[index * 4 + 3] ?? 0;
    }
    this.alphaMaskCache = {
      width: this.width,
      height: this.height,
      data
    };
    return this.alphaMaskCache;
  }

  /** Summaries for the reactive Inspector projection. */
  summaries(): readonly TextureLayerSummary[] {
    return this.layers.map((layer) => ({
      id: layer.id,
      name: layer.name,
      visible: layer.visible,
      opacity: layer.opacity,
      color: layer.color,
      pattern: layer.pattern,
      blendMode: layer.blendMode,
      kind: layer.kind,
      role: layer.role,
      effect: layer.effect
    }));
  }

  /**
   * Apply a metadata snapshot while preserving raster pixels.
   *
   * Fill layers are redrawn from their color/pattern metadata. Raster layers
   * keep their canvases; detached layers are archived so removing and undoing
   * a layer restores its pixels instead of recreating a blank fill.
   */
  applyState(state: TextureAssetState): void {
    const byId = new Map(this.layers.map((layer) => [layer.id, layer]));
    const next: TextureLayer[] = [];
    for (const summary of state.layers) {
      let layer =
        byId.get(summary.id) ??
        this.archivedLayers.get(summary.id);
      this.archivedLayers.delete(summary.id);
      if (!layer) {
        layer = this.createLayer(
          summary.name,
          summary.pattern,
          summary.color,
          summary.opacity,
          summary.id,
          'normal',
          summary.kind
        );
      }
      const previousKind = layer.kind;
      const previousColor = layer.color;
      const previousPattern = layer.pattern;
      layer.visible = summary.visible;
      layer.opacity = summary.opacity;
      layer.color = summary.color;
      layer.pattern = summary.pattern;
      layer.blendMode = summary.blendMode;
      layer.kind = summary.kind;
      layer.role = summary.role;
      layer.effect = normalizeTextureEffect(summary.effect);
      if (layer.kind === 'fill') {
        this.drawLayer(layer);
        if (
          previousKind !== 'fill' ||
          previousColor !== layer.color ||
          previousPattern !== layer.pattern
        ) {
          this.invalidateLayerPng(layer);
        }
      } else if (layer.kind !== previousKind) {
        // A raster layer may have inherited fill pixels or vice versa; its
        // serialized bitmap must be rebuilt if it was converted.
        this.invalidateLayerPng(layer);
      }
      next.push(layer);
      byId.delete(summary.id);
    }
    for (const [id, layer] of byId) {
      this.archivedLayers.set(id, layer);
    }
    this.layers.splice(0, this.layers.length, ...next);
    this.activeId = state.activeId;
    this.compositeLayers();
  }

  /** Committed source canvas for a Clone Stamp stroke. */
  getLayerCanvas(layerId: string): CanvasImageSource | null {
    const layer = this.layers.find((item) => item.id === layerId);
    return layer && layer.kind !== 'effect' ? layer.canvas : null;
  }

  /**
   * Composite cloned source pixels through a brush coverage mask.
   *
   * The coverage source is a texture-sized alpha mask. Only the dirty
   * rectangle is copied; source and destination share the same texel grid, so
   * the clone offset remains stable while the stroke accumulates.
   */
  applyCloneOverlay(
    minX: number,
    minY: number,
    maxX: number,
    maxY: number,
    coverage: CanvasImageSource,
    source: CanvasImageSource,
    offsetX: number,
    offsetY: number,
    opacity: number
  ): boolean {
    const preview = this.previewContext;
    if (!preview) {
      return false;
    }
    const left = Math.max(0, Math.min(this.width, Math.floor(minX)));
    const top = Math.max(0, Math.min(this.height, Math.floor(minY)));
    const right = Math.max(0, Math.min(this.width, Math.ceil(maxX)));
    const bottom = Math.max(0, Math.min(this.height, Math.ceil(maxY)));
    const width = right - left;
    const height = bottom - top;
    if (width <= 0 || height <= 0) {
      return false;
    }
    if (
      !this.cloneScratchCanvas ||
      this.cloneScratchCanvas.width !== width ||
      this.cloneScratchCanvas.height !== height
    ) {
      const canvas = new OffscreenCanvas(width, height);
      const context = canvas.getContext('2d');
      if (!context) {
        return false;
      }
      this.cloneScratchCanvas = canvas;
      this.cloneScratchContext = context;
    }
    const scratch = this.cloneScratchContext;
    if (!scratch) {
      return false;
    }
    scratch.setTransform(1, 0, 0, 1, 0, 0);
    scratch.globalAlpha = 1;
    scratch.globalCompositeOperation = 'source-over';
    scratch.clearRect(0, 0, width, height);
    scratch.imageSmoothingEnabled = false;
    // Source pixel S contributes at destination S + offset. Translate the
    // full source so the dirty destination rectangle sits at the scratch
    // origin, then keep only pixels covered by the brush mask.
    const sourceOrigin = cloneSourceDrawOrigin(offsetX, offsetY, left, top);
    scratch.drawImage(source, sourceOrigin.x, sourceOrigin.y);
    scratch.globalCompositeOperation = 'destination-in';
    scratch.drawImage(
      coverage,
      left,
      top,
      width,
      height,
      0,
      0,
      width,
      height
    );
    scratch.globalCompositeOperation = 'source-over';
    preview.save();
    preview.globalAlpha = Math.max(0, Math.min(1, opacity));
    preview.globalCompositeOperation = 'source-over';
    preview.drawImage(this.cloneScratchCanvas, left, top);
    preview.restore();
    this.preparePaintRegion(left, top, right, bottom);
    return true;
  }

  /**
   * Start a scratch-layer paint transaction.
   *
   * The committed layer is copied to a preview surface; painting happens there
   * until the gesture commits. The composite substitutes this scratch layer,
   * so previews and erasers look correct without mutating document pixels.
   */
  beginPaint(
    layerId: string,
    selection: PaintSelectionClip | null = null,
    bleed: PaintBleedContext | null = null
  ): boolean {
    const layer = this.layers.find((item) => item.id === layerId);
    if (!layer || this.paintLayerId !== null || layer.kind === 'effect') {
      return false;
    }
    if (
      selection !== null &&
      (selection.width !== this.width || selection.height !== this.height)
    ) {
      return false;
    }
    if (
      bleed !== null &&
      bleed.coverage.length !== this.width * this.height
    ) {
      return false;
    }
    const preview = new OffscreenCanvas(this.width, this.height);
    const context = preview.getContext('2d');
    if (!context) {
      return false;
    }
    context.clearRect(0, 0, this.width, this.height);
    context.drawImage(layer.canvas, 0, 0);
    layer.kind = 'raster';
    this.paintLayerId = layerId;
    this.previewCanvas = preview;
    this.previewContext = context;
    this.paintBounds = null;
    this.paintSelection = selection;
    this.paintBleed = bleed;
    return true;
  }

  /** Refresh the composite from the scratch layer while a gesture is live. */
  refreshPreview(): void {
    if (this.paintSelection && this.paintBounds) {
      this.clipPreviewToSelection(
        this.paintBounds.minX,
        this.paintBounds.minY,
        this.paintBounds.maxX,
        this.paintBounds.maxY
      );
    }
    this.compositeLayers(true);
  }

  /**
   * Refresh only one dirty rectangle of the live composite.
   *
   * Effect and lighting layers depend on the full accumulated image, so they
   * fall back to a full composite. Plain raster stacks can be rebuilt locally.
   */
  refreshPreviewRegion(
    minX: number,
    minY: number,
    maxX: number,
    maxY: number
  ): void {
    const left = Math.max(0, Math.floor(minX));
    const top = Math.max(0, Math.floor(minY));
    const right = Math.min(this.width, Math.ceil(maxX));
    const bottom = Math.min(this.height, Math.ceil(maxY));
    if (right <= left || bottom <= top) {
      return;
    }
    if (this.paintSelection) {
      this.clipPreviewToSelection(left, top, right, bottom);
    }
    const fullDependency = this.layers.some(
      (layer) =>
        layer.visible &&
        (layer.kind === 'effect' ||
          (layer.role === 'lighting' && layer.blendMode === 'multiply'))
    );
    if (fullDependency) {
      this.refreshPreview();
      return;
    }
    this.compositeLayers(true, { minX: left, minY: top, maxX: right, maxY: bottom });
  }

  /** Scratch context used by paint tools; never the committed layer. */
  getPaintContext(layerId: string): OffscreenCanvasRenderingContext2D | null {
    if (this.paintLayerId !== layerId) {
      return null;
    }
    return this.previewContext;
  }

  /**
   * Mark a region as dirty for the eventual undo patch.
   *
   * Preview drawing does not need before-tile snapshots because the committed
   * layer is untouched. The dirty rectangle keeps the final undo patch local.
   */
  preparePaintRegion(
    minX: number,
    minY: number,
    maxX: number,
    maxY: number
  ): void {
    if (this.paintLayerId === null) {
      return;
    }
    const left = Math.max(0, Math.min(this.width, Math.floor(minX)));
    const top = Math.max(0, Math.min(this.height, Math.floor(minY)));
    const right = Math.max(0, Math.min(this.width, Math.ceil(maxX)));
    const bottom = Math.max(0, Math.min(this.height, Math.ceil(maxY)));
    if (right <= left || bottom <= top) {
      return;
    }
    const bounds = this.paintBounds;
    this.paintBounds = bounds
      ? {
          minX: Math.min(bounds.minX, left),
          minY: Math.min(bounds.minY, top),
          maxX: Math.max(bounds.maxX, right),
          maxY: Math.max(bounds.maxY, bottom)
        }
      : { minX: left, minY: top, maxX: right, maxY: bottom };
  }

  /**
   * Reset one scratch-preview rectangle from the committed layer.
   *
   * GPU strokes rebuild only the dirty region each frame, so previously
   * composited stroke pixels in that region are replaced rather than doubled.
   */
  resetPaintRegion(
    minX: number,
    minY: number,
    maxX: number,
    maxY: number
  ): boolean {
    const layer = this.layers.find((item) => item.id === this.paintLayerId);
    if (!layer || !this.previewContext) {
      return false;
    }
    const left = Math.max(0, Math.floor(minX));
    const top = Math.max(0, Math.floor(minY));
    const right = Math.min(this.width, Math.ceil(maxX));
    const bottom = Math.min(this.height, Math.ceil(maxY));
    if (right <= left || bottom <= top) {
      return false;
    }
    this.previewContext.clearRect(left, top, right - left, bottom - top);
    this.previewContext.drawImage(
      layer.canvas,
      left,
      top,
      right - left,
      bottom - top,
      left,
      top,
      right - left,
      bottom - top
    );
    return true;
  }

  /** Composite a colorized GPU stroke source into the scratch preview region. */
  applyPaintOverlay(
    minX: number,
    minY: number,
    maxX: number,
    maxY: number,
    source: CanvasImageSource,
    erase: boolean
  ): boolean {
    if (!this.previewContext) {
      return false;
    }
    const left = Math.max(0, Math.floor(minX));
    const top = Math.max(0, Math.floor(minY));
    const right = Math.min(this.width, Math.ceil(maxX));
    const bottom = Math.min(this.height, Math.ceil(maxY));
    if (right <= left || bottom <= top) {
      return false;
    }
    this.previewContext.save();
    this.previewContext.globalCompositeOperation = erase
      ? 'destination-out'
      : 'source-over';
    this.previewContext.drawImage(
      source,
      left,
      top,
      right - left,
      bottom - top,
      left,
      top,
      right - left,
      bottom - top
    );
    this.previewContext.restore();
    return true;
  }

  /** Reset the scratch layer from the committed layer for a shape preview. */
  restorePaintSnapshot(): boolean {
    const layerId = this.paintLayerId;
    const layer = this.layers.find((item) => item.id === layerId);
    if (!layer || !this.previewCanvas || !this.previewContext) {
      return false;
    }
    this.previewContext.clearRect(0, 0, this.width, this.height);
    this.previewContext.drawImage(layer.canvas, 0, 0);
    this.paintBounds = null;
    this.compositeLayers(true);
    return true;
  }

  /**
   * Paint a circular segment in texture pixels.
   *
   * Legacy UV-pane painting path; it shares the same scratch preview as the
   * modern PaintEngine.
   */
  paintSegment(
    layerId: string,
    fromX: number,
    fromY: number,
    toX: number,
    toY: number,
    radius: number,
    color: string,
    opacity: number
  ): void {
    const context = this.getPaintContext(layerId);
    if (!context) {
      return;
    }
    const safeRadius = Math.max(0.5, radius);
    this.preparePaintRegion(
      Math.min(fromX, toX) - safeRadius,
      Math.min(fromY, toY) - safeRadius,
      Math.max(fromX, toX) + safeRadius,
      Math.max(fromY, toY) + safeRadius
    );
    const distance = Math.hypot(toX - fromX, toY - fromY);
    const steps = Math.max(1, Math.ceil(distance / Math.max(1, safeRadius * 0.35)));
    context.save();
    context.globalAlpha = Math.min(1, Math.max(0, opacity));
    context.fillStyle = color;
    for (let step = 0; step <= steps; step += 1) {
      const t = step / steps;
      context.beginPath();
      context.arc(
        fromX + (toX - fromX) * t,
        fromY + (toY - fromY) * t,
        safeRadius,
        0,
        Math.PI * 2
      );
      context.fill();
    }
    context.restore();
    this.compositeLayers(true);
  }

  /** Drop the clone compositing scratch canvas after a transaction. */
  private releaseCloneScratch(): void {
    this.cloneScratchCanvas = null;
    this.cloneScratchContext = null;
  }

  /**
   * Restore unselected preview pixels from the committed raster layer.
   *
   * The shared transaction clip keeps every paint tool consistent without a
   * second stroke buffer. Selected pixels remain painted; committed pixels are
   * never touched here.
   */
  private clipPreviewToSelection(
    minX: number,
    minY: number,
    maxX: number,
    maxY: number
  ): void {
    const selection = this.paintSelection;
    const layer = this.layers.find((item) => item.id === this.paintLayerId);
    const preview = this.previewContext;
    if (!selection || !layer || !preview) {
      return;
    }
    const left = Math.max(0, Math.min(this.width, Math.floor(minX)));
    const top = Math.max(0, Math.min(this.height, Math.floor(minY)));
    const right = Math.max(0, Math.min(this.width, Math.ceil(maxX)));
    const bottom = Math.max(0, Math.min(this.height, Math.ceil(maxY)));
    const width = right - left;
    const height = bottom - top;
    if (width <= 0 || height <= 0) {
      return;
    }
    const committed = layer.context.getImageData(left, top, width, height);
    const painted = preview.getImageData(left, top, width, height);
    if (
      restoreUnselectedPixels(
        painted,
        committed,
        selection,
        left,
        top,
        width,
        height
      )
    ) {
      preview.putImageData(painted, left, top);
    }
  }

  /**
   * Dilate pixels changed by this gesture into empty UV gutter.
   *
   * Runs after the selection clip so a paint selection cannot be widened by
   * bleed. The target coverage spans every mesh bound to the asset, not just the
   * active object, so a shared texture's other islands remain untouched. The
   * method expands the undo patch to include the copied gutter.
   */
  private applyPaintBleed(): void {
    const bleed = this.paintBleed;
    const bounds = this.paintBounds;
    const preview = this.previewContext;
    const layer = this.layers.find((item) => item.id === this.paintLayerId);
    if (!bleed || !bounds || !preview || !layer) {
      return;
    }
    const passes = Math.max(0, Math.floor(bleed.pixels));
    if (passes === 0) {
      return;
    }
    const left = Math.max(0, Math.floor(bounds.minX) - passes);
    const top = Math.max(0, Math.floor(bounds.minY) - passes);
    const right = Math.min(this.width, Math.ceil(bounds.maxX) + passes);
    const bottom = Math.min(this.height, Math.ceil(bounds.maxY) + passes);
    const width = right - left;
    const height = bottom - top;
    if (width <= 0 || height <= 0) {
      return;
    }
    const committed = layer.context.getImageData(left, top, width, height);
    const painted = preview.getImageData(left, top, width, height);
    const result = bleedChangedPixels(
      painted.data,
      committed.data,
      left,
      top,
      width,
      height,
      this.width,
      this.height,
      bleed.coverage,
      passes,
      bleed.owners ?? null
    );
    if (!result) {
      return;
    }
    preview.putImageData(painted, left, top);
    this.paintBounds = {
      minX: Math.min(bounds.minX, result.minX),
      minY: Math.min(bounds.minY, result.minY),
      maxX: Math.max(bounds.maxX, result.maxX + 1),
      maxY: Math.max(bounds.maxY, result.maxY + 1)
    };
  }

  /** Flatten the scratch layer into the document and return one undo patch. */
  endPaint(): TexturePaintPatch | null {
    const layerId = this.paintLayerId;
    const layer = this.layers.find((item) => item.id === layerId);
    const bounds = this.paintBounds;
    const preview = this.previewCanvas;
    if (!layer || !preview || !bounds) {
      this.cancelPaint();
      return null;
    }
    if (this.paintSelection) {
      this.clipPreviewToSelection(
        bounds.minX,
        bounds.minY,
        bounds.maxX,
        bounds.maxY
      );
    }
    this.applyPaintBleed();
    const finalBounds = this.paintBounds ?? bounds;
    const x = Math.max(0, finalBounds.minX);
    const y = Math.max(0, finalBounds.minY);
    const width = Math.min(this.width, finalBounds.maxX) - x;
    const height = Math.min(this.height, finalBounds.maxY) - y;
    const before = layer.context.getImageData(x, y, width, height);
    layer.context.clearRect(0, 0, this.width, this.height);
    layer.context.drawImage(preview, 0, 0);
    this.invalidateLayerPng(layer);
    const after = layer.context.getImageData(x, y, width, height);
    this.paintLayerId = null;
    this.previewCanvas = null;
    this.previewContext = null;
    this.paintBounds = null;
    this.paintSelection = null;
    this.paintBleed = null;
    this.releaseCloneScratch();
    this.compositeLayers();
    return {
      layerId: layer.id,
      x,
      y,
      width,
      height,
      before: before.data.slice(),
      after: after.data.slice()
    };
  }

  /** Discard the scratch layer; committed pixels were never touched. */
  cancelPaint(): void {
    this.paintLayerId = null;
    this.previewCanvas = null;
    this.previewContext = null;
    this.paintBounds = null;
    this.paintSelection = null;
    this.paintBleed = null;
    this.releaseCloneScratch();
    this.compositeLayers();
  }

  /** Apply a before/after pixel patch for paint undo and redo. */
  applyPaintPatch(patch: TexturePaintPatch, direction: 'before' | 'after'): void {
    const layer = this.layers.find((item) => item.id === patch.layerId);
    if (!layer) {
      return;
    }
    const pixels = direction === 'before' ? patch.before : patch.after;
    layer.context.putImageData(
      new ImageData(
        new Uint8ClampedArray(pixels),
        patch.width,
        patch.height
      ),
      patch.x,
      patch.y
    );
    this.invalidateLayerPng(layer);
    this.compositeLayers();
  }

  /** Add a raster layer from an imported image, fitted into the texture. */
  async importImageLayer(
    blob: Blob,
    name: string,
    fit: ImageFitOptions = { mode: 'contain' }
  ): Promise<boolean> {
    const bitmap = await createImageBitmap(blob);
    const layer = this.createLayer(
      name.trim() || 'Imported image',
      'solid',
      '#ffffff',
      1,
      layerId(),
      'normal',
      'raster'
    );
    const context = layer.context;
    context.clearRect(0, 0, this.width, this.height);
    context.imageSmoothingEnabled = this.filter === 'linear';
    const rect = imageFitRect(
      bitmap.width,
      bitmap.height,
      this.width,
      this.height,
      fit
    );
    context.drawImage(
      bitmap,
      rect.x,
      rect.y,
      rect.width,
      rect.height
    );
    bitmap.close();
    this.layers.push(layer);
    this.activeId = layer.id;
    this.compositeLayers();
    return true;
  }

  /** Add a raster layer from a pre-transformed bitmap placement. */
  importBitmapLayer(
    bitmap: ImageBitmap,
    name: string,
    placement: ImagePlacementTransform,
    options: {
      opacity?: number;
      blendMode?: 'normal' | 'multiply' | 'screen';
    } = {}
  ): boolean {
    if (
      !Number.isFinite(placement.x) ||
      !Number.isFinite(placement.y) ||
      !Number.isFinite(placement.width) ||
      !Number.isFinite(placement.height) ||
      !Number.isFinite(placement.rotation) ||
      placement.width <= 0 ||
      placement.height <= 0
    ) {
      return false;
    }
    const layer = this.createLayer(
      name.trim() || 'Imported image',
      'solid',
      '#ffffff',
      Math.min(1, Math.max(0, options.opacity ?? 1)),
      layerId(),
      options.blendMode ?? 'normal',
      'raster'
    );
    const context = layer.context;
    context.clearRect(0, 0, this.width, this.height);
    context.imageSmoothingEnabled = this.filter === 'linear';
    context.save();
    context.translate(placement.x, placement.y);
    context.rotate(placement.rotation);
    context.drawImage(
      bitmap,
      -placement.width / 2,
      -placement.height / 2,
      placement.width,
      placement.height
    );
    context.restore();
    this.layers.push(layer);
    this.activeId = layer.id;
    this.compositeLayers();
    return true;
  }

  /** Encode every layer as a binary PNG project payload. */
  async exportData(): Promise<TextureAssetData> {
    const layers: TextureLayerRecord[] = [];
    for (const layer of this.layers) {
      let png = layer.pngCache;
      if (png === null) {
        if (layer.kind === 'effect') {
          png = await blankLayerPng();
        } else {
          const blob = await layer.canvas.convertToBlob({ type: 'image/png' });
          png = new Uint8Array(await blob.arrayBuffer());
        }
        layer.pngCache = png;
      }
      layers.push({
        id: layer.id,
        name: layer.name,
        visible: layer.visible,
        opacity: layer.opacity,
        color: layer.color,
        pattern: layer.pattern,
        blendMode: layer.blendMode,
        kind: layer.kind,
        role: layer.role,
        effect: layer.effect,
        png
      });
    }
    return {
      width: this.width,
      height: this.height,
      activeId: this.activeId,
      layers
    };
  }

  /** Replace the session stack from decoded PNG project data. */
  async importData(data: TextureAssetData): Promise<void> {
    if (data.width !== this.width || data.height !== this.height) {
      throw new Error(
        `Texture size ${data.width}×${data.height} does not match this project.`
      );
    }
    const imported: TextureLayer[] = [];
    for (const record of data.layers) {
      const kind = record.kind === 'raster' || record.kind === 'effect'
        ? record.kind
        : 'fill';
      const canvas = createLayerCanvas(
        kind === 'effect' ? 1 : this.width,
        kind === 'effect' ? 1 : this.height
      );
      const context = canvas.getContext('2d');
      if (!context) {
        throw new Error('Unable to create a texture layer context.');
      }
      const effect =
        kind === 'effect' ? normalizeTextureEffect(record.effect) : null;
      if (kind !== 'effect') {
        const pngBuffer = record.png.buffer.slice(
          record.png.byteOffset,
          record.png.byteOffset + record.png.byteLength
        ) as ArrayBuffer;
        const bitmap = await createImageBitmap(
          new Blob([pngBuffer], { type: 'image/png' })
        );
        context.drawImage(bitmap, 0, 0);
        bitmap.close();
      }
      imported.push({
        id: record.id,
        name: record.name,
        visible: record.visible,
        opacity: record.opacity,
        color: record.color,
        pattern: record.pattern,
        blendMode: record.blendMode ?? 'normal',
        kind,
        role: record.role ?? 'color',
        effect,
        canvas,
        context,
        pngCache: kind === 'effect' ? await blankLayerPng() : record.png
      });
    }
    if (imported.length === 0) {
      this.reset();
      return;
    }
    this.archivedLayers.clear();
    this.layers.splice(0, this.layers.length, ...imported);
    for (const layer of imported) {
      const match = /^texlayer-(\d+)$/.exec(layer.id);
      if (match) {
        nextLayerNumber = Math.max(nextLayerNumber, Number(match[1]) + 1);
      }
    }
    this.activeId =
      data.activeId && imported.some((layer) => layer.id === data.activeId)
        ? data.activeId
        : imported[imported.length - 1].id;
    this.compositeLayers();
  }

  /** Reset to a single checker base layer after loading a project. */
  reset(): void {
    this.archivedLayers.clear();
    this.layers.length = 0;
    const base = this.createLayer('Base', 'checker', '#c8c2ad', 1);
    this.layers.push(base);
    this.drawLayer(base);
    this.activeId = base.id;
    this.compositeLayers();
  }

  /** Set the active layer. Active state is UI-only, not undoable. */
  setActive(id: string): void {
    if (this.layers.some((layer) => layer.id === id)) {
      this.activeId = id;
    }
  }

  /** Existing baked-lighting layer, if the asset has one. */
  lightingLayerId(): string | null {
    return this.layers.find((layer) => layer.role === 'lighting')?.id ?? null;
  }

  /** Add a transparent raster lighting layer at the top. */
  addLightingLayer(name = 'Baked lighting'): string | null {
    if (this.layers.length >= 8) {
      return null;
    }
    const layer = this.createLayer(name, 'transparent', '#ffffff', 1);
    layer.kind = 'raster';
    layer.role = 'lighting';
    layer.blendMode = 'multiply';
    layer.visible = true;
    layer.context.clearRect(0, 0, this.width, this.height);
    this.layers.push(layer);
    this.activeId = layer.id;
    this.compositeLayers();
    return layer.id;
  }

  /** Read one layer's pixels for a bake snapshot. */
  getLayerPixels(id: string): ImageData | null {
    const layer = this.layers.find((item) => item.id === id);
    if (!layer) {
      return null;
    }
    return layer.context.getImageData(0, 0, this.width, this.height);
  }

  /** Replace one layer's pixels for a bake commit or undo. */
  setLayerPixels(id: string, pixels: ImageData): boolean {
    const layer = this.layers.find((item) => item.id === id);
    if (
      !layer ||
      layer.kind === 'effect' ||
      pixels.width !== this.width ||
      pixels.height !== this.height
    ) {
      return false;
    }
    layer.kind = 'raster';
    layer.context.putImageData(pixels, 0, 0);
    this.invalidateLayerPng(layer);
    this.compositeLayers();
    return true;
  }

  /** Add a fill layer of the requested type at the top. */
  addLayer(
    name?: string,
    pattern: TextureLayerPattern = 'solid'
  ): boolean {
    if (this.layers.length >= 8) {
      return false;
    }
    const layer = this.createLayer(
      name ?? `Layer ${this.layers.length + 1}`,
      pattern,
      '#8f8ff8',
      1
    );
    this.layers.push(layer);
    this.activeId = layer.id;
    this.drawLayer(layer);
    this.compositeLayers();
    return true;
  }

  /** Add a non-destructive effect layer at the top. */
  addEffectLayer(type: TextureEffectType): boolean {
    if (this.layers.length >= 8) {
      return false;
    }
    const effect = createTextureEffect(type);
    const layer = this.createLayer(
      textureEffectLabel(type),
      'transparent',
      '#ffffff',
      1,
      layerId(),
      'normal',
      'effect',
      'color',
      effect
    );
    layer.context.clearRect(0, 0, this.width, this.height);
    this.layers.push(layer);
    this.activeId = layer.id;
    this.compositeLayers();
    return true;
  }

  /** Change a bounded parameter on an effect layer. */
  setEffect(id: string, effect: TextureEffect): boolean {
    const layer = this.layers.find((item) => item.id === id);
    if (!layer || layer.kind !== 'effect') {
      return false;
    }
    const normalized = normalizeTextureEffect(effect);
    if (!normalized || textureEffectsEqual(layer.effect, normalized)) {
      return false;
    }
    layer.effect = normalized;
    this.compositeLayers();
    return true;
  }

  /** Rename a layer with a bounded, non-empty label. */
  setName(id: string, name: string): boolean {
    const layer = this.layers.find((item) => item.id === id);
    const trimmed = name.trim();
    if (!layer || trimmed.length === 0 || trimmed.length > 64 || layer.name === trimmed) {
      return false;
    }
    layer.name = trimmed;
    this.compositeLayers();
    return true;
  }

  /** Set the layer blend mode. */
  setBlendMode(id: string, blendMode: TextureBlendMode): boolean {
    const layer = this.layers.find((item) => item.id === id);
    if (!layer || layer.blendMode === blendMode) {
      return false;
    }
    layer.blendMode = blendMode;
    this.compositeLayers();
    return true;
  }

  /** Set a layer's future color/detail/lighting role. */
  setRole(id: string, role: TextureLayerRole): boolean {
    const layer = this.layers.find((item) => item.id === id);
    if (!layer || layer.role === role) {
      return false;
    }
    layer.role = role;
    if (role === 'lighting' && layer.blendMode === 'normal') {
      layer.blendMode = 'multiply';
    }
    this.compositeLayers();
    return true;
  }

  /** Remove one layer, keeping at least one layer. */
  removeLayer(id: string): boolean {
    if (this.layers.length <= 1) {
      return false;
    }
    const index = this.layers.findIndex((layer) => layer.id === id);
    if (index < 0) {
      return false;
    }
    const [removed] = this.layers.splice(index, 1);
    if (removed) {
      this.archivedLayers.set(removed.id, removed);
    }
    if (this.activeId === id) {
      this.activeId =
        this.layers[Math.min(index, this.layers.length - 1)]?.id ?? null;
    }
    this.compositeLayers();
    return true;
  }

  /** Move a layer by one slot. `direction` is -1 toward the bottom. */
  moveLayer(id: string, direction: -1 | 1): boolean {
    const index = this.layers.findIndex((layer) => layer.id === id);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= this.layers.length) {
      return false;
    }
    const [layer] = this.layers.splice(index, 1);
    this.layers.splice(target, 0, layer);
    this.compositeLayers();
    return true;
  }

  /** Move a layer relative to another in display order (top-first). */
  moveLayerTo(id: string, targetId: string, after: boolean): boolean {
    const sourceIndex = this.layers.findIndex((layer) => layer.id === id);
    if (sourceIndex < 0 || id === targetId) {
      return false;
    }
    const [layer] = this.layers.splice(sourceIndex, 1);
    if (!layer) {
      return false;
    }
    const targetIndex = this.layers.findIndex((item) => item.id === targetId);
    if (targetIndex < 0) {
      this.layers.splice(sourceIndex, 0, layer);
      return false;
    }
    // The Inspector renders top-first; underlying layers are bottom-to-top.
    const insertAt = after ? targetIndex : targetIndex + 1;
    this.layers.splice(insertAt, 0, layer);
    this.compositeLayers();
    return true;
  }

  /** Set layer visibility. */
  setVisible(id: string, visible: boolean): boolean {
    const layer = this.layers.find((item) => item.id === id);
    if (!layer || layer.visible === visible) {
      return false;
    }
    layer.visible = visible;
    this.compositeLayers();
    return true;
  }

  /** Set layer opacity in [0, 1]. */
  setOpacity(id: string, opacity: number): boolean {
    const layer = this.layers.find((item) => item.id === id);
    const value = Math.min(1, Math.max(0, opacity));
    if (!layer || layer.opacity === value) {
      return false;
    }
    layer.opacity = value;
    this.compositeLayers();
    return true;
  }

  /** Convert a layer to a solid color and redraw it. */
  setColor(id: string, color: string): boolean {
    const layer = this.layers.find((item) => item.id === id);
    if (
      !layer ||
      layer.kind === 'effect' ||
      (layer.color === color && layer.pattern === 'solid')
    ) {
      return false;
    }
    layer.color = color;
    layer.pattern = 'solid';
    layer.kind = 'fill';
    this.drawLayer(layer);
    this.invalidateLayerPng(layer);
    this.compositeLayers();
    return true;
  }

  /** Change the authored fill pattern of a non-raster layer. */
  setPattern(id: string, pattern: TextureLayerPattern): boolean {
    const layer = this.layers.find((item) => item.id === id);
    if (
      !layer ||
      layer.kind === 'raster' ||
      layer.kind === 'effect' ||
      layer.pattern === pattern
    ) {
      return false;
    }
    layer.pattern = pattern;
    layer.kind = 'fill';
    this.drawLayer(layer);
    this.invalidateLayerPng(layer);
    this.compositeLayers();
    return true;
  }

  /** Release the composite texture and layer canvases. */
  dispose(): void {
    this.texture.dispose();
    this.alphaMaskCache = null;
    this.layers.length = 0;
    this.archivedLayers.clear();
    this.composite.width = 1;
    this.composite.height = 1;
  }

  private applyFilter(): void {
    const filter = this.filter === 'nearest' ? NearestFilter : LinearFilter;
    this.texture.magFilter = filter;
    this.texture.minFilter = filter;
    this.texture.needsUpdate = true;
  }

  private createLayer(
    name: string,
    pattern: TextureLayerPattern,
    color: string,
    opacity: number,
    id = layerId(),
    blendMode: TextureBlendMode = 'normal',
    kind: TextureLayerKind = 'fill',
    role: TextureLayerRole = 'color',
    effect: TextureEffect | null = null
  ): TextureLayer {
    const canvas =
      kind === 'effect'
        ? createLayerCanvas(1, 1)
        : createLayerCanvas(this.width, this.height);
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Unable to create a texture layer context.');
    }
    const layer: TextureLayer = {
      id,
      name,
      visible: true,
      opacity,
      color,
      pattern,
      blendMode,
      kind,
      role,
      effect,
      canvas,
      context,
      pngCache: null
    };
    return layer;
  }

  private drawLayer(layer: TextureLayer): void {
    if (layer.kind === 'effect') {
      return;
    }
    const { context } = layer;
    context.clearRect(0, 0, this.width, this.height);
    if (layer.pattern === 'transparent') {
      return;
    }
    if (layer.pattern === 'solid') {
      context.fillStyle = layer.color;
      context.fillRect(0, 0, this.width, this.height);
      return;
    }
    const cells = 8;
    const cell = this.width / cells;
    for (let y = 0; y < cells; y += 1) {
      for (let x = 0; x < cells; x += 1) {
        context.fillStyle =
          (x + y) % 2 === 0 ? this.checkerA : this.checkerB;
        context.fillRect(x * cell, y * cell, cell, cell);
      }
    }
  }

  /**
   * Multiply one lighting-role layer in linear light.
   *
   * Canvas 2D `multiply` operates on sRGB bytes. The viewport multiplies the
   * linear-light illumination, so doing the same multiply in sRGB makes baked
   * shadows and midtones too dark. This path keeps normal/detail layers on the
   * fast canvas path and applies only lighting layers with the correct transfer
   * curve.
   */
  private compositeLightingLayer(layer: TextureLayer): void {
    const base = this.compositeContext.getImageData(
      0,
      0,
      this.width,
      this.height
    );
    const lighting = layer.context.getImageData(
      0,
      0,
      this.width,
      this.height
    );
    const pixels = base.data;
    const source = lighting.data;
    const opacity = layer.opacity;
    for (let offset = 0; offset < pixels.length; offset += 4) {
      if (pixels[offset + 3] === 0) {
        continue;
      }
      const alpha = (source[offset + 3] / 255) * opacity;
      if (alpha <= 0) {
        continue;
      }
      for (let channel = 0; channel < 3; channel += 1) {
        const light = 1 + (source[offset + channel] / 255 - 1) * alpha;
        const linear = SRGB_TO_LINEAR[pixels[offset + channel]] * light;
        pixels[offset + channel] =
          LINEAR_TO_SRGB[Math.round(Math.min(1, Math.max(0, linear)) * 255)];
      }
    }
    this.compositeContext.putImageData(base, 0, 0);
  }

  /** Apply one adjustment layer to the current sRGB composite. */
  private compositeEffectLayer(layer: TextureLayer): void {
    if (!layer.effect) {
      return;
    }
    const before = this.compositeContext.getImageData(
      0,
      0,
      this.width,
      this.height
    );
    const processed = new ImageData(
      new Uint8ClampedArray(before.data),
      this.width,
      this.height
    );
    applyTextureEffect(
      processed.data,
      this.width,
      this.height,
      layer.effect
    );
    const pixels = before.data;
    const next = processed.data;
    const opacity = layer.opacity;
    for (let offset = 0; offset < pixels.length; offset += 4) {
      for (let channel = 0; channel < 3; channel += 1) {
        pixels[offset + channel] +=
          (next[offset + channel] - pixels[offset + channel]) * opacity;
      }
    }
    this.compositeContext.putImageData(before, 0, 0);
  }

  private compositeLayers(
    usePreview = false,
    dirty?: { minX: number; minY: number; maxX: number; maxY: number }
  ): void {
    this.alphaMaskCache = null;
    const left = dirty ? dirty.minX : 0;
    const top = dirty ? dirty.minY : 0;
    const right = dirty ? dirty.maxX : this.width;
    const bottom = dirty ? dirty.maxY : this.height;
    const width = right - left;
    const height = bottom - top;
    if (width <= 0 || height <= 0) {
      return;
    }
    if (dirty) {
      this.compositeContext.save();
      this.compositeContext.beginPath();
      this.compositeContext.rect(left, top, width, height);
      this.compositeContext.clip();
    }
    this.compositeContext.clearRect(left, top, width, height);
    for (const layer of this.layers) {
      if (!layer.visible || layer.opacity <= 0) {
        continue;
      }
      if (layer.kind === 'effect') {
        this.compositeEffectLayer(layer);
        continue;
      }
      if (layer.role === 'lighting' && layer.blendMode === 'multiply') {
        this.compositeContext.globalAlpha = 1;
        this.compositeContext.globalCompositeOperation = 'source-over';
        this.compositeLightingLayer(layer);
        continue;
      }
      this.compositeContext.globalAlpha = layer.opacity;
      this.compositeContext.globalCompositeOperation =
        layer.blendMode === 'multiply'
          ? 'multiply'
          : layer.blendMode === 'screen'
            ? 'screen'
            : 'source-over';
      if (dirty) {
        this.compositeContext.drawImage(
          usePreview && layer.id === this.paintLayerId && this.previewCanvas
            ? this.previewCanvas
            : layer.canvas,
          left,
          top,
          width,
          height,
          left,
          top,
          width,
          height
        );
      } else {
        this.compositeContext.drawImage(
          usePreview && layer.id === this.paintLayerId && this.previewCanvas
            ? this.previewCanvas
            : layer.canvas,
          0,
          0
        );
      }
    }
    if (dirty) {
      this.compositeContext.restore();
    }
    this.compositeContext.globalAlpha = 1;
    this.compositeContext.globalCompositeOperation = 'source-over';
    this.texture.needsUpdate = true;
    this.revision += 1;
  }
}

/** Undoable metadata transition for the texture stack. */
export class TextureAssetCommand {
  readonly label: string;
  readonly estimatedBytes: number;

  constructor(
    private readonly asset: TextureAsset,
    private readonly before: TextureAssetState,
    private readonly after: TextureAssetState,
    label: string
  ) {
    if (sameState(before, after)) {
      throw new Error('Texture stack command has no state change.');
    }
    this.label = label;
    this.estimatedBytes =
      (before.layers.length + after.layers.length) * 96 + 128;
  }

  execute(): void {
    this.asset.applyState(this.after);
  }

  undo(): void {
    this.asset.applyState(this.before);
  }
}

/** True when two texture stack states are metadata-identical. */
export function textureAssetStatesEqual(
  a: TextureAssetState,
  b: TextureAssetState
): boolean {
  return sameState(a, b);
}

/** The composite texture is the only GPU upload for the stack. */
export function textureAssetTexture(asset: TextureAsset): Texture {
  return asset.texture;
}
