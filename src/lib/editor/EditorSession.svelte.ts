import type {
  PrimitiveKind,
  PrimitiveParameters
} from '../geometry/primitives';
import type { ModifierKind } from '../geometry/modifiers';
import type { PaintSample } from '../paint/types';
import type { NodeTransform, SelectionMode } from '../scene/MeshNode';
import type { SceneRecipeApplication } from '../io/sceneRecipe';
import type { EditorRuntime } from './EditorRuntime';
import { workspaceCan, type WorkspaceCapability } from './workspaces';
import type { LengthUnit } from '../units/units';
import type {
  ModelExportOptions,
  ModelExportScope
} from '../io/exportOptions';
import type {
  RenderEffect,
  RenderEffectKind,
  RenderEffectPreset
} from '../render/effects';
import { DEFAULT_FOG } from '../render/fog';
import {
  DEFAULT_SCENE_BACKGROUND,
  type SceneBackground
} from '../render/background';
import { NEUTRAL_DEFORM } from '../animation/AnimationDeform';
import { emptyPaintSelectionStats } from '../paint/PaintSelection';
import type {
  AnimationModulatorKind,
  AnimationModulatorSnapshot,
  ModulatorProperty,
  ModulatorTargetKind
} from '../scene/AnimationModulators';
import { nativeMp4Available } from '../platform/nativeVideo';
import type { TransformPivotMode } from './transformPivot';
import {
  DEFAULT_PS1_AFFINE,
  DEFAULT_PS1_SNAP,
  DEFAULT_SHADING,
  type EditorSnapshot,
  type EditorPane,
  type SelectionCombineMode,
  type ShadingMode,
  type TransformMode,
  type AxisLock,
  type ModifierPatch,
  type AnimationKeyReference,
  type TransformOrientation,
  type MeshActionKind,
  type SeamAngleScope,
  type ProportionalFalloff,
  type ToastKind
} from './types';

const INITIAL_SNAPSHOT: EditorSnapshot = {
  shading: DEFAULT_SHADING,
  projectionMode: 'perspective',
  transformMode: 'select',
  lassoMode: false,
  lassoPath: [],
  paintScreenSelectionPath: [],
  snapEnabled: false,
  geometrySnapEnabled: true,
  geometrySnapTarget: 'auto',
  snapStep: 0.1,
  uvSnapStep: 0.01,
  rotationSnapStep: 15,
  scaleSnapStep: 0.1,
  axisLock: null,
  ps1Snap: DEFAULT_PS1_SNAP,
  ps1Affine: DEFAULT_PS1_AFFINE,
  renderEffects: [],
  selectedElements: [],
  selectionCombineMode: 'replace',
  activeEditor: '3d',
  workspace: 'model',
  selectionMode: 'vertex',
  loopSelect: false,
  selectedPosition: null,
  uvOpen: false,
  paneMaximized: false,
  workspacePaneHidden: false,
  uvSplit: 0.38,
  uvLayout: 'bottom',
  uvZoom: 1,
  uvPanX: 0,
  uvPanY: 0,
  uvAxisLock: null,
  uvFineMode: false,
  uvTransformMode: 'move',
  uvDragScale: null,
  uvSelectionMode: 'vertex',
  uvClampMode: false,
  uvSelectedCorners: [],
  uvPinnedCorners: [],
  uvPaintMode: false,
  pixelArtMode: false,
  canApplyTransforms: false,
  applyTransformsBlockedReason: '',
  paintUvOverlay: true,
  uvBrushColor: '#f2ffe0',
  uvBrushColorAlpha: 1,
  uvBrushSize: 36,
  uvBrushOpacity: 1,
  paintTool: 'brush',
  paintSelectionMode: null,
  paintSelection: emptyPaintSelectionStats(),
  paintBleedPixels: 2,
  paintProjectionCursor: null,
  paintCloneSource: null,
  paintSecondaryColor: '#1a1a1f',
  paintSecondaryColorAlpha: 1,
  paintHardness: 0.7,
  paintEyedropper: false,
  paintSmoothing: 0.25,
  paintNoise: 0,
  paintPressureOpacity: false,
  paintPressureCurve: 1,
  paintPressureMin: 0.35,
  paintTiltEnabled: true,
  paintTaperIn: 0,
  paintPreset: null,
  paintBrushes: [],
  paintSpacing: 0.25,
  paintShapeFilled: true,
  paintGradient: 'linear',
  paintZoom: 1,
  paintPanX: 0,
  paintPanY: 0,
  surfaceCursor: null,
  imagePlacement: null,
  projectionPreview: null,
  uvRevision: 0,
  uvError: null,
  textureAssets: [],
  textureAssetId: null,
  activeNodeTextureId: null,
  textureLayers: [],
  textureActiveId: null,
  textureSize: 0,
  textureHeight: 0,
  lengthUnit: 'm',
  activeDimensions: null,
  pendingObjImport: null,
  activeTransform: null,
  globalTransform: null,
  transformOrientation: 'global',
  transformValueSpace: 'local',
  transformPivotMode: 'median',
  customTransformPivot: null,
  proportionalEditing: false,
  proportionalRadius: 0.5,
  proportionalFalloff: 'smooth',
  proportionalConnectedOnly: false,
  modalTransform: null,
  actionState: null,
  loopSlideAvailable: false,
  bevelAvailable: false,
  bevelSegments: 1,
  bevelProfile: 0.5,
  meshActions: {
    extrude: { available: false, reason: 'Select a mesh object first.' },
    inset: { available: false, reason: 'Select a mesh object first.' },
    bevel: { available: false, reason: 'Select a mesh object first.' },
    'loop-cut': { available: false, reason: 'Select a mesh object first.' },
    'loop-slide': { available: false, reason: 'Select a mesh object first.' },
    subdivide: { available: false, reason: 'Select a mesh object first.' }
  },
  extrudeEdgesAvailable: false,
  timelineVisible: false,
  modifiers: [],
  modifiersActive: false,
  subdivisionResultView: false,
  modifierError: null,
  canApplyModifiers: false,
  modifierApplyBlockedReason: null,
  evaluatedCounts: { vertices: 0, edges: 0, faces: 0, triangles: 0 },
  boundaryEdges: 0,
  selectedBoundaryEdges: 0,
  seamCount: 0,
  counts: {
    vertices: 0,
    edges: 0,
    faces: 0,
    triangles: 0
  },
  canUndo: false,
  canRedo: false,
  undoLabel: null,
  redoLabel: null,
  orientation: [],
  pointer: null,
  objectName: 'Scene',
  activeNodeId: null,
  activeGroupId: null,
  activeLightId: null,
  lights: [],
  activeCameraId: null,
  cameras: [],
  ambientColor: '#ffffff',
  ambientIntensity: 0.22,
  ambientOcclusion: {
    enabled: false,
    strength: 0.5,
    distance: 1,
    bias: 0.01,
    samples: 8
  },
  fog: { ...DEFAULT_FOG },
  background: { ...DEFAULT_SCENE_BACKGROUND },
  bakeBusy: false,
  bakeAtlasPrompt: null,
  renderBusy: false,
  job: null,
  jobCancelling: false,
  renderCameraView: false,
  renderKind: 'still',
  renderStartFrame: 0,
  renderEndFrame: 48,
  renderRepeats: 1,
  renderVirtualWidth: 320,
  renderVirtualHeight: 180,
  renderOutputWidth: 1280,
  renderOutputHeight: 720,
  renderUpscale: 'nearest',
  renderShading: 'lit',
  renderShadowMode: 'pcf',
  nativeMp4Available: false,
  renderTransparent: false,
  renderPreviewSplit: 0.38,
  renderPreviewRevision: 0,
  animationFrame: 0,
  animationStartFrame: 0,
  animationEndFrame: 48,
  animationFps: 24,
  animationClipId: 'clip-1',
  animationClips: [],
  audioAssets: [],
  activeClipAudio: null,
  animationClipboardCount: 0,
  meshPoseEditing: false,
  meshPoseFrame: 0,
  animationLoop: true,
  animationAutoKey: false,
  animationPlaying: false,
  hasAnimationContent: false,
  animationTracks: [],
  animationDeform: {
    axis: 'z',
    values: { ...NEUTRAL_DEFORM },
    hasTrack: false,
    keyCount: 0
  },
  animationModulators: [],
  modulatorTargets: [],
  annotationMode: false,
  annotationCount: 0,
  animationInterpolation: 'linear',
  transformKeyingChannels: ['position', 'rotation', 'scale'],
  shapeEditingId: null,
  activeShapeKeyId: null,
  shapeKeys: [],
  groups: [],
  selectedNodeIds: [],
  additiveNodeSelection: false,
  nodes: [],
  rigAssets: [],
  projectName: 'Untitled',
  autosaveStatus: 'idle',
  autosaveEnabled: true,
  lastAutosavedAt: null,
  autosaveError: null,
  recoveryAvailable: false,
  recoveryUpdatedAt: null,
  recovered: false,
  fileBusy: false,
  projectError: null,
  toasts: [],
  renderCount: 0
};

