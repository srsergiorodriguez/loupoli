import type { AxisProjection } from '../render/CameraRig';
import type { GeometrySnapTarget } from './snapping';
import type { RenderEffect } from '../render/effects';
import type { DeformAxis, DeformValues } from '../animation/AnimationDeform';
import type { PaintSelectionMode, PaintSelectionStats } from '../paint/PaintSelection';
import type { FogSettings } from '../render/fog';
import type { NodeSummary, NodeTransform, SelectionMode } from '../scene/MeshNode';
import type { GroupSummary } from '../scene/SceneGroup';
import type { RigAssetSummary } from '../scene/RigAsset';
import type { LightSummary } from '../scene/SceneLight';
import type { CameraSummary } from '../scene/SceneCamera';
import type {
  AnimationInterpolation,
  AnimationTargetKind,
  TransformChannel
} from '../scene/SceneAnimation';
import type {
  RenderShadowMode,
  RenderShading,
  RenderUpscale
} from '../render/renderSettings';
import type { AmbientOcclusionSettings } from '../lighting/ao';
import type {
  Modifier,
  ModifierAxis
} from '../geometry/modifiers';
import type { AutosaveStatus } from '../project/AutosaveService';
import type { TextureLayerSummary } from '../texture/TextureAsset';
import type { TextureAssetSummary } from '../texture/TextureLibrary';
import type { PaintGradient, PaintTool } from '../paint/types';
import type { ImageFitMode } from '../texture/imageFit';
import type { TransformPivotMode } from './transformPivot';
import type { LengthUnit } from '../units/units';

/** The object transform tools exposed by the toolbar. */
export const TRANSFORM_MODES = ['select', 'translate', 'rotate', 'scale'] as const;

/** The active object transform tool. */
export type TransformMode = (typeof TRANSFORM_MODES)[number];

/** The coordinate space used for transform display and gizmo constraints. */
export const TRANSFORM_ORIENTATIONS = ['local', 'global'] as const;

/** Local or world transform orientation. */
export type TransformOrientation =
  (typeof TRANSFORM_ORIENTATIONS)[number];

/** Distance falloff used by proportional element transforms. */
export type ProportionalFalloff = 'smooth' | 'linear' | 'sharp';

/** The transient modal operation started by desktop G, R, or S. */
export type ModalTransformKind = 'translate' | 'rotate' | 'scale';

/** Live image-placement transform in texture-pixel coordinates. */
export interface ImagePlacementSnapshot {
  readonly name: string;
  readonly fit: ImageFitMode;
  readonly textureWidth: number;
  readonly textureHeight: number;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly rotation: number;
  readonly opacity: number;
  readonly blendMode: 'normal' | 'multiply' | 'screen';
  readonly replaceActive: boolean;
}

/** Small UI projection of the active modal transform. */
export interface ModalTransformSnapshot {
  readonly kind: ModalTransformKind;
  readonly axis: 'x' | 'y' | 'z' | null;
  readonly orientation: TransformOrientation;
  readonly target: string;
  readonly numeric: string;
  readonly value: number;
}

/** One-shot modeling actions offered by the touch ActionDock. */
export const MESH_ACTIONS = [
  'extrude',
  'inset',
  'bevel',
  'loop-cut',
  'loop-slide',
  'subdivide'
] as const;

export type MeshActionKind = (typeof MESH_ACTIONS)[number];

/** Availability and disabled explanation for one mesh command. */
export interface MeshActionAvailability {
  readonly available: boolean;
  readonly reason: string | null;
}

/** Armed or dragging state for a one-shot mesh action. */
export interface MeshActionSnapshot {
  readonly kind: MeshActionKind;
  readonly phase: 'armed' | 'dragging' | 'adjusting';
  readonly value: number;
}

/** Supported incremental grid-snap steps. */
export const GRID_SNAP_STEPS = [
  0.01, 0.05, 0.1, 0.25, 0.5, 1
] as const;

/** Fine steps for normalized UV-space snapping. */
export const UV_SNAP_STEPS = [0.01, 0.05, 0.1, 0.25] as const;

/** Rotation snap angles in degrees. */
export const ROTATION_SNAP_STEPS = [1, 5, 15, 45] as const;