const SIDEBAR_STORAGE_KEY = 'loupoli:sidebar:open';
const UV_LAYOUT_STORAGE_KEY = 'loupoli:uv-layout';
const PAINT_UV_OVERLAY_STORAGE_KEY = 'loupoli:paint-uv-overlay';
const RENDER_PREVIEW_SPLIT_STORAGE_KEY = 'loupoli:render-preview-split';
const PENCIL_MODE_STORAGE_KEY = 'loupoli:pencil-mode';
const PAINT_BLEED_STORAGE_KEY = 'loupoli:paint-bleed-pixels';

function readPreference(key: string, fallback: string): string {
  if (typeof localStorage === 'undefined') {
    return fallback;
  }
  try {
    return localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
}

function writePreference(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // UI preferences are best-effort.
  }
}

function readSidebarPreference(): boolean {
  if (typeof localStorage === 'undefined') {
    return true;
  }
  try {
    return localStorage.getItem(SIDEBAR_STORAGE_KEY) !== 'false';
  } catch {
    return true;
  }
}

/**
 * Reactive UI projection of the plain editor runtime.
 *
 * Only small primitives live in runes state. Half-edge columns, Three.js
 * objects, and canvas contexts never pass through Svelte's proxy machinery.
 */
export class EditorSession {
  snapshot = $state<EditorSnapshot>(INITIAL_SNAPSHOT);
  inspectorOpen = $state(false);
  selectedAnimationTrackId = $state<string | null>(null);
  selectedAnimationKeys = $state<AnimationKeyReference[]>([]);
  sidebarOpen = $state(readSidebarPreference());
  newProjectConfirmOpen = $state(false);
  compactLayout = $state(false);
  pencilMode = $state(readPreference(PENCIL_MODE_STORAGE_KEY, 'true') === 'true');

  private runtime: EditorRuntime | null = null;

  /** Connect the mounted runtime and immediately sync its first snapshot. */
  attach(runtime: EditorRuntime): void {
    this.runtime = runtime;
    runtime.setPencilMode(this.pencilMode);
    const layout = readPreference(UV_LAYOUT_STORAGE_KEY, 'bottom');
    runtime.setUvLayout(layout === 'side' ? 'side' : 'bottom');
    runtime.setPaintUvOverlay(readPreference(PAINT_UV_OVERLAY_STORAGE_KEY, 'true') === 'true');
    const paintBleed = Number(readPreference(PAINT_BLEED_STORAGE_KEY, '2'));
    if (Number.isFinite(paintBleed)) {
      runtime.setPaintBleedPixels(paintBleed);
    }
    const previewSplit = Number(readPreference(RENDER_PREVIEW_SPLIT_STORAGE_KEY, '0.38'));
    if (Number.isFinite(previewSplit)) {
      runtime.setRenderPreviewSplit(previewSplit);
    }
    // A fresh app load always opens Model; workspace choice is session-only.
    runtime.setWorkspace('model');
    void nativeMp4Available().then((available) =>
      runtime.setNativeMp4Available(available)
    );
    this.snapshot = runtime.getSnapshot();
  }

  /** Receive a new UI snapshot from the runtime. */
  receive = (snapshot: EditorSnapshot): void => {
    this.snapshot = snapshot;
  };

  /** Capability gate shared by commands, input, chrome, and Inspector. */
  can(capability: WorkspaceCapability): boolean {
    return workspaceCan(this.snapshot.workspace, capability);
  }

  setBevelSegments(segments: number): void {
    this.runtime?.setBevelSegments(segments);
  }

  setBevelProfile(profile: number): void {
    this.runtime?.setBevelProfile(profile);
  }

  setShading(mode: ShadingMode): void {
    this.runtime?.setShadingMode(mode);
  }

  setTransformMode(mode: TransformMode): void {
    this.runtime?.setTransformMode(mode);
  }

  setLassoMode(enabled: boolean): void {
    this.runtime?.setLassoMode(enabled);
  }

  setProjectionMode(mode: 'perspective' | 'orthographic'): void {
    this.runtime?.setProjectionMode(mode);
  }

  toggleProjectionMode(): void {
    this.runtime?.toggleProjectionMode();
  }

  setSnapEnabled(enabled: boolean): void {
    this.runtime?.setSnapEnabled(enabled);
  }

  setGeometrySnapEnabled(enabled: boolean): void {
    this.runtime?.setGeometrySnapEnabled(enabled);
  }

  setGeometrySnapTarget(
    target: import('./snapping').GeometrySnapTarget
  ): void {
    this.runtime?.setGeometrySnapTarget(target);
  }

  setSnapStep(step: number): void {
    this.runtime?.setSnapStep(step);
  }

  setUvSnapStep(step: number): void {
    this.runtime?.setUvSnapStep(step);
  }

  setRotationSnapStep(step: number): void {
    this.runtime?.setRotationSnapStep(step);
  }

  setScaleSnapStep(step: number): void {
    this.runtime?.setScaleSnapStep(step);
  }

  setAxisLock(axis: AxisLock): void {
    this.runtime?.setAxisLock(axis);
  }

  setPs1Enabled(enabled: boolean): void {
    this.runtime?.setPs1Enabled(enabled);
  }

  applyRenderEffectPreset(preset: RenderEffectPreset): void {
    this.runtime?.applyRenderEffectPreset(preset);
  }

  addRenderEffect(kind: RenderEffectKind): void {
    this.runtime?.addRenderEffect(kind);
  }

  setRenderEffectEnabled(id: string, enabled: boolean): void {
    this.runtime?.setRenderEffectEnabled(id, enabled);
  }

  updateRenderEffect(id: string, patch: Partial<RenderEffect>): void {
    this.runtime?.updateRenderEffect(id, patch);
  }

  removeRenderEffect(id: string): void {
    this.runtime?.removeRenderEffect(id);
  }

  moveRenderEffect(id: string, direction: -1 | 1): void {
    this.runtime?.moveRenderEffect(id, direction);
  }

  setSelectionMode(mode: SelectionMode): void {
    this.runtime?.setSelectionMode(mode);
  }

  setLoopSelect(enabled: boolean): void {
    this.runtime?.setLoopSelect(enabled);
  }

  setSelectionCombineMode(mode: SelectionCombineMode): void {
    this.runtime?.setSelectionCombineMode(mode);
  }

  setActiveEditor(editor: EditorPane): void {
    this.runtime?.setActiveEditor(editor);
  }

  selectAllActive(): void {
    this.runtime?.selectAllActive();
  }

  clearSelectionActive(): void {
    this.runtime?.clearSelectionActive();
  }

  toggleUvView(): void {
    this.runtime?.toggleUvView();
  }

  togglePaneMaximized(): void {
    this.runtime?.togglePaneMaximized();
  }

  setWorkspacePaneHidden(hidden: boolean): void {
    this.runtime?.setWorkspacePaneHidden(hidden);
  }

  hideWorkspacePane(): void {
    this.runtime?.setWorkspacePaneHidden(true);
  }

  toggleWorkspacePane(): void {
    this.runtime?.setWorkspacePaneHidden(!this.snapshot.workspacePaneHidden);
  }

  hideInspector(): void {
    if (this.compactLayout) {
      this.inspectorOpen = false;
      return;
    }
    this.sidebarOpen = false;
    this.persistSidebar();
  }

  setPaneMaximized(enabled: boolean): void {
    this.runtime?.setPaneMaximized(enabled);
  }

  setPaintUvOverlay(enabled: boolean): void {
    this.runtime?.setPaintUvOverlay(enabled);
    writePreference(PAINT_UV_OVERLAY_STORAGE_KEY, String(enabled));
  }

  togglePaintUvOverlay(): void {
    const enabled = !this.snapshot.paintUvOverlay;
    this.runtime?.setPaintUvOverlay(enabled);
    writePreference(PAINT_UV_OVERLAY_STORAGE_KEY, String(enabled));
  }

  /** Re-measure panes and repaint after the app returns from the background. */
  resumeFromBackground(): void {
    this.runtime?.resumeFromBackground();
  }

  setUvSplit(fraction: number): void {
    this.runtime?.setUvSplit(fraction);
  }

  setRenderPreviewSplit(fraction: number): void {
    this.runtime?.setRenderPreviewSplit(fraction);
    writePreference(RENDER_PREVIEW_SPLIT_STORAGE_KEY, String(fraction));
  }

  zoomUv(
    factor: number,
    width: number,
    height: number,
    anchorX = width / 2,
    anchorY = height / 2
  ): void {
    this.runtime?.zoomUv(factor, width, height, anchorX, anchorY);
  }

  panUv(dx: number, dy: number): void {
    this.runtime?.panUv(dx, dy);
  }

  resetUvView(): void {
    this.runtime?.resetUvView();
  }

  setUvLayout(layout: 'bottom' | 'side'): void {
    this.runtime?.setUvLayout(layout);
    writePreference(UV_LAYOUT_STORAGE_KEY, layout);
  }

  toggleUvLayout(): void {
    this.runtime?.toggleUvLayout();
    writePreference(UV_LAYOUT_STORAGE_KEY, this.snapshot.uvLayout);
  }

  setWorkspace(workspace: 'model' | 'light' | 'uv' | 'paint' | 'animation' | 'render'): void {
    this.runtime?.setWorkspace(workspace);
  }

  setTimelineVisible(visible: boolean): void {
    this.runtime?.setTimelineVisible(visible);
  }

  toggleTimeline(): void {
    this.runtime?.setTimelineVisible(!this.snapshot.timelineVisible);
  }

  setUvAxisLock(axis: 'u' | 'v'): void {
    this.runtime?.setUvAxisLock(axis);
  }

  syncUvFrom3d(): void {
    this.runtime?.syncUvFrom3d();
  }

  drawPaintView(
    canvas: HTMLCanvasElement,
    width: number,
    height: number
  ): void {
    this.runtime?.drawPaintView(canvas, width, height);
  }

  beginTexturePaint(
    x: number,
    y: number,
    width: number,
    height: number,
    pressure: number,
    tiltX = 0,
    tiltY = 0
  ): boolean {
    return (
      this.runtime?.beginTexturePaint(
        x,
        y,
        width,
        height,
        pressure,
        tiltX,
        tiltY
      ) ?? false
    );
  }

  updateTexturePaint(
    x: number,
    y: number,
    width: number,
    height: number,
    pressure: number,
    tiltX = 0,
    tiltY = 0
  ): void {
    this.runtime?.updateTexturePaint(
      x,
      y,
      width,
      height,
      pressure,
      tiltX,
      tiltY
    );
  }

  /** Apply a frame's coalesced Pencil samples with one texture refresh. */
  updateTexturePaintBatch(
    samples: readonly PaintSample[],
    width: number,
    height: number
  ): void {
    this.runtime?.updateTexturePaintBatch(samples, width, height);
  }

  finishTexturePaint(): void {
    this.runtime?.finishTexturePaint();
  }

  cancelTexturePaint(): void {
    this.runtime?.cancelTexturePaint();
  }

  drawUvView(
    canvas: HTMLCanvasElement,
    width: number,
    height: number
  ): void {
    this.runtime?.drawUvView(canvas, width, height);
  }

  pickUvCorner(
    x: number,
    y: number,
    width: number,
    height: number,
    additive: boolean
  ): boolean {
    return this.runtime?.pickUvCorner(x, y, width, height, additive) ?? false;
  }

  toggleUvPins(): void {
    this.runtime?.toggleUvPins();
  }

  setUvTransformMode(mode: 'move' | 'rotate' | 'scale'): void {
    this.runtime?.setUvTransformMode(mode);
  }

  setUvSelectionMode(mode: 'vertex' | 'edge' | 'face' | 'island'): void {
    this.runtime?.setUvSelectionMode(mode);
  }

  setUvClampMode(enabled: boolean): void {
    this.runtime?.setUvClampMode(enabled);
  }

  beginUvKeyboardTransform(
    kind: 'move' | 'rotate' | 'scale',
    width: number,
    height: number,
    anchorX: number,
    anchorY: number
  ): boolean {
    return (
      this.runtime?.beginUvKeyboardTransform(
        kind,
        width,
        height,
        anchorX,
        anchorY
      ) ?? false
    );
  }

  updateUvKeyboardTransform(
    x: number,
    y: number,
    width: number,
    height: number
  ): void {
    this.runtime?.updateUvKeyboardTransform(x, y, width, height);
  }

  finishUvKeyboardTransform(): void {
    this.runtime?.finishUvKeyboardTransform();
  }

  cancelUvKeyboardTransform(): void {
    this.runtime?.cancelUvKeyboardTransform();
  }

  selectUvLasso(
    points: readonly { x: number; y: number }[],
    additive: boolean,
    width: number,
    height: number
  ): void {
    this.runtime?.selectUvLasso(points, additive, width, height);
  }

  pickUvElement(
    x: number,
    y: number,
    width: number,
    height: number,
    additive: boolean
  ): boolean {
    return (
      this.runtime?.pickUvElement(x, y, width, height, additive) ?? false
    );
  }

  selectAll(): void {
    this.runtime?.selectAll();
  }

  setSelectedVertexPosition(position: [number, number, number]): void {
    this.runtime?.setSelectedVertexPosition(position);
  }

  selectAll3d(): void {
    this.runtime?.selectAll3d();
  }

  selectAllUv(): void {
    this.runtime?.selectAllUv();
  }

  clearUvSelectionOnClick(): void {
    this.runtime?.clearUvSelectionOnClick();
  }

  stackUvIslands(): void {
    this.runtime?.stackUvIslands();
  }

  mirrorStackUvIslands(): void {
    this.runtime?.mirrorStackUvIslands();
  }