/** Scale-factor snap increments. */
export const SCALE_SNAP_STEPS = [0.01, 0.05, 0.1, 0.25, 0.5] as const;

/** The optional world-axis lock for vertex drags. */
export type AxisLock = 'x' | 'y' | 'z' | null;

/** U/V axis restriction for UV drags. */
export type UvAxisLock = 'u' | 'v' | null;

/** The direct UV transform tool. */
export type UvTransformMode = 'move' | 'rotate' | 'scale';

/** UV entity selection granularity. */
export type UvSelectionMode = 'vertex' | 'edge' | 'face' | 'island';

/** Which faces an angle-based seam action considers. */
export type SeamAngleScope = 'all' | 'selected-faces';

/** The UV pane arrangement relative to the 3D viewport. */
export type UvLayout = 'bottom' | 'side';

/** The top-level modeling workspace. */
export type Workspace =
  | 'model'
  | 'light'
  | 'uv'
  | 'paint'
  | 'animation'
  | 'render';

/** The pane that currently owns contextual selection and tool commands. */
export type EditorPane = '3d' | 'uv' | 'paint';

/** How a selection gesture combines with the current set. */
export type SelectionCombineMode = 'replace' | 'add' | 'subtract';

/** The four required viewport shading modes. */
export const SHADING_MODES = [
  'wireframe',
  'solid',
  'unlit',
  'texture-wire',
  'lit'
] as const;

/** A long-running export or bake shown with progress and cancellation. */
export interface ActiveJobSnapshot {
  readonly kind: 'render' | 'video' | 'bake';
  readonly label: string;
  readonly detail: string;
  readonly current: number;
  readonly total: number;
}

/** A shading mode accepted by the viewport material router. */
export type ShadingMode = (typeof SHADING_MODES)[number];

/** New sessions start with textured surfaces plus the front wire overlay. */
export const DEFAULT_SHADING: ShadingMode = 'texture-wire';

/** PS1 vertex snapping starts off so the default view is geometrically exact. */
export const DEFAULT_PS1_SNAP = false;

/** Affine UVs start off so Unlit uses standard perspective-correct mapping. */
export const DEFAULT_PS1_AFFINE = false;

/** A normalized pointer diagnostic shown in the editor status bar. */
export interface PointerReading {
  readonly type: 'pen' | 'touch' | 'mouse';
  readonly pressure: number;
  readonly tiltX: number;
  readonly tiltY: number;
}

/** Topology counts displayed by the inspector and status strip. */
export interface MeshCounts {
  readonly vertices: number;
  readonly edges: number;
  readonly faces: number;
  readonly triangles: number;
}

/** Editable parameter patch for one modifier stack entry. */
export interface ModifierPatch {
  readonly axis?: ModifierAxis;
  readonly countX?: number;
  readonly countY?: number;
  readonly spacingX?: number;
  readonly spacingY?: number;
  readonly count?: number;
  readonly mode?: 'bend' | 'twist' | 'taper';
  readonly amount?: number;
  readonly strength?: number;
  readonly frequency?: number;
  readonly evolution?: number;
  readonly seed?: number;
  readonly direction?: ModifierAxis;
  readonly amplitude?: number;
  readonly wavelength?: number;
  readonly speed?: number;
  readonly phase?: number;
  readonly falloff?: number;
  readonly threshold?: number;
  readonly flip?: boolean;
  readonly clip?: boolean;
  readonly merge?: boolean;
  readonly mergeThreshold?: number;
  readonly mirrorUv?: boolean;
  readonly thickness?: number;
  readonly units?: 'world' | 'screen';
  readonly color?: string;
  readonly offset?: number;
  readonly levels?: number;
}

/** Screen-space preview for a projected line, shape, or gradient. */
export interface ProjectionPreview {
  readonly kind: 'line' | 'rectangle' | 'ellipse' | 'gradient';
  readonly startX: number;
  readonly startY: number;
  readonly endX: number;
  readonly endY: number;
  readonly size: number;
  readonly filled: boolean;
  readonly gradient: 'linear' | 'radial';
  readonly color: string;
  readonly colorAlpha: number;
  readonly secondaryColor: string;
  readonly secondaryColorAlpha: number;
}