  setUvPaintMode(enabled: boolean): void {
    this.runtime?.setUvPaintMode(enabled);
  }

  setUvBrushColor(color: string): void {
    this.runtime?.setUvBrushColor(color);
  }

  setUvBrushColorAlpha(alpha: number): void {
    this.runtime?.setUvBrushColorAlpha(alpha);
  }

  beginPaintEyedropper(target: 'primary' | 'secondary' = 'primary'): void {
    this.runtime?.beginPaintEyedropper(target);
  }

  cancelPaintEyedropper(): void {
    this.runtime?.cancelPaintEyedropper();
  }

  samplePaintColorAt(
    x: number,
    y: number,
    width: number,
    height: number
  ): boolean {
    return this.runtime?.samplePaintColorAt(x, y, width, height) ?? false;
  }

  setUvBrushSize(size: number): void {
    this.runtime?.setUvBrushSize(size);
  }

  setUvBrushOpacity(opacity: number): void {
    this.runtime?.setUvBrushOpacity(opacity);
  }

  setPaintTool(tool: 'brush' | 'eraser' | 'clone' | 'line' | 'rectangle' | 'ellipse' | 'gradient' | 'fill'): void {
    this.runtime?.setPaintTool(tool);
  }

  subdivide(cuts: number, smoothness: number): void {
    this.runtime?.subdivide(cuts, smoothness);
  }

  setLengthUnit(unit: LengthUnit): void {
    this.runtime?.setLengthUnit(unit);
  }

  confirmObjImport(unit: LengthUnit): Promise<void> {
    return this.runtime?.confirmObjImport(unit) ?? Promise.resolve();
  }

  cancelObjImport(): void {
    this.runtime?.cancelObjImport();
  }

  setPaintCloneSourceAtCanvas(
    x: number,
    y: number,
    width: number,
    height: number
  ): boolean {
    return (
      this.runtime?.setPaintCloneSourceAtCanvas(x, y, width, height) ?? false
    );
  }

  clearPaintCloneSource(): void {
    this.runtime?.clearPaintCloneSource();
  }

  setPaintSelectionMode(
    mode: import('../paint/PaintSelection').PaintSelectionMode | null
  ): void {
    this.runtime?.setPaintSelectionMode(mode);
  }

  setPaintBleedPixels(pixels: number): void {
    const normalized = Number.isFinite(pixels)
      ? Math.min(16, Math.max(0, Math.round(pixels)))
      : 2;
    writePreference(PAINT_BLEED_STORAGE_KEY, String(normalized));
    this.runtime?.setPaintBleedPixels(normalized);
  }

  selectAllPaint(): void {
    this.runtime?.selectAllPaint();
  }

  clearPaintSelection(): void {
    this.runtime?.clearPaintSelection();
  }

  invertPaintSelection(): void {
    this.runtime?.invertPaintSelection();
  }

  selectPaintPoint(
    x: number,
    y: number,
    width: number,
    height: number,
    additive: boolean
  ): void {
    this.runtime?.selectPaintPoint(x, y, width, height, additive);
  }

  selectPaintRectangle(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    width: number,
    height: number,
    additive: boolean
  ): void {
    this.runtime?.selectPaintRectangle(
      x0,
      y0,
      x1,
      y1,
      width,
      height,
      additive
    );
  }

  selectPaintLasso(
    points: readonly { x: number; y: number }[],
    width: number,
    height: number,
    additive: boolean
  ): void {
    this.runtime?.selectPaintLasso(points, width, height, additive);
  }

  setPaintSecondaryColor(color: string): void {
    this.runtime?.setPaintSecondaryColor(color);
  }

  setPaintSecondaryColorAlpha(alpha: number): void {
    this.runtime?.setPaintSecondaryColorAlpha(alpha);
  }

  setPaintHardness(value: number): void {
    this.runtime?.setPaintHardness(value);
  }

  setPaintSmoothing(value: number): void {
    this.runtime?.setPaintSmoothing(value);
  }

  setPaintNoise(value: number): void {
    this.runtime?.setPaintNoise(value);
  }

  setPaintPressureOpacity(value: boolean): void {
    this.runtime?.setPaintPressureOpacity(value);
  }

  setPaintPressureCurve(value: number): void {
    this.runtime?.setPaintPressureCurve(value);
  }

  setPaintPressureMin(value: number): void {
    this.runtime?.setPaintPressureMin(value);
  }

  setPaintTiltEnabled(value: boolean): void {
    this.runtime?.setPaintTiltEnabled(value);
  }

  setPaintTaperIn(value: number): void {
    this.runtime?.setPaintTaperIn(value);
  }

  applyBrushPreset(id: string): void {
    this.runtime?.applyBrushPreset(id);
  }

  clearPaintBrushPreset(): void {
    this.runtime?.clearPaintBrushPreset();
  }

  applyPaintBrushDraft(
    character: import('../paint/brushLibrary').BrushCharacter,
    brushId: string | null
  ): void {
    this.runtime?.applyPaintBrushDraft(character, brushId);
  }

  savePaintBrush(
    name: string,
    character: import('../paint/brushLibrary').BrushCharacter,
    id: string | null = null
  ): string | null {
    return this.runtime?.savePaintBrush(name, character, id) ?? null;
  }

  deletePaintBrush(id: string): void {
    this.runtime?.deletePaintBrush(id);
  }

  setPaintSpacing(value: number): void {
    this.runtime?.setPaintSpacing(value);
  }

  setPaintShapeFilled(value: boolean): void {
    this.runtime?.setPaintShapeFilled(value);
  }

  setPaintGradient(value: 'linear' | 'radial'): void {
    this.runtime?.setPaintGradient(value);
  }

  zoomPaint(factor: number, anchorX: number, anchorY: number, width: number, height: number): void {
    this.runtime?.zoomPaint(factor, anchorX, anchorY, width, height);
  }

  panPaint(dx: number, dy: number): void {
    this.runtime?.panPaint(dx, dy);
  }

  zoomPaintCenter(factor: number): void {
    this.runtime?.zoomPaintCenter(factor);
  }

  resetPaintView(): void {
    this.runtime?.resetPaintView();
  }

  framePaintSelection(): void {
    this.runtime?.framePaintSelection();
  }

  beginUvPaint(
    x: number,
    y: number,
    width: number,
    height: number,
    pressure: number
  ): boolean {
    return (
      this.runtime?.beginUvPaint(x, y, width, height, pressure) ?? false
    );
  }

  updateUvPaint(
    x: number,
    y: number,
    width: number,
    height: number,
    pressure: number
  ): void {
    this.runtime?.updateUvPaint(x, y, width, height, pressure);
  }

  finishUvPaint(): void {
    this.runtime?.finishUvPaint();
  }

  cancelUvPaint(): void {
    this.runtime?.cancelUvPaint();
  }

  setActiveTextureAsset(id: string): void {
    this.runtime?.setActiveTextureAsset(id);
  }

  createTextureAsset(width: number, height: number): void {
    this.runtime?.createTextureAsset(width, height);
  }

  mergeSelectedTextures(): Promise<void> {
    return this.runtime?.mergeSelectedTextures() ?? Promise.resolve();
  }

  duplicateActiveTextureAsset(): Promise<void> {
    return this.runtime?.duplicateActiveTextureAsset() ?? Promise.resolve();
  }

  deleteActiveTextureAsset(): void {
    this.runtime?.deleteActiveTextureAsset();
  }

  assignTextureToSelection(textureId: string | null): void {
    this.runtime?.assignTextureToSelection(textureId);
  }

  importTextureImage(
    blob: Blob,
    name: string,
    fit?: import('../texture/imageFit').ImageFitOptions
  ): Promise<void> {
    return (
      this.runtime?.importTextureImage(blob, name, fit) ?? Promise.resolve()
    );
  }

  beginImagePlacement(
    blob: Blob,
    name: string,
    fit?: import('../texture/imageFit').ImageFitOptions
  ): Promise<void> {
    return this.runtime?.beginImagePlacement(blob, name, fit) ?? Promise.resolve();
  }

  updateImagePlacement(
    patch: Partial<{
      x: number;
      y: number;
      width: number;
      height: number;
      rotation: number;
      opacity: number;
      blendMode: 'normal' | 'multiply' | 'screen';
      replaceActive: boolean;
    }>
  ): void {
    this.runtime?.updateImagePlacement(patch);
  }

  setImagePlacementFit(fit: import('../texture/imageFit').ImageFitMode): void {
    this.runtime?.setImagePlacementFit(fit);
  }

  commitImagePlacement(): void {
    this.runtime?.commitImagePlacement();
  }

  cancelImagePlacement(): void {
    this.runtime?.cancelImagePlacement();
  }

  addReferenceImage(file: File): Promise<void> {
    return this.runtime?.addReferenceImage(file) ?? Promise.resolve();
  }

  replaceActiveReferenceImage(file: File): Promise<void> {
    return this.runtime?.replaceActiveReferenceImage(file) ?? Promise.resolve();
  }

  matchReferenceAspect(): void {
    this.runtime?.matchReferenceAspect();
  }

  setReferenceOpacity(opacity: number): void {
    this.runtime?.setReferenceOpacity(opacity);
  }

  setReferenceInFront(inFront: boolean): void {
    this.runtime?.setReferenceInFront(inFront);
  }

  setTextureAssetFilter(filter: 'nearest' | 'linear'): void {
    this.runtime?.setTextureAssetFilter(filter);
  }

  setActiveTextureLayer(id: string): void {
    this.runtime?.setActiveTextureLayer(id);
  }

  addTextureLayer(pattern: 'solid' | 'checker' | 'transparent' = 'solid'): void {
    this.runtime?.addTextureLayer(pattern);
  }

  setTextureLayerPattern(
    id: string,
    pattern: 'solid' | 'checker' | 'transparent'
  ): void {
    this.runtime?.setTextureLayerPattern(id, pattern);
  }

  setTextureAlphaMode(mode: 'opaque' | 'cutout' | 'blend'): void {
    this.runtime?.setTextureAlphaMode(mode);
  }

  renameTextureAsset(name: string): void {
    this.runtime?.renameTextureAsset(name);
  }

  renameTextureLayer(id: string, name: string): void {
    this.runtime?.renameTextureLayer(id, name);
  }

  setTextureLayerBlendMode(
    id: string,
    mode: 'normal' | 'multiply' | 'screen'
  ): void {
    this.runtime?.setTextureLayerBlendMode(id, mode);
  }

  setTextureLayerRole(
    id: string,
    role: 'color' | 'detail' | 'lighting'
  ): void {
    this.runtime?.setTextureLayerRole(id, role);
  }

  removeTextureLayer(id: string): void {
    this.runtime?.removeTextureLayer(id);
  }

  toggleTextureLayer(id: string): void {
    this.runtime?.toggleTextureLayer(id);
  }

  reorderTextureLayer(id: string, targetId: string, after: boolean): void {
    this.runtime?.reorderTextureLayer(id, targetId, after);
  }

  setTextureLayerOpacity(id: string, opacity: number): void {
    this.runtime?.setTextureLayerOpacity(id, opacity);
  }

  setTextureLayerColor(id: string, color: string): void {
    this.runtime?.setTextureLayerColor(id, color);
  }

  beginUvDrag(
    x: number,
    y: number,
    width: number,
    height: number
  ): boolean {
    return this.runtime?.beginUvDrag(x, y, width, height) ?? false;
  }

  beginUvGizmoDrag(
    x: number,
    y: number,
    width: number,
    height: number
  ): boolean {
    return this.runtime?.beginUvGizmoDrag(x, y, width, height) ?? false;
  }

  updateUvDrag(
    x: number,
    y: number,
    width: number,
    height: number,
    fine = false
  ): void {
    this.runtime?.updateUvDrag(x, y, width, height, fine);
  }

  setUvFineMode(enabled: boolean): void {
    this.runtime?.setUvFineMode(enabled);
  }

  applyUvMove(du: number, dv: number): void {
    this.runtime?.applyUvMove(du, dv);
  }

  applyUvRotate(degrees: number): void {
    this.runtime?.applyUvRotate(degrees);
  }

  applyUvScale(factor: number): void {
    this.runtime?.applyUvScale(factor);
  }

  unwrapUv(): void {
    this.runtime?.unwrapUv();
  }

  projectUvFromView(): void {
    this.runtime?.projectUvFromView();
  }

  setPixelArtMode(enabled: boolean): void {
    this.runtime?.setPixelArtMode(enabled);
  }


  relaxPixelUv(): void {
    this.runtime?.relaxPixelUv();
  }

  packPixelUv(): void {
    this.runtime?.packPixelUv();
  }

  applyAllTransforms(): void {
    this.runtime?.applyAllTransforms();
  }

  finishUvDrag(): void {
    this.runtime?.finishUvDrag();
  }

  finishUvClick(): void {
    this.runtime?.finishUvClick();
  }

  cancelUvDrag(): void {
    this.runtime?.cancelUvDrag();
  }

  setActiveTransform(
    transform: NodeTransform,
    orientation: TransformOrientation = 'local'
  ): void {
    this.runtime?.setActiveTransform(transform, orientation);
  }

  setTransformOrientation(orientation: TransformOrientation): void {
    this.runtime?.setTransformOrientation(orientation);
  }

  setTransformValueSpace(space: TransformOrientation): void {
    this.runtime?.setTransformValueSpace(space);
  }

  setTransformPivotMode(mode: TransformPivotMode): void {
    this.runtime?.setTransformPivotMode(mode);
  }

  setCustomTransformPivotFromSelection(): void {
    this.runtime?.setCustomTransformPivotFromSelection();
  }

  setCustomTransformPivot(pivot: [number, number, number]): void {
    this.runtime?.setCustomTransformPivot(pivot);
  }

  setProportionalEditing(enabled: boolean): void {
    this.runtime?.setProportionalEditing(enabled);
  }

  setProportionalRadius(radius: number): void {
    this.runtime?.setProportionalRadius(radius);
  }

  setProportionalFalloff(falloff: ProportionalFalloff): void {
    this.runtime?.setProportionalFalloff(falloff);
  }

  setProportionalConnectedOnly(enabled: boolean): void {
    this.runtime?.setProportionalConnectedOnly(enabled);
  }

  orbitView(dx: number, dy: number): void {
    this.runtime?.orbitView(dx, dy);
  }

  selectNode(nodeId: string, additive = false): void {
    this.runtime?.selectNode(nodeId, additive);
  }

  joinSelectedNodes(): void {
    this.runtime?.joinSelectedNodes();
  }

  duplicateActiveNode(): void {
    this.runtime?.duplicateActiveNode();
  }

  duplicateLinkedActiveNode(): void {
    this.runtime?.duplicateLinkedActiveNode();
  }

  makeActiveNodeUnique(): void {
    this.runtime?.makeActiveNodeUnique();
  }

  setOrigin(anchor: import('./commands/SetOriginCommand').OriginAnchor): void {
    this.runtime?.setOrigin(anchor);
  }

  scatterInstances(
    emitterId: string,
    prototypeIds: readonly string[],
    options: import('./commands/ScatterInstancesCommand').ScatterOptions
  ): void {
    this.runtime?.scatterInstances(emitterId, prototypeIds, options);
  }