/** The complete small UI-facing projection of the plain editor runtime. */
/** Reactive-safe shape-key projection. */
export interface ShapeKeySummary {
  readonly id: string;
  readonly name: string;
  readonly weight: number;
  readonly visible: boolean;
}

/** Reactive-safe animation clip projection. */
export interface AnimationClipSummary {
  readonly id: string;
  readonly name: string;
  readonly startFrame: number;
  readonly endFrame: number;
  readonly trackCount: number;
}

/** Reactive-safe audio asset projection. */
export interface AudioAssetSummary {
  readonly id: string;
  readonly name: string;
  readonly mime: string;
  readonly duration: number;
  readonly peaks: readonly number[];
}

/** Reactive-safe placement of one asset on the active animation clip. */
export interface AudioClipSummary {
  readonly assetId: string;
  readonly name: string;
  readonly duration: number;
  readonly startFrame: number;
  readonly trimStart: number;
  readonly trimEnd: number;
  readonly gain: number;
  readonly muted: boolean;
}

/** Reactive-safe animation track projection. */
export interface AnimationTrackSummary {
  readonly id: string;
  readonly kind: 'transform' | 'shape' | 'mesh' | 'texture' | 'camera' | 'light' | 'deform';
  readonly targetId: string;
  readonly targetKind: AnimationTargetKind | 'camera' | 'light';
  readonly targetName: string;
  readonly shapeKeyId?: string;
  readonly hasTrack: boolean;
  readonly keyframes: readonly {
    readonly frame: number;
    readonly interpolation: AnimationInterpolation;
    readonly channels?: readonly TransformChannel[];
  }[];
}


/** Transient notification severity. */
export type ToastKind = 'info' | 'success' | 'warning' | 'error';

/** Options for exporting an animated OBJ sequence. */
export interface ObjFrameExportOptions {
  readonly clipId: string;
  readonly scope: 'active' | 'selected' | 'scene';
  readonly startFrame: number;
  readonly endFrame: number;
  readonly step: number;
  readonly keyedOnly: boolean;
  readonly includeTextures: boolean;
  readonly unifyTextures: boolean;
  readonly atlasSize: import('../io/exportOptions').TextureAtlasSize;
  readonly objUnit: LengthUnit;
}

/** One selected animation key, identified by track and frame. */
export interface AnimationKeyReference {
  readonly trackId: string;
  readonly frame: number;
}

/** One transient notification shown above the status bar. */
export interface ToastMessage {
  readonly id: string;
  readonly kind: ToastKind;
  readonly message: string;
  readonly detail?: string;
}

/** Confirmation data for creating a unique bake atlas copy. */
export interface BakeAtlasPrompt {
  readonly nodeId: string;
  readonly nodeName: string;
  readonly textureName: string;
  readonly fromWidth: number;
  readonly fromHeight: number;
  readonly targetWidth: number;
  readonly targetHeight: number;
  readonly layerCount: number;
  readonly chartCount: number;
  readonly estimatedBytes: number;
}