  createGroupInstance(): void {
    this.runtime?.createGroupInstance();
  }

  editGroupInstanceSource(): void {
    this.runtime?.editGroupInstanceSource();
  }

  groupSelectedNodes(): void {
    this.runtime?.groupSelectedNodes();
  }

  selectGroup(groupId: string): void {
    this.runtime?.selectGroup(groupId);
  }

  selectLight(lightId: string): void {
    this.runtime?.selectLight(lightId);
  }

  addLight(kind: 'directional' | 'point'): void {
    this.runtime?.addLight(kind);
  }

  deleteActiveLight(): void {
    this.runtime?.deleteActiveLight();
  }

  bakeLighting(): Promise<void> {
    return this.runtime?.bakeLighting() ?? Promise.resolve();
  }

  /** Request cancellation of the active export or bake job. */
  cancelActiveJob(): void {
    this.runtime?.cancelActiveJob();
  }

  prepareBakeAtlas(): Promise<void> {
    return this.runtime?.prepareBakeAtlas() ?? Promise.resolve();
  }

  dismissBakeAtlasPrompt(): void {
    this.runtime?.dismissBakeAtlasPrompt();
  }

  selectCamera(id: string): void {
    this.runtime?.selectCamera(id);
  }

  addCameraFromCurrentView(): void {
    this.runtime?.addCameraFromCurrentView();
  }

  updateActiveCamera(
    patch: Partial<{
      name: string;
      position: [number, number, number];
      target: [number, number, number];
      fov: number;
      projection: 'perspective' | 'orthographic';
      orthoScale: number;
    }>
  ): void {
    this.runtime?.updateActiveCamera(patch);
  }

  deleteActiveCamera(): void {
    this.runtime?.deleteActiveCamera();
  }

  viewActiveCamera(): void {
    this.runtime?.viewActiveCamera();
  }

  toggleCameraView(): void {
    this.runtime?.toggleCameraView();
  }

  frameActiveCamera(): void {
    this.runtime?.frameActiveCamera();
  }

  updateRenderSettings(patch: Partial<{
    renderVirtualWidth: number;
    renderVirtualHeight: number;
    renderOutputWidth: number;
    renderOutputHeight: number;
    renderUpscale: 'nearest' | 'smooth';
    renderShading: 'lit' | 'texture' | 'solid';
    renderShadowMode: 'pcf' | 'raytraced' | 'baked';
    renderTransparent: boolean;
    renderKind: 'still' | 'sequence' | 'gif' | 'webm' | 'mp4';
    renderStartFrame: number;
    renderEndFrame: number;
    renderRepeats: number;
  }>): void {
    this.runtime?.updateRenderSettings(patch);
  }

  drawRenderPreview(
    canvas: HTMLCanvasElement,
    width: number,
    height: number
  ): void {
    this.runtime?.drawRenderPreview(canvas, width, height);
  }

  setActiveCameraFromView(): void {
    this.runtime?.setActiveCameraFromView();
  }

  renderStill(): Promise<void> {
    return this.runtime?.renderStill() ?? Promise.resolve();
  }

  renderStillFromView(): void {
    void this.runtime?.renderStillFromView();
  }

  renderFrames(): Promise<void> {
    return this.runtime?.renderFrames() ?? Promise.resolve();
  }

  renderFramesFromView(): void {
    void this.runtime?.renderFramesFromView();
  }

  renderGif(): Promise<void> {
    return this.runtime?.renderGif() ?? Promise.resolve();
  }

  renderVideo(): Promise<void> {
    return this.runtime?.renderVideo() ?? Promise.resolve();
  }

  importObj(): Promise<void> {
    return this.runtime?.importObj() ?? Promise.resolve();
  }

  exportObj(scope: ModelExportScope = 'scene', includeTextures = false): Promise<void> {
    return this.runtime?.exportObj(scope, includeTextures) ?? Promise.resolve();
  }

  exportObjFrames(
    options: import('./types').ObjFrameExportOptions
  ): Promise<void> {
    return this.runtime?.exportObjFrames(options) ?? Promise.resolve();
  }

  importGlb(): Promise<void> {
    return this.runtime?.importGlb() ?? Promise.resolve();
  }

  importRiggedGlb(): Promise<void> {
    return this.runtime?.importRiggedGlb() ?? Promise.resolve();
  }

  setRigClipBinding(
    nodeId: string,
    projectClipId: string,
    clipIndex: number | null
  ): void {
    this.runtime?.setRigClipBinding(nodeId, projectClipId, clipIndex);
  }

  setRigMaterialMode(nodeId: string, mode: 'source' | 'loupoli'): void {
    this.runtime?.setRigMaterialMode(nodeId, mode);
  }

  exportGlb(): Promise<void> {
    return this.runtime?.exportGlb() ?? Promise.resolve();
  }

  exportModel(options: ModelExportOptions): Promise<void> {
    return this.runtime?.exportModel(options) ?? Promise.resolve();
  }

  addAnimationModulator(
    kind: AnimationModulatorKind,
    targetKind?: ModulatorTargetKind,
    targetId?: string,
    targetItemId = '',
    property?: ModulatorProperty
  ): void {
    this.runtime?.addAnimationModulator(
      kind,
      targetKind,
      targetId,
      targetItemId,
      property
    );
  }

  updateAnimationModulator(
    id: string,
    patch: Partial<AnimationModulatorSnapshot>
  ): void {
    this.runtime?.updateAnimationModulator(id, patch);
  }

  removeAnimationModulator(id: string): void {
    this.runtime?.removeAnimationModulator(id);
  }

  moveAnimationModulator(id: string, delta: -1 | 1): void {
    this.runtime?.moveAnimationModulator(id, delta);
  }

  setAnimationFrame(frame: number): void {
    this.runtime?.setAnimationFrame(frame);
  }

  setAnimationSettings(
    patch: Partial<{ fps: number; startFrame: number; endFrame: number }>
  ): void {
    this.runtime?.setAnimationSettings(patch);
  }

  setActiveAnimationClip(id: string): void {
    this.runtime?.setActiveAnimationClip(id);
  }

  beginMeshPoseEdit(): void {
    this.runtime?.beginMeshPoseEdit();
  }

  finishMeshPoseEdit(): void {
    this.runtime?.finishMeshPoseEdit();
  }

  cancelMeshPoseEdit(): void {
    this.runtime?.cancelMeshPoseEdit();
  }

  addAnimationClip(): void {
    this.runtime?.addAnimationClip();
  }
  /** Import an audio file and attach it to the active animation clip. */
  async importAudioFile(file: File): Promise<void> {
    await this.runtime?.importAudioFile(file);
  }

  /** Mute or unmute the active clip's audio. */
  setClipAudioMuted(muted: boolean): void {
    this.runtime?.setClipAudioMuted(muted);
  }

  /** Set active clip audio gain. */
  setClipAudioGain(gain: number): void {
    this.runtime?.setClipAudioGain(gain);
  }

  /** Remove audio placement from the active clip. */
  removeClipAudio(): void {
    this.runtime?.removeClipAudio();
  }



  duplicateAnimationClip(): void {
    this.runtime?.duplicateAnimationClip();
  }

  deleteAnimationTrack(track: import('./types').AnimationTrackSummary): void {
    this.runtime?.deleteAnimationTrack(track);
  }

  selectAnimationTrack(trackId: string | null): void {
    this.selectedAnimationTrackId = trackId;
  }

  selectAnimationKeys(keys: readonly AnimationKeyReference[]): void {
    this.selectedAnimationKeys = keys.map((key) => ({ ...key }));
  }

  clearAnimationSelection(): void {
    this.selectedAnimationTrackId = null;
    this.selectedAnimationKeys = [];
  }

  deleteAnimationClip(): void {
    this.runtime?.deleteAnimationClip();
  }

  renameAnimationClip(name: string): void {
    this.runtime?.renameAnimationClip(name);
  }

  copyAnimationKeys(keys: readonly import('./types').AnimationKeyReference[]): number {
    return this.runtime?.copyAnimationKeys(keys) ?? 0;
  }

  pasteAnimationKeys(): number {
    return this.runtime?.pasteAnimationKeys() ?? 0;
  }

  deleteAnimationKeys(
    keys: readonly import('./types').AnimationKeyReference[]
  ): number {
    return this.runtime?.deleteAnimationKeys(keys) ?? 0;
  }

  setAnimationLoop(loop: boolean): void {
    this.runtime?.setAnimationLoop(loop);
  }

  /** Enable automatic transform, camera, and light key insertion. */
  setAnimationAutoKey(enabled: boolean): void {
    this.runtime?.setAnimationAutoKey(enabled);
  }

  setAnimationInterpolation(interpolation: 'step' | 'linear'): void {
    this.runtime?.setAnimationInterpolation(interpolation);
  }

  setTransformKeyingChannels(
    channels: readonly import('../scene/SceneAnimation').TransformChannel[]
  ): void {
    this.runtime?.setTransformKeyingChannels(channels);
  }

  addShapeKey(): void {
    this.runtime?.addShapeKey();
  }

  removeShapeKey(id: string): void {
    this.runtime?.removeShapeKey(id);
  }

  setShapeKeyWeight(id: string, weight: number): void {
    this.runtime?.setShapeKeyWeight(id, weight);
  }

  updateShapeKeyFromMesh(id: string): void {
    this.runtime?.updateShapeKeyFromMesh(id);
  }

  captureShapeKeyFromMesh(id: string): void {
    this.runtime?.captureShapeKeyFromMesh(id);
  }

  selectShapeKey(id: string): void {
    this.runtime?.selectShapeKey(id);
  }

  renameShapeKey(id: string, name: string): void {
    this.runtime?.renameShapeKey(id, name);
  }

  setShapeKeyVisible(id: string, visible: boolean): void {
    this.runtime?.setShapeKeyVisible(id, visible);
  }

  reorderShapeKeys(sourceId: string, targetId: string, after: boolean): void {
    this.runtime?.reorderShapeKeys(sourceId, targetId, after);
  }

  beginShapeEdit(id: string): void {
    this.runtime?.beginShapeEdit(id);
  }

  finishShapeEdit(): void {
    this.runtime?.finishShapeEdit();
  }

  cancelShapeEdit(): void {
    this.runtime?.cancelShapeEdit();
  }

  keyAnimationTrack(track: import('./types').AnimationTrackSummary): void {
    this.runtime?.keyAnimationTrack(
      track.targetId,
      track.targetKind,
      track.kind,
      track.shapeKeyId
    );
  }

  setAnnotationMode(enabled: boolean): void {
    this.runtime?.setAnnotationMode(enabled);
  }

  undoLastAnnotation(): void {
    this.runtime?.undoLastAnnotation();
  }

  clearAnnotations(): void {
    this.runtime?.clearAnnotations();
  }

  setAnimationDeform(patch: Partial<import('../animation/AnimationDeform').DeformValues>): void {
    this.runtime?.setAnimationDeform(patch);
  }

  setAnimationDeformAxis(
    axis: import('../animation/AnimationDeform').DeformAxis
  ): void {
    this.runtime?.setAnimationDeformAxis(axis);
  }

  keyActiveDeform(): void {
    this.runtime?.keyActiveDeform();
  }

  keyActiveTexture(): void {
    this.runtime?.keyActiveTexture();
  }

  setActiveTextureKey(textureId: string | null): void {
    this.runtime?.setActiveTextureKey(textureId);
  }

  deleteAnimationKeyAt(
    track: import('./types').AnimationTrackSummary,
    frame: number
  ): void {
    this.runtime?.deleteAnimationKeyAt(
      track.targetId,
      track.kind,
      track.shapeKeyId ?? null,
      frame
    );
  }

  setAnimationKeyInterpolation(
    track: import('./types').AnimationTrackSummary,
    frame: number,
    interpolation: 'linear' | 'step'
  ): void {
    this.runtime?.setAnimationKeyInterpolation(
      track.targetId,
      track.kind,
      track.shapeKeyId ?? null,
      frame,
      interpolation
    );
  }

  moveAnimationKey(
    track: import('./types').AnimationTrackSummary,
    fromFrame: number,
    toFrame: number
  ): void {
    this.runtime?.moveAnimationKey(
      track.targetId,
      track.kind,
      track.shapeKeyId ?? null,
      fromFrame,
      toFrame
    );
  }

  keyShapeWeight(id: string): void {
    this.runtime?.keyShapeWeight(id);
  }

  deleteShapeWeightKey(id: string): void {
    this.runtime?.deleteShapeWeightKey(id);
  }

  keyActiveTransform(): void {
    this.runtime?.keyActiveTransform();
  }

  deleteActiveAnimationKey(): void {
    this.runtime?.deleteActiveAnimationKey();
  }

  playAnimation(): void {
    this.runtime?.playAnimation();
  }

  pauseAnimation(): void {
    this.runtime?.pauseAnimation();
  }

  rewindAnimation(): void {
    this.runtime?.rewindAnimation();
  }

  setLightEnabled(id: string, enabled: boolean): void {
    this.runtime?.setLightEnabled(id, enabled);
  }

  updateActiveLight(
    patch: Partial<{
      name: string;
      color: string;
      intensity: number;
      enabled: boolean;
      castShadows: boolean;
      shadowSoftness: number;
      position: [number, number, number];
      direction: [number, number, number];
    }>
  ): void {
    this.runtime?.updateActiveLight(patch);
  }

  setAmbientColor(color: string): void {
    this.runtime?.setAmbientColor(color);
  }

  setAmbientIntensity(intensity: number): void {
    this.runtime?.setAmbientIntensity(intensity);
  }

  setFog(patch: Partial<import('../render/fog').FogSettings>): void {
    this.runtime?.setFog(patch);
  }

  setBackground(patch: Partial<SceneBackground>): void {
    this.runtime?.setBackground(patch);
  }

  setAmbientOcclusion(
    patch: Partial<import('../lighting/ao').AmbientOcclusionSettings>
  ): void {
    this.runtime?.setAmbientOcclusion(patch);
  }

  ungroupActiveGroup(): void {
    this.runtime?.ungroupActiveGroup();
  }

  setSubdivisionResultView(value: boolean): void {
    this.runtime?.setSubdivisionResultView(value);
  }

  addModifier(kind: ModifierKind): void {
    this.runtime?.addModifier(kind);
  }

  toggleModifier(id: string): void {
    this.runtime?.toggleModifier(id);
  }

  removeModifier(id: string): void {
    this.runtime?.removeModifier(id);
  }

  applyModifier(id: string): void {
    this.runtime?.applyModifier(id);
  }

  applyModifierStack(): void {
    this.runtime?.applyModifierStack();
  }

  moveModifier(id: string, direction: -1 | 1): void {
    this.runtime?.moveModifier(id, direction);
  }

  updateModifier(id: string, patch: ModifierPatch): void {
    this.runtime?.updateModifier(id, patch);
  }

  setNodeVisibility(nodeId: string, visible: boolean): void {
    this.runtime?.setNodeVisibility(nodeId, visible);
  }

  setGroupVisibility(groupId: string, visible: boolean): void {
    this.runtime?.setGroupVisibility(groupId, visible);
  }