export interface EditorSnapshot {
  readonly shading: ShadingMode;
  readonly projectionMode: 'perspective' | 'orthographic';
  readonly transformMode: TransformMode;
  readonly lassoMode: boolean;
  readonly lassoPath: readonly (readonly [number, number])[];
  readonly paintScreenSelectionPath: readonly (readonly [number, number])[];
  readonly snapEnabled: boolean;
  readonly geometrySnapEnabled: boolean;
  readonly geometrySnapTarget: GeometrySnapTarget;
  readonly snapStep: number;
  readonly uvSnapStep: number;
  readonly rotationSnapStep: number;
  readonly scaleSnapStep: number;
  readonly axisLock: AxisLock;
  readonly ps1Snap: boolean;
  readonly ps1Affine: boolean;
  readonly renderEffects: readonly RenderEffect[];
  readonly selectedElements: readonly number[];
  readonly selectionCombineMode: SelectionCombineMode;
  readonly activeEditor: EditorPane;
  readonly workspace: Workspace;
  readonly selectionMode: SelectionMode;
  readonly loopSelect: boolean;
  readonly selectedPosition: [number, number, number] | null;
  readonly uvOpen: boolean;
  readonly paneMaximized: boolean;
  readonly workspacePaneHidden: boolean;
  readonly uvSplit: number;
  readonly uvLayout: UvLayout;
  readonly uvZoom: number;
  readonly uvPanX: number;
  readonly uvPanY: number;
  readonly uvAxisLock: UvAxisLock;
  readonly uvFineMode: boolean;
  readonly uvTransformMode: UvTransformMode;
  readonly uvDragScale: number | null;
  readonly uvSelectionMode: UvSelectionMode;
  readonly uvClampMode: boolean;
  readonly uvSelectedCorners: readonly number[];
  readonly uvPinnedCorners: readonly number[];
  readonly uvPaintMode: boolean;
  readonly pixelArtMode: boolean;
  readonly canApplyTransforms: boolean;
  readonly applyTransformsBlockedReason: string;
  readonly paintUvOverlay: boolean;
  readonly uvBrushColor: string;
  readonly uvBrushColorAlpha: number;
  readonly uvBrushSize: number;
  readonly uvBrushOpacity: number;
  readonly paintTool: PaintTool;
  readonly paintSelectionMode: PaintSelectionMode | null;
  readonly paintSelection: PaintSelectionStats;
  /** Texture-pixel gutter copied from every paint gesture; 0 disables. */
  readonly paintBleedPixels: number;
  readonly paintCloneSource: {
    readonly u: number;
    readonly v: number;
  } | null;
  readonly paintProjectionCursor: {
    readonly u: number;
    readonly v: number;
    readonly size: number;
    readonly insideSelection: boolean;
  } | null;
  readonly paintSecondaryColor: string;
  readonly paintSecondaryColorAlpha: number;
  readonly paintHardness: number;
  readonly paintEyedropper: boolean;
  readonly paintSmoothing: number;
  readonly paintNoise: number;
  readonly paintPressureOpacity: boolean;
  readonly paintPressureCurve: number;
  readonly paintPressureMin: number;
  readonly paintTiltEnabled: boolean;
  readonly paintTaperIn: number;
  readonly paintPreset: string | null;
  readonly paintBrushes: readonly import('../paint/brushLibrary').PaintBrushDefinition[];
  readonly paintSpacing: number;
  readonly paintShapeFilled: boolean;
  readonly paintGradient: PaintGradient;
  readonly paintZoom: number;
  readonly paintPanX: number;
  readonly paintPanY: number;
  readonly surfaceCursor: {
    readonly x: number;
    readonly y: number;
    readonly size: number;
    readonly aspect: number;
    readonly angle: number;
  } | null;
  readonly imagePlacement: ImagePlacementSnapshot | null;
  readonly projectionPreview: ProjectionPreview | null;
  readonly uvRevision: number;
  readonly uvError: string | null;
  readonly textureAssets: readonly TextureAssetSummary[];
  readonly textureAssetId: string | null;
  readonly activeNodeTextureId: string | null;
  readonly textureLayers: readonly TextureLayerSummary[];
  readonly textureActiveId: string | null;
  readonly textureSize: number;
  readonly textureHeight: number;
  readonly lengthUnit: LengthUnit;
  readonly activeDimensions: [number, number, number] | null;
  readonly pendingObjImport: { readonly name: string } | null;
  readonly activeTransform: NodeTransform | null;
  readonly globalTransform: NodeTransform | null;
  readonly transformOrientation: TransformOrientation;
  readonly transformValueSpace: TransformOrientation;
  readonly transformPivotMode: TransformPivotMode;
  readonly customTransformPivot: readonly [number, number, number] | null;
  readonly proportionalEditing: boolean;
  readonly proportionalRadius: number;
  readonly proportionalFalloff: ProportionalFalloff;
  readonly proportionalConnectedOnly: boolean;
  readonly modalTransform: ModalTransformSnapshot | null;
  readonly actionState: MeshActionSnapshot | null;
  readonly loopSlideAvailable: boolean;
  readonly bevelAvailable: boolean;
  readonly bevelSegments: number;
  readonly bevelProfile: number;
  readonly meshActions: Readonly<Record<MeshActionKind, MeshActionAvailability>>;
  readonly extrudeEdgesAvailable: boolean;
  readonly timelineVisible: boolean;
  readonly modifiers: readonly Modifier[];
  readonly modifiersActive: boolean;
  readonly subdivisionResultView: boolean;
  readonly modifierError: string | null;
  readonly canApplyModifiers: boolean;
  readonly modifierApplyBlockedReason: string | null;
  readonly evaluatedCounts: MeshCounts;
  readonly counts: MeshCounts;
  readonly boundaryEdges: number;
  readonly selectedBoundaryEdges: number;
  readonly seamCount: number;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  readonly undoLabel: string | null;
  readonly redoLabel: string | null;
  readonly orientation: readonly AxisProjection[];
  readonly pointer: PointerReading | null;
  readonly objectName: string;
  readonly activeNodeId: string | null;
  readonly activeGroupId: string | null;
  readonly activeLightId: string | null;
  readonly lights: readonly LightSummary[];
  readonly activeCameraId: string | null;
  readonly cameras: readonly CameraSummary[];
  readonly ambientColor: string;
  readonly ambientIntensity: number;
  readonly ambientOcclusion: AmbientOcclusionSettings;
  readonly fog: FogSettings;
  readonly background: import('../render/background').SceneBackground;
  readonly bakeBusy: boolean;
  readonly bakeAtlasPrompt: BakeAtlasPrompt | null;
  readonly renderBusy: boolean;
  readonly job: ActiveJobSnapshot | null;
  readonly jobCancelling: boolean;
  readonly renderCameraView: boolean;
  readonly renderKind: 'still' | 'sequence' | 'gif' | 'webm' | 'mp4';
  readonly renderStartFrame: number;
  readonly renderEndFrame: number;
  readonly renderRepeats: number;
  readonly renderVirtualWidth: number;
  readonly renderVirtualHeight: number;
  readonly renderOutputWidth: number;
  readonly renderOutputHeight: number;
  readonly renderUpscale: RenderUpscale;
  readonly renderShading: RenderShading;
  readonly renderShadowMode: RenderShadowMode;
  readonly nativeMp4Available: boolean;
  readonly renderTransparent: boolean;
  readonly renderPreviewSplit: number;
  readonly renderPreviewRevision: number;
  readonly animationFrame: number;
  readonly animationStartFrame: number;
  readonly animationEndFrame: number;
  readonly animationFps: number;
  readonly animationClipId: string;
  readonly animationClips: readonly AnimationClipSummary[];
  readonly audioAssets: readonly AudioAssetSummary[];
  readonly activeClipAudio: AudioClipSummary | null;
  readonly animationClipboardCount: number;
  readonly meshPoseEditing: boolean;
  readonly meshPoseFrame: number;
  readonly animationLoop: boolean;
  /** Whether edits create transform/camera/light keys at the playhead. */
  readonly animationAutoKey: boolean;
  readonly animationPlaying: boolean;
  /** Whether the active clip has keyed, modulated, audio, or bound rig content. */
  readonly hasAnimationContent: boolean;
  readonly animationTracks: readonly AnimationTrackSummary[];
  readonly animationModulators: readonly import('../scene/AnimationModulators').AnimationModulatorSnapshot[];
  readonly modulatorTargets: readonly import('../scene/modulationTargets').ModulatorTargetSummary[];
  readonly animationDeform: {
    readonly axis: DeformAxis;
    readonly values: DeformValues;
    readonly hasTrack: boolean;
    readonly keyCount: number;
  };
  readonly annotationMode: boolean;
  readonly annotationCount: number;
  readonly animationInterpolation: AnimationInterpolation;
  readonly transformKeyingChannels: readonly TransformChannel[];
  readonly shapeEditingId: string | null;
  readonly activeShapeKeyId: string | null;
  readonly shapeKeys: readonly ShapeKeySummary[];
  readonly groups: readonly GroupSummary[];
  readonly selectedNodeIds: readonly string[];
  readonly additiveNodeSelection: boolean;
  readonly nodes: readonly NodeSummary[];
  readonly rigAssets: readonly RigAssetSummary[];
  readonly projectName: string;
  readonly autosaveStatus: AutosaveStatus;
  readonly autosaveEnabled: boolean;
  readonly lastAutosavedAt: number | null;
  readonly autosaveError: string | null;
  readonly recoveryAvailable: boolean;
  readonly recoveryUpdatedAt: number | null;
  readonly recovered: boolean;
  readonly fileBusy: boolean;
  readonly projectError: string | null;
  readonly toasts: readonly ToastMessage[];
  readonly renderCount: number;
}