  reorderNode(nodeId: string, targetId: string, placeAfter: boolean): void {
    this.runtime?.reorderNode(nodeId, targetId, placeAfter);
  }

  reorderGroup(groupId: string, targetId: string, placeAfter: boolean): void {
    this.runtime?.reorderGroup(groupId, targetId, placeAfter);
  }

  setAdditiveNodeSelection(enabled: boolean): void {
    this.runtime?.setAdditiveNodeSelection(enabled);
  }

  createPrimitive(
    kind: PrimitiveKind,
    parameters?: PrimitiveParameters
  ): { id: string; name: string } | null {
    return this.runtime?.createPrimitive(kind, parameters) ?? null;
  }

  setPrimitivePreview(
    kind: PrimitiveKind,
    parameters?: PrimitiveParameters
  ): void {
    this.runtime?.setPrimitivePreview(kind, parameters);
  }

  clearPrimitivePreview(): void {
    this.runtime?.clearPrimitivePreview();
  }

  framePrimitivePreview(): void {
    this.runtime?.framePrimitivePreview();
  }

  applySceneRecipe(input: unknown): Promise<SceneRecipeApplication | null> {
    return this.runtime?.applySceneRecipe(input) ?? Promise.resolve(null);
  }

  applySceneRecipeSync(input: unknown): SceneRecipeApplication | null {
    return this.runtime?.applySceneRecipeSync(input) ?? null;
  }

  importSceneRecipeFile(file: File): Promise<void> {
    return this.runtime?.importSceneRecipeFile(file) ?? Promise.resolve();
  }

  exportSceneRecipe(): Promise<void> {
    return this.runtime?.exportSceneRecipe() ?? Promise.resolve();
  }

  setActiveNodeSurfaceShading(shading: 'flat' | 'smooth'): void {
    this.runtime?.setActiveNodeSurfaceShading(shading);
  }

  setActiveNodeDoubleSided(doubleSided: boolean): void {
    this.runtime?.setActiveNodeDoubleSided(doubleSided);
  }

  renameActiveObject(name: string): void {
    this.runtime?.renameActiveObject(name);
  }

  deleteActiveNode(): void {
    this.runtime?.deleteActiveNode();
  }

  deleteSelection(): void {
    this.runtime?.deleteSelection();
  }

  mergeSelectedVertices(): void {
    this.runtime?.mergeSelectedVertices();
  }

  dissolveSelection(): void {
    this.runtime?.dissolveSelection();
  }

  bridgeSelectedEdges(): void {
    this.runtime?.bridgeSelectedEdges();
  }

  fillSelectedBoundaryLoops(): void {
    this.runtime?.fillSelectedBoundaryLoops();
  }

  gridFillSelectedBoundaryLoop(): void {
    this.runtime?.gridFillSelectedBoundaryLoop();
  }

  triangulateSelectedBoundaryLoops(): void {
    this.runtime?.triangulateSelectedBoundaryLoops();
  }

  extrudeSelectedFaces(): void {
    this.runtime?.extrudeSelectedFaces();
  }

  insetSelectedFace(): void {
    this.runtime?.insetSelectedFace();
  }

  loopCut(): void {
    this.runtime?.loopCut();
  }

  toggleSelectedSeams(): void {
    this.runtime?.toggleSelectedSeams();
  }

  clearAllSeams(): void {
    this.runtime?.clearAllSeams();
  }

  markFaceBoundarySeams(): void {
    this.runtime?.markFaceBoundarySeams();
  }

  seamAnglePreview(angleDegrees: number, scope: SeamAngleScope): number {
    return this.runtime?.seamAnglePreview(angleDegrees, scope) ?? 0;
  }

  markSeamsByAngle(angleDegrees: number, scope: SeamAngleScope): void {
    this.runtime?.markSeamsByAngle(angleDegrees, scope);
  }

  armAction(kind: MeshActionKind): void {
    this.runtime?.armAction(kind);
  }

  /** Ask before replacing a document with undoable unsaved work. */
  requestNewProject(): void {
    if (this.snapshot.fileBusy) {
      return;
    }
    if (!this.snapshot.canUndo) {
      this.newProject();
      return;
    }
    this.newProjectConfirmOpen = true;
  }

  /** Confirm and replace the current project. */
  confirmNewProject(): void {
    this.newProjectConfirmOpen = false;
    this.newProject();
  }

  /** Dismiss the new-project confirmation without changing the document. */
  cancelNewProject(): void {
    this.newProjectConfirmOpen = false;
  }

  newProject(): void {
    this.newProjectConfirmOpen = false;
    this.runtime?.newProject();
  }

  async saveProject(): Promise<void> {
    await this.runtime?.saveProject();
  }

  setAutosaveEnabled(enabled: boolean): void {
    this.runtime?.setAutosaveEnabled(enabled);
  }

  async openProject(): Promise<void> {
    await this.runtime?.openProject();
  }

  async recoverAutosave(): Promise<void> {
    await this.runtime?.recoverAutosave();
  }

  async discardRecovery(): Promise<void> {
    await this.runtime?.discardRecovery();
  }

  dismissProjectError(): void {
    this.runtime?.dismissProjectError();
  }

  dismissToast(id: string): void {
    this.runtime?.dismissToast(id);
  }

  notify(kind: ToastKind, message: string, detail?: string): void {
    this.runtime?.notify(kind, message, detail);
  }

  undo(): void {
    this.runtime?.undo();
  }

  redo(): void {
    this.runtime?.redo();
  }

  frameSelection(): void {
    this.runtime?.frameSelection();
  }

  snapView(axis: 'x' | 'y' | 'z', sign: 1 | -1): void {
    this.runtime?.snapView(axis, sign);
  }

  resetView(): void {
    this.runtime?.resetView();
  }

  setCompactLayout(compact: boolean): void {
    this.compactLayout = compact;
  }

  /** Pencil mode routes touch to navigation; touch mode behaves like a mouse. */
  setPencilMode(enabled: boolean): void {
    if (this.pencilMode === enabled) {
      return;
    }
    this.pencilMode = enabled;
    writePreference(PENCIL_MODE_STORAGE_KEY, String(enabled));
    this.runtime?.setPencilMode(enabled);
  }

  get sidebarVisible(): boolean {
    return this.compactLayout ? this.inspectorOpen : this.sidebarOpen;
  }

  toggleInspector(): void {
    if (this.snapshot.paneMaximized) {
      this.runtime?.setPaneMaximized(false);
      if (this.compactLayout) {
        this.inspectorOpen = true;
      } else {
        this.sidebarOpen = true;
        this.persistSidebar();
      }
      return;
    }
    if (this.compactLayout) {
      this.inspectorOpen = !this.inspectorOpen;
      return;
    }
    this.sidebarOpen = !this.sidebarOpen;
    this.persistSidebar();
  }

  closeSidebar(): void {
    if (this.compactLayout) {
      this.inspectorOpen = false;
      return;
    }
    this.sidebarOpen = false;
    this.persistSidebar();
  }

  closeInspector(): void {
    // Tool selection only dismisses the compact sheet. The desktop sidebar is
    // deliberately persistent until the user collapses it.
    if (this.compactLayout) {
      this.inspectorOpen = false;
    }
  }

  private persistSidebar(): void {
    try {
      localStorage.setItem(SIDEBAR_STORAGE_KEY, String(this.sidebarOpen));
    } catch {
      // Storage can be unavailable in private/embedded contexts.
    }
  }

  /** Dispose the runtime and release GPU resources. */
  dispose(): void {
    this.runtime?.dispose();
    this.runtime = null;
  }
}
