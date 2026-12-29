import {
  Euler,
  Matrix3,
  Matrix4,
  Plane,
  Quaternion,
  Vector3
} from 'three';
import { readTheme } from '../../design/theme';
import type { HalfEdgeMesh, Vec2, Vec3 } from '../geometry/HalfEdgeMesh';
import {
  applyLinearTransform,
  cloneModifiers,
  createModifier,
  evaluateModifiersWithProvenance,
  invertLinearTransform,
  MODIFIER_DEFINITIONS,
  modifierLabel,
  validateModifier,
  validateModifiers,
  type Modifier,
  type ModifierKind
} from '../geometry/modifiers';
import { bevelEdges, faceBevelEdgeIndices } from '../geometry/bevel';
import {
  dissolveSelectedEdges,
  dissolveSelectedFaces,
  dissolveSelectedVertices
} from '../geometry/dissolve';
import {
  angleSeamCandidates,
  faceBoundarySeamCandidates
} from '../geometry/seams';
import { subdivideMeshDetailed } from '../geometry/subdivide';
import {
  bridgeSelectedEdges,
  fillSelectedBoundaryLoops as fillBoundaryLoops,
  gridFillBoundaryLoop as gridFillBoundary,
  triangulatedFillBoundaryLoops as triangulatedFillBoundary,
  deleteSelectedElements,
  deletionLabel,
  extrudeFaceRegion,
  extrudeSelectedEdges,
  extrudeSelectedFaces,
  collectEdgeLoop,
  collectEdgeLoops,
  edgeLoopSlidePlan,
  type EdgeLoopSlidePlan,
  insetSelectedFaces,
  loopCutFromEdge,
  mergeSelectedVertices
} from '../geometry/topology';
import {
  createPrimitiveMesh,
  createReferencePlaneMesh,
  type PrimitiveKind,
  type PrimitiveParameters
} from '../geometry/primitives';
import { InputRouter, type InputRouterHost, type PointerSample } from '../input/InputRouter';
import type { AxisName } from '../render/CameraRig';
import { ViewportRenderer } from '../render/ViewportRenderer';
import type { GizmoHit, GizmoMode } from '../render/ObjectGizmo';
import {
  GIZMO_AXIS_VECTORS,
  angleAroundAxis,
  closestAxisParameter,
  planeBasis,
  shortestAngleDelta,
  snapScalar,
  radialScaleFactor,
  snapScaleFactor,
  worldAxis,
  type GizmoAxis,
  type GizmoHandle
} from '../render/gizmoMath';
import { MeshNode } from '../scene/MeshNode';
import type {
  EvaluatedMesh,
  NodeTransform,
  SelectionMode,
  ShapeKey
} from '../scene/MeshNode';
import type { SceneGroup } from '../scene/SceneGroup';
import { SceneDocument } from '../scene/SceneDocument';
import { createNodeId } from '../scene/MeshNode';
import { annotationsVisible, workspaceCan } from './workspaces';
import { isPs1ShadingMode } from './ps1';
import { screenRotationDegrees } from './modalRotation';
import {
  clampScale,
  clampScaleComponent,
  snapRotationRadians,
  transformPivot,
  type TransformPivotMode
} from './transformPivot';
import {
  proportionalInfluence,
  type ProportionalInfluence
} from './proportionalEditing';
import { SnapPolicy } from './snapPolicy';
import { screenScaleFactor } from './modalScale';
import { exceedsVertexDragThreshold } from './dragThreshold';
import {
  applyUvView,
  fitUvProjection,
  pickUvCorner as pickNearestUvCorner,
  uvToCanvas,
  uvClickMoved,
  type UvProjection,
  type UvProjectionBase
} from '../uv/uvView';
import { drawUvCanvas, drawUvWireframe } from '../uv/uvCanvas';
import {
  PixelLayoutError,
  packUvChartsToPixelGrid,
  relaxUvCharts
} from '../uv/pixelArt';
import { extractUvCharts } from '../geometry/uvCharts';
import { buildBakeAtlasPlan } from '../uv/bakeAtlas';
import { bakeAtlasTargetSize } from '../texture/size';
import { resampleTextureDataForBakeAtlas } from '../texture/bakeAtlasTexture';
import { LscmError, packUvChartRects, unwrapUvCharts } from '../geometry/lscm';
import { ReplaceUvCommand } from './commands/ReplaceUvCommand';
import { RenderEffectsCommand } from './commands/RenderEffectsCommand';
import {
  TextureAsset,
  TextureAssetCommand,
  textureAssetStatesEqual,
  withFreshTextureLayerIds,
  type TextureAlphaMode,
  type TextureBlendMode,
  type TextureLayerPattern
} from '../texture/TextureAsset';
import {
  TextureLibrary,
  type TextureAssetRecord
} from '../texture/TextureLibrary';
import { rotateUv, scaleUv, uvMedian, uvScaleFactor } from '../uv/uvTransform';
import {
  pickUvGizmoHandle,
  uvGizmoLayout,
  type UvGizmoHandle
} from '../uv/uvGizmo';
import { fitProjectedUvs } from '../uv/projectFromView';
import {
  applyPostEffects,
  createRenderEffect,
  materialEffectSettings,
  hasTemporalEffects,
  postEffectCount,
  renderEffectDefinition,
  renderEffectPreset,
  renderEffectStage,
  type RenderEffect,
  type RenderEffectKind,
  type RenderEffectPreset
} from '../render/effects';
import { PaintEngine } from '../paint/PaintEngine';
import {
  PaintSelection,
  emptyPaintSelectionStats,
  rasterizeUvChartOwners,
  rasterizeUvCoverage,
  type PaintSelectionClip,
  type PaintSelectionMode,
  type PaintSelectionOperation
} from '../paint/PaintSelection';
import type { PaintBleedContext } from '../paint/bleed';
import { ProjectedPaintSession } from '../paint/ProjectedPaintSession';
import { paintPressure } from '../paint/types';
import { hexToRgbColor, rgbToHex } from '../paint/color';
import {
  BrushLibrary,
  type BrushCharacter
} from '../paint/brushLibrary';
import {
  drawTextureChecker,
  drawTexturePixelGrid,
  drawTextureSurface,
  prepareTextureSurface
} from '../texture/TextureSurface';
import {
  DEFAULT_PAINT_SPACING,
  MAX_PAINT_SPACING,
  MIN_PAINT_SPACING,
  type ClonePaintSource,
  type PaintGradient,
  type PaintSample,
  type PaintTool
} from '../paint/types';
import {
  DEFAULT_LENGTH_UNIT,
  LENGTH_UNIT_METERS,
  isLengthUnit,
  normalizeLengthUnit,
  lengthExportScale,
  toMeters,
  type LengthUnit
} from '../units/units';
import { imageFitRect, type ImageFitMode, type ImageFitOptions } from '../texture/imageFit';
import {
  appendNativeMp4,
  beginNativeMp4,
  cancelNativeMp4,
  chooseNativeMp4Path,
  finishNativeMp4,
  loopNativeMp4,
  muxNativeMp4,
  nativeMp4Available,
  writeNativeAudioTemp
} from '../platform/nativeVideo';
import {
  normalizeAmbientOcclusion,
  type AmbientOcclusionSettings
} from '../lighting/ao';
import { brushTextureRadius, uvCanvasToTexture } from '../uv/uvPaint';
import {
  paintBounds,
  paintPointToTexture,
  paintPointToTextureClamped
} from '../texture/paintView';
import {
  buildUvTopology,
  meshEdgesForUvCorners,
  pickUvElement as pickUvEntity,
  selectUvCornersInPolygon,
  type UvSelectionMode
} from '../uv/uvElements';
import { copyUvChart, sameUvTopology } from '../uv/uvStack';
import { PaintTextureCommand } from './commands/PaintTextureCommand';
import {
  SelectionCommand,
  selectionSnapshotsEqual,
  type SelectionSnapshot
} from './commands/SelectionCommand';
import { ElementSelection } from './ElementSelection';
import type { GeometrySnapTarget, GeometrySnapCandidate } from './snapping';
import { History, type HistoryEvent } from './History';
import { CreateMeshNodeCommand } from './commands/CreateMeshNodeCommand';
import { CreateRigAssetCommand } from './commands/RigAssetCommand';
import { RigSettingsCommand } from './commands/RigSettingsCommand';
import { rigProxyMesh } from './rigProxy';
import {
  CreateLinkedNodeCommand,
  MakeNodeUniqueCommand
} from './commands/LinkedNodeCommands';
import {
  ScatterInstancesCommand,
  type ScatterOptions
} from './commands/ScatterInstancesCommand';
import {
  SetOriginCommand,
  type OriginAnchor
} from './commands/SetOriginCommand';
import {
  exportObj,
  importObjNodes,
  type ObjExportScope,
  type ObjTextureFile
} from '../io/obj';
import { exportGlb, importGlb, type GlbTextureFile } from '../io/gltf';
import { inspectRiggedGlb, rigAssetFromImport } from '../io/rigImport';
import {
  buildSceneRecipeNodes,
  parseSceneRecipe,
  type SceneRecipe,
  type SceneRecipeApplication
} from '../io/sceneRecipe';
import { base64ToBytes } from '../io/base64';
import {
  buildSceneRecipeV2Document,
  exportSceneRecipeV2,
  parseSceneRecipeV2,
  SCENE_RECIPE_VERSION_V2,
  type SceneRecipeV2
} from '../io/sceneRecipeV2';
import { buildExportAtlas, type ExportAtlasResult } from '../texture/exportAtlas';
import type { ModelExportOptions } from '../io/exportOptions';
import { SetAnimationCommand } from './commands/AnimationCommands';
import { AudioAssetCommand } from './commands/AudioAssetCommand';
import {
  animationExportFrames,
  MAX_OBJ_FRAME_EXPORT
} from './animationFrameExport';
import {
  animationPasteBase,
  animationPasteEndFrame,
  buildAnimationKeyClipboard,
  type AnimationKeyClipboardEntry
} from './animationClipboard';
import { SetShapeKeysCommand } from './commands/ShapeKeyCommands';
import { CaptureShapeKeyCommand } from './commands/CaptureShapeKeyCommand';
import {
  CreateCameraCommand,
  DeleteCameraCommand,
  UpdateCameraCommand
} from './commands/CameraCommands';
import { DeleteMeshNodeCommand } from './commands/DeleteMeshNodeCommand';
import {
  ReorderGroupCommand,
  ReorderNodeCommand,
  SetNodeDoubleSidedCommand,
  SetGroupVisibilityCommand,
  SetNodeVisibilityCommand
} from './commands/SceneOrderCommands';
import { SetEdgeSeamsCommand } from './commands/SetEdgeSeamsCommand';
import { AssignTextureCommand } from './commands/AssignTextureCommand';
import { BakeLightingCommand } from './commands/BakeLightingCommand';
import { CompositeCommand } from './commands/CompositeCommand';
import { WithShadingCommand } from './commands/WithShadingCommand';
import {
  bakeLighting,
  BakeCancelledError,
  hasUvOverlap,
  uvCoverage
} from '../lighting/bake';
import {
  CreateTextureAssetCommand,
  DeleteTextureAssetCommand,
  SetTextureAlphaModeCommand,
  RenameTextureAssetCommand,
  SetTextureFilterCommand
} from './commands/TextureAssetCommands';
import { MoveUvCornersCommand } from './commands/MoveUvCornersCommand';
import {
  ReplaceMeshCommand,
  type ReplaceMeshLoopTransition
} from './commands/ReplaceMeshCommand';
import { ApplyNodeTransformsCommand } from './commands/ApplyNodeTransformsCommand';
import { bakeNodeTransform, identityTransform } from './applyTransforms';
import { cloneMeshNode } from '../scene/nodeClone';
import { displayedFaceToBase } from './selectionMapping';
import { SetModifiersCommand } from './commands/SetModifiersCommand';
import { RenameGroupCommand, RenameNodeCommand } from './commands/RenameCommands';
import { JoinNodesCommand, type JoinedSource } from './commands/JoinNodesCommand';
import { joinMeshNodes } from './joinMeshes';
import {
  CreateGroupCommand,
  TransformGroupCommand,
  UngroupGroupCommand,
  type GroupChildChange
} from './commands/GroupCommands';
import { CreateGroupInstanceCommand } from './commands/GroupInstanceCommand';
import { SetNodeSurfaceShadingCommand } from './commands/SurfaceShadingCommand';
import {
  bakeGroupTransform,
  localPositionFromWorld,
  localRotationFromWorld,
  transformMatrix,
  worldTransformForNode
} from './groupTransforms';
import { MoveVertexCommand } from './commands/MoveVertexCommand';
import { TransformVerticesCommand } from './commands/TransformVerticesCommand';
import { TransformNodeCommand } from './commands/TransformNodeCommand';
import { SetReferenceSettingsCommand } from './commands/ReferenceCommands';
import { SetAnnotationsCommand } from './commands/AnnotationCommands';
import type { AnnotationStrokeSnapshot } from '../scene/SceneAnnotations';
import {
  AutosaveService,
  type AutosaveState,
  type AutosaveStatus,
  type RecoveryRecord
} from '../project/AutosaveService';
import { applyJournalPatch } from '../project/journal';
import {
  CreateLightCommand,
  DeleteLightCommand,
  SetAmbientLightCommand,
  UpdateLightCommand,
  SetAmbientOcclusionCommand,
  SetBackgroundCommand,
  SetFogCommand,
  type AmbientLightSnapshot
} from './commands/LightCommands';
import {
  backgroundFallbackColor,
  normalizeSceneBackground,
  type SceneBackground
} from '../render/background';
import { SceneLight, type LightKind, type LightSnapshot } from '../scene/SceneLight';
import { SceneCamera, type CameraSnapshot } from '../scene/SceneCamera';
import {
  type AnimationInterpolation,
  type AnimationSnapshot,
  type AudioClipSnapshot,
  type AnimationTargetKind,
  type AnimationTrack,
  type CameraPose,
  type LightPose,
  TRANSFORM_CHANNELS,
  type TransformChannel
} from '../scene/SceneAnimation';
import {
  applyCameraModulators,
  applyLightModulators,
  applyNodeModulators,
  applyScalarModulators,
  createModulator,
  normalizeModulator,
  type AnimationModulatorKind,
  type AnimationModulatorSnapshot,
  type AudioEnvelopeData,
  type ModulatorContext,
  type ModulatorProperty,
  type ModulatorTargetKind
} from '../scene/AnimationModulators';
import {
  CAMERA_MODULATOR_PROPERTIES,
  LIGHT_MODULATOR_PROPERTIES,
  modifierModulationFields,
  OBJECT_MODULATOR_PROPERTIES,
  SHAPE_KEY_MODULATOR_PROPERTIES,
  type ModulatorTargetSummary
} from '../scene/modulationTargets';
import {
  fitRect,
  upscaleRenderImage,
  canvasToPng,
  canvasToJpeg
} from '../render/renderImage';
import {
  createRenderCameraMetadata,
  createRenderMetadataManifest,
  embedRenderCameraMetadata,
  renderManifestJson,
  renderMetadataJson,
  type RenderCameraMetadata
} from '../render/renderMetadata';
import {
  createGifEncoder,
  encodeGifFrame,
  GIF_MAX_FRAMES,
  gifFrameDelayMilliseconds,
  writeGifFrame
} from '../render/gifExport';
import {
  planVideoLoops,
  videoExtension,
  videoLabel,
  videoMimeFor
} from '../render/videoExport';
import type { CameraOrbitGuide } from '../render/CameraOrbitGizmo';
import {
  NEUTRAL_DEFORM,
  normalizeDeformAxis,
  normalizeDeformValues,
  type DeformAxis,
  type DeformValues
} from '../animation/AnimationDeform';
import type {
  RenderShadowMode,
  RenderCameraPose,
  RenderShading,
  RenderStillOptions,
  RenderUpscale
} from '../render/renderSettings';
import {
  normalizeFog,
  type FogSettings
} from '../render/fog';
import { planAudioExport } from '../audio/audioExport';
import {
  AudioAsset,
  MAX_AUDIO_ASSETS,
  MAX_AUDIO_BYTES,
  audioPeaksFromChannels
} from '../audio/AudioAsset';
import {
  canReuseLpolyAsCheckpoint,
  decodeLpoly,
  encodeLpoly,
  type DecodedProject,
  restoreNode,
  snapshotNode,
  type ProjectSettings
} from '../project/lpoly';
import {
  openModelFile,
  openProjectFile,
  PROJECT_EXTENSION,
  cameraMetadataSidecarName,
  saveBinaryFile,
  saveBinaryWithCameraMetadata,
  saveFrameSequence,
  savePngWithCameraMetadata,
  hasNativeProjectFiles,
  saveProjectFile
} from '../platform/projectFiles';
import {
  DEFAULT_PS1_AFFINE,
  DEFAULT_PS1_SNAP,
  DEFAULT_SHADING,
  type EditorSnapshot,
  type EditorPane,
  type SelectionCombineMode,
  type MeshCounts,
  type ShadingMode,
  type TransformMode,
  type TransformOrientation,
  type Workspace,
  type ProjectionPreview,
  type ModalTransformKind,
  type ModalTransformSnapshot,
  type MeshActionAvailability,
  type MeshActionKind,
  type MeshActionSnapshot,
  type UvAxisLock,
  type UvTransformMode,
  type SeamAngleScope,
  type ProportionalFalloff,
  type AxisLock,
  type ModifierPatch,
  type ToastKind,
  type ToastMessage,
  type AnimationKeyReference,
  type AnimationTrackSummary,
  type ObjFrameExportOptions,
  type ActiveJobSnapshot,
  type ImagePlacementSnapshot
} from './types';

/** Cancellation sentinel for cooperative export/bake jobs. */
class JobCancelledError extends Error {
  constructor() {
    super('Cancelled');
    this.name = 'JobCancelledError';
  }
}

/** Transactional animation pose edit on a temporary mesh. */
interface MeshPoseEditSession {
  readonly node: MeshNode;
  readonly baseMesh: HalfEdgeMesh;
  readonly frame: number;
  readonly beforeAnimation: AnimationSnapshot;
}

/** State captured at pointer-down so a preview can be committed or cancelled. */
interface VertexDrag {
  readonly pointerId: number;
  readonly node: MeshNode;
  readonly vertex: number;
  readonly original: Vec3;
  readonly originalWorld: Vector3;
  readonly evaluatedVertex: number;
  readonly evaluatedOriginal: Vec3;
  readonly inverseLinear: number[] | null;
  readonly startClientX: number;
  readonly startClientY: number;
  readonly plane: Plane;
  readonly offset: Vector3;
  moved: boolean;
  readonly proportional: ProportionalVertexPlan | null;
}

/** Active drag of a camera body in the Render workspace. */
interface CameraDrag {
  readonly pointerId: number;
  readonly camera: SceneCamera;
  readonly before: import('../scene/SceneCamera').CameraSnapshot;
  readonly baseBefore: import('../scene/SceneCamera').CameraSnapshot;
  readonly plane: import('three').Plane;
  readonly offset: Vector3;
}

/** Active drag of a camera target/arrow handle. */
interface CameraTargetDrag {
  readonly pointerId: number;
  readonly camera: SceneCamera;
  readonly before: import('../scene/SceneCamera').CameraSnapshot;
  readonly baseBefore: import('../scene/SceneCamera').CameraSnapshot;
  readonly plane: import('three').Plane;
}

/** Transactional direct editing of one shape key's target. */
interface ShapeKeyEditSession {
  readonly node: MeshNode;
  readonly keyId: string;
  readonly baseMesh: MeshNode['mesh'];
  readonly beforeKeys: readonly ShapeKey[];
}

/** Active drag of a light marker in the Light workspace. */
interface LightDrag {
  readonly pointerId: number;
  readonly light: SceneLight;
  readonly before: LightSnapshot;
  readonly baseBefore: LightSnapshot;
  readonly plane: import('three').Plane;
  readonly offset: Vector3;
}

/** Active drag of a directional light arrow tip. */
interface LightDirectionDrag {
  readonly pointerId: number;
  readonly light: SceneLight;
  readonly before: LightSnapshot;
  readonly baseBefore: LightSnapshot;
  readonly plane: import('three').Plane;
}

/** Active axis-constrained object gizmo drag. */
interface GizmoDrag {
  readonly pointerId: number;
  readonly mode: GizmoMode;
  readonly axis: GizmoHandle;
  readonly orientation: TransformOrientation;
  readonly target: MeshNode | SceneGroup;
  /** Visible pose at drag start; usually equals the rest transform. */
  readonly before: NodeTransform;
  /** Rest transform before an animation-pose edit, restored on cancel. */
  readonly restBefore: NodeTransform;
  readonly animationTargetKind: 'node' | 'group' | null;
  readonly origin: Vector3;
  readonly axisWorld: Vector3 | null;
  readonly size: number;
  readonly startParameter: number;
  readonly startDistance: number;
  readonly plane: Plane | null;
  readonly basis: { u: Vector3; v: Vector3 } | null;
  readonly startAngle: number;
  dragged: boolean;
}

/** Active selection-median transform gizmo drag. */
interface SelectionGizmoDrag {
  readonly pointerId: number;
  readonly mode: GizmoMode;
  readonly axis: GizmoHandle;
  readonly orientation: TransformOrientation;
  readonly node: MeshNode;
  readonly vertices: readonly number[];
  readonly before: readonly Vec3[];
  readonly pivot: Vec3;
  readonly worldMatrix: Matrix4;
  readonly inverseWorld: Matrix4;
  readonly inverseWorldLinear: Matrix3;
  readonly selectionMode: SelectionMode;
  readonly selectionCount: number;
  readonly weights: readonly number[];
  readonly origin: Vector3;
  readonly axisWorld: Vector3 | null;
  readonly size: number;
  readonly startParameter: number;
  readonly startX: number;
  readonly startY: number;
  readonly startDistance: number;
  readonly startHit: Vector3 | null;
  readonly plane: Plane | null;
  readonly basis: { u: Vector3; v: Vector3 } | null;
  readonly startAngle: number;
}

/** Selected mesh elements captured for a context-sensitive G/R/S transform. */
interface ElementTransform {
  readonly node: MeshNode;
  vertices: readonly number[];
  before: readonly Vec3[];
  weights: readonly number[];
  readonly selectedVertices: readonly number[];
  readonly pivot: Vec3;
  readonly worldMatrix: Matrix4;
  readonly inverseWorld: Matrix4;
  readonly inverseWorldLinear: Matrix3;
  readonly selectionMode: SelectionMode;
  readonly selectionCount: number;
  readonly modifiersActive: boolean;
}

/** Weighted vertices captured at the start of a proportional gesture. */
interface ProportionalVertexPlan {
  readonly vertices: readonly number[];
  readonly before: readonly Vec3[];
  readonly weights: readonly number[];
}

/** Active keyboard-driven G/R/S modal transform. */
interface ModalTransform {
  readonly kind: ModalTransformKind;
  readonly target: MeshNode | SceneGroup;
  readonly element: ElementTransform | null;
  readonly targetLabel: string;
  readonly before: NodeTransform;
  readonly restBefore: NodeTransform;
  readonly animationTargetKind: 'node' | 'group' | null;
  readonly orientation: TransformOrientation;
  axis: GizmoAxis | null;
  readonly startX: number;
  readonly startY: number;
  lastX: number;
  lastY: number;
  readonly origin: Vector3;
  readonly plane: Plane;
  readonly startHit: Vector3;
  readonly parentQuaternion: Quaternion;
  readonly localQuaternion: Quaternion;
  readonly worldQuaternion: Quaternion;
  readonly viewAxis: Vector3;
  readonly pivotScreen: { x: number; y: number } | null;
  numeric: string;
  value: number;
}

/** One-shot action drag armed from the touch ActionDock. */
interface ActionDrag {
  readonly kind: MeshActionKind;
  readonly node: MeshNode;
  readonly pointerId: number | null;
  readonly before: HalfEdgeMesh;
  readonly selection: readonly number[];
  readonly selectionMode: SelectionMode;
  readonly startX: number;
  readonly startY: number;
  readonly startValue: number;
  readonly faceIndex: number | null;
  readonly edgeIndex: number | null;
  readonly dragX: number;
  readonly dragY: number;
  readonly dragLength: number;
  readonly slide: LoopSlideDrag | null;
  readonly bevelSegments: number;
  readonly bevelProfile: number;
  numeric: string;
  value: number;
}

interface LoopSlideDrag {
  readonly plan: EdgeLoopSlidePlan;
  targets: Map<number, number> | null;
  directionX: number;
  directionY: number;
  length: number;
  sign: number;
}

/** A decoded image awaiting placement as a new texture layer. */
interface ImagePlacementState {
  readonly bitmap: ImageBitmap;
  readonly asset: TextureAsset;
  readonly name: string;
  fit: ImageFitMode;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  opacity: number;
  blendMode: TextureBlendMode;
  replaceActive: boolean;
}

/** A live raster paint stroke over the active texture layer. */
interface UvPaintStroke {
  readonly layerId: string;
  lastX: number;
  lastY: number;
}

/** A localized UV-corner drag with its pre-drag values. */
interface UvDrag {
  readonly node: MeshNode;
  readonly mode: UvTransformMode;
  readonly corners: readonly number[];
  readonly before: readonly Vec2[];
  readonly pivot: Vec2;
  readonly startUv: Vec2;
  readonly startAngle: number;
  readonly startDistance: number;
  readonly axisLock: UvAxisLock;
}

/** Most recent loop cut, used by the separate Loop Slide action. */
interface LastLoopCut {
  readonly node: MeshNode;
  readonly edge: number;
  readonly baseMesh: HalfEdgeMesh;
  readonly t: number;
}

/** Construction options for the editor runtime. */
interface EditorRuntimeOptions {
  /** Called whenever a small UI-facing snapshot should be refreshed. */
  readonly onSnapshot: (snapshot: EditorSnapshot) => void;
}

/** Persisted user preference for background autosave. */
const AUTOSAVE_ENABLED_KEY = 'loupoli-autosave-enabled';
const MAX_SCENE_RECIPE_BYTES = 25_000_000;

function projectSettingsMatch(
  left: ProjectSettings,
  right: ProjectSettings
): boolean {
  if (
    left.shading !== right.shading ||
    left.ps1Snap !== right.ps1Snap ||
    left.ps1Affine !== right.ps1Affine ||
    normalizeLengthUnit(left.lengthUnit) !== normalizeLengthUnit(right.lengthUnit)
  ) {
    return false;
  }
  const leftEffects = left.renderEffects ?? [];
  const rightEffects = right.renderEffects ?? [];
  if (leftEffects.length !== rightEffects.length) {
    return false;
  }
  const canonical = (
    effect: NonNullable<ProjectSettings['renderEffects']>[number]
  ): string =>
    JSON.stringify(
      Object.fromEntries(
        Object.entries(effect).sort(([a], [b]) => a.localeCompare(b))
      )
    );
  return leftEffects.every(
    (effect, index) => canonical(effect) === canonical(rightEffects[index])
  );
}

const DEFAULT_WORKSPACE_SHADING: Readonly<Record<Workspace, ShadingMode>> = {
  model: 'texture-wire',
  uv: 'unlit',
  paint: 'unlit',
  light: 'lit',
  animation: 'lit',
  render: 'lit'
};

const EMPTY_COUNTS: MeshCounts = {
  vertices: 0,
  edges: 0,
  faces: 0,
  triangles: 0
};

/**
 * Plain-TypeScript editor runtime for topology, selection, and document editing.
 *
 * It owns the scene document, active node, element selection, history, viewport,
 * and input routing. Svelte receives only the small immutable snapshot from
 * `types.ts`; DCEL columns and Three.js objects never enter reactive state.
 */
export class EditorRuntime {
  private readonly document: SceneDocument;
  private readonly history = new History();
  private readonly renderer: ViewportRenderer;
  private readonly input: InputRouter;
  private readonly onSnapshot: (snapshot: EditorSnapshot) => void;
  private readonly unsubscribeHistory: () => void;
  private readonly inputHost: InputRouterHost;
  private readonly autosave: AutosaveService;

  private shading: ShadingMode = DEFAULT_SHADING;
  private workspaceShading: Record<Workspace, ShadingMode> = {
    ...DEFAULT_WORKSPACE_SHADING
  };
  /** Value space defaults to local everywhere; the gizmo stays independent. */
  private workspaceTransformValueSpace: Record<
    Workspace,
    TransformOrientation
  > = {
    model: 'local',
    uv: 'local',
    paint: 'local',
    light: 'local',
    animation: 'local',
    render: 'local'
  };
  private transformValueSpace: TransformOrientation = 'local';
  private transformPivotMode: TransformPivotMode = 'median';
  private readonly customTransformPivots = new Map<string, Vec3>();
  private proportionalEditing = false;
  private proportionalRadius = 0.5;
  private proportionalFalloff: ProportionalFalloff = 'smooth';
  private proportionalConnectedOnly = false;
  private transformMode: TransformMode = 'select';
  private lassoMode = false;
  private lassoPath: [number, number][] = [];
  private paintScreenSelection: {
    mode: 'rectangle' | 'lasso';
    pointerId: number;
    startX: number;
    startY: number;
    additive: boolean;
    path: [number, number][];
  } | null = null;
  private subdivisionResultView = false;
  private transformOrientation: TransformOrientation = 'global';
  private modalTransform: ModalTransform | null = null;
  private armedAction: MeshActionKind | null = null;
  private bevelSegments = 1;
  private bevelProfile = 0.5;
  private actionDrag: ActionDrag | null = null;
  private lastLoopCut: LastLoopCut | null = null;
  private snapEnabled = false;
  private geometrySnapEnabled = true;
  private geometrySnapTarget: GeometrySnapTarget = 'auto';
  private snapStep = 0.1;
  private projectionMode: 'perspective' | 'orthographic' = 'perspective';
  private uvSnapStep = 0.01;
  private rotationSnapStep = 15;
  private scaleSnapStep = 0.1;
  private axisLock: AxisLock = null;
  private ps1Snap = DEFAULT_PS1_SNAP;
  private ps1Affine = DEFAULT_PS1_AFFINE;
  private renderEffects: RenderEffect[] = [];
  private renderEffectSequence = 0;
  private postPreviousFrame: Uint8ClampedArray | null = null;
  private ps1PreviousShading: ShadingMode | null = null;
  private ps1PreviousRenderShading: RenderShading | null = null;
  private activeNodeId: string | null;
  private activeGroupId: string | null = null;
  private activeLightId: string | null = null;
  private activeCameraId: string | null = null;
  private readonly selectedNodeIds = new Set<string>();
  private additiveNodeSelection = false;
  private readonly selection = new ElementSelection('vertex');
  private selectionCombineMode: SelectionCombineMode = 'replace';
  private loopSelect = false;
  private timelineVisible = false;
  private lastGeneratedSeamNoticeAt = 0;
  private activeEditor: EditorPane = '3d';
  private workspace: Workspace = 'model';
  private uvOpen = false;
  private paneMaximized = false;
  private workspacePaneHidden = false;
  private uvSplit = 0.38;
  private uvLayout: 'bottom' | 'side' = 'bottom';
  private uvZoom = 1;
  private uvPanX = 0;
  private uvPanY = 0;
  private uvBaseProjection: UvProjectionBase | null = null;
  private uvBaseNodeId: string | null = null;
  private uvCanvasWidth = 0;
  private uvCanvasHeight = 0;
  private uvAxisLock: UvAxisLock = null;
  private uvFineMode = false;
  private uvTransformMode: UvTransformMode = 'move';
  private uvDragScale: number | null = null;
  private uvSelectionMode: UvSelectionMode = 'vertex';
  private uvClampMode = false;
  private pixelArtMode = false;
  private uvActiveChart: number | null = null;
  private readonly uvSelection = new Set<number>();
  private lassoSelectionBefore: SelectionSnapshot | null = null;
  private readonly uvPins = new Set<number>();
  private pencilMode = true;
  private uvPaint: UvPaintStroke | null = null;
  private paintEngine: PaintEngine | null = null;
  private projectedPending: PointerSample[] = [];
  private projectedFrame = 0;
  private projectedPaint:
    | {
        mode: 'engine';
        engine: PaintEngine;
        asset: TextureAsset;
        nodeId: string;
        pointerId: number;
      }
    | {
        mode: 'session';
        session: ProjectedPaintSession;
        asset: TextureAsset;
        nodeId: string;
        pointerId: number;
      }
    | null = null;
  private uvPaintMode = false;
  private paintUvOverlay = true;
  private uvBrushColor = '#f2ffe0';
  private uvBrushColorAlpha = 1;
  private uvBrushSize = 36;
  private uvBrushOpacity = 1;
  private paintTool: PaintTool = 'brush';
  private lengthUnit: LengthUnit = DEFAULT_LENGTH_UNIT;
  private pendingObjImportFile: { name: string; text: string } | null = null;
  private paintSelectionMode: PaintSelectionMode | null = null;
  private paintSelection: PaintSelection | null = null;
  private paintSelectionNodeId: string | null = null;
  private paintSelectionTextureId: string | null = null;
  private paintBleedPixels = 2;
  private paintBleedCoverageCache: {
    assetId: string;
    width: number;
    height: number;
    nodes: readonly {
      id: string;
      mesh: HalfEdgeMesh;
      revision: number;
      textureId: string | null;
    }[];
    coverage: Uint8Array;
    owners: Uint16Array | null;
  } | null = null;
  private paintSecondaryColor = '#1a1a1f';
  private paintSecondaryColorAlpha = 1;
  private paintHardness = 0.7;
  private paintEyedropper = false;
  private paintEyedropperTarget: 'primary' | 'secondary' = 'primary';
  private paintSmoothing = 0.25;
  private paintNoise = 0;
  private paintPressureOpacity = false;
  private paintPressureCurve = 1;
  private paintPressureMin = 0.35;
  private paintTiltEnabled = true;
  private paintTaperIn = 0;
  private paintPreset: string | null = null;
  private readonly brushLibrary = new BrushLibrary();
  private paintSpacing = DEFAULT_PAINT_SPACING;
  private paintShapeFilled = true;
  private paintGradient: PaintGradient = 'linear';
  private paintZoom = 1;
  private paintPanX = 0;
  private paintPanY = 0;
  private paintViewportWidth = 0;
  private paintViewportHeight = 0;
  private paintWireCache: {
    key: string;
    canvas: HTMLCanvasElement;
  } | null = null;
  private paintSelectionOverlayCache: {
    key: string;
    fill: HTMLCanvasElement;
    boundary: HTMLCanvasElement;
  } | null = null;
  private surfaceCursor: {
    x: number;
    y: number;
    size: number;
    aspect: number;
    angle: number;
  } | null = null;
  private paintCloneSource: { x: number; y: number } | null = null;
  private paintCloneNodeId: string | null = null;
  private paintCloneTextureId: string | null = null;
  private paintCloneLayerId: string | null = null;
  private paintProjectionCursor: {
    u: number;
    v: number;
    size: number;
    insideSelection: boolean;
  } | null = null;
  private imagePlacement: ImagePlacementState | null = null;
  private projectionPreview: ProjectionPreview | null = null;
  private projectedShape: {
    tool: 'line' | 'rectangle' | 'ellipse' | 'gradient';
    asset: TextureAsset;
    nodeId: string;
    pointerId: number;
    startX: number;
    startY: number;
    endX: number;
    endY: number;
    pressure: number;
    pointerType: PointerSample['pointerType'];
  } | null = null;
  private uvDrag: UvDrag | null = null;
  private uvGizmoHandle: UvGizmoHandle | null = null;
  private pointerSelectionHit = false;
  private pendingElementClick: {
    clientX: number;
    clientY: number;
    combine: SelectionCombineMode;
    node: MeshNode;
  } | null = null;
  private uvPendingClick: {
    corners: number[];
    before: SelectionSnapshot | null;
    startX: number;
    startY: number;
    chart: number;
    action: 'replace' | 'remove';
  } | null = null;
  private uvRevision = 0;
  private uvError: string | null = null;
  private readonly textureLibrary: TextureLibrary;
  private lastUvSourceSignature = '';
  private pointer: EditorSnapshot['pointer'] = null;
  private drag: VertexDrag | null = null;
  private lightDrag: LightDrag | null = null;
  private cameraDrag: CameraDrag | null = null;
  private cameraTargetDrag: CameraTargetDrag | null = null;
  private shapeEdit: ShapeKeyEditSession | null = null;
  private meshPoseEdit: MeshPoseEditSession | null = null;
  private primitivePreviewActive = false;
  private activeShapeKeyId: string | null = null;
  private lightDirectionDrag: LightDirectionDrag | null = null;
  private gizmoDrag: GizmoDrag | null = null;
  private selectionGizmoDrag: SelectionGizmoDrag | null = null;
  private disposed = false;
  private projectName = 'Untitled';
  private autosaveStatus: AutosaveStatus = 'idle';
  private autosaveEnabled = true;
  private lastAutosavedAt: number | null = null;
  private autosaveError: string | null = null;
  private pendingRecovery: RecoveryRecord | null = null;
  private recoveryAvailable = false;
  private recoveryUpdatedAt: number | null = null;
  private recovered = false;
  private fileBusy = false;
  private bakeBusy = false;
  private bakeAtlasPrompt: import('./types').BakeAtlasPrompt | null = null;
  private renderBusy = false;
  private activeJob: ActiveJobSnapshot | null = null;
  private jobCancelled = false;
  private renderCameraView = false;
  private cameraViewSavedProjection: 'perspective' | 'orthographic' | null = null;
  private renderKind: 'still' | 'sequence' | 'gif' | 'webm' | 'mp4' = 'still';
  private renderPreviewSplit = 0.38;
  private renderPreviewRevision = 0;
  private renderPreviewSource: HTMLCanvasElement | null = null;
  private renderStartFrame = 0;
  private renderEndFrame = 48;
  private renderRepeats = 1;
  private renderVirtualWidth = 320;
  private renderVirtualHeight = 180;
  private renderOutputWidth = 1280;
  private renderOutputHeight = 720;
  private renderUpscale: RenderUpscale = 'nearest';
  private renderShading: RenderShading = 'lit';
  private renderShadowMode: RenderShadowMode = 'pcf';
  private nativeMp4 = false;
  private renderTransparent = false;
  private animationFrame = 0;
  private animationPlaying = false;
  private animationLoop = true;
  private animationAutoKey = false;
  private deformPreview: {
    nodeId: string;
    axis: DeformAxis;
    values: DeformValues;
  } | null = null;
  private animationInterpolation: AnimationInterpolation = 'linear';
  private transformKeyingChannels: readonly TransformChannel[] = [
    ...TRANSFORM_CHANNELS
  ];
  private animationPose = new Map<string, NodeTransform>();
  private readonly prefabProxyNodes = new Map<string, MeshNode>();
  private annotationMode = false;
  private annotationStroke: {
    pointerId: number;
    points: Vec3[];
    referenceNodeId: string | null;
  } | null = null;
  private animationTexturePose = new Map<string, string | null>();
  private animationCameraPose = new Map<string, CameraPose>();
  private animationLightPose = new Map<string, LightPose>();
  private animationKeyClipboard: AnimationKeyClipboardEntry[] = [];
  private audioContext: AudioContext | null = null;
  private readonly audioBuffers = new Map<string, AudioBuffer>();
  private audioSource: AudioBufferSourceNode | null = null;
  private audioGain: GainNode | null = null;
  private audioPlaybackToken = 0;
  private animationRaf = 0;
  private animationClockStart = 0;
  private animationClockFrame = 0;
  private projectError: string | null = null;
  private toasts: ToastMessage[] = [];
  private toastSequence = 0;
  private readonly toastTimers = new Map<string, number>();
  private readonly toastDeadlines = new Map<string, number>();

  /** Active texture asset used by texture and paint tools. */
  private get textureStack(): TextureAsset {
    const asset = this.textureLibrary.active;
    if (!asset) {
      throw new Error('The texture library has no active asset.');
    }
    return asset;
  }

  constructor(canvas: HTMLCanvasElement, options: EditorRuntimeOptions) {
    this.onSnapshot = options.onSnapshot;
    const theme = readTheme();
    this.textureLibrary = new TextureLibrary(
      512,
      'nearest',
      theme.textureA.css,
      theme.textureB.css
    );
    this.document = SceneDocument.createDefault(
      'cube',
      this.textureLibrary.activeAssetId
    );
    this.activeNodeId = this.document.nodes[0]?.id ?? null;
    this.activeCameraId = this.document.cameras[0]?.id ?? null;
    if (this.activeNodeId) {
      this.selectedNodeIds.add(this.activeNodeId);
    }
    this.selection.setContext(this.activeNodeId, 'vertex');

    this.renderer = new ViewportRenderer(canvas, theme, {
      onViewChanged: () => {
        this.publish();
      },
      resolveNodeTexture: (node) => {
        const id = this.effectiveNodeTextureId(node);
        return id === null ? null : (this.textureLibrary.get(id)?.texture ?? null);
      },
      resolveNodeTextureId: (node) => this.effectiveNodeTextureId(node),
      resolveNodeAlphaMode: (node) => {
        const id = this.effectiveNodeTextureId(node);
        return id === null
          ? 'opaque'
          : (this.textureLibrary.get(id)?.textureAlphaMode ?? 'opaque');
      },
      resolveNodeAlphaMask: (node) => {
        const id = this.effectiveNodeTextureId(node);
        const asset = id === null ? null : this.textureLibrary.get(id);
        return asset?.textureAlphaMode === 'cutout'
          ? asset.getAlphaMask()
          : null;
      }
    });

    this.inputHost = {
      activateEditor: (editor) => this.setActiveEditor(editor),
      isUvActive: () => this.activeEditor !== '3d',
      setSelectionMode: (mode) => {
        this.setSelectionMode(mode);
        if (this.uvOpen) {
          this.setUvSelectionMode(mode);
        }
      },
      toggleSnap: () => this.setSnapEnabled(!this.snapEnabled),
      toggleProjection: () => this.toggleProjectionMode(),
      duplicateSelection: () => this.duplicateActiveNode(),
      isAnnotationMode: () => this.annotationMode,
      isPencilMode: () => this.pencilMode,
      finishPenClick: () => this.finishPenClick(),
      orbit: (dx, dy) => {
        this.renderer.orbit(dx, dy);
        this.leaveCameraView();
      },
      pan: (dx, dy) => {
        this.renderer.pan(dx, dy);
        this.leaveCameraView();
      },
      zoom: (factor) => {
        this.renderer.zoom(factor);
        this.leaveCameraView();
      },
      beginToolPointer: (sample) => this.beginToolPointer(sample),
      hoverToolPointer: (sample) => this.hoverToolPointer(sample),
      moveToolPointer: (sample) => this.moveToolPointer(sample),
      moveToolPointerBatch: (samples) => this.moveToolPointerBatch(samples),
      endToolPointer: (sample) => this.endToolPointer(sample),
      cancelToolPointer: () => this.cancelToolPointer(),
      undo: () => this.undo(),
      redo: () => this.redo(),
      frameSelection: () => this.frameSelection(),
      deleteSelection: () => this.deleteSelection(),
      fillSelectedBoundaryLoops: () => this.fillSelectedBoundaryLoops(),
      toggleAxisLock: (axis) => this.toggleAxisLock(axis),
      tapSelect: (x, y, additive) => this.tapSelect(x, y, additive),
      finishOrbitClick: (moved, additive, selectOnClick, clientX, clientY) =>
        this.finishOrbitClick(moved, additive, selectOnClick, clientX, clientY),
      setPointerReading: (sample) => this.setPointerReading(sample),
      canAdjustProportionalRadius: () => this.canAdjustProportionalRadius(),
      scaleProportionalRadius: (factor) =>
        this.scaleProportionalRadius(factor),
      isModalTransformActive: () => this.modalTransform !== null,
      beginModalTransform: (kind, clientX, clientY) =>
        this.beginModalTransform(kind, clientX, clientY),
      modalPointerMove: (sample) => this.moveModalTransform(sample),
      modalTransformKey: (key) => this.handleModalTransformKey(key),
      commitModalTransform: () => this.commitModalTransform(),
      armAction: (kind) => this.armAction(kind),
      hasActiveAction: () => this.hasActiveAction(),
      isActionAdjusting: () =>
        this.actionDrag !== null && this.actionDrag.pointerId === null,
      actionKey: (key) => this.handleActionKey(key),
      isLassoMode: () => this.lassoMode,
      resetView: () => this.resetView(),
      selectAll: () => this.selectAll(),
      selectNone: () => this.clearSelectionActive(),
      beginLasso: (x, y) => this.beginLasso(x, y),
      moveLasso: (x, y) => this.moveLasso(x, y),
      endLasso: (x, y) => this.endLasso(x, y),
      cancelLasso: () => this.cancelLasso()
    };

    this.input = new InputRouter(canvas, this.inputHost);
    this.unsubscribeHistory = this.history.subscribe((_state, event) => {
      this.afterDocumentChanged(event);
    });
    this.autosave = new AutosaveService(
      () => this.makeCheckpoint(),
      (state) => this.receiveAutosaveState(state)
    );
    try {
      this.autosaveEnabled =
        window.localStorage.getItem(AUTOSAVE_ENABLED_KEY) !== 'false';
    } catch {
      this.autosaveEnabled = true;
    }
    if (!this.autosaveEnabled) {
      this.autosave.setUserEnabled(false);
    }

    this.renderer.setShadingMode(this.shading);
    this.renderer.setPs1Options(this.ps1Snap, this.ps1Affine);
    this.syncScene();
    this.publish();
    void this.initializePersistence();
  }

  /** Build the current small snapshot for the reactive UI layer. */
  getSnapshot(): EditorSnapshot {
    const historyState = this.history.getState();
    const activeGroup = this.getActiveGroup();
    const active = this.getActiveNode();
    const mesh = active?.mesh ?? null;
    const evaluated = active?.getEvaluatedMesh() ?? null;
    const parentTransform = active
      ? (this.document.getGroup(active.parentId)?.transform ?? null)
      : null;
    const targetId = activeGroup?.id ?? active?.id ?? null;
    const pose =
      this.workspace === 'animation' && targetId !== null
        ? this.animationPose.get(targetId)
        : undefined;
    const activeTransformValue = activeGroup
      ? this.cloneTransform(pose ?? activeGroup.transform)
      : active
        ? this.cloneTransform(pose ?? active.transform)
        : null;
    const globalTransform = activeGroup
      ? this.cloneTransform(pose ?? activeGroup.transform)
      : active
        ? worldTransformForNode(pose ?? active.transform, parentTransform)
        : null;
    const selectedElements = this.selection.values();
    let seamCount = 0;
    if (mesh) {
      for (let edge = 0; edge < mesh.edgeCount; edge += 1) {
        if (mesh.isEdgeSeam(edge)) {
          seamCount += 1;
        }
      }
    }
    const selectedPosition =
      this.selection.mode === 'vertex' &&
      mesh !== null &&
      selectedElements.length === 1 &&
      selectedElements[0] < mesh.vertexCount
        ? mesh.getVertexPosition(selectedElements[0])
        : null;
    const selectedBoundaryEdges =
      mesh && this.selection.mode === 'edge'
        ? selectedElements.filter((edge) => {
            if (edge < 0 || edge >= mesh.edgeCount) {
              return false;
            }
            const halfEdge = mesh.edgeHalfEdge[edge];
            return (
              mesh.heFace[halfEdge] === -1 ||
              mesh.heFace[mesh.heTwin[halfEdge]] === -1
            );
          }).length
        : 0;
    const modifierApplyBlockedReason =
      this.modifierApplyBlockedReason();

    return {
      shading: this.shading,
      projectionMode: this.projectionMode,
      transformMode: this.transformMode,
      lassoMode: this.lassoMode,
      lassoPath: this.lassoPath.map((point) => [point[0], point[1]] as const),
      paintScreenSelectionPath: (this.paintScreenSelection?.path ?? []).map(
        (point) => [point[0], point[1]] as const
      ),
      snapEnabled: this.snapEnabled,
      geometrySnapEnabled: this.geometrySnapEnabled,
      geometrySnapTarget: this.geometrySnapTarget,
      snapStep: this.snapStep,
      uvSnapStep: this.uvSnapStep,
      rotationSnapStep: this.rotationSnapStep,
      scaleSnapStep: this.scaleSnapStep,
      axisLock: this.axisLock,
      ps1Snap: this.ps1Snap,
      ps1Affine: this.ps1Affine,
      renderEffects: this.renderEffects.map((effect) => ({ ...effect })),
      selectedElements,
      selectionCombineMode: this.selectionCombineMode,
      activeEditor: this.activeEditor,
      workspace: this.workspace,
      selectionMode: this.selection.mode,
      loopSelect: this.loopSelect,
      selectedPosition,
      uvOpen: this.uvOpen,
      paneMaximized: this.paneMaximized,
      workspacePaneHidden: this.workspacePaneHidden,
      uvSplit: this.uvSplit,
      uvLayout: this.uvLayout,
      uvZoom: this.uvZoom,
      uvPanX: this.uvPanX,
      uvPanY: this.uvPanY,
      uvAxisLock: this.uvAxisLock,
      uvFineMode: this.uvFineMode,
      uvTransformMode: this.uvTransformMode,
      uvDragScale: this.uvDragScale,
      uvSelectionMode: this.uvSelectionMode,
      uvClampMode: this.uvClampMode,
      pixelArtMode: this.pixelArtMode,
      canApplyTransforms: this.canApplyTransforms(),
      applyTransformsBlockedReason: this.applyTransformsBlockedReason(),
      uvSelectedCorners: Array.from(this.uvSelection).sort((a, b) => a - b),
      uvPinnedCorners: Array.from(this.uvPins).sort((a, b) => a - b),
      uvPaintMode: this.uvPaintMode,
      paintUvOverlay: this.paintUvOverlay,
      uvBrushColor: this.uvBrushColor,
      uvBrushColorAlpha: this.uvBrushColorAlpha,
      uvBrushSize: this.uvBrushSize,
      uvBrushOpacity: this.uvBrushOpacity,
      paintTool: this.paintTool,
      paintSelectionMode: this.paintSelectionMode,
      paintSelection: this.paintSelection?.stats ?? emptyPaintSelectionStats(),
      paintBleedPixels: this.paintBleedPixels,
      paintCloneSource: this.paintCloneSourceSnapshot(),
      paintProjectionCursor: this.paintProjectionCursor
        ? { ...this.paintProjectionCursor }
        : null,
      paintSecondaryColor: this.paintSecondaryColor,
      paintSecondaryColorAlpha: this.paintSecondaryColorAlpha,
      paintHardness: this.paintHardness,
      paintEyedropper: this.paintEyedropper,
      paintSmoothing: this.paintSmoothing,
      paintNoise: this.paintNoise,
      paintPressureOpacity: this.paintPressureOpacity,
      paintPressureCurve: this.paintPressureCurve,
      paintPressureMin: this.paintPressureMin,
      paintTiltEnabled: this.paintTiltEnabled,
      paintTaperIn: this.paintTaperIn,
      paintPreset: this.paintPreset,
      paintBrushes: this.brushLibrary.list(),
      paintSpacing: this.paintSpacing,
      paintShapeFilled: this.paintShapeFilled,
      paintGradient: this.paintGradient,
      paintZoom: this.paintZoom,
      paintPanX: this.paintPanX,
      paintPanY: this.paintPanY,
      surfaceCursor: this.surfaceCursor,
      imagePlacement: this.imagePlacementSnapshot(),
      projectionPreview: this.projectionPreview,
      uvRevision: this.uvRevision,
      uvError: this.uvError,
      textureAssets: this.textureLibrary
        .summaries()
        .filter((asset) => (asset.role ?? 'model') === 'model'),
      textureAssetId: this.textureLibrary.activeAssetId,
      activeNodeTextureId: active ? this.effectiveNodeTextureId(active) : null,
      textureLayers: this.textureStack.summaries(),
      textureActiveId: this.textureStack.activeLayerId,
      textureSize: this.textureStack.width,
      textureHeight: this.textureStack.height,
      modifiers: active ? active.modifiers.map((modifier) => ({ ...modifier })) : [],
      modifiersActive: evaluated?.modifiersActive ?? false,
      subdivisionResultView: this.subdivisionResultView,
      modifierError: evaluated?.error ?? null,
      canApplyModifiers: modifierApplyBlockedReason === null,
      modifierApplyBlockedReason,
      evaluatedCounts: evaluated
        ? {
            vertices: evaluated.mesh.vertexCount,
            edges: evaluated.mesh.edgeCount,
            faces: evaluated.mesh.faceCount,
            triangles: evaluated.mesh.topologyTriangleCount
          }
        : EMPTY_COUNTS,
      lengthUnit: this.lengthUnit,
      activeDimensions: this.activeDimensionsSnapshot(activeTransformValue?.scale),
      pendingObjImport: this.pendingObjImportFile
        ? { name: this.pendingObjImportFile.name }
        : null,
      activeTransform: activeTransformValue,
      globalTransform,
      transformOrientation: this.transformOrientation,
      transformValueSpace: this.transformValueSpace,
      transformPivotMode: this.transformPivotMode,
      customTransformPivot: this.activeCustomTransformPivot(),
      proportionalEditing: this.proportionalEditing,
      proportionalRadius: this.proportionalRadius,
      proportionalFalloff: this.proportionalFalloff,
      proportionalConnectedOnly: this.proportionalConnectedOnly,
      modalTransform: this.modalSnapshot(),
      actionState: this.actionSnapshot(),
      loopSlideAvailable: this.activeLoopSlidePlan() !== null,
      bevelAvailable: this.canBevelSelection(),
      bevelSegments: this.bevelSegments,
      bevelProfile: this.bevelProfile,
      meshActions: this.meshActionAvailability(),
      extrudeEdgesAvailable: this.canExtrudeEdges(),
      timelineVisible: this.timelineVisible,
      boundaryEdges: mesh?.boundaryEdgeCount ?? 0,
      selectedBoundaryEdges,
      seamCount,
      counts: mesh
        ? {
            vertices: mesh.vertexCount,
            edges: mesh.edgeCount,
            faces: mesh.faceCount,
            triangles: mesh.topologyTriangleCount
          }
        : EMPTY_COUNTS,
      canUndo: historyState.canUndo,
      canRedo: historyState.canRedo,
      undoLabel: historyState.undoLabel,
      redoLabel: historyState.redoLabel,
      orientation: this.renderer.getOrientation(),
      pointer: this.pointer,
      objectName:
        this.workspace === 'light'
          ? (this.getActiveLight()?.name ?? 'Lighting')
          : this.workspace === 'render'
            ? (this.getActiveCamera()?.name ?? 'Render')
            : (activeGroup?.name ?? active?.name ?? 'Scene'),
      activeNodeId: this.activeNodeId,
      activeGroupId: this.activeGroupId,
      activeLightId: this.activeLightId,
      lights: this.posedLightSummaries(),
      activeCameraId: this.activeCameraId,
      cameras: this.posedCameraSummaries(),
      ambientColor: this.document.ambientColor,
      ambientIntensity: this.document.ambientIntensity,
      ambientOcclusion: { ...this.document.ambientOcclusion },
      fog: { ...this.document.fog },
      background: { ...this.document.background },
      groups: this.document.groupSummaries(),
      selectedNodeIds: [...this.selectedNodeIds],
      additiveNodeSelection: this.additiveNodeSelection,
      nodes: this.document.summaries(),
      rigAssets: this.document.rigAssetSummaries(),
      projectName: this.projectName,
      autosaveStatus: this.autosaveStatus,
      autosaveEnabled: this.autosaveEnabled,
      lastAutosavedAt: this.lastAutosavedAt,
      autosaveError: this.autosaveError,
      recoveryAvailable: this.recoveryAvailable,
      recoveryUpdatedAt: this.recoveryUpdatedAt,
      recovered: this.recovered,
      fileBusy: this.fileBusy,
      bakeBusy: this.bakeBusy,
      bakeAtlasPrompt: this.bakeAtlasPrompt,
      renderBusy: this.renderBusy,
      job: this.activeJob,
      jobCancelling: this.jobCancelled,
      renderCameraView: this.renderCameraView,
      renderKind: this.renderKind,
      renderStartFrame: this.renderStartFrame,
      renderEndFrame: this.renderEndFrame,
      renderRepeats: this.renderRepeats,
      renderVirtualWidth: this.renderVirtualWidth,
      renderVirtualHeight: this.renderVirtualHeight,
      renderOutputWidth: this.renderOutputWidth,
      renderOutputHeight: this.renderOutputHeight,
      renderUpscale: this.renderUpscale,
      renderShading: this.renderShading,
      renderShadowMode: this.renderShadowMode,
      nativeMp4Available: this.nativeMp4,
      renderTransparent: this.renderTransparent,
      renderPreviewSplit: this.renderPreviewSplit,
      renderPreviewRevision: this.renderPreviewRevision,
      animationFrame: this.animationFrame,
      animationStartFrame: this.document.animation.startFrame,
      animationEndFrame: this.document.animation.endFrame,
      animationFps: this.document.animation.fps,
      animationClipId: this.document.animation.activeClipId,
      audioAssets: this.document.audioAssets.map((asset) => ({
        id: asset.id,
        name: asset.name,
        mime: asset.mime,
        duration: asset.duration,
        peaks: Array.from(asset.peaks)
      })),
      activeClipAudio: this.activeAudioSummary(),
      animationClips: this.document.animation.clips.map((clip) => ({
        id: clip.id,
        name: clip.name,
        startFrame: clip.startFrame,
        endFrame: clip.endFrame,
        trackCount:
          clip.tracks.length +
          clip.weightTracks.length +
          clip.textureTracks.length +
          clip.meshTracks.length +
          clip.cameraTracks.length +
          clip.lightTracks.length +
          clip.deformTracks.length
      })),
      animationClipboardCount: this.animationKeyClipboard.length,
      meshPoseEditing: this.meshPoseEdit !== null,
      meshPoseFrame: this.meshPoseEdit?.frame ?? 0,
      animationLoop: this.animationLoop,
      animationAutoKey: this.animationAutoKey,
      animationPlaying: this.animationPlaying,
      hasAnimationContent: this.hasAnimationContent(),
      animationTracks: this.animationTrackSummaries(),
      animationDeform: this.activeDeformSnapshot(),
      animationModulators: this.document.animation.activeClip.modulators.map(
        (modulator) => ({
          ...modulator,
          pivot: [...modulator.pivot] as [number, number, number]
        })
      ),
      modulatorTargets: this.modulatorTargetSummaries(),
      annotationMode: this.annotationMode,
      annotationCount: this.document.annotations.all.length,
      animationInterpolation: this.animationInterpolation,
      transformKeyingChannels: [...this.transformKeyingChannels],
      shapeEditingId: this.shapeEdit?.keyId ?? null,
      activeShapeKeyId:
        this.getActiveNode()?.shapeKeys.some(
          (key) => key.id === this.activeShapeKeyId
        )
          ? this.activeShapeKeyId
          : (this.getActiveNode()?.shapeKeys[0]?.id ?? null),
      shapeKeys: (this.getActiveNode()?.shapeKeys ?? []).map((key) => ({
        id: key.id,
        name: key.name,
        weight: this.getActiveNode()?.shapeKeyWeight(key) ?? key.weight,
        visible: key.visible
      })),
      projectError: this.projectError,
      toasts: this.toasts,
      renderCount: this.renderer.getRenderCount()
    };
  }

  /** Follow the active mesh's texture when working in Paint. */
  private syncPaintTextureToActiveNode(): void {
    if (this.workspace !== 'paint') {
      return;
    }
    const node = this.getActiveNode();
    if (!node || node.reference) {
      return;
    }
    const textureId = this.effectiveNodeTextureId(node);
    if (!textureId) {
      return;
    }
    const asset = this.textureLibrary.get(textureId);
    if (!asset || asset.role === 'reference') {
      return;
    }
    this.textureLibrary.setActive(asset.id);
  }

  /** Select the active texture asset for the inspector and paint tools. */
  setActiveTextureAsset(id: string): void {
    if (this.textureLibrary.activeAssetId === id) {
      return;
    }
    this.cancelImagePlacement();
    if (!this.textureLibrary.setActive(id)) {
      return;
    }
    this.clearPaintCloneSource(false);
    if (this.workspace === 'paint') {
      this.clearPaintSelection();
    } else {
      this.publish();
    }
  }

  /** Create an empty texture asset and make it the active one. */
  createTextureAsset(width: number, height: number): void {
    const asset = this.textureLibrary.build(width, height);
    this.history.execute(new CreateTextureAssetCommand(this.textureLibrary, asset));
    this.autosave.markTextureDirty();
    this.publish();
  }

  /** Import an image as a new raster layer on the active texture asset. */
  async importTextureImage(
    blob: Blob,
    name: string,
    fit: ImageFitOptions = { mode: 'contain' }
  ): Promise<void> {
    const asset = this.textureLibrary.active;
    if (!asset) {
      return;
    }
    const before = asset.snapshot();
    if (!(await asset.importImageLayer(blob, name, fit))) {
      return;
    }
    const after = asset.snapshot();
    this.history.execute(
      new TextureAssetCommand(asset, before, after, 'Import image layer')
    );
    this.renderer.clearTextureMaterials(asset.id);
    this.syncScene();
    this.renderer.refreshNodeMaterials();
    this.autosave.markTextureDirty();
    this.publish();
  }

  /** Project the live placement state into a small UI snapshot. */
  private imagePlacementSnapshot(): ImagePlacementSnapshot | null {
    const placement = this.imagePlacement;
    if (!placement) {
      return null;
    }
    return {
      name: placement.name,
      fit: placement.fit,
      textureWidth: placement.asset.width,
      textureHeight: placement.asset.height,
      x: placement.x,
      y: placement.y,
      width: placement.width,
      height: placement.height,
      rotation: placement.rotation,
      opacity: placement.opacity,
      blendMode: placement.blendMode,
      replaceActive: placement.replaceActive
    };
  }

  /**
   * Decode an image and begin an interactive placement before rasterizing it.
   *
   * The image remains an editor-only preview until commit; commit creates one
   * raster layer and one undoable texture command.
   */
  async beginImagePlacement(
    blob: Blob,
    name: string,
    fit: ImageFitOptions = { mode: 'contain' }
  ): Promise<void> {
    const asset = this.textureLibrary.active;
    if (!asset) {
      return;
    }
    if (this.workspace !== 'paint') {
      this.setWorkspace('paint');
    }
    this.cancelImagePlacement();
    this.paintSelectionMode = null;
    this.surfaceCursor = null;
    this.paintProjectionCursor = null;
    this.paintEyedropper = false;
    let bitmap: ImageBitmap;
    try {
      bitmap = await createImageBitmap(blob);
    } catch {
      this.notify('error', 'Image import failed', 'The image could not be decoded.');
      return;
    }
    if (this.disposed) {
      bitmap.close();
      return;
    }
    const rect = imageFitRect(
      bitmap.width,
      bitmap.height,
      asset.width,
      asset.height,
      fit
    );
    this.imagePlacement = {
      bitmap,
      asset,
      name: name.trim() || 'Imported image',
      fit: fit.mode,
      x: rect.x + rect.width / 2,
      y: rect.y + rect.height / 2,
      width: rect.width,
      height: rect.height,
      rotation: 0,
      opacity: 1,
      blendMode: 'normal',
      replaceActive: false
    };
    this.uvRevision += 1;
    this.publish();
  }

  /** Update the live image placement in texture-pixel coordinates. */
  updateImagePlacement(
    patch: Partial<
      Pick<
        ImagePlacementState,
        'x' | 'y' | 'width' | 'height' | 'rotation' | 'opacity' | 'blendMode' | 'replaceActive'
      >
    >
  ): void {
    const placement = this.imagePlacement;
    if (!placement) {
      return;
    }
    if (Number.isFinite(patch.x)) placement.x = patch.x as number;
    if (Number.isFinite(patch.y)) placement.y = patch.y as number;
    if (Number.isFinite(patch.width)) {
      placement.width = Math.max(1, patch.width as number);
    }
    if (Number.isFinite(patch.height)) {
      placement.height = Math.max(1, patch.height as number);
    }
    if (Number.isFinite(patch.rotation)) {
      placement.rotation = patch.rotation as number;
    }
    if (Number.isFinite(patch.opacity)) {
      placement.opacity = Math.min(1, Math.max(0, patch.opacity as number));
    }
    if (patch.blendMode) {
      placement.blendMode = patch.blendMode;
    }
    if (patch.replaceActive !== undefined) {
      placement.replaceActive = patch.replaceActive;
    }
    this.uvRevision += 1;
    this.publish();
  }

  /** Reset the live image placement to one of the import fit presets. */
  setImagePlacementFit(fit: ImageFitMode): void {
    const placement = this.imagePlacement;
    if (!placement) {
      return;
    }
    const rect = imageFitRect(
      placement.bitmap.width,
      placement.bitmap.height,
      placement.asset.width,
      placement.asset.height,
      { mode: fit }
    );
    placement.fit = fit;
    placement.x = rect.x + rect.width / 2;
    placement.y = rect.y + rect.height / 2;
    placement.width = rect.width;
    placement.height = rect.height;
    this.uvRevision += 1;
    this.publish();
  }

  /** Rasterize the placed image into the active texture as one undoable layer. */
  commitImagePlacement(): void {
    const placement = this.imagePlacement;
    if (!placement) {
      return;
    }
    const asset = placement.asset;
    if (placement.replaceActive) {
      const layerId = asset.activeLayerId;
      const layer = asset
        .summaries()
        .find((item) => item.id === layerId);
      if (!layerId || !layer || layer.kind !== 'raster') {
        this.notify(
          'warning',
          'Cannot replace layer',
          'Select a raster texture layer first.'
        );
        return;
      }
      if (!asset.beginPaint(layerId)) {
        this.notify('error', 'Image import failed', 'The layer could not be painted.');
        return;
      }
      const context = asset.getPaintContext(layerId);
      if (!context) {
        asset.cancelPaint();
        return;
      }
      context.clearRect(0, 0, asset.width, asset.height);
      context.imageSmoothingEnabled = asset.textureFilter === 'linear';
      context.globalAlpha = placement.opacity;
      context.save();
      context.translate(placement.x, placement.y);
      context.rotate(placement.rotation);
      context.drawImage(
        placement.bitmap,
        -placement.width / 2,
        -placement.height / 2,
        placement.width,
        placement.height
      );
      context.restore();
      asset.preparePaintRegion(0, 0, asset.width, asset.height);
      asset.refreshPreview();
      const patch = asset.endPaint();
      placement.bitmap.close();
      this.imagePlacement = null;
      if (patch) {
        this.history.execute(
          new PaintTextureCommand(asset, patch, 'Replace image layer')
        );
      }
    } else {
      const before = asset.snapshot();
      const imported = asset.importBitmapLayer(
        placement.bitmap,
        placement.name,
        {
          x: placement.x,
          y: placement.y,
          width: placement.width,
          height: placement.height,
          rotation: placement.rotation
        },
        {
          opacity: placement.opacity,
          blendMode: placement.blendMode
        }
      );
      if (!imported) {
        this.notify('error', 'Image import failed', 'The placement is invalid.');
        return;
      }
      const after = asset.snapshot();
      placement.bitmap.close();
      this.imagePlacement = null;
      this.textureLibrary.setActive(asset.id);
      this.history.execute(
        new TextureAssetCommand(asset, before, after, 'Import image layer')
      );
      this.renderer.clearTextureMaterials(asset.id);
      this.syncScene();
      this.renderer.refreshNodeMaterials();
    }
    this.autosave.markTextureDirty();
    this.uvRevision += 1;
    this.renderer.refreshTexture();
    this.publish();
  }

  /** Discard the live placement preview without changing the texture. */
  cancelImagePlacement(): void {
    const placement = this.imagePlacement;
    if (!placement) {
      return;
    }
    this.imagePlacement = null;
    placement.bitmap.close();
    this.uvRevision += 1;
    this.publish();
  }

  /** Assign the active texture asset to the object selection. */
  assignTextureToSelection(textureId: string | null): void {
    const nodes = this.document.nodes.filter((node) =>
      this.selectedNodeIds.has(node.id)
    );
    const active = this.getActiveNode();
    const targets = nodes.length > 0 ? nodes : active ? [active] : [];
    if (targets.length === 0) {
      return;
    }
    const affected = new Set(
      targets
        .map((node) => this.effectiveNodeTextureId(node))
        .filter((id): id is string => id !== null)
    );
    if (textureId) {
      affected.add(textureId);
    }
    this.history.execute(new AssignTextureCommand(targets, textureId));
    for (const id of affected) {
      this.renderer.clearTextureMaterials(id);
    }
    if (textureId) {
      this.textureLibrary.setActive(textureId);
    }
    this.syncPaintTextureToActiveNode();
    this.syncScene();
    this.renderer.refreshNodeMaterials(targets.map((node) => node.id));
    this.renderer.refreshTexture();
    this.publish();
  }

  /** Build a reference-only texture asset from an imported image. */
  private async buildReferenceTexture(
    file: File,
    name: string
  ): Promise<import('../texture/TextureAsset').TextureAsset | null> {
    const bitmap = await createImageBitmap(file);
    const width = bitmap.width;
    const height = bitmap.height;
    bitmap.close();
    if (width < 1 || height < 1) {
      throw new Error('The selected image has no pixels.');
    }
    const limit = 2048;
    const scale = Math.min(1, limit / width, limit / height);
    const textureWidth = Math.max(1, Math.round(width * scale));
    const textureHeight = Math.max(1, Math.round(height * scale));
    const asset = this.textureLibrary.build(
      textureWidth,
      textureHeight,
      `Reference · ${name}`.slice(0, 64),
      'linear',
      'reference'
    );
    if (!(await asset.importImageLayer(file, name))) {
      return null;
    }
    const base = asset
      .summaries()
      .find((layer) => layer.kind === 'fill');
    if (base) {
      asset.removeLayer(base.id);
    }
    asset.setAlphaMode('blend');
    return asset;
  }

  /** Create one reference image plane and its hidden texture asset. */
  async addReferenceImage(file: File): Promise<void> {
    if (this.fileBusy) {
      return;
    }
    this.fileBusy = true;
    this.projectError = null;
    this.publish();
    try {
      const asset = await this.buildReferenceTexture(
        file,
        file.name.replace(/\.[^.]+$/, '')
      );
      if (!asset) {
        return;
      }
      const node = new MeshNode(
        createReferencePlaneMesh(),
        'reference',
        `Reference · ${file.name.replace(/\.[^.]+$/, '')}`.slice(0, 64),
        undefined,
        asset.id
      );
      const view = this.renderer.captureCameraView();
      const direction = new Vector3(...view.position)
        .sub(new Vector3(...view.target))
        .normalize();
      const rotation = new Quaternion().setFromUnitVectors(
        new Vector3(0, 0, 1),
        direction
      );
      const euler = new Euler().setFromQuaternion(rotation, 'XYZ');
      const aspect = asset.width / Math.max(1, asset.height);
      const longest = 4;
      node.transform.position = [...view.target] as [number, number, number];
      node.transform.rotation = [euler.x, euler.y, euler.z];
      node.transform.scale =
        aspect >= 1
          ? [longest, longest / aspect, 1]
          : [longest * aspect, longest, 1];
      node.setReference({ opacity: 0.4, inFront: true });
      const previousActive = this.textureLibrary.activeAssetId;
      this.activeGroupId = null;
      this.activeNodeId = node.id;
      this.selectedNodeIds.clear();
      this.selectedNodeIds.add(node.id);
      this.selection.setContext(node.id, 'vertex');
      this.history.execute(
        new CompositeCommand('Add reference image', [
          new CreateTextureAssetCommand(this.textureLibrary, asset),
          new CreateMeshNodeCommand(this.document, node, this.document.nodes.length)
        ])
      );
      if (previousActive) {
        this.textureLibrary.setActive(previousActive);
      }
      this.autosave.markTextureDirty();
      this.renderer.frameActiveNode();
      this.notify('success', 'Reference image added', file.name);
      this.publish();
    } catch (error) {
      const message = this.errorMessage(error);
      this.projectError = message;
      this.notify('error', 'Reference image failed', message);
    } finally {
      this.fileBusy = false;
      this.publish();
    }
  }

  /** Replace the active reference image while preserving its transform. */
  async replaceActiveReferenceImage(file: File): Promise<void> {
    const node = this.getActiveNode();
    const oldAsset = this.textureLibrary.get(node?.textureId ?? null);
    if (!node?.reference || !oldAsset || oldAsset.role !== 'reference' || this.fileBusy) {
      return;
    }
    this.fileBusy = true;
    this.projectError = null;
    this.publish();
    try {
      const asset = await this.buildReferenceTexture(
        file,
        file.name.replace(/\.[^.]+$/, '')
      );
      if (!asset) {
        return;
      }
      const beforeTransform = this.cloneTransform(node.transform);
      const aspect = asset.width / Math.max(1, asset.height);
      const afterTransform = this.cloneTransform(node.transform);
      afterTransform.scale = [
        Math.max(0.001, afterTransform.scale[1] * aspect),
        afterTransform.scale[1],
        afterTransform.scale[2]
      ];
      const commands: import('./commands/EditorCommand').EditorCommand[] = [
        new CreateTextureAssetCommand(this.textureLibrary, asset),
        new AssignTextureCommand([node], asset.id),
        new TransformNodeCommand(node, beforeTransform, afterTransform)
      ];
      if (oldAsset.role === 'reference') {
        commands.push(new DeleteTextureAssetCommand(this.textureLibrary, oldAsset));
      }
      this.history.execute(
        new CompositeCommand('Replace reference image', commands)
      );
      const modelAsset =
        this.textureLibrary
          .summaries()
          .find((item) => (item.role ?? 'model') === 'model')?.id ?? null;
      if (modelAsset) {
        this.textureLibrary.setActive(modelAsset);
      }
      this.autosave.markTextureDirty();
      this.notify('success', 'Reference image replaced', file.name);
      this.publish();
    } catch (error) {
      const message = this.errorMessage(error);
      this.projectError = message;
      this.notify('error', 'Reference image failed', message);
    } finally {
      this.fileBusy = false;
      this.publish();
    }
  }

  /** Refit the active reference plane to the image's natural aspect. */
  matchReferenceAspect(): void {
    const node = this.getActiveNode();
    const asset = this.textureLibrary.get(node?.textureId ?? null);
    if (!node?.reference || !asset) {
      return;
    }
    const aspect = asset.width / Math.max(1, asset.height);
    const before = this.cloneTransform(node.transform);
    const after = this.cloneTransform(node.transform);
    after.scale = [
      Math.max(0.001, after.scale[1] * aspect),
      after.scale[1],
      after.scale[2]
    ];
    if (
      Math.abs(before.scale[0] - after.scale[0]) < 1e-7 &&
      Math.abs(before.scale[1] - after.scale[1]) < 1e-7
    ) {
      return;
    }
    this.history.execute(new TransformNodeCommand(node, before, after));
    this.publish();
  }

  /** Change the active reference plane opacity as one undoable edit. */
  setReferenceOpacity(opacity: number): void {
    const node = this.getActiveNode();
    if (!node?.reference) {
      return;
    }
    const before = node.reference;
    const after = {
      opacity: Math.max(0, Math.min(1, opacity)),
      inFront: before.inFront
    };
    if (Math.abs(before.opacity - after.opacity) < 1e-7) {
      return;
    }
    this.history.execute(
      new SetReferenceSettingsCommand(node, before, after)
    );
    this.publish();
  }

  /** Toggle whether the active reference plane draws over the model. */
  setReferenceInFront(inFront: boolean): void {
    const node = this.getActiveNode();
    if (!node?.reference || node.reference.inFront === inFront) {
      return;
    }
    const before = node.reference;
    this.history.execute(
      new SetReferenceSettingsCommand(node, before, {
        opacity: before.opacity,
        inFront
      })
    );
    this.publish();
  }

  /** Delete the active asset, cleaning texture animation references. */
  deleteActiveTextureAsset(): void {
    const asset = this.textureLibrary.active;
    if (!asset || this.textureLibrary.list().length <= 1) {
      return;
    }
    if (this.document.nodes.some((node) => node.textureId === asset.id)) {
      this.projectError = 'Unassign this texture from its objects before deleting it.';
      this.publish();
      return;
    }
    const beforeAnimation = this.document.animation.snapshot();
    const removed = this.document.animation.removeTextureReferences(asset.id);
    const afterAnimation = this.document.animation.snapshot();
    const commands: import('./commands/EditorCommand').EditorCommand[] = [
      new DeleteTextureAssetCommand(this.textureLibrary, asset)
    ];
    if (removed > 0) {
      commands.unshift(
        new SetAnimationCommand(
          this.document.animation,
          beforeAnimation,
          afterAnimation,
          'Remove texture animation'
        )
      );
    }
    this.history.execute(
      commands.length === 1
        ? commands[0]
        : new CompositeCommand('Delete texture asset', commands)
    );
    this.renderer.clearTextureMaterials(asset.id);
    this.autosave.markTextureDirty();
    if (removed > 0) {
      this.applyAnimationPose();
    }
    this.publish();
  }

  /**
   * Merge the selected objects' textures into one shared atlas.
   *
   * Each object's complete UV layout is packed into a cell, its composited
   * texture is drawn into that cell, and the object is rebound to the new
   * texture. Source textures stay in the library so undo is lossless. The
   * merged texture is a single raster layer by design: atlas packing requires a
   * flattened image and cannot preserve independent per-object layer stacks.
   */
  async mergeSelectedTextures(): Promise<void> {
    if (this.fileBusy || this.bakeBusy) {
      return;
    }
    const nodes = this.document.nodes.filter(
      (node) => !node.rig && this.selectedNodeIds.has(node.id)
    );
    const entries = nodes.flatMap((node) => {
      if (node.reference || !node.textureId) {
        return [];
      }
      const asset = this.textureLibrary.get(node.textureId);
      if (!asset || asset.role === 'reference') {
        return [];
      }
      const mesh = node.mesh;
      let minU = Infinity;
      let minV = Infinity;
      let maxU = -Infinity;
      let maxV = -Infinity;
      for (let corner = 0; corner < mesh.halfEdgeCount; corner += 1) {
        const u = mesh.heUv[corner * 2];
        const v = mesh.heUv[corner * 2 + 1];
        if (!Number.isFinite(u) || !Number.isFinite(v)) {
          return [];
        }
        minU = Math.min(minU, u);
        minV = Math.min(minV, v);
        maxU = Math.max(maxU, u);
        maxV = Math.max(maxV, v);
      }
      if (
        !Number.isFinite(minU) ||
        maxU - minU <= 1e-6 ||
        maxV - minV <= 1e-6
      ) {
        return [];
      }
      return [{ node, mesh, asset, minU, minV, spanU: maxU - minU, spanV: maxV - minV }];
    });
    if (entries.length < 2) {
      this.notify(
        'warning',
        'Merge textures unavailable',
        'Select at least two mesh objects with assigned model textures.'
      );
      return;
    }
    const placements = packUvChartRects(
      entries.map((entry, index) => ({
        index,
        spanU: entry.spanU,
        spanV: entry.spanV
      }))
    );
    if (!placements) {
      this.notify(
        'error',
        'Merge textures failed',
        'The selected UV layouts could not be packed into one texture.'
      );
      return;
    }
    const target = bakeAtlasTargetSize(
      Math.max(1024, ...entries.map((entry) => entry.asset.width)),
      Math.max(1024, ...entries.map((entry) => entry.asset.height))
    );
    this.fileBusy = true;
    this.projectError = null;
    this.publish();
    try {
      const atlas = document.createElement('canvas');
      atlas.width = target.width;
      atlas.height = target.height;
      const context = atlas.getContext('2d');
      if (!context) {
        throw new Error('The merged texture canvas could not be created.');
      }
      for (let index = 0; index < entries.length; index += 1) {
        const entry = entries[index];
        const placement = placements[index];
        const x = placement.originU * target.width;
        const y =
          (1 -
            (placement.originV + entry.spanV * placement.scale)) *
          target.height;
        const width = entry.spanU * placement.scale * target.width;
        const height = entry.spanV * placement.scale * target.height;
        context.save();
        context.beginPath();
        context.rect(x, y, width, height);
        context.clip();
        context.imageSmoothingEnabled = entry.asset.textureFilter === 'linear';
        context.drawImage(
          entry.asset.image,
          0,
          0,
          entry.asset.image.width,
          entry.asset.image.height,
          x,
          y,
          width,
          height
        );
        context.restore();
      }
      const bitmap = await createImageBitmap(atlas);
      const first = entries[0];
      const asset = this.textureLibrary.build(
        target.width,
        target.height,
        'Merged texture',
        first.asset.textureFilter
      );
      const baseLayerId = asset.activeLayerId;
      const imported = asset.importBitmapLayer(bitmap, 'Merged atlas', {
        x: target.width / 2,
        y: target.height / 2,
        width: target.width,
        height: target.height,
        rotation: 0
      });
      bitmap.close();
      if (!imported) {
        throw new Error('The merged texture layer could not be created.');
      }
      if (baseLayerId) {
        asset.removeLayer(baseLayerId);
      }
      asset.setAlphaMode(first.asset.textureAlphaMode);
      const commands: import('./commands/EditorCommand').EditorCommand[] = [
        new CreateTextureAssetCommand(this.textureLibrary, asset)
      ];
      for (let index = 0; index < entries.length; index += 1) {
        const entry = entries[index];
        const placement = placements[index];
        const before = entry.mesh.heUv.slice();
        const after = before.slice();
        for (let corner = 0; corner < entry.mesh.halfEdgeCount; corner += 1) {
          after[corner * 2] =
            placement.originU +
            (before[corner * 2] - entry.minU) * placement.scale;
          after[corner * 2 + 1] =
            placement.originV +
            (before[corner * 2 + 1] - entry.minV) * placement.scale;
        }
        commands.push(
          new ReplaceUvCommand(
            entry.mesh,
            entry.node.id,
            before,
            after,
            'Merge texture atlas'
          )
        );
      }
      commands.push(
        new AssignTextureCommand(
          entries.map((entry) => entry.node),
          asset.id
        )
      );
      this.history.execute(
        new CompositeCommand('Merge textures', commands)
      );
      this.textureLibrary.setActive(asset.id);
      this.renderer.refreshTexture();
      this.autosave.markTextureDirty();
      this.notify(
        'success',
        'Textures merged',
        `${entries.length} objects packed into ${asset.name}`
      );
      this.publish();
    } catch (error) {
      this.projectError = this.errorMessage(error);
      this.notify('error', 'Merge textures failed', this.projectError);
      this.publish();
    } finally {
      this.fileBusy = false;
      this.publish();
    }
  }

  /** Duplicate the active texture asset with its layer content. */
  async duplicateActiveTextureAsset(): Promise<void> {
    const source = this.textureLibrary.active;
    if (!source) {
      return;
    }
    const copy = this.textureLibrary.build(
      source.width,
      source.height,
      `${source.name} Copy`,
      source.textureFilter
    );
    await copy.importData(withFreshTextureLayerIds(await source.exportData()));
    this.history.execute(new CreateTextureAssetCommand(this.textureLibrary, copy));
    this.autosave.markTextureDirty();
    this.publish();
  }

  /** Change the active asset's sampling filter. */
  setTextureAssetFilter(filter: 'nearest' | 'linear'): void {
    const asset = this.textureLibrary.active;
    if (!asset || asset.textureFilter === filter) {
      return;
    }
    this.history.execute(
      new SetTextureFilterCommand(asset, asset.textureFilter, filter)
    );
    this.autosave.markTextureDirty();
    this.renderer.refreshTexture();
    this.publish();
  }

  /** Activate a texture layer without adding an undo step. */
  setActiveTextureLayer(id: string): void {
    this.cancelImagePlacement();
    if (id !== this.textureStack.activeLayerId) {
      this.clearPaintCloneSource(false);
    }
    this.textureStack.setActive(id);
    this.publish();
  }

  /** Add a typed texture layer at the top, capped at eight layers. */
  addTextureLayer(pattern: TextureLayerPattern = 'solid'): void {
    this.commitTextureMutation('Add texture layer', () => {
      this.textureStack.addLayer(undefined, pattern);
    });
  }

  setTextureLayerPattern(id: string, pattern: TextureLayerPattern): void {
    this.commitTextureMutation('Change layer type', () => {
      this.textureStack.setPattern(id, pattern);
    });
  }

  renameTextureAsset(name: string): void {
    const asset = this.textureStack;
    const before = asset.name;
    const trimmed = name.trim();
    if (trimmed.length === 0 || trimmed.length > 64 || trimmed === before) {
      return;
    }
    this.history.execute(new RenameTextureAssetCommand(asset, before, trimmed));
    this.autosave.markTextureDirty();
    this.publish();
  }

  setTextureAlphaMode(mode: TextureAlphaMode): void {
    const asset = this.textureStack;
    const before = asset.textureAlphaMode;
    if (before === mode) {
      return;
    }
    this.history.execute(new SetTextureAlphaModeCommand(asset, before, mode));
    this.renderer.clearTextureMaterials(asset.id);
    this.autosave.markTextureDirty();
    this.renderer.refreshTexture();
    this.publish();
  }

  renameTextureLayer(id: string, name: string): void {
    this.commitTextureMutation('Rename texture layer', () => {
      this.textureStack.setName(id, name);
    });
  }

  setTextureLayerBlendMode(id: string, mode: 'normal' | 'multiply' | 'screen'): void {
    this.commitTextureMutation('Change layer blend mode', () => {
      this.textureStack.setBlendMode(id, mode);
    });
  }

  setTextureLayerRole(
    id: string,
    role: 'color' | 'detail' | 'lighting'
  ): void {
    this.commitTextureMutation('Change layer role', () => {
      this.textureStack.setRole(id, role);
    });
  }

  removeTextureLayer(id: string): void {
    this.commitTextureMutation('Remove texture layer', () => {
      this.textureStack.removeLayer(id);
    });
  }

  toggleTextureLayer(id: string): void {
    const layer = this.textureStack
      .summaries()
      .find((summary) => summary.id === id);
    if (!layer) {
      return;
    }
    this.commitTextureMutation(
      layer.visible ? 'Hide texture layer' : 'Show texture layer',
      () => {
        this.textureStack.setVisible(id, !layer.visible);
      }
    );
  }

  reorderTextureLayer(id: string, targetId: string, after: boolean): void {
    this.commitTextureMutation('Reorder texture layer', () => {
      this.textureStack.moveLayerTo(id, targetId, after);
    });
  }

  setTextureLayerOpacity(id: string, opacity: number): void {
    this.commitTextureMutation('Change layer opacity', () => {
      this.textureStack.setOpacity(id, opacity);
    });
  }

  setTextureLayerColor(id: string, color: string): void {
    this.commitTextureMutation('Fill texture layer', () => {
      this.textureStack.setColor(id, color);
    });
  }

  private commitTextureMutation(label: string, mutate: () => void): void {
    const before = this.textureStack.snapshot();
    mutate();
    const after = this.textureStack.snapshot();
    if (textureAssetStatesEqual(before, after)) {
      return;
    }
    this.history.execute(
      new TextureAssetCommand(this.textureStack, before, after, label)
    );
    this.renderer.clearTextureMaterials(this.textureStack.id);
    this.syncScene();
    this.renderer.refreshNodeMaterials();
    this.autosave.markTextureDirty();
    this.renderer.refreshTexture();
    this.publish();
  }

  /** Start a cancellable long-running export or bake job. */
  private beginJob(
    kind: ActiveJobSnapshot['kind'],
    label: string,
    detail: string,
    total: number
  ): void {
    this.jobCancelled = false;
    this.activeJob = {
      kind,
      label,
      detail,
      current: 0,
      total: Math.max(1, total)
    };
    this.publish();
  }

  /** Update the global job strip; called from each completed work unit. */
  private updateJob(current: number, detail?: string): void {
    if (!this.activeJob) {
      return;
    }
    this.activeJob = {
      ...this.activeJob,
      current: Math.min(this.activeJob.total, Math.max(0, current)),
      detail: detail ?? this.activeJob.detail
    };
    this.publish();
  }

  /** Clear the global job strip. */
  private endJob(): void {
    this.activeJob = null;
    this.jobCancelled = false;
    this.publish();
  }

  private throwIfJobCancelled(): void {
    if (this.jobCancelled) {
      throw new JobCancelledError();
    }
  }

  /** Let the job strip paint before a long synchronous export frame. */
  private async yieldForJobPaint(): Promise<void> {
    await new Promise<void>((resolve) => {
      if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(() => resolve());
      } else {
        window.setTimeout(resolve, 0);
      }
    });
  }

  /** Evaluate one export frame and make every animated light/camera current. */
  private prepareRenderFrame(frame: number): void {
    this.setAnimationFrame(frame);
    // setAnimationFrame already syncs on the normal path; keep this explicit
    // for exports so animated lights cannot be left one frame behind.
    this.syncScene();
  }

  /** Request cancellation of the current export or bake. */
  cancelActiveJob(): void {
    if (!this.activeJob || this.jobCancelled) {
      return;
    }
    this.jobCancelled = true;
    this.publish();
  }

  /** Record whether the native MP4 backend is available on this platform. */
  setNativeMp4Available(available: boolean): void {
    if (this.nativeMp4 === available) {
      return;
    }
    this.nativeMp4 = available;
    this.publish();
  }

  /** Show/hide the timeline in Light and Render; Animate always shows it. */
  setTimelineVisible(visible: boolean): void {
    if (this.timelineVisible === visible) {
      return;
    }
    this.timelineVisible = visible;
    if (
      !visible &&
      (this.workspace === 'light' || this.workspace === 'render')
    ) {
      this.pauseAnimation();
    }
    this.publish();
  }

  /** Set the number of strips for a future single-edge bevel. */
  setBevelSegments(segments: number): void {
    this.bevelSegments = Math.max(
      1,
      Math.min(16, Math.round(Number.isFinite(segments) ? segments : 1))
    );
    this.publish();
  }

  /** Set the rounded cross-section profile for a future bevel. */
  setBevelProfile(profile: number): void {
    this.bevelProfile = Math.max(
      0,
      Math.min(1, Number.isFinite(profile) ? profile : 0.5)
    );
    this.publish();
  }

  setShadingMode(mode: ShadingMode): void {
    // Choosing a non-texture path makes the PS1 shader unreachable. Leaving
    // the toggle on would lie about the viewport, so exit the look first.
    if ((this.ps1Snap || this.ps1Affine) && !isPs1ShadingMode(mode)) {
      const previousRenderShading = this.deactivatePs1Look();
      if (
        previousRenderShading !== null &&
        this.renderShading !== previousRenderShading
      ) {
        this.updateRenderSettings({ renderShading: previousRenderShading });
      }
    }
    this.workspaceShading[this.workspace] = mode;
    if (this.shading === mode) {
      return;
    }
    this.shading = mode;
    this.renderer.setShadingMode(mode);
    this.publish();
  }

  /** Create a stable id for one render effect in the current session. */
  private nextRenderEffectId(kind: RenderEffectKind): string {
    let id = '';
    do {
      this.renderEffectSequence += 1;
      id = `effect-${kind}-${this.renderEffectSequence}`;
    } while (this.renderEffects.some((effect) => effect.id === id));
    return id;
  }

  /** Apply one complete effect stack through the undo history. */
  private commitRenderEffects(
    effects: readonly RenderEffect[],
    label: string
  ): void {
    const before = this.renderEffects;
    const after = effects.map((effect) => ({ ...effect }));
    this.history.execute(
      new RenderEffectsCommand(
        (next) => {
          this.renderEffects = next.map((effect) => ({ ...effect }));
          this.postPreviousFrame = null;
          this.syncRenderEffectMaterials();
          this.autosave.markSettingsDirty();
          this.publish();
        },
        before,
        after,
        label
      )
    );
  }

  /**
   * Keep the PS1 material shader in sync with the material-stage effects.
   * Post effects need no uniforms; they run over the rendered image.
   */
  private syncRenderEffectMaterials(): void {
    const material = materialEffectSettings(this.renderEffects);
    const wasAny = this.ps1Snap || this.ps1Affine;
    const any = material.snap || material.affine;
    this.ps1Snap = material.snap;
    this.ps1Affine = material.affine;
    this.renderer.setPs1Options(
      material.snap,
      material.affine,
      material.resolution
    );
    if (any) {
      if (!wasAny) {
        this.ps1PreviousShading = this.shading;
        this.ps1PreviousRenderShading = this.renderShading;
      }
      if (!isPs1ShadingMode(this.shading)) {
        this.shading = 'texture-wire';
        this.workspaceShading[this.workspace] = this.shading;
        this.renderer.setShadingMode(this.shading);
      }
      if (this.renderShading !== 'texture') {
        this.renderShading = 'texture';
      }
      return;
    }
    if (wasAny) {
      const previous =
        this.ps1PreviousShading ??
        DEFAULT_WORKSPACE_SHADING[this.workspace];
      this.shading = previous;
      this.workspaceShading[this.workspace] = previous;
      this.renderer.setShadingMode(previous);
      this.renderShading = this.ps1PreviousRenderShading ?? 'lit';
      this.ps1PreviousShading = null;
      this.ps1PreviousRenderShading = null;
    }
  }

  /** Replace the effect stack with one of the built-in presets. */
  applyRenderEffectPreset(preset: RenderEffectPreset): void {
    const effects = renderEffectPreset(preset, (kind) =>
      this.nextRenderEffectId(kind)
    );
    this.commitRenderEffects(
      effects,
      preset === 'clean'
        ? 'Clear render effects'
        : `Apply ${preset === 'ps1' ? 'PS1' : 'Dither'} effect preset`
    );
  }

  /** Append one effect with defaults. */
  addRenderEffect(kind: RenderEffectKind): void {
    const effect = createRenderEffect(kind, this.nextRenderEffectId(kind));
    this.commitRenderEffects(
      [...this.renderEffects, effect],
      `Add ${renderEffectDefinition(kind).label} effect`
    );
  }

  /** Enable or disable one effect without removing it. */
  setRenderEffectEnabled(id: string, enabled: boolean): void {
    this.commitRenderEffects(
      this.renderEffects.map((effect) =>
        effect.id === id ? { ...effect, enabled } : effect
      ),
      enabled ? 'Enable render effect' : 'Disable render effect'
    );
  }

  /** Update the parameters of one effect. */
  updateRenderEffect(id: string, patch: Partial<RenderEffect>): void {
    this.commitRenderEffects(
      this.renderEffects.map((effect) =>
        effect.id === id ? { ...effect, ...patch, id: effect.id } : effect
      ),
      'Edit render effect'
    );
  }

  /** Remove one effect from the stack. */
  removeRenderEffect(id: string): void {
    const effect = this.renderEffects.find((item) => item.id === id);
    if (!effect) {
      return;
    }
    this.commitRenderEffects(
      this.renderEffects.filter((item) => item.id !== id),
      `Remove ${renderEffectDefinition(effect.kind).label} effect`
    );
  }

  /** Move one effect up or down in stack order. */
  moveRenderEffect(id: string, direction: -1 | 1): void {
    const index = this.renderEffects.findIndex((effect) => effect.id === id);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= this.renderEffects.length) {
      return;
    }
    const effects = [...this.renderEffects];
    [effects[index], effects[target]] = [effects[target], effects[index]];
    this.commitRenderEffects(effects, 'Reorder render effects');
  }

  /** Toggle the single PS1 preset for compatibility with older callers. */
  setPs1Enabled(enabled: boolean): void {
    this.applyRenderEffectPreset(enabled ? 'ps1' : 'clean');
  }

  /**
   * Clear PS1 uniforms and restore the viewport shading that preceded the look.
   * Returns the render shading to restore, or null when PS1 was already off.
   */
  private deactivatePs1Look(): RenderShading | null {
    if (!this.ps1Snap && !this.ps1Affine) {
      return null;
    }
    const previousShading =
      this.ps1PreviousShading ?? DEFAULT_WORKSPACE_SHADING[this.workspace];
    const previousRenderShading = this.ps1PreviousRenderShading ?? 'lit';
    this.ps1Snap = false;
    this.ps1Affine = false;
    this.renderEffects = this.renderEffects.filter(
      (effect) => renderEffectStage(effect.kind) !== 'material'
    );
    this.ps1PreviousShading = null;
    this.ps1PreviousRenderShading = null;
    this.renderer.setPs1Options(false, false);
    if (this.shading !== previousShading) {
      this.setShadingMode(previousShading);
    }
    return previousRenderShading;
  }

  /** Set the gizmo axis orientation without changing the value space. */
  setTransformOrientation(orientation: TransformOrientation): void {
    if (this.transformOrientation === orientation) {
      return;
    }
    this.transformOrientation = orientation;
    this.syncScene();
    this.publish();
  }

  /** Set whether the Inspector edits parent-local or world values. */
  setTransformValueSpace(space: TransformOrientation): void {
    this.workspaceTransformValueSpace[this.workspace] = space;
    if (this.transformValueSpace === space) {
      return;
    }
    this.transformValueSpace = space;
    this.publish();
  }

  /** Session custom pivot for the active mesh in its local coordinate space. */
  private activeCustomTransformPivot(): Vec3 | null {
    if (this.activeNodeId === null) {
      return null;
    }
    const pivot = this.customTransformPivots.get(this.activeNodeId);
    return pivot ? [pivot[0], pivot[1], pivot[2]] : null;
  }

  /** Capture the selected elements' vertex centre as the active node pivot. */
  private captureCustomTransformPivot(): boolean {
    const node = this.getActiveNode();
    if (!node || node.reference) {
      return false;
    }
    const selected = this.modalSelectedVertices(node);
    if (!selected || selected.vertices.length === 0) {
      return false;
    }
    const sum: Vec3 = [0, 0, 0];
    for (const vertex of selected.vertices) {
      const position = node.mesh.getVertexPosition(vertex);
      sum[0] += position[0];
      sum[1] += position[1];
      sum[2] += position[2];
    }
    const count = selected.vertices.length;
    this.customTransformPivots.set(node.id, [
      sum[0] / count,
      sum[1] / count,
      sum[2] / count
    ]);
    return true;
  }

  /** Use the selected element vertices' centre as the session custom pivot. */
  setCustomTransformPivotFromSelection(): void {
    if (!this.captureCustomTransformPivot()) {
      this.notify(
        'warning',
        'Pivot unchanged',
        'Select at least one vertex, edge, or face first.'
      );
      return;
    }
    this.transformPivotMode = 'custom';
    this.updateSelectionGizmoFrame();
    this.publish();
  }

  /** Edit the node-local custom pivot for the active mesh. */
  setCustomTransformPivot(pivot: Vec3): void {
    const node = this.getActiveNode();
    if (
      !node ||
      node.reference ||
      !pivot.every((value) => Number.isFinite(value))
    ) {
      return;
    }
    this.customTransformPivots.set(node.id, [pivot[0], pivot[1], pivot[2]]);
    this.transformPivotMode = 'custom';
    this.updateSelectionGizmoFrame();
    this.publish();
  }

  /** Choose the shared median, object origin, or a session custom pivot. */
  setTransformPivotMode(mode: TransformPivotMode): void {
    let captured = false;
    if (
      mode === 'custom' &&
      this.activeNodeId !== null &&
      !this.customTransformPivots.has(this.activeNodeId)
    ) {
      captured = this.captureCustomTransformPivot();
    }
    if (this.transformPivotMode === mode) {
      if (captured) {
        this.updateSelectionGizmoFrame();
        this.publish();
      }
      return;
    }
    this.transformPivotMode = mode;
    this.updateSelectionGizmoFrame();
    this.publish();
  }

  /** Resolve the element pivot, including a node-local custom point. */
  private selectionTransformPivot(
    node: MeshNode,
    positions: readonly Vec3[]
  ): Vec3 {
    return transformPivot(
      positions,
      this.transformPivotMode,
      this.transformPivotMode === 'custom'
        ? this.customTransformPivots.get(node.id) ?? null
        : null
    );
  }

  /** Toggle proportional influence on mesh-element transforms. */
  setProportionalEditing(enabled: boolean): void {
    if (this.proportionalEditing === enabled) {
      return;
    }
    this.proportionalEditing = enabled;
    this.updateSelectionGizmoFrame();
    this.publish();
  }

  /** Set the world-unit radius used by proportional element transforms. */
  setProportionalRadius(radius: number): void {
    if (!Number.isFinite(radius)) {
      return;
    }
    const next = Math.min(1000, Math.max(0.001, radius));
    if (Math.abs(next - this.proportionalRadius) < 1e-9) {
      return;
    }
    this.proportionalRadius = next;
    if (this.modalTransform?.element && this.proportionalEditing) {
      this.reweightModalElement();
      this.updateModalTransform();
      return;
    }
    this.updateSelectionGizmoFrame();
    this.publish();
  }

  /** Whether the active 3D element selection has a radius that can follow input. */
  canAdjustProportionalRadius(): boolean {
    return (
      this.proportionalEditing &&
      this.activeEditor === '3d' &&
      workspaceCan(this.workspace, 'edit3d') &&
      this.getActiveGroup() === null &&
      this.selection.count > 0
    );
  }

  /** Scale the proportional radius from a keyboard, wheel, or pinch nudge. */
  scaleProportionalRadius(factor: number): void {
    if (
      !this.canAdjustProportionalRadius() ||
      !Number.isFinite(factor) ||
      factor <= 0
    ) {
      return;
    }
    this.setProportionalRadius(this.proportionalRadius * factor);
  }

  /**
   * Recompute falloff for a modal element gesture while keeping its original
   * base-space positions and its single undo transaction.
   */
  private reweightModalElement(): void {
    const element = this.modalTransform?.element;
    if (!element) {
      return;
    }
    for (let index = 0; index < element.vertices.length; index += 1) {
      element.node.mesh.setVertexPosition(
        element.vertices[index],
        element.before[index]
      );
    }
    const proportional = this.proportionalVertexPlan(
      element.node,
      element.selectedVertices
    );
    if (!proportional) {
      return;
    }
    element.vertices = proportional.vertices;
    element.before = proportional.before;
    element.weights = proportional.weights;
  }

  /** Choose the distance falloff used by proportional transforms. */
  setProportionalFalloff(falloff: ProportionalFalloff): void {
    if (this.proportionalFalloff === falloff) {
      return;
    }
    this.proportionalFalloff = falloff;
    this.publish();
  }

  /** Whether proportional distance follows mesh edges or straight-line space. */
  setProportionalConnectedOnly(enabled: boolean): void {
    if (this.proportionalConnectedOnly === enabled) {
      return;
    }
    this.proportionalConnectedOnly = enabled;
    this.publish();
  }

  private worldMatrixForNode(node: MeshNode): Matrix4 {
    const parent =
      node.parentId !== null ? this.document.getGroup(node.parentId) : null;
    return parent
      ? transformMatrix(parent.transform).multiply(
          transformMatrix(node.transform)
        )
      : transformMatrix(node.transform);
  }

  /** Capture the selected and falloff-weighted vertices for one gesture. */
  private proportionalVertexPlan(
    node: MeshNode,
    selectedVertices: readonly number[]
  ): ProportionalVertexPlan | null {
    if (!this.proportionalEditing || selectedVertices.length === 0) {
      return null;
    }
    const influence: ProportionalInfluence = proportionalInfluence(
      node.mesh,
      selectedVertices,
      this.proportionalRadius,
      this.proportionalFalloff,
      this.proportionalConnectedOnly,
      this.worldMatrixForNode(node)
    );
    return {
      vertices: influence.vertices,
      before: influence.vertices.map((vertex) =>
        node.mesh.getVertexPosition(vertex)
      ),
      weights: influence.weights
    };
  }

  /** Switch the viewport camera projection without changing its framing. */
  setProjectionMode(mode: 'perspective' | 'orthographic'): void {
    if (this.projectionMode === mode) {
      return;
    }
    this.projectionMode = mode;
    this.renderer.setProjectionMode(mode);
    this.publish();
  }

  /** Toggle perspective/orthographic projection. */
  toggleProjectionMode(): void {
    this.setProjectionMode(
      this.projectionMode === 'perspective' ? 'orthographic' : 'perspective'
    );
  }

  setSnapEnabled(enabled: boolean): void {
    if (this.snapEnabled === enabled) {
      return;
    }
    this.snapEnabled = enabled;
    if (!enabled) {
      this.clearSnapMarker();
    }
    this.publish();
  }

  /** Enable or disable geometry target snapping independently of the master. */
  setGeometrySnapEnabled(enabled: boolean): void {
    if (this.geometrySnapEnabled === enabled) {
      return;
    }
    this.geometrySnapEnabled = enabled;
    this.publish();
  }

  /** Select which geometry target the snap engine prefers. */
  setGeometrySnapTarget(target: GeometrySnapTarget): void {
    if (this.geometrySnapTarget === target) {
      return;
    }
    this.geometrySnapTarget = target;
    this.publish();
  }

  setSnapStep(step: number): void {
    if (!Number.isFinite(step) || step <= 0 || step === this.snapStep) {
      return;
    }
    this.snapStep = step;
    this.publish();
  }

  /** Change normalized UV translation/scale snapping. */
  setUvSnapStep(step: number): void {
    if (!Number.isFinite(step) || step <= 0 || step === this.uvSnapStep) {
      return;
    }
    this.uvSnapStep = step;
    this.publish();
  }

  /** Change the scale-factor snap increment. */
  setScaleSnapStep(step: number): void {
    if (!Number.isFinite(step) || step <= 0 || step === this.scaleSnapStep) {
      return;
    }
    this.scaleSnapStep = step;
    this.publish();
  }

  /** Change the rotation snap angle in degrees. */
  setRotationSnapStep(step: number): void {
    if (!Number.isFinite(step) || step <= 0 || step === this.rotationSnapStep) {
      return;
    }
    this.rotationSnapStep = step;
    this.publish();
  }

  setAxisLock(axis: AxisLock): void {
    if (this.selection.mode !== 'vertex' || this.selection.count !== 1) {
      return;
    }
    if (this.axisLock === axis) {
      return;
    }
    this.axisLock = axis;
    this.publish();
  }

  private toggleAxisLock(axis: 'x' | 'y' | 'z'): void {
    this.setAxisLock(this.axisLock === axis ? null : axis);
  }

  setLassoMode(enabled: boolean): void {
    if (this.lassoMode === enabled) {
      return;
    }
    this.lassoMode = enabled;
    this.lassoPath = [];
    if (enabled && this.transformMode !== 'select') {
      this.transformMode = 'select';
      this.syncScene();
    }
    this.publish();
  }

  private beginLasso(x: number, y: number): boolean {
    const node = this.getActiveNode();
    if (!this.lassoMode || !node || node.reference) {
      return false;
    }
    this.lassoSelectionBefore = this.captureSelection();
    this.lassoPath = [[x, y]];
    this.publish();
    return true;
  }

  private moveLasso(x: number, y: number): void {
    if (this.lassoPath.length === 0 || this.lassoPath.length > 512) {
      return;
    }
    const previous = this.lassoPath[this.lassoPath.length - 1];
    if (Math.hypot(x - previous[0], y - previous[1]) >= 1) {
      this.lassoPath.push([x, y]);
      this.publish();
    }
  }

  /** Map evaluated render indices from the active view back to base elements. */
  private mapDisplaySelectionToBase(
    selected: readonly number[]
  ): readonly number[] {
    const node = this.getActiveNode();
    if (!node) {
      return selected;
    }
    const evaluated = this.displayEvaluation(node);
    const provenance = evaluated.provenance;
    if (!evaluated.modifiersActive || !provenance) {
      return selected;
    }
    const map =
      this.selection.mode === 'vertex'
        ? provenance.vertexBase
        : this.selection.mode === 'edge'
          ? provenance.edgeBase
          : provenance.faceBase;
    const mapped = new Set<number>();
    for (const index of selected) {
      const base = map[index] ?? -1;
      if (base >= 0) {
        mapped.add(base);
      }
    }
    return Array.from(mapped);
  }

  private endLasso(x: number, y: number): void {
    if (this.lassoPath.length === 0) {
      return;
    }
    const path = this.lassoPath;
    this.lassoPath = [];
    if (path.length < 3) {
      const node = this.getActiveNode();
      if (node) {
        this.selectEvaluatedElementAt(
          x,
          y,
          this.selectionCombineMode,
          node
        );
      }
      this.recordSelection(this.lassoSelectionBefore, 'Select element');
      this.lassoSelectionBefore = null;
      this.publish();
      return;
    }
    const selected = this.mapDisplaySelectionToBase(
      this.renderer.lassoSelect(
        this.selection.mode,
        path.map(([x, y]) => ({ x, y }))
      )
    );
    if (this.selectionCombineMode === 'subtract') {
      const remaining = new Set(this.selection.values());
      for (const index of selected) {
        remaining.delete(index);
      }
      this.selection.setValues(Array.from(remaining));
    } else if (this.selectionCombineMode === 'add') {
      const union = new Set(this.selection.values());
      for (const index of selected) {
        union.add(index);
      }
      this.selection.setValues(Array.from(union));
    } else {
      this.selection.setValues(selected);
    }
    this.syncScene();
    this.publish();
    this.recordSelection(this.lassoSelectionBefore, 'Select lasso');
    this.lassoSelectionBefore = null;
  }

  private cancelLasso(): void {
    if (this.lassoPath.length === 0) {
      return;
    }
    this.lassoPath = [];
    this.lassoSelectionBefore = null;
    this.publish();
  }

  private captureSelection(): SelectionSnapshot | null {
    const node = this.getActiveNode();
    if (!node) {
      return null;
    }
    return {
      nodeId: node.id,
      mode: this.selection.mode,
      values: [...this.selection.values()],
      uvMode: this.uvSelectionMode,
      uvValues: [...this.uvSelection].sort((a, b) => a - b)
    };
  }

  private recordSelection(
    before: SelectionSnapshot | null,
    label: string
  ): void {
    const after = this.captureSelection();
    if (!before || !after || selectionSnapshotsEqual(before, after)) {
      return;
    }
    this.history.execute(
      new SelectionCommand(
        (snapshot) => this.restoreSelection(snapshot),
        before,
        after,
        label
      )
    );
  }

  private restoreSelection(snapshot: SelectionSnapshot): void {
    const node = this.document.getNode(snapshot.nodeId);
    if (!node) {
      return;
    }
    this.activeGroupId = null;
    this.activeNodeId = node.id;
    this.selectedNodeIds.clear();
    this.selectedNodeIds.add(node.id);
    this.selection.setContext(node.id, snapshot.mode);
    this.selection.setValues(snapshot.values);
    this.syncPaintTextureToActiveNode();
    this.uvSelectionMode = snapshot.uvMode;
    this.uvSelection.clear();
    for (const corner of snapshot.uvValues) {
      this.uvSelection.add(corner);
    }
    this.uvActiveChart = null;
    this.lastUvSourceSignature = this.uvSourceSignature();
    if (this.workspace === 'paint') {
      this.initializePaintSelectionFromCurrentSelection();
    }
    this.syncScene();
    this.publish();
  }

  /** Switch between Pencil-first navigation and mouse-like finger editing. */
  setPencilMode(enabled: boolean): void {
    this.pencilMode = enabled;
    this.publish();
  }

  setTransformMode(mode: TransformMode): void {
    if (this.transformMode === mode) {
      return;
    }
    if (this.gizmoDrag) {
      this.cancelToolPointer();
    }
    this.transformMode = mode;
    this.syncScene();
    this.publish();
  }

  /** Reset to a new Untitled document with a default cube. */
  newProject(): void {
    if (this.fileBusy) {
      return;
    }
    if (this.imagePlacement) {
      this.cancelImagePlacement();
    }
    if (this.shapeEdit) {
      this.cancelShapeEdit();
    }
    if (this.meshPoseEdit) {
      this.cancelMeshPoseEdit();
    }
    if (this.modalTransform) {
      this.cancelModalTransform();
    }
    this.cancelToolPointer();
    this.cancelUvPaint();
    this.cancelTexturePaint();
    this.cancelProjectionPaint();
    this.disposePaintSelection();
    this.clearPaintCloneSource(false);
    this.paintSelectionMode = null;
    this.paintSelectionOverlayCache = null;
    this.surfaceCursor = null;
    this.projectionPreview = null;
    this.armedAction = null;
    this.lastLoopCut = null;
    this.renderer.setActionPreviewLine(null);
    this.cancelLasso();
    this.lassoMode = false;
    this.transformMode = 'select';
    this.axisLock = null;
    this.renderer.clearAllTextureMaterials();
    this.textureLibrary.reset(512);
    const fresh = SceneDocument.createDefault(
      'cube',
      this.textureLibrary.activeAssetId
    );
    this.document.replaceNodes(fresh.nodes);
    this.document.replaceGroups([]);
    this.document.replaceLights(fresh.lights);
    this.document.replaceCameras(fresh.cameras);
    this.document.replaceAnimation(fresh.animation);
    this.document.annotations.clear();
    this.refreshMotionLocks();
    this.stopAnimationLoop();
    this.deformPreview = null;
    this.animationFrame = 0;
    this.animationPose.clear();
    this.animationLoop = true;
    this.animationAutoKey = false;
    this.transformKeyingChannels = [...TRANSFORM_CHANNELS];
    this.document.ambientColor = fresh.ambientColor;
    this.document.ambientIntensity = fresh.ambientIntensity;
    this.document.ambientOcclusion = { ...fresh.ambientOcclusion };
    this.document.fog = { ...fresh.fog };
    this.document.background = { ...fresh.background };
    this.projectName = 'Untitled';
    this.lengthUnit = DEFAULT_LENGTH_UNIT;
    this.pendingObjImportFile = null;
    this.activeGroupId = null;
    this.subdivisionResultView = false;
    this.activeLightId = this.document.lights[0]?.id ?? null;
    this.activeCameraId = this.document.cameras[0]?.id ?? null;
    this.activeNodeId = this.document.nodes[0]?.id ?? null;
    this.selectedNodeIds.clear();
    if (this.activeNodeId) {
      this.selectedNodeIds.add(this.activeNodeId);
    }
    this.selection.clear();
    this.selection.setContext(this.activeNodeId, 'vertex');
    this.uvOpen = false;
    this.paneMaximized = false;
    this.workspacePaneHidden = false;
    this.uvPaintMode = false;
    this.activeEditor = '3d';
    this.workspace = 'model';
    this.workspaceShading = { ...DEFAULT_WORKSPACE_SHADING };
    this.ps1Snap = false;
    this.ps1Affine = false;
    this.renderEffects = [];
    this.ps1PreviousShading = null;
    this.ps1PreviousRenderShading = null;
    this.timelineVisible = false;
    this.shading = this.workspaceShading.model;
    this.renderer.setShadingMode(this.shading);
    this.renderer.setPs1Options(false, false);
    this.renderer.setGridVisible(true);
    this.renderer.setSeamOverlayVisible(false);
    this.uvSelection.clear();
    this.uvPins.clear();
    this.uvActiveChart = null;
    this.uvSelectionMode = 'vertex';
    this.uvTransformMode = 'move';
    this.uvZoom = 1;
    this.uvPanX = 0;
    this.uvPanY = 0;
    this.uvError = null;
    this.pixelArtMode = false;
    this.uvRevision += 1;
    this.pendingRecovery = null;
    this.recoveryAvailable = false;
    this.recoveryUpdatedAt = null;
    this.recovered = false;
    this.projectError = null;
    this.history.clear();
    this.syncScene();
    this.renderer.refreshTexture();
    this.renderer.resetCameraOrientation();
    this.renderer.frameActiveNode();
    this.publish();
    void this.autosave.clear().then(() => this.initializePersistence());
  }

  /** Expand the active editor/render pane over the viewport and Inspector. */
  setPaneMaximized(enabled: boolean): void {
    if (
      enabled &&
      (this.workspacePaneHidden ||
        (!this.uvOpen && this.workspace !== 'render'))
    ) {
      return;
    }
    if (this.paneMaximized === enabled) {
      return;
    }
    this.paneMaximized = enabled;
    this.publish();
    // The 3D stage is removed from layout while maximized; re-measure after
    // Svelte restores it so the canvas returns at the correct aspect.
    requestAnimationFrame(() => this.renderer.refreshViewport());
  }

  /** Toggle the active pane between split and maximized layout. */
  togglePaneMaximized(): void {
    this.setPaneMaximized(!this.paneMaximized);
  }

  /**
   * Collapse or restore the active workspace pane without changing workspace.
   *
   * The pane stays logically available, so the Panes menu and the pane chrome
   * can restore it without reopening an editor or rebuilding the workspace.
   */
  setWorkspacePaneHidden(hidden: boolean): void {
    if (this.workspacePaneHidden === hidden) {
      return;
    }
    this.workspacePaneHidden = hidden;
    if (hidden) {
      this.paneMaximized = false;
    }
    this.publish();
    requestAnimationFrame(() => this.renderer.refreshViewport());
  }

  /** Open or close the UV editing split. */
  toggleUvView(): void {
    if (this.uvOpen) {
      this.closeUvView();
    } else {
      this.openUvView();
    }
  }

  /** Re-measure and repaint after the native window returns to the foreground. */
  resumeFromBackground(): void {
    this.pruneExpiredToasts();
    this.renderer.recoverContext();
    this.renderer.refreshTexture();
    this.uvRevision += 1;
    this.renderPreviewRevision += 1;
    this.syncScene();
    this.publish();
  }

  /** Switch Model, Light, UV, and Paint without duplicating open/close logic. */
  setWorkspace(
    workspace: 'model' | 'light' | 'uv' | 'paint' | 'animation' | 'render'
  ): void {
    if (
      (workspace === 'uv' || workspace === 'paint') &&
      this.getActiveNode()?.rig
    ) {
      this.notify(
        'warning',
        'Select a mesh object',
        'Rigged assets are render-only and have no editable UVs or paint surface.'
      );
      return;
    }
    if (workspace !== this.workspace) {
      this.workspacePaneHidden = false;
    }
    const currentPane = this.uvOpen
      ? 'editor'
      : this.workspace === 'render'
        ? 'render'
        : null;
    const nextPane =
      workspace === 'uv' || workspace === 'paint'
        ? 'editor'
        : workspace === 'render'
          ? 'render'
          : null;
    if (currentPane !== nextPane) {
      this.paneMaximized = false;
    }
    if (workspace !== 'paint') {
      this.paintEyedropper = false;
      this.paintSelectionMode = null;
      this.paintScreenSelection = null;
      this.paintProjectionCursor = null;
      if (this.imagePlacement) {
        this.cancelImagePlacement();
      }
    }
    this.paintWireCache = null;
    this.paintSelectionOverlayCache = null;
    if (this.shapeEdit) {
      this.cancelShapeEdit();
    }
    if (this.meshPoseEdit) {
      this.cancelMeshPoseEdit();
    }
    if (workspace === 'uv' || workspace === 'paint') {
      this.clearAnimationPose();
    }
    if (workspace !== 'paint') {
      this.cancelProjectionPaint();
      this.surfaceCursor = null;
      this.projectionPreview = null;
    }
    this.renderer.setGridVisible(true);
    if (workspace !== 'model' && workspace !== 'animation') {
      const active = this.getActiveNode();
      if (active?.reference) {
        const fallback = this.document.nodes.find((node) => !node.reference);
        this.activeNodeId = fallback?.id ?? null;
        this.selectedNodeIds.clear();
        if (fallback) {
          this.selectedNodeIds.add(fallback.id);
        }
        this.selection.setContext(this.activeNodeId, this.selection.mode);
      }
    }
    if (this.annotationStroke) {
      this.annotationStroke = null;
    }
    this.workspace = workspace;
    this.deformPreview = null;
    this.applyWorkspaceTransformValueSpace(workspace);
    this.syncPaintTextureToActiveNode();
    if (workspace !== 'animation') {
      this.pauseAnimation();
    }
    if (
      workspace === 'model' ||
      workspace === 'light' ||
      workspace === 'animation' ||
      workspace === 'render'
    ) {
      this.activeEditor = '3d';
      if (this.uvOpen) {
        this.closeUvView();
      } else if (this.uvPaintMode) {
        this.uvPaintMode = false;
        this.renderer.setSeamOverlayVisible(false);
        this.syncScene();
      }
      if (workspace === 'light' && this.activeLightId === null) {
        this.activeLightId = this.document.lights[0]?.id ?? null;
      }
      // closeUvView() resets the workspace to Model; restore the requested
      // workspace after closing a pane that was open on entry.
      this.workspace = workspace;
      if (workspace === 'light' || workspace === 'render') {
        // The shared clip timeline is an explicit inspection surface outside
        // Animate. Do not carry a previous workspace's timeline toggle into a
        // fresh Light/Render entry.
        this.timelineVisible = false;
      }
      this.applyWorkspaceShading(workspace);
      this.syncScene();
      if (workspace === 'light') {
        this.renderer.frameLightWorkspace();
      }
      if (workspace === 'render') {
        this.renderCameraView = false;
        const camera = this.getActiveCamera();
        if (camera) {
          this.renderer.frameCameraView(camera.position, camera.target);
        }
      }
      if (
        workspace === 'animation' ||
        workspace === 'render' ||
        workspace === 'light'
      ) {
        this.applyAnimationPose();
      } else {
        this.clearAnimationPose();
      }
      this.publish();
      return;
    }
    if (!this.uvOpen) {
      this.openUvView();
    }
    this.workspace = workspace;
    this.applyWorkspaceTransformValueSpace(workspace);
    this.syncPaintTextureToActiveNode();
    this.applyWorkspaceShading(workspace);
    const paint = workspace === 'paint';
    if (!paint && this.uvPaintMode) {
      this.cancelTexturePaint();
    }
    this.activeEditor = paint ? 'paint' : 'uv';
    if (paint) {
      this.lassoMode = false;
      this.validatePaintSelectionContext();
      this.initializePaintSelectionFromCurrentSelection();
    }
    if (this.uvPaintMode !== paint) {
      this.uvPaintMode = paint;
      this.uvRevision += 1;
      this.publish();
    }
    this.renderer.setSeamOverlayVisible(!paint);
    this.syncScene();
    this.publish();
  }

  /** Restore the shading choice remembered for a workspace. */
  private applyWorkspaceShading(workspace: Workspace): void {
    const shading = this.workspaceShading[workspace];
    if (this.shading === shading) {
      return;
    }
    this.shading = shading;
    this.renderer.setShadingMode(shading);
  }

  /** Restore the transform value-space choice for one workspace. */
  private applyWorkspaceTransformValueSpace(workspace: Workspace): void {
    this.transformValueSpace = this.workspaceTransformValueSpace[workspace];
  }

  private openUvView(): void {
    this.paintWireCache = null;
    if (this.modalTransform) {
      this.cancelModalTransform();
    }
    if (this.actionDrag) {
      this.cancelActionGesture();
    } else {
      this.armedAction = null;
      this.renderer.setActionPreviewLine(null);
    }
    this.uvOpen = true;
    this.paneMaximized = false;
    this.workspacePaneHidden = false;
    this.workspace = 'uv';
    this.applyWorkspaceShading('uv');
    this.activeEditor = 'uv';
    this.uvZoom = 1;
    this.uvPanX = 0;
    this.uvPanY = 0;
    this.uvBaseProjection = null;
    this.uvBaseNodeId = null;
    this.uvError = null;
    this.uvSelection.clear();
    this.uvSelectionMode = this.selection.mode;
    this.uvPins.clear();
    this.uvActiveChart = null;
    this.lastUvSourceSignature = '';
    this.uvRevision += 1;
    this.renderer.setSeamOverlayVisible(true);
    this.syncUvSelectionIfChanged();
    this.syncScene();
    this.publish();
  }

  private closeUvView(): void {
    this.paintWireCache = null;
    this.cancelUvDrag();
    this.cancelTexturePaint();
    this.uvOpen = false;
    this.paneMaximized = false;
    this.workspacePaneHidden = false;
    this.workspace = 'model';
    this.applyWorkspaceShading('model');
    this.activeEditor = '3d';
    this.uvPaintMode = false;
    this.uvActiveChart = null;
    this.uvBaseProjection = null;
    this.uvBaseNodeId = null;
    this.renderer.setSeamOverlayVisible(false);
    this.uvRevision += 1;
    this.syncScene();
    this.publish();
  }

  /** Change the UV pane between the bottom split and the side-by-side layout. */
  setUvLayout(layout: 'bottom' | 'side'): void {
    if (this.uvLayout === layout) {
      return;
    }
    this.uvLayout = layout;
    this.uvRevision += 1;
    this.publish();
  }

  toggleUvLayout(): void {
    this.setUvLayout(this.uvLayout === 'bottom' ? 'side' : 'bottom');
  }

  /** Zoom the UV canvas around a canvas-local anchor. */
  zoomUv(
    factor: number,
    width: number,
    height: number,
    anchorX = width / 2,
    anchorY = height / 2
  ): void {
    const node = this.getActiveNode();
    if (!node || !this.uvOpen || width <= 0 || height <= 0) {
      return;
    }
    const nextZoom = Math.min(16, Math.max(0.25, this.uvZoom * factor));
    const current = this.uvProjection(node.mesh, width, height);
    const base = this.ensureUvProjectionBase(node.mesh, width, height);
    const u = (anchorX - current.offsetX) / current.scale;
    const v =
      (height - current.offsetY - anchorY) / current.scale;
    const nextScale = base.scale * nextZoom;
    this.uvZoom = nextZoom;
    this.uvPanX = anchorX - u * nextScale - base.offsetX;
    this.uvPanY = height - anchorY - v * nextScale - base.offsetY;
    this.uvRevision += 1;
    this.publish();
  }

  /** Pan the UV view in canvas pixels. */
  panUv(dx: number, dy: number): void {
    if (!Number.isFinite(dx) || !Number.isFinite(dy)) {
      return;
    }
    this.uvPanX += dx;
    this.uvPanY -= dy;
    this.uvRevision += 1;
    this.publish();
  }

  /** Fit the complete UV layout again. */
  resetUvView(): void {
    const node = this.getActiveNode();
    this.uvZoom = 1;
    this.uvPanX = 0;
    this.uvPanY = 0;
    this.uvBaseProjection =
      node && this.uvCanvasWidth > 0 && this.uvCanvasHeight > 0
        ? fitUvProjection(
            node.mesh,
            this.uvCanvasWidth,
            this.uvCanvasHeight,
            24,
            this.pixelArtMode
          )
        : null;
    this.uvBaseNodeId = node?.id ?? null;
    this.uvRevision += 1;
    this.publish();
  }

  private uvViewState(): { zoom: number; panX: number; panY: number } {
    return {
      zoom: this.uvZoom,
      panX: this.uvPanX,
      panY: this.uvPanY
    };
  }

  private ensureUvProjectionBase(
    mesh: HalfEdgeMesh,
    width: number,
    height: number
  ): UvProjectionBase {
    const nodeId = this.getActiveNode()?.id ?? null;
    let base = this.uvBaseProjection;
    if (
      !base ||
      base.width !== width ||
      base.height !== height ||
      this.uvBaseNodeId !== nodeId
    ) {
      base = fitUvProjection(mesh, width, height, 24, this.pixelArtMode);
      this.uvBaseProjection = base;
      this.uvBaseNodeId = nodeId;
    }
    this.uvCanvasWidth = width;
    this.uvCanvasHeight = height;
    return base;
  }

  private uvProjection(
    mesh: HalfEdgeMesh,
    width: number,
    height: number
  ): UvProjection {
    return applyUvView(
      this.ensureUvProjectionBase(mesh, width, height),
      this.uvViewState()
    );
  }

  /** Set the fraction of the viewport occupied by the UV pane. */
  setUvSplit(fraction: number): void {
    const clamped = Math.min(0.65, Math.max(0.25, fraction));
    if (Math.abs(clamped - this.uvSplit) < 1e-4) {
      return;
    }
    this.uvSplit = clamped;
    this.publish();
  }

  /** Toggle fine UV pointer transforms for touch and precise dragging. */
  setUvFineMode(enabled: boolean): void {
    if (this.uvFineMode === enabled) {
      return;
    }
    this.uvFineMode = enabled;
    this.publish();
  }

  /** Toggle the U/V constraint used by UV drags. */
  setUvAxisLock(axis: 'u' | 'v'): void {
    this.uvAxisLock = this.uvAxisLock === axis ? null : axis;
    this.publish();
  }

  /** Switch direct UV transforms between move, rotate, and scale. */
  setUvTransformMode(mode: UvTransformMode): void {
    this.uvTransformMode = mode;
    this.publish();
  }

  /** Change the UV selection granularity without discarding selected corners. */
  setUvSelectionMode(mode: UvSelectionMode): void {
    this.uvPendingClick = null;
    if (this.uvSelectionMode === mode) {
      return;
    }
    this.uvSelectionMode = mode;
    this.uvRevision += 1;
    this.publish();
  }

  /** Keep direct UV transforms inside the 0–1 texture square. */
  setUvClampMode(enabled: boolean): void {
    if (this.uvClampMode === enabled) {
      return;
    }
    this.uvClampMode = enabled;
    this.publish();
  }

  /** Whether the active mesh can bake its local transform into rest data. */
  private canApplyTransforms(): boolean {
    const node = this.getActiveNode();
    return node !== null && !node.reference && !node.motionTracked;
  }

  /** UI explanation for why Apply transforms is unavailable. */
  private applyTransformsBlockedReason(): string {
    const node = this.getActiveNode();
    if (!node) {
      return '';
    }
    if (node.reference) {
      return 'Reference planes use placement transforms, not mesh transforms.';
    }
    if (node.motionTracked) {
      return 'Remove Mesh Motion tracks before applying transforms.';
    }
    return '';
  }

  /**
   * Bake the active mesh node's local position, rotation, and scale into the
   * editable mesh and shape keys, then reset the node transform to identity.
   */
  applyAllTransforms(): void {
    const node = this.getActiveNode();
    if (!node || !this.canApplyTransforms()) {
      return;
    }
    const beforeMesh = node.mesh;
    const beforeTransform = this.cloneTransform(node.transform);
    const baked = bakeNodeTransform(
      beforeMesh,
      beforeTransform,
      node.shapeKeys
    );
    for (const peer of [node, ...node.linkedNodes]) {
      this.customTransformPivots.delete(peer.id);
    }
    this.history.execute(
      new ApplyNodeTransformsCommand(
        node,
        beforeMesh,
        baked.mesh,
        beforeTransform,
        identityTransform(),
        baked.shapeKeys
      )
    );
    this.lastLoopCut = null;
    this.uvBaseProjection = null;
    this.publish();
  }

  /** Toggle the optional pixel-art UV layout workflow. */
  setPixelArtMode(enabled: boolean): void {
    if (this.pixelArtMode === enabled) {
      return;
    }
    this.pixelArtMode = enabled;
    this.uvBaseProjection = null;
    this.uvRevision += 1;
    this.publish();
  }

  /** Relax all chart interiors while preserving seams and boundaries. */
  relaxPixelUv(): void {
    const node = this.getActiveNode();
    if (!node) {
      return;
    }
    try {
      const charts = extractUvCharts(node.mesh);
      const before = node.mesh.heUv.slice();
      const after = relaxUvCharts(node.mesh, charts, before);
      this.history.execute(
        new ReplaceUvCommand(node.mesh, node.id, before, after)
      );
      this.uvError = null;
      this.uvBaseProjection = null;
      this.uvRevision += 1;
      this.publish();
    } catch (error) {
      this.uvError =
        error instanceof PixelLayoutError
          ? error.message
          : this.errorMessage(error);
      this.publish();
    }
  }

  /** Pack every chart into uniform pixel cells on the active texture grid. */
  packPixelUv(): void {
    const node = this.getActiveNode();
    if (!node) {
      return;
    }
    const textureId = this.effectiveNodeTextureId(node) ?? node.textureId;
    const texture = this.textureLibrary.get(textureId);
    if (!texture) {
      this.uvError = 'Assign a texture to this object before using pixel-art UV layout.';
      this.uvRevision += 1;
      this.publish();
      return;
    }
    try {
      const charts = extractUvCharts(node.mesh);
      const before = node.mesh.heUv.slice();
      const after = packUvChartsToPixelGrid(node.mesh, charts, before, {
        textureWidth: texture.width,
        textureHeight: texture.height,
      });
      this.history.execute(
        new ReplaceUvCommand(node.mesh, node.id, before, after)
      );
      this.uvError = null;
      this.uvBaseProjection = null;
      this.uvRevision += 1;
      this.publish();
    } catch (error) {
      this.uvError =
        error instanceof PixelLayoutError
          ? error.message
          : this.errorMessage(error);
      this.publish();
    }
  }

  /** Apply a UV lasso to the current entity mode. */
  selectUvLasso(
    points: readonly { x: number; y: number }[],
    additive: boolean,
    width: number,
    height: number
  ): void {
    const before = this.captureSelection();
    const node = this.getActiveNode();
    if (!node || !this.uvOpen || points.length < 3 || width <= 0 || height <= 0) {
      return;
    }
    const actualProjection = this.uvProjection(node.mesh, width, height);
    const topology = buildUvTopology(node.mesh);
    const selected = selectUvCornersInPolygon(
      node.mesh,
      topology,
      this.uvSelectionMode,
      points,
      actualProjection
    );
    const combine: SelectionCombineMode = additive
      ? 'add'
      : this.selectionCombineMode;
    if (combine === 'subtract') {
      for (const corner of selected) {
        this.uvSelection.delete(corner);
      }
    } else if (combine === 'add') {
      for (const corner of selected) {
        this.uvSelection.add(corner);
      }
    } else {
      this.uvSelection.clear();
      for (const corner of selected) {
        this.uvSelection.add(corner);
      }
    }
    this.uvRevision += 1;
    this.linkUvSelectionTo3d();
    this.publish();
    this.recordSelection(before, 'Select UV lasso');
  }

  /**
   * Pick the current UV entity mode at panel-local coordinates.
   *
   * A click on an already-selected entity preserves that selection so the same
   * pointer gesture can begin a move. Additive picks toggle the whole entity.
   */
  pickUvElement(
    x: number,
    y: number,
    width: number,
    height: number,
    additive: boolean
  ): boolean {
    const before = this.captureSelection();
    this.uvPendingClick = null;
    const result = this.pickUvElementInternal(
      x,
      y,
      width,
      height,
      additive,
      before
    );
    const pending = this.uvPendingClick;
    this.recordSelection(before, 'Select UV element');
    if (pending) {
      this.uvPendingClick = pending;
    }
    return result;
  }

  private pickUvElementInternal(
    x: number,
    y: number,
    width: number,
    height: number,
    additive: boolean,
    before: SelectionSnapshot | null
  ): boolean {
    const node = this.getActiveNode();
    if (!node) {
      return false;
    }
    const projection = this.uvProjection(node.mesh, width, height);
    const topology = buildUvTopology(node.mesh);
    const hit = pickUvEntity(
      node.mesh,
      topology,
      this.uvSelectionMode,
      x,
      y,
      projection
    );
    if (!hit) {
      this.uvPendingClick = null;
      return false;
    }
    this.uvActiveChart = hit.chart;
    const selectionHit = hit.corners.some((corner) =>
      this.uvSelection.has(corner)
    );
    const combine: SelectionCombineMode = additive
      ? 'add'
      : this.selectionCombineMode;
    // Pointer-down on an existing selection must not mutate it: it can become
    // a drag. The click/toggle decision waits for pointer-up without motion.
    if (selectionHit) {
      const pending = {
        corners: [...hit.corners],
        before,
        startX: x,
        startY: y,
        chart: hit.chart,
        action:
          (combine === 'add' || combine === 'subtract'
            ? 'remove'
            : 'replace') as 'replace' | 'remove'
      };
      this.uvRevision += 1;
      this.linkUvSelectionTo3d();
      this.publish();
      // Publish may synchronize the 3D selection into the UV set. Restore the
      // deferred click after that sync so the click is resolved on pointer-up.
      this.uvPendingClick = pending;
      return true;
    }
    if (combine === 'subtract') {
      // Subtracting an unselected element is a no-op; do not start a drag on
      // an unrelated existing selection.
      this.uvRevision += 1;
      this.publish();
      return false;
    }
    if (combine === 'add') {
      for (const corner of hit.corners) {
        this.uvSelection.add(corner);
      }
    } else {
      this.uvSelection.clear();
      for (const corner of hit.corners) {
        this.uvSelection.add(corner);
      }
    }
    this.uvRevision += 1;
    this.linkUvSelectionTo3d();
    this.publish();
    return true;
  }

  /** Move the one selected vertex to an exact object-space position. */
  setSelectedVertexPosition(position: Vec3): void {
    const node = this.getActiveNode();
    if (!node || this.selection.mode !== 'vertex') {
      return;
    }
    const values = this.selection.values();
    if (values.length !== 1) {
      return;
    }
    const vertex = values[0];
    const before = node.mesh.getVertexPosition(vertex);
    if (
      Math.abs(before[0] - position[0]) < 1e-9 &&
      Math.abs(before[1] - position[1]) < 1e-9 &&
      Math.abs(before[2] - position[2]) < 1e-9
    ) {
      return;
    }
    this.history.execute(
      new MoveVertexCommand(node.mesh, vertex, before, position, node.id, node)
    );
  }

  /** Select every element in the current 3D mode on the active node. */
  selectAll3d(): void {
    const before = this.captureSelection();
    const node = this.getActiveNode();
    if (!node) {
      return;
    }
    const count =
      this.selection.mode === 'vertex'
        ? node.mesh.vertexCount
        : this.selection.mode === 'edge'
          ? node.mesh.edgeCount
          : node.mesh.faceCount;
    const values = Array.from({ length: count }, (_, index) => index);
    this.selection.setValues(values);
    this.syncScene();
    this.publish();
    this.recordSelection(before, 'Select all elements');
  }

  /** Clear UV selection for a crisp empty-space click, not a pan. */
  clearUvSelectionOnClick(): void {
    if (this.uvSelection.size === 0) {
      return;
    }
    const before = this.captureSelection();
    this.uvSelection.clear();
    this.uvActiveChart = null;
    this.uvRevision += 1;
    this.linkUvSelectionTo3d();
    this.publish();
    this.recordSelection(before, 'Clear UV selection');
  }

  /** Select every UV corner on the active node. */
  selectAllUv(): void {
    this.uvPendingClick = null;
    const before = this.captureSelection();
    const node = this.getActiveNode();
    if (!node || !this.uvOpen) {
      return;
    }
    for (let corner = 0; corner < node.mesh.halfEdgeCount; corner += 1) {
      this.uvSelection.add(corner);
    }
    this.uvRevision += 1;
    this.linkUvSelectionTo3d();
    this.publish();
    this.recordSelection(before, 'Select all UV corners');
  }

  /** Cmd/Ctrl+A selects in the active workspace. */
  selectAll(): void {
    this.selectAllActive();
  }

  /**
   * Similarity-stack two fully selected UV islands.
   *
   * The active (last picked) island is the reference and stays put; the other
   * island is translated, rotated, and uniformly scaled onto it. Both charts
   * must pass the topology signature check first.
   */
  stackUvIslands(mirror = false): void {
    const node = this.getActiveNode();
    if (!node || !this.uvOpen) {
      return;
    }
    const topology = buildUvTopology(node.mesh);
    const selectedCharts = topology.charts
      .map((_, index) => index)
      .filter((index) => {
        const corners = topology.chartCorners[index];
        return (
          corners.length > 0 &&
          corners.every((corner) => this.uvSelection.has(corner))
        );
      });
    if (selectedCharts.length !== 2) {
      this.uvError =
        'Select exactly two complete UV islands with Island mode and Multi.';
      this.uvRevision += 1;
      this.publish();
      return;
    }
    const reference =
      this.uvActiveChart !== null &&
      selectedCharts.includes(this.uvActiveChart)
        ? this.uvActiveChart
        : selectedCharts[1];
    const moving =
      selectedCharts[0] === reference
        ? selectedCharts[1]
        : selectedCharts[0];
    if (!sameUvTopology(topology, reference, moving)) {
      this.uvError =
        'The selected UV islands do not share the same topology.';
      this.uvRevision += 1;
      this.publish();
      return;
    }
    const alignment = copyUvChart(
      node.mesh,
      topology,
      reference,
      moving,
      mirror ? 'mirror' : 'direct'
    );
    if (!alignment) {
      this.uvError = mirror
        ? 'The selected UV islands could not be matched as mirrored charts.'
        : 'The selected UV islands could not be mapped one-to-one.';
      this.uvRevision += 1;
      this.publish();
      return;
    }
    this.history.execute(
      new MoveUvCornersCommand(
        node.mesh,
        node.id,
        alignment.corners,
        alignment.before,
        alignment.after,
        'Stack UV island'
      )
    );
    this.uvError = null;
    this.uvRevision += 1;
    this.publish();
  }

  /** Stack two selected islands using a reflected correspondence. */
  mirrorStackUvIslands(): void {
    this.stackUvIslands(true);
  }

  /** Pin two selected UV corners, or clear existing pins. */
  toggleUvPins(): void {
    if (this.uvPins.size === 2) {
      this.uvPins.clear();
      this.uvRevision += 1;
      this.publish();
      return;
    }
    if (this.uvSelection.size !== 2) {
      return;
    }
    this.uvPins.clear();
    for (const corner of this.uvSelection) {
      this.uvPins.add(corner);
    }
    this.uvRevision += 1;
    this.publish();
  }

  /** Toggle the UV raster brush. */
  setUvPaintMode(enabled: boolean): void {
    this.uvPaintMode = enabled;
    this.publish();
  }

  /** Show or hide the read-only UV wireframe over the Paint texture. */
  setPaintUvOverlay(enabled: boolean): void {
    if (this.paintUvOverlay === enabled) {
      return;
    }
    this.paintUvOverlay = enabled;
    this.publish();
  }

  /** Set the fraction of the viewport occupied by the render preview pane. */
  setRenderPreviewSplit(fraction: number): void {
    const clamped = Math.min(0.65, Math.max(0.25, fraction));
    if (Math.abs(clamped - this.renderPreviewSplit) < 1e-4) {
      return;
    }
    this.renderPreviewSplit = clamped;
    this.publish();
  }

  setUvBrushColor(color: string): void {
    this.uvBrushColor = color;
    this.publish();
  }

  setUvBrushColorAlpha(alpha: number): void {
    this.uvBrushColorAlpha = Math.min(1, Math.max(0, alpha));
    this.publish();
  }

  /** Arm one-shot color sampling from the paint texture. */
  beginPaintEyedropper(target: 'primary' | 'secondary' = 'primary'): void {
    if (this.imagePlacement) {
      this.cancelImagePlacement();
    }
    this.paintEyedropperTarget = target;
    this.paintEyedropper = true;
    this.publish();
  }

  /** Cancel color sampling without changing the current color. */
  cancelPaintEyedropper(): void {
    if (!this.paintEyedropper) {
      return;
    }
    this.paintEyedropper = false;
    this.publish();
  }

  /**
   * Sample the composited texture at a canvas point and apply it to the armed
   * color slot. Returns false outside the texture or on a transparent texel.
   */
  samplePaintColorAt(
    x: number,
    y: number,
    width: number,
    height: number
  ): boolean {
    const point = paintPointToTexture(
      x,
      y,
      width,
      height,
      this.textureStack.width,
      this.textureStack.height,
      24,
      {
        zoom: this.paintZoom,
        panX: this.paintPanX,
        panY: this.paintPanY
      }
    );
    if (!point) {
      return false;
    }
    const sample = this.textureStack.sampleComposite(point.x, point.y);
    if (!sample || sample.a < 0.02) {
      return false;
    }
    const color = rgbToHex(sample.r, sample.g, sample.b);
    if (this.paintEyedropperTarget === 'secondary') {
      this.paintSecondaryColor = color;
    } else {
      this.uvBrushColor = color;
    }
    this.paintEyedropper = false;
    this.publish();
    return true;
  }

  setUvBrushSize(size: number): void {
    this.uvBrushSize = Math.min(512, Math.max(1, size));
    this.publish();
  }

  setUvBrushOpacity(opacity: number): void {
    this.uvBrushOpacity = Math.min(1, Math.max(0.01, opacity));
    this.publish();
  }

  /** Change the project's display unit without changing geometry. */
  setLengthUnit(unit: LengthUnit): void {
    if (!isLengthUnit(unit) || unit === this.lengthUnit) {
      return;
    }
    this.lengthUnit = unit;
    this.autosave.markSettingsDirty();
    this.publish();
  }

  /** Set the gutter width copied from every paint gesture in texture pixels. */
  setPaintBleedPixels(pixels: number): void {
    const normalized = Number.isFinite(pixels)
      ? Math.min(16, Math.max(0, Math.round(pixels)))
      : 2;
    if (this.paintBleedPixels === normalized) {
      return;
    }
    this.paintBleedPixels = normalized;
    this.publish();
  }

  setPaintTool(tool: PaintTool): void {
    this.paintTool = tool;
    this.paintPreset = null;
    this.paintSelectionMode = null;
    this.surfaceCursor = null;
    this.paintProjectionCursor = null;
    this.publish();
  }

  /** Snapshot-safe clone source in UV space for the Paint overlay. */
  private paintCloneSourceSnapshot(): { u: number; v: number } | null {
    const source = this.paintCloneSource;
    const asset = this.textureLibrary.active;
    if (!source || !asset) {
      return null;
    }
    return {
      u: source.x / Math.max(1, asset.width),
      v: 1 - source.y / Math.max(1, asset.height)
    };
  }

  /** Set the Clone Stamp source from a point in the Paint pane. */
  setPaintCloneSourceAtCanvas(
    x: number,
    y: number,
    width: number,
    height: number
  ): boolean {
    if (this.paintTool !== 'clone') {
      return false;
    }
    const asset = this.textureLibrary.active;
    if (!asset) {
      return false;
    }
    const point = paintPointToTexture(
      x,
      y,
      width,
      height,
      asset.width,
      asset.height,
      24,
      this.paintViewState()
    );
    if (!point) {
      return false;
    }
    return this.commitPaintCloneSource(point.x, point.y, asset);
  }

  /** Set the Clone Stamp source from a projected 3D surface hit. */
  setPaintCloneSourceFromUv(u: number, v: number): boolean {
    const asset = this.textureLibrary.active;
    if (this.paintTool !== 'clone' || !asset) {
      return false;
    }
    return this.commitPaintCloneSource(
      u * asset.width,
      (1 - v) * asset.height,
      asset
    );
  }

  /** Clear the Clone Stamp source while keeping the clone tool selected. */
  clearPaintCloneSource(publish = true): void {
    if (!this.paintCloneSource) {
      return;
    }
    this.paintCloneSource = null;
    this.paintCloneNodeId = null;
    this.paintCloneTextureId = null;
    this.paintCloneLayerId = null;
    if (publish) {
      this.publish();
    }
  }

  private commitPaintCloneSource(
    x: number,
    y: number,
    asset: TextureAsset
  ): boolean {
    const node = this.getActiveNode();
    const layerId = asset.activeLayerId;
    const layer = asset.summaries().find((item) => item.id === layerId);
    if (!node || !layerId || !layer) {
      return false;
    }
    this.paintCloneSource = {
      x: Math.max(0.5, Math.min(asset.width - 0.5, x)),
      y: Math.max(0.5, Math.min(asset.height - 0.5, y))
    };
    this.paintCloneNodeId = node.id;
    this.paintCloneTextureId = asset.id;
    this.paintCloneLayerId = layerId;
    this.publish();
    return true;
  }

  private clonePaintSourceFor(
    asset: TextureAsset,
    layerId: string,
    destinationX: number,
    destinationY: number
  ): ClonePaintSource | null {
    const source = this.paintCloneSource;
    if (
      !source ||
      this.paintCloneNodeId !== this.getActiveNode()?.id ||
      this.paintCloneTextureId !== asset.id ||
      this.paintCloneLayerId !== layerId
    ) {
      return null;
    }
    const canvas = asset.getLayerCanvas(layerId);
    if (!canvas) {
      return null;
    }
    return {
      source: canvas,
      offsetX: Math.round(destinationX - source.x),
      offsetY: Math.round(destinationY - source.y)
    };
  }

  /** Discard a source that no longer belongs to the active Paint target. */
  private validatePaintCloneSource(): void {
    if (!this.paintCloneSource) {
      return;
    }
    const node = this.getActiveNode();
    const asset = this.textureLibrary.active;
    if (
      !node ||
      !asset ||
      this.paintCloneNodeId !== node.id ||
      this.paintCloneTextureId !== asset.id ||
      this.paintCloneLayerId !== asset.activeLayerId
    ) {
      this.clearPaintCloneSource(false);
    }
  }

  /**
   * Seed the texture-space mask from an existing 3D face or UV selection when
   * Paint opens. This is the bridge that keeps entering Paint from silently
   * discarding a selection made in Model or UV.
   */
  private initializePaintSelectionFromCurrentSelection(): void {
    const node = this.getActiveNode();
    const selection = this.ensureActivePaintSelection();
    if (!node || !selection) {
      return;
    }
    if (selection.active) {
      selection.ensureCoverage(node.mesh, node.id);
    }
    const faces = this.currentSelectedFaces(node);
    const current = new Set(faces);
    const masked = new Set(selection.faces);
    const unchanged =
      selection.active &&
      current.size === masked.size &&
      [...current].every((face) => masked.has(face));
    if (unchanged) {
      return;
    }
    if (faces.length === 0) {
      selection.clear();
      this.commitPaintSelectionFaces([], false);
      return;
    }
    selection.selectFaces(node.mesh, node.id, faces, 'replace');
    this.commitPaintSelectionFaces(selection.faces, false);
  }

  private currentSelectedFaces(node: MeshNode): number[] {
    if (this.selection.mode === 'face') {
      return [...this.selection.values()].filter(
        (face) => face >= 0 && face < node.mesh.faceCount
      );
    }
    if (this.uvSelection.size === 0) {
      return [];
    }
    const faces = new Set<number>();
    for (const corner of this.uvSelection) {
      if (corner >= 0 && corner < node.mesh.halfEdgeCount) {
        const face = node.mesh.heFace[corner];
        if (face >= 0) {
          faces.add(face);
        }
      }
    }
    return [...faces];
  }

  /** Select the active Paint selection tool, or null for painting. */
  setPaintSelectionMode(mode: PaintSelectionMode | null): void {
    if (this.paintSelectionMode === mode) {
      return;
    }
    this.paintSelectionMode = this.workspace === 'paint' ? mode : null;
    this.paintScreenSelection = null;
    this.surfaceCursor = null;
    this.paintProjectionCursor = null;
    if (this.paintSelectionMode) {
      this.ensureActivePaintSelection();
      this.initializePaintSelectionFromCurrentSelection();
      this.activeEditor = 'paint';
    }
    this.publish();
  }

  /** Invert the current texture-space paint selection. */
  invertPaintSelection(): void {
    const node = this.getActiveNode();
    const selection = this.ensureActivePaintSelection();
    if (!node || !selection) {
      return;
    }
    this.paintSelectionMode = this.paintSelectionMode ?? 'face';
    selection.invert(node.mesh, node.id);
    this.commitPaintSelectionFaces(selection.faces);
  }

  /** Clear the texture-space paint selection and its linked face selection. */
  clearPaintSelection(): void {
    const selection = this.paintSelection;
    if (!selection) {
      this.selection.clear();
      this.uvSelection.clear();
      this.uvRevision += 1;
      this.syncScene();
      this.publish();
      return;
    }
    selection.clear();
    this.commitPaintSelectionFaces([]);
  }

  /** Select all UV-covered texels of the active object. */
  selectAllPaint(): void {
    const node = this.getActiveNode();
    if (!node || node.reference) {
      return;
    }
    this.ensureActivePaintSelection();
    const selection = this.paintSelection;
    if (!selection) {
      return;
    }
    selection.selectAll(node.mesh, node.id);
    this.commitPaintSelectionFaces(selection.faces);
  }

  /**
   * Resolve and cache the paint selection for the active object's assigned
   * texture. Object or texture changes intentionally discard the previous mask
   * so a selection can never silently affect another object.
   */
  private ensureActivePaintSelection(): PaintSelection | null {
    const node = this.getActiveNode();
    const asset = this.textureLibrary.active;
    if (!node || node.reference || !asset) {
      this.disposePaintSelection();
      return null;
    }
    if (
      this.paintSelection &&
      this.paintSelectionNodeId === node.id &&
      this.paintSelectionTextureId === asset.id &&
      this.paintSelection.width === asset.width &&
      this.paintSelection.height === asset.height
    ) {
      return this.paintSelection;
    }
    this.disposePaintSelection();
    this.paintSelection = new PaintSelection(asset.width, asset.height);
    this.paintSelectionNodeId = node.id;
    this.paintSelectionTextureId = asset.id;
    return this.paintSelection;
  }

  private disposePaintSelection(): void {
    this.paintSelection?.dispose();
    this.paintSelection = null;
    this.paintSelectionNodeId = null;
    this.paintSelectionTextureId = null;
  }

  /** Drop a stale mask after an object, texture, or document change. */
  private validatePaintSelectionContext(): void {
    if (!this.paintSelection) {
      return;
    }
    const node = this.getActiveNode();
    const asset = this.textureLibrary.active;
    if (
      !node ||
      node.reference ||
      !asset ||
      this.paintSelectionNodeId !== node.id ||
      this.paintSelectionTextureId !== asset.id ||
      this.paintSelection.width !== asset.width ||
      this.paintSelection.height !== asset.height
    ) {
      this.disposePaintSelection();
    }
  }

  /**
   * Push the mask-derived face set into the shared 3D/UV selection so both
   * views show the same paint area. The mask remains authoritative for tools.
   */
  private commitPaintSelectionFaces(
    faces: readonly number[],
    publish = true
  ): void {
    const node = this.getActiveNode();
    if (!node) {
      return;
    }
    if (this.selection.mode !== 'face') {
      this.selection.setMode('face');
      this.axisLock = null;
    }
    this.selection.setContext(node.id, 'face');
    this.selection.setValues([...faces]);
    this.uvRevision += 1;
    this.syncScene();
    if (publish) {
      this.publish();
    }
  }

  /** Map the current selection-combination state to one mask operation. */
  private paintSelectionOperation(additive: boolean): PaintSelectionOperation {
    if (additive) {
      return 'add';
    }
    return this.selectionCombineMode === 'subtract'
      ? 'subtract'
      : this.selectionCombineMode === 'add'
        ? 'add'
        : 'replace';
  }

  /** Clip view for the active Paint transaction, or null when unrestricted. */
  private activePaintSelectionClip(): PaintSelectionClip | null {
    return this.ensureActivePaintSelection()?.clip ?? null;
  }

  /**
   * Build the UV-gutter allowance for a paint gesture.
   *
   * Coverage includes every mesh bound to the active texture, not just the
   * active object. Shared textures therefore cannot bleed into another object's
   * islands. The mask is cached by asset identity, dimensions, mesh object
   * identity, and texture binding; replacing a mesh invalidates it even when
   * its revision counter resets.
   */
  private paintBleedContext(): PaintBleedContext | null {
    const asset = this.textureLibrary.active;
    if (!asset) {
      return null;
    }
    const nodes = this.document.nodes.filter(
      (node) =>
        !node.reference &&
        this.effectiveNodeTextureId(node) === asset.id
    );
    if (nodes.length === 0) {
      return null;
    }
    const bindings = nodes.map((node) => ({
      id: node.id,
      mesh: node.mesh,
      revision: node.mesh.meshRevision,
      textureId: this.effectiveNodeTextureId(node)
    }));
    const cache = this.paintBleedCoverageCache;
    const reusable =
      cache !== null &&
      cache.assetId === asset.id &&
      cache.width === asset.width &&
      cache.height === asset.height &&
      cache.nodes.length === bindings.length &&
      cache.nodes.every(
        (entry, index) =>
          entry.id === bindings[index].id &&
          entry.mesh === bindings[index].mesh &&
          entry.revision === bindings[index].revision &&
          entry.textureId === bindings[index].textureId
      );
    if (!reusable) {
      this.paintBleedCoverageCache = {
        assetId: asset.id,
        width: asset.width,
        height: asset.height,
        nodes: bindings,
        coverage: rasterizeUvCoverage(
          nodes.map((node) => node.mesh),
          asset.width,
          asset.height
        ),
        owners: null
      };
    }
    const cacheEntry = this.paintBleedCoverageCache;
    if (!cacheEntry) {
      return null;
    }
    if (this.paintBleedPixels > 0 && cacheEntry.owners === null) {
      cacheEntry.owners = rasterizeUvChartOwners(
        nodes.map((node) => node.mesh),
        asset.width,
        asset.height
      );
    }
    return {
      pixels: this.paintBleedPixels,
      coverage: cacheEntry.coverage,
      owners: this.paintBleedPixels > 0 ? cacheEntry.owners : null
    };
  }

  /** Multi/Shift face or island picks toggle fully selected targets. */
  private paintPickOperation(
    faces: readonly number[],
    additive: boolean
  ): PaintSelectionOperation {
    if (!additive && this.selectionCombineMode !== 'add') {
      return this.selectionCombineMode === 'subtract' ? 'subtract' : 'replace';
    }
    const current = new Set(this.paintSelection?.faces ?? []);
    return faces.length > 0 && faces.every((face) => current.has(face))
      ? 'subtract'
      : 'add';
  }

  /**
   * Apply a face/island pick to the shared mask and 3D selection.
   *
   * Both the Paint pane and projected 3D picking use this path so island
   * expansion and Multi toggling cannot drift between the two views.
   */
  private applyPaintFaceSelection(
    node: MeshNode,
    faces: readonly number[],
    mode: 'face' | 'island',
    additive: boolean
  ): boolean {
    const operation = this.paintPickOperation(faces, additive);
    const selection = this.ensureActivePaintSelection();
    if (!selection) {
      return false;
    }
    if (faces.length === 0) {
      if (operation === 'replace') {
        selection.clear();
        this.commitPaintSelectionFaces([]);
      }
      return false;
    }
    let target = faces;
    if (mode === 'island') {
      const charts = extractUvCharts(node.mesh);
      const chartsToAdd = charts.filter((chart) =>
        chart.faces.some((face) => faces.includes(face))
      );
      if (chartsToAdd.length === 0) {
        this.projectError = 'No UV island contains the selected surface.';
        this.publish();
        return false;
      }
      target = [...new Set(chartsToAdd.flatMap((chart) => chart.faces))];
    }
    selection.selectFaces(
      node.mesh,
      node.id,
      target,
      this.paintPickOperation(target, additive)
    );
    this.commitPaintSelectionFaces(selection.faces);
    return true;
  }

  /** Select one texture-space point in the active Paint selection mode. */
  selectPaintPoint(
    x: number,
    y: number,
    width: number,
    height: number,
    additive: boolean
  ): void {
    const mode = this.paintSelectionMode;
    const node = this.getActiveNode();
    if (!mode || !node || node.reference || (mode !== 'face' && mode !== 'island')) {
      return;
    }
    const selection = this.ensureActivePaintSelection();
    const point = paintPointToTexture(
      x,
      y,
      width,
      height,
      this.textureStack.width,
      this.textureStack.height,
      24,
      this.paintViewState()
    );
    if (!selection || !point) {
      return;
    }
    this.applyPaintFaceSelection(
      node,
      selection.facesAt(node.mesh, point.x, point.y),
      mode,
      additive
    );
  }

  /** Select a canvas-space rectangle in the active Paint selection mode. */
  selectPaintRectangle(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    width: number,
    height: number,
    additive: boolean
  ): void {
    const mode = this.paintSelectionMode;
    const node = this.getActiveNode();
    if (mode !== 'rectangle' || !node || node.reference) {
      return;
    }
    const start = paintPointToTextureClamped(
      x0,
      y0,
      width,
      height,
      this.textureStack.width,
      this.textureStack.height,
      24,
      this.paintViewState()
    );
    const end = paintPointToTextureClamped(
      x1,
      y1,
      width,
      height,
      this.textureStack.width,
      this.textureStack.height,
      24,
      this.paintViewState()
    );
    const selection = this.ensureActivePaintSelection();
    if (!selection) {
      return;
    }
    selection.selectRectangle(
      node.mesh,
      node.id,
      start.x,
      start.y,
      end.x,
      end.y,
      this.paintSelectionOperation(additive)
    );
    this.commitPaintSelectionFaces(selection.faces);
  }

  /** Select a canvas-space lasso polygon in Paint. */
  selectPaintLasso(
    points: readonly { x: number; y: number }[],
    width: number,
    height: number,
    additive: boolean
  ): void {
    const mode = this.paintSelectionMode;
    const node = this.getActiveNode();
    if (mode !== 'lasso' || !node || node.reference || points.length < 3) {
      return;
    }
    const texturePoints = points.map((point) =>
      paintPointToTextureClamped(
        point.x,
        point.y,
        width,
        height,
        this.textureStack.width,
        this.textureStack.height,
        24,
        this.paintViewState()
      )
    );
    const selection = this.ensureActivePaintSelection();
    if (!selection || texturePoints.length < 3) {
      return;
    }
    selection.selectPolygon(
      node.mesh,
      node.id,
      texturePoints,
      this.paintSelectionOperation(additive)
    );
    this.commitPaintSelectionFaces(selection.faces);
  }

  setPaintSecondaryColor(color: string): void {
    this.paintSecondaryColor = color;
    this.publish();
  }

  setPaintSecondaryColorAlpha(alpha: number): void {
    this.paintSecondaryColorAlpha = Math.min(1, Math.max(0, alpha));
    this.publish();
  }

  setPaintHardness(value: number): void {
    this.paintHardness = Math.min(1, Math.max(0, value));
    this.paintPreset = null;
    this.publish();
  }

  setPaintSmoothing(value: number): void {
    this.paintSmoothing = Math.min(1, Math.max(0, value));
    this.paintPreset = null;
    this.publish();
  }

  setPaintNoise(value: number): void {
    this.paintNoise = Math.min(1, Math.max(0, value));
    this.paintPreset = null;
    this.publish();
  }

  setPaintPressureOpacity(value: boolean): void {
    this.paintPressureOpacity = value;
    this.paintPreset = null;
    this.publish();
  }

  setPaintPressureCurve(value: number): void {
    this.paintPressureCurve = Math.min(4, Math.max(0.2, value));
    this.paintPreset = null;
    this.publish();
  }

  setPaintPressureMin(value: number): void {
    this.paintPressureMin = Math.min(0.95, Math.max(0, value));
    this.paintPreset = null;
    this.publish();
  }

  setPaintTiltEnabled(value: boolean): void {
    this.paintTiltEnabled = value;
    this.paintPreset = null;
    this.publish();
  }

  setPaintTaperIn(value: number): void {
    this.paintTaperIn = Math.min(256, Math.max(0, value));
    this.paintPreset = null;
    this.publish();
  }

  /** Select a built-in or custom brush and apply its character. */
  applyBrushPreset(id: string): void {
    const brush = this.brushLibrary.get(id);
    if (!brush) {
      return;
    }
    this.applyBrushCharacter(brush);
    // Tool selection belongs to the Paint toolbar; a brush character must not
    // silently switch the active drawing tool.
    this.paintPreset = brush.id;
    this.publish();
  }

  /** Leave the current character as an unsaved Custom brush. */
  clearPaintBrushPreset(): void {
    if (this.paintPreset === null) {
      return;
    }
    this.paintPreset = null;
    this.publish();
  }

  /** Apply an unsaved brush draft to the current session. */
  applyPaintBrushDraft(character: BrushCharacter, brushId: string | null): void {
    this.applyBrushCharacter(character);
    this.paintPreset =
      brushId !== null && this.brushLibrary.get(brushId) ? brushId : null;
    this.publish();
  }

  /** Save a custom brush and make it active. */
  savePaintBrush(
    name: string,
    character: BrushCharacter,
    id: string | null = null
  ): string | null {
    try {
      const brush = this.brushLibrary.saveCustom(id, name, character);
      this.applyBrushCharacter(brush);
      this.paintPreset = brush.id;
      this.publish();
      return brush.id;
    } catch (error) {
      this.notify('error', 'Brush save failed', this.errorMessage(error));
      return null;
    }
  }

  /** Delete a custom brush; the current character stays as Custom. */
  deletePaintBrush(id: string): void {
    if (!this.brushLibrary.removeCustom(id)) {
      return;
    }
    if (this.paintPreset === id) {
      this.paintPreset = null;
    }
    this.publish();
  }
  private applyBrushCharacter(character: BrushCharacter): void {
    this.paintHardness = Math.min(1, Math.max(0, character.hardness));
    this.paintSmoothing = Math.min(0.96, Math.max(0, character.smoothing));
    this.paintSpacing = Math.min(2, Math.max(0.02, character.spacing));
    this.paintNoise = Math.min(1, Math.max(0, character.noise));
    this.paintPressureCurve = Math.min(4, Math.max(0.2, character.pressureCurve));
    this.paintPressureMin = Math.min(0.95, Math.max(0, character.pressureMin));
    this.paintPressureOpacity = character.pressureOpacity === true;
    this.paintTiltEnabled = character.tiltEnabled !== false;
    this.paintTaperIn = Math.round(Math.min(256, Math.max(0, character.taperIn)));
  }

  setPaintSpacing(value: number): void {
    this.paintSpacing = Math.min(
      MAX_PAINT_SPACING,
      Math.max(MIN_PAINT_SPACING, value)
    );
    this.paintPreset = null;
    this.publish();
  }

  setPaintShapeFilled(value: boolean): void {
    this.paintShapeFilled = value;
    this.publish();
  }

  setPaintGradient(value: PaintGradient): void {
    this.paintGradient = value;
    this.publish();
  }

  zoomPaint(
    factor: number,
    anchorX: number,
    anchorY: number,
    width: number,
    height: number
  ): void {
    const next = Math.min(8, Math.max(0.5, this.paintZoom * factor));
    if (next === this.paintZoom) {
      return;
    }
    const texture = this.textureStack;
    const current = paintBounds(
      width,
      height,
      texture.width,
      texture.height,
      24,
      this.paintViewState()
    );
    const u = (anchorX - current.x) / current.width;
    const v = (anchorY - current.y) / current.height;
    this.paintZoom = next;
    const nextBounds = paintBounds(
      width,
      height,
      texture.width,
      texture.height,
      24,
      { zoom: next, panX: 0, panY: 0 }
    );
    this.paintPanX =
      anchorX - u * nextBounds.width - (width - nextBounds.width) / 2;
    this.paintPanY =
      anchorY - v * nextBounds.height - (height - nextBounds.height) / 2;
    this.uvRevision += 1;
    this.publish();
  }

  panPaint(dx: number, dy: number): void {
    this.paintPanX += dx;
    this.paintPanY += dy;
    this.uvRevision += 1;
    this.publish();
  }

  /** Zoom around the center of the last painted viewport. */
  zoomPaintCenter(factor: number): void {
    if (this.paintViewportWidth <= 0 || this.paintViewportHeight <= 0) {
      return;
    }
    this.zoomPaint(
      factor,
      this.paintViewportWidth / 2,
      this.paintViewportHeight / 2,
      this.paintViewportWidth,
      this.paintViewportHeight
    );
  }

  resetPaintView(): void {
    this.paintZoom = 1;
    this.paintPanX = 0;
    this.paintPanY = 0;
    this.uvRevision += 1;
    this.publish();
  }

  /** Fit the current paint selection into the center of the Paint pane. */
  framePaintSelection(): void {
    const selection = this.ensureActivePaintSelection();
    const bounds = selection?.bounds;
    if (!selection || !bounds) {
      return;
    }
    const width = this.paintViewportWidth;
    const height = this.paintViewportHeight;
    if (width <= 0 || height <= 0) {
      return;
    }
    const texture = this.textureStack;
    const padding = 48;
    const scale = Math.min(
      Math.max(1, width - padding * 2) / texture.width,
      Math.max(1, height - padding * 2) / texture.height
    );
    const selectedWidth = Math.max(1, bounds.maxX - bounds.minX + 1);
    const selectedHeight = Math.max(1, bounds.maxY - bounds.minY + 1);
    const zoom = Math.max(
      0.5,
      Math.min(
        8,
        Math.min(
          (width * 0.65) / Math.max(1, selectedWidth * scale),
          (height * 0.65) / Math.max(1, selectedHeight * scale)
        )
      )
    );
    const fitWidth = texture.width * scale;
    const fitHeight = texture.height * scale;
    const centerU = ((bounds.minX + bounds.maxX + 1) / 2) / texture.width;
    const centerV = ((bounds.minY + bounds.maxY + 1) / 2) / texture.height;
    this.paintZoom = zoom;
    this.paintPanX = fitWidth * zoom * (0.5 - centerU);
    this.paintPanY = fitHeight * zoom * (0.5 - centerV);
    this.uvRevision += 1;
    this.publish();
  }

  private paintViewState(): { zoom: number; panX: number; panY: number } {
    return {
      zoom: this.paintZoom,
      panX: this.paintPanX,
      panY: this.paintPanY
    };
  }

  /** Start painting on the active layer at panel-local coordinates. */
  beginUvPaint(
    x: number,
    y: number,
    width: number,
    height: number,
    pressure: number
  ): boolean {
    if (!this.uvOpen || !this.uvPaintMode) {
      return false;
    }
    const node = this.getActiveNode();
    const layerId = this.textureStack.activeLayerId;
    if (!node || !layerId || !this.textureStack.beginPaint(layerId)) {
      return false;
    }
    const projection = this.uvProjection(node.mesh, width, height);
    const [tx, ty] = uvCanvasToTexture(
      x,
      y,
      projection,
      this.textureStack.width,
      this.textureStack.height
    );
    const radius =
      brushTextureRadius(
        this.uvBrushSize,
        projection,
        this.textureStack.width
      ) * Math.min(1, Math.max(0.2, pressure || 1));
    this.textureStack.paintSegment(
      layerId,
      tx,
      ty,
      tx,
      ty,
      radius,
      this.uvBrushColor,
      this.uvBrushOpacity
    );
    this.uvPaint = { layerId, lastX: tx, lastY: ty };
    this.uvRevision += 1;
    this.renderer.refreshTexture();
    this.publish();
    return true;
  }

  /** Continue a paint stroke; missing pointer samples interpolate. */
  updateUvPaint(
    x: number,
    y: number,
    width: number,
    height: number,
    pressure: number
  ): void {
    if (!this.uvPaint) {
      return;
    }
    const node = this.getActiveNode();
    if (!node) {
      return;
    }
    const projection = this.uvProjection(node.mesh, width, height);
    const [tx, ty] = uvCanvasToTexture(
      x,
      y,
      projection,
      this.textureStack.width,
      this.textureStack.height
    );
    const radius =
      brushTextureRadius(
        this.uvBrushSize,
        projection,
        this.textureStack.width
      ) * Math.min(1, Math.max(0.2, pressure || 1));
    this.textureStack.paintSegment(
      this.uvPaint.layerId,
      this.uvPaint.lastX,
      this.uvPaint.lastY,
      tx,
      ty,
      radius,
      this.uvBrushColor,
      this.uvBrushOpacity
    );
    this.uvPaint.lastX = tx;
    this.uvPaint.lastY = ty;
    this.uvRevision += 1;
    this.renderer.refreshTexture();
    this.publish();
  }

  /** Commit the current paint stroke as one localized pixel patch. */
  finishUvPaint(): void {
    if (!this.uvPaint) {
      return;
    }
    this.uvPaint = null;
    const patch = this.textureStack.endPaint();
    if (patch) {
      this.history.execute(new PaintTextureCommand(this.textureStack, patch));
    }
    this.renderer.refreshTexture();
  }

  /** Discard the live stroke and restore pre-stroke pixels. */
  cancelUvPaint(): void {
    if (!this.uvPaint) {
      return;
    }
    this.uvPaint = null;
    this.textureStack.cancelPaint();
    this.renderer.refreshTexture();
  }

  /** Rebuild the UV corner set from the active 3D element selection. */
  syncUvFrom3d(): void {
    this.rebuildUvSelection();
    this.lastUvSourceSignature = this.uvSourceSignature();
    this.publish();
  }

  /**
   * Extract seam charts and run the bespoke LSCM unwrap.
   *
   * UVs are replaced in one localized command. Solver failures are surfaced in
   * the UV pane and never write partial or non-finite coordinates.
   */
  unwrapUv(): void {
    const node = this.getActiveNode();
    if (!node) {
      return;
    }
    const selectedFaces =
      this.selection.mode === 'face'
        ? this.selection
            .values()
            .filter((face) => face >= 0 && face < node.mesh.faceCount)
        : [];
    try {
      const before = node.mesh.heUv.slice();
      const charts = extractUvCharts(
        node.mesh,
        selectedFaces.length > 0 ? new Set(selectedFaces) : undefined
      );
      const pinnedCorners = [...this.uvPins].filter(
        (corner) => corner >= 0 && corner < node.mesh.halfEdgeCount
      );
      const after = unwrapUvCharts(
        node.mesh,
        charts,
        pinnedCorners.length === 2 ? pinnedCorners : null
      );
      const command = new ReplaceUvCommand(
        node.mesh,
        node.id,
        before,
        after,
        selectedFaces.length > 0
          ? `Unwrap ${selectedFaces.length} selected face${selectedFaces.length === 1 ? '' : 's'}`
          : 'Unwrap UV charts'
      );
      this.uvError = null;
      this.history.execute(command);
      if (selectedFaces.length > 0) {
        this.selectUvCornersForFaces(node, selectedFaces);
        this.selection.setContext(node.id, 'face');
        this.selection.setValues(selectedFaces);
      }
      this.uvBaseProjection = null;
      this.uvRevision += 1;
      this.publish();
    } catch (error) {
      if (error instanceof LscmError && error.context) {
        this.selection.setMode('face');
        this.selection.setContext(node.id, 'face');
        this.selection.setValues(error.context.faces);
        this.syncScene();
        this.uvError = `${error.message} The failing chart is highlighted in the 3D viewport.`;
      } else {
        this.uvError =
          error instanceof LscmError
            ? error.message
            : this.errorMessage(error);
      }
      this.publish();
    }
  }

  /**
   * Planar-project the selected faces through the current 3D view.
   *
   * The selected screen bounds are fitted into 0–1 while preserving the view
   * aspect. This is the quick path for windows, signs, buttons, and other
   * reference-derived details that need their own atlas island.
   */
  projectUvFromView(): void {
    const node = this.getActiveNode();
    if (
      !node ||
      this.selection.mode !== 'face' ||
      this.selection.count === 0
    ) {
      this.uvError = 'Select faces to project into UV space.';
      this.publish();
      return;
    }
    const faces = this.selection
      .values()
      .filter((face) => face >= 0 && face < node.mesh.faceCount);
    if (faces.length === 0) {
      return;
    }
    const parent = node.parentId
      ? this.document.getGroup(node.parentId)
      : null;
    const matrix = transformMatrix(
      worldTransformForNode(node.transform, parent?.transform ?? null)
    );
    const projected = new Map<number, { x: number; y: number }>();
    for (const face of faces) {
      const start = node.mesh.faceHalfEdge[face];
      let current = start;
      do {
        const vertex = node.mesh.heOrigin[current];
        if (!projected.has(vertex)) {
          const world = new Vector3(
            node.mesh.positions[vertex * 3],
            node.mesh.positions[vertex * 3 + 1],
            node.mesh.positions[vertex * 3 + 2]
          ).applyMatrix4(matrix);
          const screen = this.renderer.worldToClient(world);
          if (!screen) {
            this.uvError = 'The selected faces are outside the current view.';
            this.publish();
            return;
          }
          projected.set(vertex, screen);
        }
        current = node.mesh.heNext[current];
      } while (current !== start);
    }
    const fitted = fitProjectedUvs(projected);
    const before = node.mesh.heUv.slice();
    const after = before.slice();
    const corners: number[] = [];
    for (const face of faces) {
      const start = node.mesh.faceHalfEdge[face];
      let current = start;
      do {
        const vertex = node.mesh.heOrigin[current];
        const uv = fitted.get(vertex);
        if (uv) {
          after[current * 2] = uv[0];
          after[current * 2 + 1] = uv[1];
        }
        corners.push(current);
        current = node.mesh.heNext[current];
      } while (current !== start);
    }
    try {
      this.history.execute(
        new ReplaceUvCommand(node.mesh, node.id, before, after, 'Project UVs from view')
      );
      this.uvSelection.clear();
      for (const corner of corners) this.uvSelection.add(corner);
      this.uvActiveChart = extractUvCharts(node.mesh).findIndex((chart) =>
        chart.faces.some((face) => faces.includes(face))
      );
      this.uvError = null;
      this.uvBaseProjection = null;
      this.uvRevision += 1;
      this.selection.setContext(node.id, 'face');
      this.selection.setValues(faces);
      this.syncScene();
      this.publish();
    } catch (error) {
      this.uvError = this.errorMessage(error);
      this.publish();
    }
  }

  /** Draw the UV layout into the panel canvas. */
  drawUvView(canvas: HTMLCanvasElement, width: number, height: number): void {
    const node = this.getActiveNode();
    if (!node) {
      return;
    }
    const projection = this.uvProjection(node.mesh, width, height);
    const nodeTexture = this.textureLibrary.get(
      this.effectiveNodeTextureId(node) ?? node.textureId
    );
    const gizmo =
      this.uvSelection.size > 0 &&
      (this.uvSelectionMode !== 'vertex' || this.uvSelection.size > 1)
        ? {
            layout: uvGizmoLayout(
              uvMedian(
                [...this.uvSelection].map((corner) =>
                  node.mesh.getCornerUv(corner)
                )
              ),
              projection
            ),
            mode: this.uvTransformMode,
            active: this.uvGizmoHandle
          }
        : undefined;
    drawUvCanvas(
      canvas,
      node.mesh,
      this.uvSelection,
      this.uvPins,
      width,
      height,
      this.textureStack,
      this.uvViewState(),
      this.uvSelectionMode,
      projection,
      this.pixelArtMode
        ? {
            cellSize: 1,
            textureWidth: nodeTexture?.width ?? this.textureStack.width,
            textureHeight: nodeTexture?.height ?? this.textureStack.height
          }
        : undefined,
      gizmo
    );
  }

  /** Draw the pending image placement above the texture, before commit. */
  private drawImagePlacement(
    context: CanvasRenderingContext2D,
    textureRect: { x: number; y: number; width: number; height: number }
  ): void {
    const placement = this.imagePlacement;
    if (!placement) {
      return;
    }
    const scaleX = textureRect.width / placement.asset.width;
    const scaleY = textureRect.height / placement.asset.height;
    context.save();
    context.translate(
      textureRect.x + placement.x * scaleX,
      textureRect.y + placement.y * scaleY
    );
    context.rotate(placement.rotation);
    context.imageSmoothingEnabled = placement.asset.textureFilter === 'linear';
    context.globalAlpha = placement.opacity;
    context.globalCompositeOperation =
      placement.replaceActive || placement.blendMode === 'normal'
        ? 'source-over'
        : placement.blendMode;
    context.drawImage(
      placement.bitmap,
      (-placement.width / 2) * scaleX,
      (-placement.height / 2) * scaleY,
      placement.width * scaleX,
      placement.height * scaleY
    );
    context.restore();
  }

  /** Draw the composited texture as the Paint workspace surface. */
  drawPaintView(
    canvas: HTMLCanvasElement,
    width: number,
    height: number
  ): void {
    this.paintViewportWidth = width;
    this.paintViewportHeight = height;
    const prepared = prepareTextureSurface(canvas, width, height);
    if (!prepared) {
      return;
    }
    const { context } = prepared;
    const bounds = paintBounds(
      width,
      height,
      this.textureStack.width,
      this.textureStack.height,
      24,
      this.paintViewState()
    );
    const textureRect = {
      x: bounds.x,
      y: bounds.y,
      width: bounds.width,
      height: bounds.height
    };
    drawTextureChecker(context, textureRect);
    drawTextureSurface(context, this.textureStack, textureRect);
    this.drawPaintSelectionOverlay(context, canvas, textureRect, prepared.dpr, 'fill');
    if (this.pixelArtMode) {
      drawTexturePixelGrid(
        context,
        textureRect,
        this.textureStack.width,
        this.textureStack.height,
        1
      );
    }
    this.drawImagePlacement(context, textureRect);
    const node = this.getActiveNode();
    if (this.paintUvOverlay && node) {
      const rootStyle = getComputedStyle(document.documentElement);
      const wire =
        rootStyle.getPropertyValue('--text-primary').trim() || '#f2efe6';
      const seam =
        rootStyle.getPropertyValue('--accent-warning').trim() || '#ffb45e';
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const key = [
        node.id,
        node.mesh.meshRevision,
        canvas.width,
        canvas.height,
        dpr,
        bounds.x,
        bounds.y,
        bounds.width,
        bounds.height,
        wire,
        seam
      ].join(':');
      if (!this.paintWireCache || this.paintWireCache.key !== key) {
        const overlay = document.createElement('canvas');
        overlay.width = canvas.width;
        overlay.height = canvas.height;
        const overlayContext = overlay.getContext('2d');
        if (overlayContext) {
          overlayContext.setTransform(dpr, 0, 0, dpr, 0, 0);
          overlayContext.beginPath();
          overlayContext.rect(bounds.x, bounds.y, bounds.width, bounds.height);
          overlayContext.clip();
          overlayContext.shadowColor = 'rgba(0, 0, 0, 0.8)';
          overlayContext.shadowBlur = 2;
          drawUvWireframe(
            overlayContext,
            node.mesh,
            (u, v) => [
              bounds.x + u * bounds.width,
              bounds.y + (1 - v) * bounds.height
            ],
            {
              color: wire,
              seamColor: seam,
              lineWidth: 1,
              seamWidth: 1.5,
              alpha: 0.75,
              seamAlpha: 0.95
            }
          );
        }
        this.paintWireCache = { key, canvas: overlay };
      }
      context.save();
      context.setTransform(1, 0, 0, 1, 0, 0);
      context.drawImage(this.paintWireCache.canvas, 0, 0);
      context.restore();
    } else {
      this.paintWireCache = null;
    }
    this.drawPaintSelectionOverlay(
      context,
      canvas,
      textureRect,
      prepared.dpr,
      'boundary'
    );
    context.strokeStyle =
      getComputedStyle(document.documentElement)
        .getPropertyValue('--border-subtle')
        .trim() || 'rgba(255,255,255,.12)';
    context.lineWidth = 1;
    context.strokeRect(bounds.x, bounds.y, bounds.width, bounds.height);
  }

  /**
   * Draw the texture-space paint selection directly in the Paint pane.
   *
   * The overlay is cached at display resolution rather than building a
   * full-resolution RGBA selection canvas, which would multiply the mask cost
   * on iPad. Fill and boundary are separate so the UV wireframe stays legible.
   */
  private drawPaintSelectionOverlay(
    context: CanvasRenderingContext2D,
    canvas: HTMLCanvasElement,
    rect: { x: number; y: number; width: number; height: number },
    dpr: number,
    phase: 'fill' | 'boundary'
  ): void {
    const selection = this.paintSelection;
    if (!selection?.active || !selection.mask || !selection.bounds) {
      this.paintSelectionOverlayCache = null;
      return;
    }
    const accent =
      getComputedStyle(document.documentElement)
        .getPropertyValue('--accent-primary')
        .trim() || '#ffffff';
    const key = [
      selection.revision,
      selection.width,
      selection.height,
      canvas.width,
      canvas.height,
      dpr,
      rect.x,
      rect.y,
      rect.width,
      rect.height,
      accent
    ].join(':');
    if (!this.paintSelectionOverlayCache || this.paintSelectionOverlayCache.key !== key) {
      const fill = document.createElement('canvas');
      const boundary = document.createElement('canvas');
      fill.width = canvas.width;
      fill.height = canvas.height;
      boundary.width = canvas.width;
      boundary.height = canvas.height;
      const fillContext = fill.getContext('2d');
      const boundaryContext = boundary.getContext('2d');
      const mask = selection.mask;
      if (!fillContext || !boundaryContext || !mask) {
        return;
      }
      const [r, g, b] = hexToRgbColor(accent);
      const left = Math.max(0, Math.floor(rect.x * dpr));
      const top = Math.max(0, Math.floor(rect.y * dpr));
      const right = Math.min(canvas.width, Math.ceil((rect.x + rect.width) * dpr));
      const bottom = Math.min(canvas.height, Math.ceil((rect.y + rect.height) * dpr));
      const fillImage = fillContext.createImageData(canvas.width, canvas.height);
      const boundaryImage = boundaryContext.createImageData(canvas.width, canvas.height);
      const selected = (x: number, y: number): boolean => {
        if (
          x < 0 ||
          y < 0 ||
          x >= selection.width ||
          y >= selection.height
        ) {
          return false;
        }
        return mask[y * selection.width + x] !== 0;
      };
      for (let sy = top; sy < bottom; sy += 1) {
        const ty = Math.min(
          selection.height - 1,
          Math.max(0, Math.floor(((sy + 0.5) / dpr - rect.y) / rect.height * selection.height))
        );
        for (let sx = left; sx < right; sx += 1) {
          const tx = Math.min(
            selection.width - 1,
            Math.max(0, Math.floor(((sx + 0.5) / dpr - rect.x) / rect.width * selection.width))
          );
          if (!selected(tx, ty)) {
            continue;
          }
          const offset = (sy * canvas.width + sx) * 4;
          fillImage.data[offset] = r;
          fillImage.data[offset + 1] = g;
          fillImage.data[offset + 2] = b;
          fillImage.data[offset + 3] = 34;
          if (
            !selected(tx - 1, ty) ||
            !selected(tx + 1, ty) ||
            !selected(tx, ty - 1) ||
            !selected(tx, ty + 1)
          ) {
            boundaryImage.data[offset] = r;
            boundaryImage.data[offset + 1] = g;
            boundaryImage.data[offset + 2] = b;
            boundaryImage.data[offset + 3] = 230;
          }
        }
      }
      fillContext.putImageData(fillImage, 0, 0);
      boundaryContext.putImageData(boundaryImage, 0, 0);
      this.paintSelectionOverlayCache = { key, fill, boundary };
    }
    const overlay =
      phase === 'fill'
        ? this.paintSelectionOverlayCache.fill
        : this.paintSelectionOverlayCache.boundary;
    context.save();
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.drawImage(overlay, 0, 0);
    if (phase === 'boundary') {
      // A one-physical-pixel boundary disappears at typical DPR; widen it by
      // one pixel in each screen direction without generating a second path.
      context.drawImage(overlay, 1, 0);
      context.drawImage(overlay, 0, 1);
    }
    context.restore();
  }

  /** Screen-space footprint of the current brush tilt. */
  private paintCursorTilt(tiltX: number, tiltY: number): {
    aspect: number;
    angle: number;
  } {
    if (!this.paintTiltEnabled) {
      return { aspect: 1, angle: 0 };
    }
    const magnitude = Math.min(1, Math.hypot(tiltX, tiltY) / 90);
    return {
      aspect: 1 - magnitude * 0.55,
      angle: Math.atan2(tiltY, tiltX)
    };
  }

  /** Clear both the 3D and Paint-pane hover previews. */
  private clearPaintHoverCursors(): void {
    if (this.surfaceCursor === null && this.paintProjectionCursor === null) {
      return;
    }
    this.surfaceCursor = null;
    this.paintProjectionCursor = null;
    this.publish();
  }

  private hoverToolPointer(sample: PointerSample | null): void {
    if (
      this.workspace !== 'paint' ||
      this.imagePlacement !== null ||
      !sample ||
      (sample.pointerType !== 'mouse' && sample.pointerType !== 'pen')
    ) {
      this.clearPaintHoverCursors();
      return;
    }
    const node = this.getActiveNode();
    if (!node || node.reference) {
      this.clearPaintHoverCursors();
      return;
    }
    const supported =
      this.paintTool === 'brush' ||
      this.paintTool === 'eraser' ||
      this.paintTool === 'clone' ||
      this.paintTool === 'line' ||
      this.paintTool === 'rectangle' ||
      this.paintTool === 'ellipse' ||
      this.paintTool === 'gradient' ||
      this.paintTool === 'fill';
    const asset = this.textureLibrary.active;
    const hit =
      supported && asset
        ? this.renderer.pickSurface(sample.clientX, sample.clientY)
        : null;
    const tilt = this.paintCursorTilt(sample.tiltX, sample.tiltY);
    const next =
      hit && asset
        ? {
            x: sample.clientX,
            y: sample.clientY,
            size: this.brushScreenDiameter(hit, asset),
            ...tilt
          }
        : null;
    const projection =
      hit && asset && this.paintSelectionMode === null && this.paintTool !== 'fill'
        ? {
            u: hit.uv[0],
            v: hit.uv[1],
            size: this.uvBrushSize,
            insideSelection:
              this.paintSelection?.containsTexture(
                hit.uv[0] * asset.width,
                (1 - hit.uv[1]) * asset.height
              ) ?? true
          }
        : null;
    const current = this.surfaceCursor;
    const previousProjection = this.paintProjectionCursor;
    if (
      current?.x === next?.x &&
      current?.y === next?.y &&
      current?.size === next?.size &&
      current?.aspect === next?.aspect &&
      current?.angle === next?.angle &&
      previousProjection?.u === projection?.u &&
      previousProjection?.v === projection?.v &&
      previousProjection?.insideSelection === projection?.insideSelection
    ) {
      return;
    }
    this.surfaceCursor = next;
    this.paintProjectionCursor = projection;
    this.publish();
  }

  /** Commit the screen-space projected shape or gradient on release. */
  private commitProjectedShape(): void {
    const shape = this.projectedShape;
    if (!shape) {
      return;
    }
    this.projectedShape = null;
    this.projectionPreview = null;
    const asset = shape.asset;
    const startHit = this.renderer.pickSurface(shape.startX, shape.startY);
    if (!startHit || startHit.nodeId !== shape.nodeId || !asset.activeLayerId) {
      this.surfaceCursor = null;
      this.publish();
      return;
    }
    const strokePressure = paintPressure(shape.pointerType, shape.pressure);
    const engine = new PaintEngine(
      asset,
      asset.activeLayerId,
      this.paintSettings(1),
      this.activePaintSelectionClip(),
      null,
      this.paintBleedContext()
    );
    if (!engine.beginProjected({
      x: startHit.uv[0] * asset.width,
      y: (1 - startHit.uv[1]) * asset.height,
      pressure: strokePressure
    })) {
      this.surfaceCursor = null;
      this.publish();
      return;
    }
    const nodeId = shape.nodeId;
    const stamp = (
      x: number,
      y: number,
      color?: string,
      pressure = strokePressure,
      colorAlpha?: number
    ): boolean => {
      const hit = this.renderer.pickSurface(x, y);
      if (!hit || hit.nodeId !== nodeId) {
        return false;
      }
      engine.stampProjected(
        hit.uv[0] * asset.width,
        (1 - hit.uv[1]) * asset.height,
        this.projectionRadius(),
        pressure,
        color,
        colorAlpha
      );
      return true;
    };

    if (shape.tool === 'line') {
      const distance = Math.hypot(
        shape.endX - shape.startX,
        shape.endY - shape.startY
      );
      const step = Math.max(1.5, this.uvBrushSize * 0.1);
      const steps = Math.max(1, Math.ceil(distance / step));
      for (let index = 0; index <= steps; index += 1) {
        const t = index / steps;
        stamp(
          shape.startX + (shape.endX - shape.startX) * t,
          shape.startY + (shape.endY - shape.startY) * t
        );
      }
    } else if (shape.tool === 'gradient') {
      this.sampleScreenGradient(engine, asset, shape, stamp);
    } else {
      this.sampleScreenShape(engine, asset, shape, stamp);
    }

    engine.finish();
    const patch = asset.endPaint();
    if (patch) {
      this.history.execute(new PaintTextureCommand(asset, patch));
    }
    this.surfaceCursor = null;
    this.renderer.refreshTexture();
    this.publish();
  }

  /** Sample the visible surface inside a screen-space rectangle or ellipse. */
  private sampleScreenShape(
    _engine: PaintEngine,
    _asset: TextureAsset,
    shape: NonNullable<typeof this.projectedShape>,
    stamp: (x: number, y: number, color?: string, pressure?: number) => boolean
  ): void {
    const minX = Math.min(shape.startX, shape.endX);
    const maxX = Math.max(shape.startX, shape.endX);
    const minY = Math.min(shape.startY, shape.endY);
    const maxY = Math.max(shape.startY, shape.endY);
    const step = Math.max(2, this.uvBrushSize * 0.18);
    const ellipse = shape.tool === 'ellipse';
    const filled = this.paintShapeFilled;
    const centerX = (minX + maxX) / 2;
    const centerY = (minY + maxY) / 2;
    const radiusX = Math.max(0.5, (maxX - minX) / 2);
    const radiusY = Math.max(0.5, (maxY - minY) / 2);
    const scan = (x: number, y: number): void => {
      if (ellipse) {
        const nx = (x - centerX) / radiusX;
        const ny = (y - centerY) / radiusY;
        if (nx * nx + ny * ny > 1) {
          return;
        }
      }
      stamp(x, y);
    };
    if (filled) {
      for (let y = minY; y <= maxY; y += step) {
        for (let x = minX; x <= maxX; x += step) {
          scan(x, y);
        }
      }
      return;
    }
    if (ellipse) {
      const circumference =
        Math.PI * (3 * (radiusX + radiusY) -
          Math.sqrt((3 * radiusX + radiusY) * (radiusX + 3 * radiusY)));
      const steps = Math.max(8, Math.ceil(circumference / step));
      for (let index = 0; index < steps; index += 1) {
        const angle = (index / steps) * Math.PI * 2;
        stamp(
          centerX + Math.cos(angle) * radiusX,
          centerY + Math.sin(angle) * radiusY
        );
      }
      return;
    }
    const width = maxX - minX;
    const height = maxY - minY;
    const perimeterSteps = Math.max(4, Math.ceil((width + height) * 2 / step));
    for (let index = 0; index <= perimeterSteps; index += 1) {
      const t = index / perimeterSteps;
      const distance = t * (width + height) * 2;
      let x = minX;
      let y = minY;
      if (distance < width) {
        x = minX + distance;
      } else if (distance < width + height) {
        x = maxX;
        y = minY + distance - width;
      } else if (distance < width * 2 + height) {
        x = maxX - (distance - width - height);
        y = maxY;
      } else {
        x = minX;
        y = maxY - (distance - width * 2 - height);
      }
      stamp(x, y);
    }
  }

  /** Fill the visible active surface with a screen-space gradient. */
  private sampleScreenGradient(
    _engine: PaintEngine,
    _asset: TextureAsset,
    shape: NonNullable<typeof this.projectedShape>,
    stamp: (
      x: number,
      y: number,
      color?: string,
      pressure?: number,
      colorAlpha?: number
    ) => boolean
  ): void {
    const rect = this.renderer.getCanvasRect();
    const step = Math.max(2, this.uvBrushSize * 0.18);
    const dx = shape.endX - shape.startX;
    const dy = shape.endY - shape.startY;
    const lengthSq = dx * dx + dy * dy;
    const maxDistance = Math.max(1, Math.sqrt(lengthSq));
    for (let y = rect.top; y <= rect.bottom; y += step) {
      for (let x = rect.left; x <= rect.right; x += step) {
        const hit = this.renderer.pickSurface(x, y);
        if (!hit || hit.nodeId !== shape.nodeId) {
          continue;
        }
        const t = this.paintGradient === 'radial'
          ? Math.min(1, Math.hypot(x - shape.startX, y - shape.startY) / maxDistance)
          : Math.max(0, Math.min(1, lengthSq === 0
              ? 0
              : ((x - shape.startX) * dx + (y - shape.startY) * dy) / lengthSq));
        const colorAlpha =
          this.uvBrushColorAlpha +
          (this.paintSecondaryColorAlpha - this.uvBrushColorAlpha) * t;
        stamp(
          x,
          y,
          this.mixHex(this.uvBrushColor, this.paintSecondaryColor, t),
          undefined,
          colorAlpha
        );
      }
    }
  }

  /** Interpolate two hex colors in linear RGB for gradient dabs. */
  private mixHex(from: string, to: string, t: number): string {
    const parse = (value: string): [number, number, number] => {
      const hex = value.replace('#', '');
      if (hex.length !== 6) {
        return [255, 255, 255];
      }
      return [
        parseInt(hex.slice(0, 2), 16),
        parseInt(hex.slice(2, 4), 16),
        parseInt(hex.slice(4, 6), 16)
      ];
    };
    const a = parse(from);
    const b = parse(to);
    const mix = (i: number): string =>
      Math.round(a[i] + (b[i] - a[i]) * t)
        .toString(16)
        .padStart(2, '0');
    return `#${mix(0)}${mix(1)}${mix(2)}`;
  }

  /** Normalize a projected pointer sample through the shared paint policy. */
  private projectionPressure(sample: PointerSample): number {
    return paintPressure(sample.pointerType, sample.pressure);
  }

  /** Shared paint settings for texture-space and projected strokes. */
  private paintSettings(radius: number) {
    return {
      tool: this.paintTool,
      color: this.uvBrushColor,
      colorAlpha: this.uvBrushColorAlpha,
      secondaryColor: this.paintSecondaryColor,
      secondaryColorAlpha: this.paintSecondaryColorAlpha,
      radius,
      opacity: this.uvBrushOpacity,
      hardness: this.paintHardness,
      smoothing: this.paintSmoothing,
      noise: this.paintNoise,
      pressureOpacity: this.paintPressureOpacity,
      pressureCurve: this.paintPressureCurve,
      pressureMin: this.paintPressureMin,
      tiltEnabled: this.paintTiltEnabled,
      taperIn: this.paintTaperIn,
      spacing: this.paintSpacing,
      shapeFilled: this.paintShapeFilled,
      gradient: this.paintGradient
    };
  }

  /** Begin painting the active texture layer directly in texture space. */
  beginTexturePaint(
    x: number,
    y: number,
    width: number,
    height: number,
    pressure: number,
    tiltX = 0,
    tiltY = 0
  ): boolean {
    if (!this.uvOpen || !this.uvPaintMode || this.imagePlacement) {
      return false;
    }
    if (this.paintEngine) {
      this.cancelTexturePaint();
    }
    const asset = this.textureStack;
    const layerId = asset.activeLayerId;
    const point = paintPointToTexture(
      x,
      y,
      width,
      height,
      asset.width,
      asset.height,
      24,
      this.paintViewState()
    );
    if (!layerId || !point) {
      return false;
    }
    const clone =
      this.paintTool === 'clone'
        ? this.clonePaintSourceFor(asset, layerId, point.x, point.y)
        : null;
    if (this.paintTool === 'clone' && !clone) {
      return false;
    }
    const engine = new PaintEngine(
      asset,
      layerId,
      this.paintSettings(this.brushTextureRadius()),
      this.activePaintSelectionClip(),
      clone,
      this.paintBleedContext()
    );
    if (!engine.begin({ x: point.x, y: point.y, pressure, tiltX, tiltY })) {
      return false;
    }
    this.paintEngine = engine;
    this.uvRevision += 1;
    this.renderer.refreshTexture();
    this.publish();
    return true;
  }

  /** Start a projected rectangle/lasso paint selection in the 3D viewport. */
  private beginPaintScreenSelection(sample: PointerSample): boolean {
    if (this.imagePlacement !== null) {
      return false;
    }
    const node = this.getActiveNode();
    const mode = this.paintSelectionMode;
    if (
      !node ||
      node.reference ||
      (mode !== 'rectangle' && mode !== 'lasso')
    ) {
      return false;
    }
    this.activeEditor = 'paint';
    this.surfaceCursor = null;
    this.paintProjectionCursor = null;
    this.paintScreenSelection = {
      mode,
      pointerId: sample.pointerId,
      startX: sample.clientX,
      startY: sample.clientY,
      additive: sample.shiftKey || sample.metaKey || sample.ctrlKey,
      path: [[sample.clientX, sample.clientY]]
    };
    this.projectError = null;
    this.publish();
    return true;
  }

  /** Extend the projected rectangle/lasso path. */
  private updatePaintScreenSelection(sample: PointerSample): void {
    const state = this.paintScreenSelection;
    if (!state || state.pointerId !== sample.pointerId) {
      return;
    }
    if (state.mode === 'rectangle') {
      const x0 = state.startX;
      const y0 = state.startY;
      const x1 = sample.clientX;
      const y1 = sample.clientY;
      state.path = [
        [x0, y0],
        [x1, y0],
        [x1, y1],
        [x0, y1]
      ];
    } else {
      const previous = state.path[state.path.length - 1];
      if (Math.hypot(sample.clientX - previous[0], sample.clientY - previous[1]) >= 1) {
        state.path.push([sample.clientX, sample.clientY]);
      }
    }
    this.publish();
  }

  /** Resolve the projected rectangle/lasso into face-level paint selection. */
  private finishPaintScreenSelection(): void {
    const state = this.paintScreenSelection;
    this.paintScreenSelection = null;
    if (!state) {
      return;
    }
    const node = this.getActiveNode();
    const selection = this.ensureActivePaintSelection();
    if (!node || !selection) {
      this.publish();
      return;
    }
    const polygon = state.path.map(([x, y]) => ({ x, y }));
    if (polygon.length < 3) {
      this.publish();
      return;
    }
    selection.selectFaces(
      node.mesh,
      node.id,
      this.paintScreenFaces(polygon),
      this.paintSelectionOperation(state.additive)
    );
    this.commitPaintSelectionFaces(selection.faces);
  }

  /** Collect visible evaluated faces touched by a screen polygon. */
  private paintScreenFaces(
    polygon: readonly { x: number; y: number }[]
  ): readonly number[] {
    const node = this.getActiveNode();
    if (!node) {
      return [];
    }
    const evaluated = node.getEvaluatedMesh();
    const evaluatedFaces = new Set<number>();
    for (const face of this.renderer.lassoSelect('face', polygon)) {
      const center = this.renderer.faceCenterClient(face);
      if (center === null) {
        continue;
      }
      const visible = this.renderer.pickFaceAcrossScene(center.x, center.y);
      // Reject faces whose centroid is hidden by another scene object.
      if (visible === null || visible.nodeId === node.id) {
        evaluatedFaces.add(face);
      }
    }
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const point of polygon) {
      minX = Math.min(minX, point.x);
      minY = Math.min(minY, point.y);
      maxX = Math.max(maxX, point.x);
      maxY = Math.max(maxY, point.y);
    }
    const columns = 12;
    const rows = 12;
    for (let row = 1; row < rows; row += 1) {
      const y = minY + ((maxY - minY) * row) / rows;
      for (let column = 1; column < columns; column += 1) {
        const x = minX + ((maxX - minX) * column) / columns;
        if (!this.pointInPolygon(x, y, polygon)) {
          continue;
        }
        const hit = this.renderer.pickFaceAcrossScene(x, y);
        if (hit !== null && hit.nodeId === node.id) {
          evaluatedFaces.add(hit.face);
        }
      }
    }
    const displayIsBase =
      evaluated.mesh === node.mesh || this.isSubdivisionCageNode(node);
    const provenance = evaluated.provenance;
    const bases = new Set<number>();
    for (const face of evaluatedFaces) {
      const base = displayedFaceToBase(
        face,
        displayIsBase,
        provenance?.faceBase
      );
      if (base !== null && base < node.mesh.faceCount) {
        bases.add(base);
      }
    }
    return Array.from(bases);
  }

  private pointInPolygon(
    x: number,
    y: number,
    points: readonly { x: number; y: number }[]
  ): boolean {
    let inside = false;
    for (
      let index = 0, previous = points.length - 1;
      index < points.length;
      previous = index, index += 1
    ) {
      const a = points[index];
      const b = points[previous];
      if (
        (a.y > y) !== (b.y > y) &&
        x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x
      ) {
        inside = !inside;
      }
    }
    return inside;
  }

  /**
   * Start a latched projected gesture on the active object's bound texture.
   *
   * Brush/Eraser paint live; line/shape/gradient gestures show a screen preview
   * and sample the projected surface on release. A miss returns false so
   * InputRouter falls through to camera orbit.
   */
  private beginProjectionPaint(sample: PointerSample): boolean {
    if (
      this.workspace !== 'paint' ||
      this.imagePlacement !== null ||
      (sample.pointerType === 'touch' && this.pencilMode)
    ) {
      return false;
    }
    if (
      this.paintSelectionMode === 'rectangle' ||
      this.paintSelectionMode === 'lasso'
    ) {
      return this.beginPaintScreenSelection(sample);
    }
    const node = this.getActiveNode();
    if (!node || node.reference) {
      return false;
    }
    const textureId = this.effectiveNodeTextureId(node);
    const asset = textureId ? this.textureLibrary.get(textureId) : null;
    if (!asset || !asset.activeLayerId) {
      this.projectError =
        'Assign a texture to the active object before painting in 3D.';
      this.publish();
      return false;
    }
    const hit = this.renderer.pickSurface(sample.clientX, sample.clientY);
    if (!hit || hit.nodeId !== node.id) {
      return false;
    }
    if (this.textureLibrary.activeAssetId !== asset.id) {
      this.textureLibrary.setActive(asset.id);
    }
    if (this.paintEngine) {
      this.cancelTexturePaint();
    }
    this.projectError = null;
    if (this.paintTool === 'clone' && !this.paintSelectionMode) {
      if (
        !this.paintCloneSource ||
        sample.altKey
      ) {
        return this.setPaintCloneSourceFromUv(hit.uv[0], hit.uv[1]);
      }
    }
    if (this.paintSelectionMode) {
      if (
        this.paintSelectionMode !== 'face' &&
        this.paintSelectionMode !== 'island'
      ) {
        // Rectangle and lasso are texture-space tools; a 3D drag must not
        // silently paint or select a single face in those modes.
        return false;
      }
      const evaluated = node.getEvaluatedMesh();
      const evaluatedFace = this.renderer.pickFace(
        sample.clientX,
        sample.clientY
      );
      const baseFace =
        evaluatedFace === null
          ? null
          : (evaluated.provenance?.faceBase[evaluatedFace] ?? evaluatedFace);
      if (baseFace === null) {
        return false;
      }
      return this.applyPaintFaceSelection(
        node,
        [baseFace],
        this.paintSelectionMode === 'island' ? 'island' : 'face',
        sample.shiftKey
      );
    }
    this.surfaceCursor = {
      x: sample.clientX,
      y: sample.clientY,
      size: this.brushScreenDiameter(hit, asset),
      ...this.paintCursorTilt(sample.tiltX, sample.tiltY)
    };
    if (this.paintTool === 'fill') {
      const fill = this.projectedUvIsland(node, hit.face, asset);
      if (!fill) {
        this.projectError = 'No UV island contains the selected surface.';
        this.publish();
        return false;
      }
      const engine = new PaintEngine(
        asset,
        asset.activeLayerId,
        this.paintSettings(1),
        this.activePaintSelectionClip(),
        null,
        this.paintBleedContext()
      );
      if (!engine.beginProjected({
        x: hit.uv[0] * asset.width,
        y: (1 - hit.uv[1]) * asset.height,
        pressure: this.projectionPressure(sample)
      })) {
        return false;
      }
      engine.fillProjected(fill.path, fill.bounds);
      this.projectedPaint = {
        mode: 'engine',
        engine,
        asset,
        nodeId: node.id,
        pointerId: sample.pointerId
      };
      this.uvRevision += 1;
      this.renderer.refreshTexture();
      this.publish();
      return true;
    }
    if (this.paintTool === 'line' || this.paintTool === 'rectangle' ||
        this.paintTool === 'ellipse' || this.paintTool === 'gradient') {
      const shape = {
        tool: this.paintTool,
        asset,
        nodeId: node.id,
        pointerId: sample.pointerId,
        startX: sample.clientX,
        startY: sample.clientY,
        endX: sample.clientX,
        endY: sample.clientY,
        pressure: this.projectionPressure(sample),
        pointerType: sample.pointerType
      };
      this.projectedShape = shape;
      this.projectionPreview = this.shapePreview(shape);
      this.publish();
      return true;
    }
    const mesh = this.renderer.projectPaintMesh();
    const rect = this.renderer.getCanvasRect();
    if (!mesh || rect.width <= 0 || rect.height <= 0) {
      this.projectError = 'The active surface cannot be projected for painting.';
      this.publish();
      return false;
    }
    const screenRadius = Math.max(
      1,
      this.brushScreenDiameter(hit, asset) * 0.5
    );
    const destinationX = hit.uv[0] * asset.width;
    const destinationY = (1 - hit.uv[1]) * asset.height;
    const clone = this.clonePaintSourceFor(
      asset,
      asset.activeLayerId,
      destinationX,
      destinationY
    );
    if (this.paintTool === 'clone' && !clone) {
      return false;
    }
    const session = new ProjectedPaintSession(
      asset,
      asset.activeLayerId,
      this.paintSettings(1),
      mesh,
      rect.width,
      rect.height,
      screenRadius,
      this.activePaintSelectionClip(),
      clone,
      this.paintBleedContext()
    );
    const screenPoint = {
      x: sample.clientX - rect.left,
      y: sample.clientY - rect.top,
      pressure: this.projectionPressure(sample),
      tiltX: sample.tiltX,
      tiltY: sample.tiltY
    };
    if (!session.begin(screenPoint)) {
      this.projectError = 'The active texture layer cannot be painted.';
      this.publish();
      return false;
    }
    this.projectedPaint = {
      mode: 'session',
      session,
      asset,
      nodeId: node.id,
      pointerId: sample.pointerId
    };
    this.uvRevision += 1;
    this.renderer.refreshTexture();
    this.publish();
    return true;
  }

  /** Build a texture-space path for the seam-bounded UV chart of one face. */
  private projectedUvIsland(
    node: MeshNode,
    evaluatedFace: number,
    asset: TextureAsset
  ): {
    path: Path2D;
    bounds: { minX: number; minY: number; maxX: number; maxY: number };
  } | null {
    const evaluated = node.getEvaluatedMesh();
    const baseFace =
      evaluated.provenance?.faceBase[evaluatedFace] ?? evaluatedFace;
    const chart = extractUvCharts(node.mesh).find((candidate) =>
      candidate.faces.includes(baseFace)
    );
    if (!chart) {
      return null;
    }
    const mesh = node.mesh;
    const path = new Path2D();
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const face of chart.faces) {
      const start = mesh.faceHalfEdge[face];
      let halfEdge = start;
      let first = true;
      do {
        const x = mesh.heUv[halfEdge * 2] * asset.width;
        const y = (1 - mesh.heUv[halfEdge * 2 + 1]) * asset.height;
        if (first) {
          path.moveTo(x, y);
          first = false;
        } else {
          path.lineTo(x, y);
        }
        minX = Math.min(minX, x);
        minY = Math.min(minY, y);
        maxX = Math.max(maxX, x);
        maxY = Math.max(maxY, y);
        halfEdge = mesh.heNext[halfEdge];
      } while (halfEdge !== start);
      path.closePath();
    }
    if (!Number.isFinite(minX) || !Number.isFinite(minY)) {
      return null;
    }
    return {
      path,
      bounds: { minX, minY, maxX, maxY }
    };
  }

  private shapePreview(shape: NonNullable<typeof this.projectedShape>): ProjectionPreview {
    return {
      kind: shape.tool,
      startX: shape.startX,
      startY: shape.startY,
      endX: shape.endX,
      endY: shape.endY,
      size: this.uvBrushSize,
      filled: this.paintShapeFilled,
      gradient: this.paintGradient,
      color: this.uvBrushColor,
      colorAlpha: this.uvBrushColorAlpha,
      secondaryColor: this.paintSecondaryColor,
      secondaryColorAlpha: this.paintSecondaryColorAlpha
    };
  }

  /** Brush radius in texture texels, shared by pane and projection. */
  private brushTextureRadius(): number {
    return Math.max(0.5, Math.min(512, this.uvBrushSize / 2));
  }

  private projectionRadius(): number {
    return this.brushTextureRadius();
  }

  /** Convert the texture-space brush diameter into a projected screen size. */
  private brushScreenDiameter(
    hit: { uvPerCssPixel: number },
    asset: TextureAsset
  ): number {
    const texelsPerCss = Math.max(1e-6, hit.uvPerCssPixel * asset.width);
    return Math.max(1, Math.min(320, this.uvBrushSize / texelsPerCss));
  }

  /** Schedule one projected paint pass for the next displayed frame. */
  private scheduleProjectedFrame(): void {
    if (this.projectedFrame !== 0) {
      return;
    }
    this.projectedFrame = requestAnimationFrame(() => {
      this.projectedFrame = 0;
      this.flushProjectedFrame();
    });
  }

  /** Apply all projected samples accumulated since the previous frame. */
  private flushProjectedFrame(): void {
    if (this.projectedFrame !== 0) {
      cancelAnimationFrame(this.projectedFrame);
      this.projectedFrame = 0;
    }
    if (this.projectedPending.length === 0) {
      return;
    }
    const samples = this.projectedPending.splice(0);
    this.updateProjectionPaintBatch(samples);
  }

  private discardProjectedFrame(): void {
    this.projectedPending.length = 0;
    if (this.projectedFrame !== 0) {
      cancelAnimationFrame(this.projectedFrame);
      this.projectedFrame = 0;
    }
  }

  /**
   * Apply all coalesced Pencil samples from one pointer frame.
   *
   * Surface picks still run per sample, but the texture upload and UI publish
   * happen once for the batch.
   */
  private updateProjectionPaintBatch(
    samples: readonly PointerSample[]
  ): void {
    const finalSample = samples[samples.length - 1];
    if (!finalSample) {
      return;
    }
    const shape = this.projectedShape;
    if (shape) {
      if (shape.pointerId !== finalSample.pointerId) {
        return;
      }
      shape.endX = finalSample.clientX;
      shape.endY = finalSample.clientY;
      this.projectionPreview = this.shapePreview(shape);
      this.surfaceCursor = {
        x: finalSample.clientX,
        y: finalSample.clientY,
        size: this.surfaceCursor?.size ?? 2,
        ...this.paintCursorTilt(finalSample.tiltX, finalSample.tiltY)
      };
      this.publish();
      return;
    }
    const state = this.projectedPaint;
    if (!state || state.pointerId !== finalSample.pointerId) {
      return;
    }
    if (state.mode !== 'session') {
      return;
    }
    const rect = this.renderer.getCanvasRect();
    const screenSamples = samples.map((sample) => ({
      x: sample.clientX - rect.left,
      y: sample.clientY - rect.top,
      pressure: this.projectionPressure(sample),
      tiltX: sample.tiltX,
      tiltY: sample.tiltY
    }));
    const updated = state.session.addBatch(screenSamples);
    const lastSample = samples[samples.length - 1];
    const hit = lastSample
      ? this.renderer.pickSurface(lastSample.clientX, lastSample.clientY)
      : null;
    this.surfaceCursor =
      hit && hit.nodeId === state.nodeId
        ? {
            x: lastSample.clientX,
            y: lastSample.clientY,
            size: this.brushScreenDiameter(hit, state.asset),
            ...this.paintCursorTilt(lastSample.tiltX, lastSample.tiltY)
          }
        : null;
    if (updated) {
      this.uvRevision += 1;
      this.renderer.refreshTexture();
    }
    this.publish();
  }

  private finishProjectionPaint(): void {
    this.flushProjectedFrame();
    if (this.projectedShape) {
      this.commitProjectedShape();
      return;
    }
    const state = this.projectedPaint;
    if (!state) {
      return;
    }
    this.projectedPaint = null;
    if (state.mode === 'session') {
      state.session.finish();
    } else {
      state.engine.finish();
    }
    const patch = state.asset.endPaint();
    if (patch) {
      this.history.execute(new PaintTextureCommand(state.asset, patch));
    }
    this.surfaceCursor = null;
    this.renderer.refreshTexture();
    this.publish();
  }

  private cancelProjectionPaint(): void {
    this.discardProjectedFrame();
    if (this.projectedShape) {
      this.projectedShape = null;
      this.projectionPreview = null;
      this.surfaceCursor = null;
      this.publish();
      return;
    }
    const state = this.projectedPaint;
    if (!state) {
      return;
    }
    this.projectedPaint = null;
    this.surfaceCursor = null;
    if (state.mode === 'session') {
      state.session.cancel();
    } else {
      state.engine.cancel();
    }
    this.renderer.refreshTexture();
    this.publish();
  }

  /**
   * Continue a texture-space paint stroke with all samples from one pointer
   * frame.
   *
   * Coalesced Pencil events can contain several samples; applying them one at
   * a time used to upload the whole texture and publish the UI snapshot per
   * sample. Batch the raster work and refresh/publish once per animation frame.
   */
  updateTexturePaintBatch(
    samples: readonly PaintSample[],
    width: number,
    height: number
  ): void {
    if (!this.paintEngine || samples.length === 0) {
      return;
    }
    const asset = this.textureStack;
    const textureSamples: PaintSample[] = [];
    for (const sample of samples) {
      const point = paintPointToTexture(
        sample.x,
        sample.y,
        width,
        height,
        asset.width,
        asset.height,
        24,
        this.paintViewState()
      );
      if (!point) {
        continue;
      }
      textureSamples.push({
        x: point.x,
        y: point.y,
        pressure: sample.pressure,
        tiltX: sample.tiltX ?? 0,
        tiltY: sample.tiltY ?? 0
      });
    }
    if (textureSamples.length === 0) {
      return;
    }
    this.paintEngine.updateBatch(textureSamples);
    this.uvRevision += 1;
    this.renderer.refreshTexture();
    this.publish();
  }

  /** Continue a texture-space paint stroke. */
  updateTexturePaint(
    x: number,
    y: number,
    width: number,
    height: number,
    pressure: number,
    tiltX = 0,
    tiltY = 0
  ): void {
    this.updateTexturePaintBatch(
      [{ x, y, pressure, tiltX, tiltY }],
      width,
      height
    );
  }

  finishTexturePaint(): void {
    const engine = this.paintEngine;
    if (!engine) {
      return;
    }
    this.paintEngine = null;
    engine.finish();
    const asset = this.textureStack;
    const patch = asset.endPaint();
    if (patch) {
      this.history.execute(new PaintTextureCommand(asset, patch));
    }
    this.renderer.refreshTexture();
    this.publish();
  }

  cancelTexturePaint(): void {
    const engine = this.paintEngine;
    if (!engine) {
      return;
    }
    this.paintEngine = null;
    engine.cancel();
    this.renderer.refreshTexture();
    this.publish();
  }

  /**
   * Pick a UV corner in panel-local CSS pixels.
   *
   * A plain click on an already selected corner preserves the rest of a
   * multi-selection so the same pointer-down can begin a drag; a plain click on
   * an unselected corner replaces the set.
   */
  pickUvCorner(
    x: number,
    y: number,
    width: number,
    height: number,
    additive: boolean
  ): boolean {
    const node = this.getActiveNode();
    if (!node) {
      return false;
    }
    const projection = this.uvProjection(node.mesh, width, height);
    let hit: number | null = null;
    if (!additive && this.uvSelection.size > 0) {
      // Coincident UV corners are common across seams. Prefer a corner that is
      // already selected so clicking a multi-corner island starts a drag
      // instead of replacing the set with an arbitrary duplicate.
      let bestDistanceSq = 16 * 16;
      for (const corner of this.uvSelection) {
        if (corner < 0 || corner >= node.mesh.halfEdgeCount) {
          continue;
        }
        const point = uvToCanvas(node.mesh.getCornerUv(corner), projection);
        const distanceSq = (point.x - x) ** 2 + (point.y - y) ** 2;
        if (distanceSq <= bestDistanceSq) {
          bestDistanceSq = distanceSq;
          hit = corner;
        }
      }
    }
    hit ??= pickNearestUvCorner(node.mesh, x, y, projection);
    if (hit === null) {
      if (!additive && this.uvSelection.size > 0) {
        this.uvSelection.clear();
        this.uvRevision += 1;
        this.publish();
      }
      return false;
    }
    if (additive) {
      if (this.uvSelection.has(hit)) {
        this.uvSelection.delete(hit);
      } else {
        this.uvSelection.add(hit);
      }
    } else if (!this.uvSelection.has(hit)) {
      this.uvSelection.clear();
      this.uvSelection.add(hit);
    }
    this.uvRevision += 1;
    this.linkUvSelectionTo3d();
    this.publish();
    return true;
  }

  /** Capture the selected UV corners and drag basis before a drag. */
  beginUvDrag(
    x: number,
    y: number,
    width: number,
    height: number
  ): boolean {
    return this.startUvDrag(
      x,
      y,
      width,
      height,
      this.uvTransformMode,
      this.uvAxisLock
    );
  }

  private startUvDrag(
    x: number,
    y: number,
    width: number,
    height: number,
    mode: UvTransformMode,
    axisLock: UvAxisLock
  ): boolean {
    const node = this.getActiveNode();
    this.uvGizmoHandle = null;
    if (!node || this.uvSelection.size === 0) {
      return false;
    }
    const corners = Array.from(this.uvSelection)
      .filter((corner) => corner >= 0 && corner < node.mesh.halfEdgeCount)
      .sort((a, b) => a - b);
    if (corners.length === 0) {
      return false;
    }
    const before = corners.map((corner) => node.mesh.getCornerUv(corner));
    const projection = this.uvProjection(node.mesh, width, height);
    const startUv: Vec2 = [
      (x - projection.offsetX) / projection.scale,
      (height - projection.offsetY - y) / projection.scale
    ];
    const pivot = uvMedian(before);
    const startAngle = Math.atan2(
      startUv[1] - pivot[1],
      startUv[0] - pivot[0]
    );
    const startDistance = Math.max(
      1e-6,
      Math.hypot(startUv[0] - pivot[0], startUv[1] - pivot[1])
    );
    this.uvDragScale = mode === 'scale' ? 1 : null;
    this.uvDrag = {
      node,
      mode,
      corners,
      before,
      pivot,
      startUv,
      startAngle,
      startDistance,
      axisLock
    };
    return true;
  }

  /**
   * Start a transform from a 2D UV gizmo handle.
   *
   * A single vertex remains direct-manipulation only; multi-corner vertex,
   * edge, face, and island selections get the explicit U/V and rotation
   * handles.
   */
  beginUvGizmoDrag(
    x: number,
    y: number,
    width: number,
    height: number
  ): boolean {
    const node = this.getActiveNode();
    if (
      !node ||
      !this.uvOpen ||
      this.uvSelection.size === 0 ||
      (this.uvSelectionMode === 'vertex' && this.uvSelection.size < 2)
    ) {
      return false;
    }
    const corners = Array.from(this.uvSelection)
      .filter((corner) => corner >= 0 && corner < node.mesh.halfEdgeCount);
    if (corners.length === 0) {
      return false;
    }
    const pivot = uvMedian(corners.map((corner) => node.mesh.getCornerUv(corner)));
    const projection = this.uvProjection(node.mesh, width, height);
    const layout = uvGizmoLayout(pivot, projection);
    const handle = pickUvGizmoHandle(
      layout,
      this.uvTransformMode,
      x,
      y
    );
    if (!handle) {
      return false;
    }
    const axisLock = handle === 'u' ? 'u' : handle === 'v' ? 'v' : null;
    if (!this.startUvDrag(x, y, width, height, this.uvTransformMode, axisLock)) {
      return false;
    }
    this.uvGizmoHandle = handle;
    this.uvPendingClick = null;
    this.uvRevision += 1;
    this.publish();
    return true;
  }

  /** Start a keyboard-driven live UV transform. */
  beginUvKeyboardTransform(
    kind: 'move' | 'rotate' | 'scale',
    width: number,
    height: number,
    anchorX: number,
    anchorY: number
  ): boolean {
    const node = this.getActiveNode();
    if (!node || !this.uvOpen || this.uvSelection.size === 0) {
      return false;
    }
    this.uvTransformMode = kind;
    const projection = this.uvProjection(node.mesh, width, height);
    const corners = [...this.uvSelection];
    const pivot = uvMedian(corners.map((corner) => node.mesh.getCornerUv(corner)));
    const pivotPoint = uvToCanvas(pivot, projection);
    let startX = anchorX;
    let startY = anchorY;
    if (kind !== 'move') {
      const distance = Math.hypot(anchorX - pivotPoint.x, anchorY - pivotPoint.y);
      if (distance < 24) {
        startX = pivotPoint.x + 80;
        startY = pivotPoint.y;
      }
    }
    if (!this.beginUvDrag(startX, startY, width, height)) {
      return false;
    }
    this.publish();
    return true;
  }

  updateUvKeyboardTransform(
    x: number,
    y: number,
    width: number,
    height: number
  ): void {
    this.updateUvDrag(x, y, width, height);
  }

  finishUvKeyboardTransform(): void {
    this.finishUvDrag();
  }

  cancelUvKeyboardTransform(): void {
    this.cancelUvDrag();
  }

  /** Apply an absolute UV-space pointer position to the active UV drag. */
  updateUvDrag(
    x: number,
    y: number,
    width: number,
    height: number,
    shiftFine = false
  ): void {
    const drag = this.uvDrag;
    if (!drag) {
      return;
    }
    if (
      this.uvPendingClick &&
      uvClickMoved(
        this.uvPendingClick.startX,
        this.uvPendingClick.startY,
        x,
        y
      )
    ) {
      this.uvPendingClick = null;
    }
    const projection = this.uvProjection(drag.node.mesh, width, height);
    const current: Vec2 = [
      (x - projection.offsetX) / projection.scale,
      (height - projection.offsetY - y) / projection.scale
    ];
    const next: Vec2[] = drag.before.map((uv) => [...uv] as Vec2);
    const precision = this.uvFineMode || shiftFine ? 0.1 : 1;
    const startRadius = drag.startDistance * projection.scale;
    const pivotSensitivity = Math.min(1, Math.max(0.15, startRadius / 40));
    if (drag.mode === 'move') {
      let du = (current[0] - drag.startUv[0]) * precision;
      let dv = (current[1] - drag.startUv[1]) * precision;
      if (drag.axisLock === 'u') {
        dv = 0;
      } else if (drag.axisLock === 'v') {
        du = 0;
      }
      const snap = this.snapPolicy;
      du = snap.uv(du);
      dv = snap.uv(dv);
      for (let index = 0; index < next.length; index += 1) {
        next[index][0] += du;
        next[index][1] += dv;
      }
    } else if (drag.mode === 'rotate') {
      const angle = Math.atan2(
        current[1] - drag.pivot[1],
        current[0] - drag.pivot[0]
      );
      let radians = shortestAngleDelta(drag.startAngle, angle);
      radians *= precision * pivotSensitivity;
      radians = this.snapPolicy.rotation(radians);
      for (let index = 0; index < next.length; index += 1) {
        next[index] = rotateUv(drag.before[index], drag.pivot, radians);
      }
    } else {
      const distance = Math.hypot(
        current[0] - drag.pivot[0],
        current[1] - drag.pivot[1]
      );
      // Scale from pointer displacement, not an unbounded distance ratio.
      // Starting near the pivot therefore cannot cause an explosive factor.
      const radius = distance * projection.scale;
      let factor = uvScaleFactor(startRadius, radius, precision);
      this.uvDragScale = factor;
      factor = this.snapPolicy.scale(factor);
      for (let index = 0; index < next.length; index += 1) {
        next[index] = scaleUv(
          drag.before[index],
          drag.pivot,
          factor,
          drag.axisLock
        );
      }
    }
    if (this.uvClampMode && next.length > 0) {
      let minU = Infinity;
      let maxU = -Infinity;
      let minV = Infinity;
      let maxV = -Infinity;
      for (const [u, v] of next) {
        minU = Math.min(minU, u);
        maxU = Math.max(maxU, u);
        minV = Math.min(minV, v);
        maxV = Math.max(maxV, v);
      }
      if (maxU - minU <= 1.000001) {
        const shiftU = minU < 0 ? -minU : maxU > 1 ? 1 - maxU : 0;
        if (shiftU !== 0) {
          for (const uv of next) uv[0] += shiftU;
        }
      }
      if (maxV - minV <= 1.000001) {
        const shiftV = minV < 0 ? -minV : maxV > 1 ? 1 - maxV : 0;
        if (shiftV !== 0) {
          for (const uv of next) uv[1] += shiftV;
        }
      }
    }
    for (let index = 0; index < drag.corners.length; index += 1) {
      drag.node.mesh.setCornerUv(drag.corners[index], next[index]);
    }
    this.uvRevision += 1;
    this.renderer.refreshNode(drag.node.id);
    this.publish();
  }

  /** Resolve a no-move UV click that preserved a larger selection. */
  finishUvClick(): void {
    const pending = this.uvPendingClick;
    this.uvPendingClick = null;
    if (!pending) {
      return;
    }
    if (pending.action === 'remove') {
      for (const corner of pending.corners) {
        this.uvSelection.delete(corner);
      }
    } else {
      this.uvSelection.clear();
      for (const corner of pending.corners) {
        this.uvSelection.add(corner);
      }
    }
    this.uvActiveChart = pending.chart;
    this.uvRevision += 1;
    this.linkUvSelectionTo3d();
    this.publish();
    this.recordSelection(pending.before, 'Select UV element');
  }

  /** Commit the current UV drag as one localized command. */
  finishUvDrag(): void {
    this.uvPendingClick = null;
    const drag = this.uvDrag;
    if (!drag) {
      return;
    }
    this.uvDrag = null;
    this.uvDragScale = null;
    this.uvGizmoHandle = null;
    const after = drag.corners.map((corner) => drag.node.mesh.getCornerUv(corner));
    const changed = after.some((uv, index) =>
      uv.some(
        (value, component) =>
          Math.abs(value - drag.before[index][component]) > 1e-7
      )
    );
    if (!changed) {
      this.publish();
      return;
    }
    const verb =
      drag.mode === 'rotate'
        ? 'Rotate'
        : drag.mode === 'scale'
          ? 'Scale'
          : 'Move';
    this.history.execute(
      new MoveUvCornersCommand(
        drag.node.mesh,
        drag.node.id,
        drag.corners,
        drag.before,
        after,
        `${verb} ${drag.corners.length} UV corner${drag.corners.length === 1 ? '' : 's'}`
      )
    );
  }

  /** Apply an exact UV-space move to the selected corners. */
  applyUvMove(du: number, dv: number): void {
    if (!Number.isFinite(du) || !Number.isFinite(dv)) {
      return;
    }
    this.commitExactUvTransform(
      (uv) => [uv[0] + du, uv[1] + dv],
      'Move'
    );
  }

  /** Apply an exact rotation in degrees around the UV median. */
  applyUvRotate(degrees: number): void {
    if (!Number.isFinite(degrees)) {
      return;
    }
    const pivot = this.selectedUvPivot();
    if (!pivot) {
      return;
    }
    const radians = (degrees * Math.PI) / 180;
    this.commitExactUvTransform(
      (uv) => rotateUv(uv, pivot, radians),
      'Rotate'
    );
  }

  /** Apply an exact scale factor around the UV median. */
  applyUvScale(factor: number): void {
    if (!Number.isFinite(factor) || factor <= 0) {
      return;
    }
    const pivot = this.selectedUvPivot();
    if (!pivot) {
      return;
    }
    this.commitExactUvTransform(
      (uv) => scaleUv(uv, pivot, factor, this.uvAxisLock),
      'Scale'
    );
  }

  private selectedUvPivot(): Vec2 | null {
    const node = this.getActiveNode();
    if (!node || this.uvSelection.size === 0) {
      return null;
    }
    const values = Array.from(this.uvSelection)
      .filter((corner) => corner >= 0 && corner < node.mesh.halfEdgeCount)
      .map((corner) => node.mesh.getCornerUv(corner));
    return values.length > 0 ? uvMedian(values) : null;
  }

  private commitExactUvTransform(
    transform: (uv: Vec2) => Vec2,
    verb: string
  ): void {
    const node = this.getActiveNode();
    if (!node) {
      return;
    }
    const corners = Array.from(this.uvSelection)
      .filter((corner) => corner >= 0 && corner < node.mesh.halfEdgeCount)
      .sort((a, b) => a - b);
    if (corners.length === 0) {
      return;
    }
    const before = corners.map((corner) => node.mesh.getCornerUv(corner));
    const after = before.map((uv) => transform(uv));
    if (
      after.every((uv, index) =>
        uv.every(
          (value, component) =>
            Math.abs(value - before[index][component]) <= 1e-9
        )
      )
    ) {
      return;
    }
    this.history.execute(
      new MoveUvCornersCommand(
        node.mesh,
        node.id,
        corners,
        before,
        after,
        `${verb} ${corners.length} UV corner${corners.length === 1 ? '' : 's'}`
      )
    );
  }

  /** Restore the UVs captured at drag start. */
  cancelUvDrag(): void {
    this.uvPendingClick = null;
    this.uvDragScale = null;
    this.uvGizmoHandle = null;
    const drag = this.uvDrag;
    if (!drag) {
      return;
    }
    this.uvDrag = null;
    for (let index = 0; index < drag.corners.length; index += 1) {
      drag.node.mesh.setCornerUv(drag.corners[index], drag.before[index]);
    }
    this.uvRevision += 1;
    this.renderer.refreshNode(drag.node.id);
    this.publish();
  }

  setSelectionMode(mode: SelectionMode): void {
    if (this.selection.mode === mode) {
      return;
    }
    const blockedBefore = this.selectionSyncIsBlocked();
    const previousLightId = this.activeLightId;
    if (this.drag) {
      this.cancelToolPointer();
    }
    this.selection.setMode(mode);
    if (mode !== 'vertex') {
      this.axisLock = null;
    }
    if (
      this.canUseSelectionFastPath(
        this.activeNodeId,
        previousLightId,
        blockedBefore
      )
    ) {
      this.syncSelectionScene();
    } else {
      this.syncScene();
    }
    this.publish();
  }

  /** Set the sticky selection combination used by clicks and lasso. */
  setSelectionCombineMode(mode: SelectionCombineMode): void {
    if (this.selectionCombineMode === mode) {
      return;
    }
    this.selectionCombineMode = mode;
    this.publish();
  }

  /** Toggle edge-loop expansion and expand an existing edge selection. */
  setLoopSelect(enabled: boolean): void {
    if (this.loopSelect === enabled) {
      return;
    }
    const before = this.captureSelection();
    this.loopSelect = enabled && this.selection.mode === 'edge';
    if (this.loopSelect && this.selection.count > 0) {
      const node = this.getActiveNode();
      if (node) {
        const expanded = collectEdgeLoops(
          node.mesh,
          this.selection.values()
        );
        if (expanded.length > this.selection.count) {
          this.selection.setValues(expanded);
          this.syncScene();
          this.recordSelection(before, 'Select edge loop');
        }
      }
    }
    this.publish();
  }

  /** Mark the pane that owns contextual selection and tool commands. */
  setActiveEditor(editor: EditorPane): void {
    if (editor === '3d' && this.workspace === 'paint') {
      return;
    }
    if (editor === 'uv' && (!this.uvOpen || this.uvPaintMode)) {
      return;
    }
    if (editor === 'paint' && (!this.uvOpen || !this.uvPaintMode)) {
      return;
    }
    if (this.activeEditor === editor) {
      return;
    }
    this.activeEditor = editor;
    this.publish();
  }

  /** Select all elements in the current mode in the active editor. */
  selectAllActive(): void {
    if (this.getActiveNode()?.reference) {
      return;
    }
    if (this.activeEditor === 'paint') {
      this.selectAllPaint();
      return;
    }
    if (this.activeEditor === 'uv' && this.uvOpen) {
      this.selectAllUv();
    } else {
      this.selectAll3d();
    }
  }

  /** Clear the element selection in the active editor. */
  clearSelectionActive(): void {
    if (this.activeEditor === 'paint') {
      this.clearPaintSelection();
      return;
    }
    if (this.activeEditor === 'uv' && this.uvOpen) {
      this.clearUvSelectionOnClick();
      return;
    }
    this.clear3dSelection();
  }

  /** Clear the 3D element selection as one lightweight undo step. */
  private clear3dSelection(): void {
    if (this.selection.count === 0) {
      return;
    }
    const blockedBefore = this.selectionSyncIsBlocked();
    const previousLightId = this.activeLightId;
    const before = this.captureSelection();
    this.selection.clear();
    if (
      this.canUseSelectionFastPath(
        this.activeNodeId,
        previousLightId,
        blockedBefore
      )
    ) {
      this.syncSelectionScene();
    } else {
      this.syncScene();
    }
    this.publish();
    this.recordSelection(before, 'Clear selection');
  }

  /** Orbit the viewport camera by a CSS-pixel delta from an overlay gizmo. */
  orbitView(dx: number, dy: number): void {
    this.renderer.orbit(dx, dy);
  }

  /** Whether this node currently has an enabled subdivision modifier. */
  private hasEnabledSubdivision(node: MeshNode | null): boolean {
    return (
      node !== null &&
      node.modifiers.some(
        (modifier) => modifier.type === 'subdivision' && modifier.enabled
      )
    );
  }

  /** Whether the active node is being edited through its pre-subdivision cage. */
  private isSubdivisionCageNode(node: MeshNode | null): boolean {
    return (
      this.workspace === 'model' &&
      this.activeGroupId === null &&
      !this.subdivisionResultView &&
      node !== null &&
      node.id === this.activeNodeId &&
      this.hasEnabledSubdivision(node)
    );
  }

  /** Evaluation currently shown for selection and edit mapping. */
  private displayEvaluation(node: MeshNode): EvaluatedMesh {
    if (this.isSubdivisionCageNode(node)) {
      const cage = node.getSubdivisionCageMesh();
      if (cage) {
        return cage;
      }
    }
    return node.getEvaluatedMesh();
  }

  /** Switch the active subdivision object between cage editing and shaded result. */
  setSubdivisionResultView(value: boolean): void {
    if (this.subdivisionResultView === value) {
      return;
    }
    this.subdivisionResultView = value;
    this.syncScene();
    this.publish();
  }

  /** Add a default modifier to the active node's stack. */
  addModifier(kind: ModifierKind): void {
    const node = this.getActiveNode();
    if (!node) {
      return;
    }
    if (node.modifiers.length >= 12) {
      this.projectError = 'A node can have at most 12 modifiers.';
      this.publish();
      return;
    }
    const modifier = createModifier(kind);
    if (kind === 'subdivision') {
      this.subdivisionResultView = false;
    }
    this.applyModifiers(
      node,
      [...node.modifiers, modifier],
      `Add ${modifierLabel(modifier)}`
    );
  }

  /** Enable or disable one modifier. */
  toggleModifier(id: string): void {
    const node = this.getActiveNode();
    if (!node) {
      return;
    }
    const target = node.modifiers.find((modifier) => modifier.id === id);
    if (!target) {
      return;
    }
    this.applyModifiers(
      node,
      node.modifiers.map((modifier) =>
        modifier.id === id
          ? validateModifier({ ...modifier, enabled: !modifier.enabled })
          : modifier
      ),
      target.enabled
        ? `Disable ${modifierLabel(target)}`
        : `Enable ${modifierLabel(target)}`
    );
  }

  /** Remove one modifier from the stack. */
  removeModifier(id: string): void {
    const node = this.getActiveNode();
    if (!node) {
      return;
    }
    const target = node.modifiers.find((modifier) => modifier.id === id);
    if (!target) {
      return;
    }
    this.applyModifiers(
      node,
      node.modifiers.filter((modifier) => modifier.id !== id),
      `Remove ${modifierLabel(target)}`
    );
  }

  /** Move a modifier one position up or down in evaluation order. */
  moveModifier(id: string, direction: -1 | 1): void {
    const node = this.getActiveNode();
    if (!node) {
      return;
    }
    const index = node.modifiers.findIndex((modifier) => modifier.id === id);
    const nextIndex = index + direction;
    if (index < 0 || nextIndex < 0 || nextIndex >= node.modifiers.length) {
      return;
    }
    const next = [...node.modifiers];
    const [modifier] = next.splice(index, 1);
    next.splice(nextIndex, 0, modifier);
    this.applyModifiers(node, next, `Reorder ${modifierLabel(modifier)}`);
  }

  /** Edit safe parameters of one modifier. */
  updateModifier(id: string, patch: ModifierPatch): void {
    const node = this.getActiveNode();
    if (!node) {
      return;
    }
    const target = node.modifiers.find((modifier) => modifier.id === id);
    if (!target) {
      return;
    }
    this.applyModifiers(
      node,
      node.modifiers.map((modifier) =>
        modifier.id === id
          ? validateModifier({ ...modifier, ...patch })
          : modifier
      ),
      `Edit ${modifierLabel(target)}`
    );
  }

  private applyModifiers(
    node: MeshNode,
    next: readonly Modifier[],
    label: string
  ): void {
    try {
      const validated = validateModifiers(next);
      const before = cloneModifiers(node.modifiers);
      const unchanged =
        before.length === validated.length &&
        before.every(
          (modifier, index) =>
            JSON.stringify(modifier) === JSON.stringify(validated[index])
        );
      if (unchanged) {
        return;
      }
      if (this.drag || this.gizmoDrag) {
        this.cancelToolPointer();
      }
      this.history.execute(
        new SetModifiersCommand(node, before, validated, label)
      );
    } catch (error) {
      this.projectError = this.errorMessage(error);
      this.publish();
    }
  }

  /** Why the active modifier stack cannot be applied, or null when it can. */
  private modifierApplyBlockedReason(): string | null {
    const node = this.getActiveNode();
    if (!node) {
      return 'Select a mesh object first.';
    }
    if (node.reference || this.getActiveGroup() !== null) {
      return 'Select a mesh object first.';
    }
    if (this.meshPoseEdit) {
      return 'Finish the Mesh Motion pose before applying modifiers.';
    }
    if (
      this.document.animation.activeClip.modulators.some(
        (modulator) =>
          modulator.enabled &&
          (modulator.targetKind === 'modifier' ||
            modulator.targetKind === 'shape-key') &&
          modulator.targetId === node.id
      )
    ) {
      return 'Disable geometry modulators before applying modifiers.';
    }
    if (this.drag || this.gizmoDrag || this.modalTransform || this.actionDrag) {
      return 'Finish the current edit before applying modifiers.';
    }
    const enabledGeometryModifiers = node.modifiers.filter(
      (modifier) =>
        modifier.enabled &&
        MODIFIER_DEFINITIONS[modifier.type].category === 'geometry'
    );
    if (enabledGeometryModifiers.length === 0) {
      return 'No enabled geometry modifiers to apply.';
    }
    if (node.shapeKeys.length > 0) {
      return 'Applying a modifier would invalidate shape keys.';
    }
    if (
      this.document.animation.meshTracks.some(
        (track) => track.targetId === node.id
      )
    ) {
      return 'Applying a modifier would invalidate Mesh Motion keys.';
    }
    const evaluated = node.getEvaluatedMesh();
    if (evaluated.error) {
      return evaluated.error;
    }
    return null;
  }

  /**
   * Bake one modifier and the enabled geometry modifiers above it.
   *
   * Applying a modifier later in the stack would otherwise change what the
   * remaining modifiers receive, so the prefix is baked as one ordered unit.
   */
  applyModifier(id: string): void {
    const node = this.getActiveNode();
    if (!node) {
      return;
    }
    const reason = this.modifierApplyBlockedReason();
    if (reason) {
      this.notify('warning', 'Cannot apply modifier', reason);
      return;
    }
    const index = node.modifiers.findIndex((modifier) => modifier.id === id);
    if (index < 0) {
      return;
    }
    const target = node.modifiers[index];
    if (
      !target.enabled ||
      MODIFIER_DEFINITIONS[target.type].category !== 'geometry'
    ) {
      this.notify(
        'warning',
        'Cannot apply modifier',
        'Only enabled geometry modifiers can be applied.'
      );
      return;
    }
    const prefix = node.modifiers
      .slice(0, index + 1)
      .filter(
        (modifier) =>
          modifier.enabled &&
          MODIFIER_DEFINITIONS[modifier.type].category === 'geometry'
      );
    if (prefix.length === 0) {
      return;
    }
    let evaluatedMesh;
    try {
      evaluatedMesh = evaluateModifiersWithProvenance(node.mesh, prefix).mesh;
    } catch (error) {
      this.notify(
        'warning',
        'Cannot apply modifier',
        error instanceof Error ? error.message : String(error)
      );
      return;
    }
    const before = cloneModifiers(node.modifiers);
    const removed = new Set(prefix.map((modifier) => modifier.id));
    const retained = before.filter((modifier) => !removed.has(modifier.id));
    this.lastLoopCut = null;
    this.armedAction = null;
    this.renderer.setActionPreviewLine(null);
    this.selection.clear();
    this.selection.setContext(node.id, this.selection.mode);
    this.history.execute(
      new CompositeCommand(`Apply ${modifierLabel(target)}`, [
        new ReplaceMeshCommand(
          node,
          node.mesh,
          evaluatedMesh,
          `Apply ${modifierLabel(target)}`
        ),
        new SetModifiersCommand(
          node,
          before,
          retained,
          `Apply ${modifierLabel(target)}`
        )
      ])
    );
    this.syncScene();
    this.publish();
    this.notify(
      'success',
      'Modifier applied',
      prefix.length === 1
        ? `${modifierLabel(target)} was baked into the base mesh.`
        : `${prefix.length} geometry modifiers through ${modifierLabel(target)} were baked into the base mesh.`
    );
  }

  /** Bake every enabled modifier into the base mesh and clear the stack. */
  applyModifierStack(): void {
    const node = this.getActiveNode();
    if (!node) {
      return;
    }
    const reason = this.modifierApplyBlockedReason();
    if (reason) {
      this.notify('warning', 'Cannot apply geometry modifiers', reason);
      return;
    }
    const evaluated = node.getEvaluatedMesh();
    if (!evaluated.modifiersActive) {
      return;
    }
    const before = cloneModifiers(node.modifiers);
    const retainedRenderEffects = before.filter(
      (modifier) => MODIFIER_DEFINITIONS[modifier.type].category === 'render'
    );
    const appliedCount = before.filter(
      (modifier) =>
        modifier.enabled &&
        MODIFIER_DEFINITIONS[modifier.type].category === 'geometry'
    ).length;
    this.lastLoopCut = null;
    this.armedAction = null;
    this.renderer.setActionPreviewLine(null);
    this.selection.clear();
    this.selection.setContext(node.id, this.selection.mode);
    this.history.execute(
      new CompositeCommand('Apply geometry', [
        new ReplaceMeshCommand(
          node,
          node.mesh,
          evaluated.mesh,
          'Apply geometry'
        ),
        new SetModifiersCommand(
          node,
          before,
          retainedRenderEffects,
          'Apply geometry'
        )
      ])
    );
    this.syncScene();
    this.publish();
    this.notify(
      'success',
      'Geometry applied',
      `${appliedCount} enabled geometry modifier${
        appliedCount === 1 ? '' : 's'
      } baked into the base mesh; render effects were preserved.`
    );
  }

  /**
   * Commit an object-level transform through the command layer.
   *
   * Scale is kept positive to avoid mirrored winding until explicit mirroring
   * tools land; near-zero values are clamped to a safe minimum.
   */
  setActiveTransform(
    transform: NodeTransform,
    orientation: TransformOrientation = 'local'
  ): void {
    const group = this.getActiveGroup();
    if (this.workspace === 'animation') {
      const id = group?.id ?? this.getActiveNode()?.id;
      if (id !== undefined) {
        this.animationPose.delete(id);
      }
    }
    if (group) {
      const values = [
        ...transform.position,
        ...transform.rotation,
        ...transform.scale
      ];
      if (!values.every(Number.isFinite)) {
        return;
      }
      const next: NodeTransform = {
        position: [...transform.position],
        rotation: [...transform.rotation],
        scale: clampScale(transform.scale)
      };
      const before = this.cloneTransform(group.transform);
      const unchanged =
        before.position.every(
          (value, i) => Math.abs(value - next.position[i]) < 1e-7
        ) &&
        before.rotation.every(
          (value, i) => Math.abs(value - next.rotation[i]) < 1e-7
        ) &&
        before.scale.every(
          (value, i) => Math.abs(value - next.scale[i]) < 1e-7
        );
      if (!unchanged) {
        this.history.execute(new TransformGroupCommand(group, before, next));
        this.syncAnimationTransformEdit(group);
      }
      return;
    }
    const node = this.getActiveNode();
    if (!node) {
      return;
    }
    const values = [
      ...transform.position,
      ...transform.rotation,
      ...transform.scale
    ];
    if (!values.every(Number.isFinite)) {
      return;
    }
    const parentTransform =
      this.document.getGroup(node.parentId)?.transform ?? null;
    const next: NodeTransform =
      orientation === 'global'
        ? {
            position: localPositionFromWorld(
              transform.position,
              parentTransform
            ),
            rotation: localRotationFromWorld(
              transform.rotation,
              parentTransform
            ),
            scale: clampScale(transform.scale)
          }
        : {
            position: [...transform.position],
            rotation: [...transform.rotation],
            scale: clampScale(transform.scale)
          };
    const before = this.cloneTransform(node.transform);
    const unchanged =
      before.position.every((value, i) => Math.abs(value - next.position[i]) < 1e-7) &&
      before.rotation.every((value, i) => Math.abs(value - next.rotation[i]) < 1e-7) &&
      before.scale.every((value, i) => Math.abs(value - next.scale[i]) < 1e-7);
    if (unchanged) {
      return;
    }
    this.history.execute(new TransformNodeCommand(node, before, next));
    this.syncAnimationTransformEdit(node);
  }

  /** Select a light for the Light Inspector without losing the bake target. */
  selectLight(lightId: string): void {
    if (!this.document.getLight(lightId)) {
      return;
    }
    if (this.drag || this.gizmoDrag) {
      this.cancelToolPointer();
    }
    this.activeLightId = lightId;
    this.activeGroupId = null;
    if (this.activeNodeId === null && this.selectedNodeIds.size > 0) {
      this.activeNodeId = [...this.selectedNodeIds][0] ?? null;
    }
    this.syncScene();
    this.publish();
  }

  /** Add a directional or point light and select it. */
  addLight(kind: LightKind): void {
    const light = this.document.createLight(kind);
    this.history.execute(
      new CreateLightCommand(this.document, light, this.document.lights.length)
    );
    this.activeLightId = light.id;
    this.activeGroupId = null;
    this.syncScene();
    this.renderer.frameLightWorkspace();
    this.publish();
  }

  /** Collect visible scene meshes as world-space triangles for bake shadows. */
  private bakeOccluders(): Float32Array[] {
    const occluders: Float32Array[] = [];
    for (const node of this.document.nodes) {
      if (!node.visible || node.reference) {
        continue;
      }
      const parent = this.document.getGroup(node.parentId);
      if (parent && !parent.visible) {
        continue;
      }
      const matrix = transformMatrix(
        worldTransformForNode(node.transform, parent?.transform ?? null)
      );
      const mesh = node.getEvaluatedMesh().mesh;
      const triangles: number[] = [];
      for (let face = 0; face < mesh.faceCount; face += 1) {
        const first = mesh.faceHalfEdge[face];
        const loop: number[] = [];
        let halfEdge = first;
        do {
          loop.push(mesh.heOrigin[halfEdge]);
          halfEdge = mesh.heNext[halfEdge];
        } while (halfEdge !== first && loop.length < 64);
        if (loop.length < 3) {
          continue;
        }
        for (let i = 1; i < loop.length - 1; i += 1) {
          for (const vertex of [loop[0], loop[i], loop[i + 1]]) {
            const point = new Vector3(
              mesh.positions[vertex * 3],
              mesh.positions[vertex * 3 + 1],
              mesh.positions[vertex * 3 + 2]
            ).applyMatrix4(matrix);
            triangles.push(point.x, point.y, point.z);
          }
        }
      }
      occluders.push(new Float32Array(triangles));
    }
    return occluders;
  }

  /** Find the active render camera. */
  getActiveCamera(): SceneCamera | null {
    return this.document.getCamera(this.activeCameraId);
  }

  /** Select a render camera without changing the modeling selection. */
  selectCamera(id: string): void {
    if (!this.document.getCamera(id)) {
      return;
    }
    this.activeCameraId = id;
    if (this.workspace === 'render' && this.renderCameraView) {
      const view = this.activeCameraRenderPose();
      if (view) {
        this.renderer.setCameraView(
          view.position,
          view.target,
          view.fov,
          view.projection ?? 'perspective',
          view.orthoScale ?? 5
        );
      }
    }
    this.publish();
  }

  /** Frame the active camera's position and target in the viewport. */
  /** Restore the navigation projection after a through-camera view. */
  private finishCameraViewState(): void {
    if (!this.renderCameraView) {
      this.cameraViewSavedProjection = null;
      return;
    }
    this.renderCameraView = false;
    const saved = this.cameraViewSavedProjection;
    this.cameraViewSavedProjection = null;
    if (saved) {
      this.renderer.setProjectionMode(saved);
    }
  }

  /** Leave the through-camera view and show camera handles again. */
  private leaveCameraView(): void {
    if (this.workspace !== 'render' || !this.renderCameraView) {
      return;
    }
    this.finishCameraViewState();
    this.syncScene();
    this.publish();
  }

  /** Toggle between free camera editing and looking through the render camera. */
  toggleCameraView(): void {
    const camera = this.getActiveCamera();
    if (!camera) {
      return;
    }
    if (this.workspace !== 'render') {
      this.setWorkspace('render');
    }
    if (this.renderCameraView) {
      this.finishCameraViewState();
      this.frameActiveCamera();
      return;
    }
    this.cameraViewSavedProjection = this.projectionMode;
    this.renderCameraView = true;
    if (this.annotationMode) {
      this.annotationMode = false;
      this.annotationStroke = null;
    }
    const view = this.activeCameraRenderPose();
    if (view) {
      this.renderer.setCameraView(
          view.position,
          view.target,
          view.fov,
          view.projection ?? 'perspective',
          view.orthoScale ?? 5
        );
    }
    this.syncScene();
    this.publish();
  }

  frameActiveCamera(): void {
    const camera = this.getActiveCamera();
    if (!camera) {
      return;
    }
    this.finishCameraViewState();
    const view = this.activeCameraRenderPose();
    if (view) {
      this.renderer.frameCameraView(view.position, view.target);
    }
    this.syncScene();
    this.publish();
  }

  /** Toggle Render between free editing and camera view. */
  viewActiveCamera(): void {
    this.toggleCameraView();
  }



  /** Create a camera from the current navigation view. */
  addCameraFromCurrentView(): void {
    const view = this.renderer.captureCameraView();
    const camera = this.document.createCamera();
    camera.apply({
      ...camera.snapshot(),
      position: view.position,
      target: view.target,
      fov: view.fov,
      projection: view.projection,
      orthoScale: view.orthoScale
    });
    this.history.execute(
      new CreateCameraCommand(this.document, camera, this.document.cameras.length)
    );
    this.activeCameraId = camera.id;
    this.publish();
  }

  /** Auto-key camera pose fields when auto-key is on or this frame is keyed. */
  private autoKeyCameraPose(
    camera: SceneCamera,
    pose: CameraPose,
    base: CameraSnapshot
  ): boolean {
    if (this.workspace !== 'render') {
      return false;
    }
    const frame = Math.round(this.animationFrame);
    const existing = this.document.animation.getCameraTrack(camera.id);
    if (!existing && !this.animationAutoKey) {
      return false;
    }
    if (
      !this.animationAutoKey &&
      !existing?.keyframes.some((key) => key.frame === frame)
    ) {
      return false;
    }
    const animation = this.document.animation;
    const track =
      existing ?? animation.ensureCameraTrack(camera.id);
    const beforeAnimation = animation.snapshot();
    track.setKey(frame, pose, this.animationInterpolation);
    camera.apply(base);
    const afterAnimation = animation.snapshot();
    if (JSON.stringify(beforeAnimation) !== JSON.stringify(afterAnimation)) {
      this.history.execute(
        new SetAnimationCommand(
          animation,
          beforeAnimation,
          afterAnimation,
          'Key camera'
        )
      );
      this.applyAnimationPose();
    } else {
      this.syncScene();
      this.publish();
    }
    return true;
  }

  /** Auto-key light pose fields when auto-key is on or this frame is keyed. */
  private autoKeyLightPose(
    light: SceneLight,
    pose: LightPose,
    base: LightSnapshot
  ): boolean {
    if (this.workspace !== 'light') {
      return false;
    }
    const frame = Math.round(this.animationFrame);
    const existing = this.document.animation.getLightTrack(light.id);
    if (!existing && !this.animationAutoKey) {
      return false;
    }
    if (
      !this.animationAutoKey &&
      !existing?.keyframes.some((key) => key.frame === frame)
    ) {
      return false;
    }
    const animation = this.document.animation;
    const track =
      existing ?? animation.ensureLightTrack(light.id);
    const beforeAnimation = animation.snapshot();
    track.setKey(frame, pose, this.animationInterpolation);
    light.apply(base);
    const afterAnimation = animation.snapshot();
    if (JSON.stringify(beforeAnimation) !== JSON.stringify(afterAnimation)) {
      this.history.execute(
        new SetAnimationCommand(
          animation,
          beforeAnimation,
          afterAnimation,
          'Key light'
        )
      );
      this.applyAnimationPose();
    } else {
      this.syncScene();
      this.publish();
    }
    return true;
  }

  /** Edit one camera as a single undoable command. */
  updateCamera(
    id: string,
    patch: Partial<Pick<import('../scene/SceneCamera').CameraSnapshot, 'name' | 'position' | 'target' | 'fov' | 'projection' | 'orthoScale'>>
  ): void {
    const camera = this.document.getCamera(id);
    if (!camera) {
      return;
    }
    const before = camera.snapshot();
    let baseBefore = before;
    const posed =
      this.animationCameraPose.get(camera.id) ?? {
        position: [...before.position] as [number, number, number],
        target: [...before.target] as [number, number, number],
        fov: before.fov
      };
    if (patch.name !== undefined && patch.name.trim().slice(0, 64) !== before.name) {
      const named = { ...before, name: patch.name.trim().slice(0, 64) };
      this.history.execute(new UpdateCameraCommand(camera, before, named));
      baseBefore = camera.snapshot();
    }
    if (
      patch.position !== undefined ||
      patch.target !== undefined ||
      patch.fov !== undefined
    ) {
      const nextPose: CameraPose = {
        position:
          patch.position !== undefined
            ? ([...patch.position] as [number, number, number])
            : posed.position,
        target:
          patch.target !== undefined
            ? ([...patch.target] as [number, number, number])
            : posed.target,
        fov:
          patch.fov !== undefined
            ? Math.max(5, Math.min(160, patch.fov))
            : posed.fov
      };
      if (
        this.autoKeyCameraPose(camera, nextPose, baseBefore)
      ) {
        return;
      }
    }
    const baseAfter = {
      ...baseBefore,
      ...(patch.position !== undefined ? { position: [...patch.position] as [number, number, number] } : {}),
      ...(patch.target !== undefined ? { target: [...patch.target] as [number, number, number] } : {}),
      ...(patch.fov !== undefined ? { fov: Math.max(5, Math.min(160, patch.fov)) } : {}),
      ...(patch.projection !== undefined
        ? { projection: patch.projection }
        : {}),
      ...(patch.orthoScale !== undefined
        ? { orthoScale: Math.max(0.01, Math.min(1000, patch.orthoScale)) }
        : {})
    };
    if (JSON.stringify(baseBefore) === JSON.stringify(baseAfter)) {
      this.publish();
      return;
    }
    this.history.execute(new UpdateCameraCommand(camera, baseBefore, baseAfter));
    if (
      this.workspace === 'render' &&
      this.renderCameraView &&
      this.activeCameraId === id
    ) {
      const view = this.activeCameraRenderPose();
      if (view) {
        this.renderer.setCameraView(
          view.position,
          view.target,
          view.fov,
          view.projection ?? 'perspective',
          view.orthoScale ?? 5
        );
      }
    }
    this.publish();
  }

  /** Edit the active render camera. */
  updateActiveCamera(
    patch: Partial<Pick<import('../scene/SceneCamera').CameraSnapshot, 'name' | 'position' | 'target' | 'fov' | 'projection' | 'orthoScale'>>
  ): void {
    if (this.activeCameraId) {
      this.updateCamera(this.activeCameraId, patch);
    }
  }

  /** Delete the active render camera and select the next one. */
  deleteActiveCamera(): void {
    if (!this.activeCameraId) {
      return;
    }
    const camera = this.document.getCamera(this.activeCameraId);
    if (!camera) {
      return;
    }
    const index = this.document.cameras.indexOf(camera);
    this.history.execute(new DeleteCameraCommand(this.document, camera, index));
    this.activeCameraId = this.document.cameras[Math.min(index, this.document.cameras.length - 1)]?.id ?? null;
    this.publish();
  }

  /** Update render output settings without touching the document. */
  updateRenderSettings(
    patch: Partial<{
      renderVirtualWidth: number;
      renderVirtualHeight: number;
      renderOutputWidth: number;
      renderOutputHeight: number;
      renderUpscale: RenderUpscale;
      renderShading: RenderShading;
      renderShadowMode: RenderShadowMode;
      renderTransparent: boolean;
      renderKind: 'still' | 'sequence' | 'gif' | 'webm' | 'mp4';
      renderStartFrame: number;
      renderEndFrame: number;
      renderRepeats: number;
    }>
  ): void {
    // PS1 is a Texture render look. Choosing Lit or Solid for the render
    // output must exit the look instead of leaving the toggle active but the
    // output unsnapped.
    if (
      (this.ps1Snap || this.ps1Affine) &&
      patch.renderShading !== undefined &&
      patch.renderShading !== 'texture'
    ) {
      this.deactivatePs1Look();
    }
    const clampDimension = (value: number): number =>
      Math.max(1, Math.min(4096, Math.round(value)));
    if (patch.renderVirtualWidth !== undefined) {
      this.renderVirtualWidth = clampDimension(patch.renderVirtualWidth);
    }
    if (patch.renderVirtualHeight !== undefined) {
      this.renderVirtualHeight = clampDimension(patch.renderVirtualHeight);
    }
    if (patch.renderOutputWidth !== undefined) {
      this.renderOutputWidth = clampDimension(patch.renderOutputWidth);
    }
    if (patch.renderOutputHeight !== undefined) {
      this.renderOutputHeight = clampDimension(patch.renderOutputHeight);
    }
    if (patch.renderUpscale !== undefined) {
      this.renderUpscale = patch.renderUpscale;
    }
    if (patch.renderShading !== undefined) {
      this.renderShading = patch.renderShading;
    }
    if (patch.renderShadowMode !== undefined) {
      this.renderShadowMode = patch.renderShadowMode;
    }
    if (patch.renderTransparent !== undefined) {
      this.renderTransparent = patch.renderTransparent;
    }
    if (patch.renderKind !== undefined) {
      this.renderKind = patch.renderKind;
    }
    this.finishCameraViewState();
    if (patch.renderStartFrame !== undefined) {
      this.renderStartFrame = Math.max(0, Math.round(patch.renderStartFrame));
    }
    if (patch.renderEndFrame !== undefined) {
      this.renderEndFrame = Math.max(1, Math.round(patch.renderEndFrame));
    }
    if (patch.renderRepeats !== undefined) {
      this.renderRepeats = Math.max(1, Math.min(20, Math.round(patch.renderRepeats)));
    }
    this.renderer.setCameraGizmos(
      this.posedCameraSummaries(),
      this.activeCameraId,
      this.workspace === 'render' && !this.renderCameraView,
      this.renderVirtualWidth / Math.max(1, this.renderVirtualHeight)
    );
    this.renderer.setCameraOrbitGuide(this.activeCameraOrbitGuide());
    this.publish();
  }

  /** Render the scene and apply the enabled post-effect stack at virtual size. */
  private renderStillImage(
    options: RenderStillOptions,
    resetHistory = false
  ): ImageData {
    const image = this.renderer.renderStill(options);
    if (postEffectCount(this.renderEffects) === 0) {
      this.postPreviousFrame = null;
      return image;
    }
    const data = applyPostEffects(
      image.data,
      image.width,
      image.height,
      this.renderEffects,
      {
        frame: Math.round(this.animationFrame),
        previous: resetHistory ? null : this.postPreviousFrame
      }
    );
    if (hasTemporalEffects(this.renderEffects)) {
      this.postPreviousFrame = new Uint8ClampedArray(data);
    } else {
      this.postPreviousFrame = null;
    }
    const result = new ImageData(image.width, image.height);
    result.data.set(data);
    return result;
  }

  /** Render one still from the active camera and save it as a PNG. */
  async renderStill(): Promise<void> {
    if (this.renderBusy) {
      return;
    }
    const camera = this.getActiveCamera();
    const view = this.activeCameraRenderPose();
    if (!camera || !view) {
      this.projectError = 'Add a camera before rendering.';
      this.notify('warning', 'Render unavailable', 'Add a camera before rendering.');
      this.publish();
      return;
    }
    this.renderBusy = true;
    this.projectError = null;
    this.publish();
    try {
      const fileName = `${this.projectName}-render.png`;
      const metadata = this.renderCameraMetadata(
        view,
        camera.id,
        camera.name,
        fileName
      );
      const image = this.renderStillImage({
        width: this.renderVirtualWidth,
        height: this.renderVirtualHeight,
        shading: this.renderShading,
        shadowMode: this.renderShadowMode,
        camera: view,
        transparent: this.renderTransparent,
        background: this.document.background
      }, true);
      await this.saveRenderImage(image, 'render', metadata);
    } catch (error) {
      const message = this.errorMessage(error);
      this.projectError = message;
      this.notify('error', 'Render failed', message);
    } finally {
      this.renderBusy = false;
      this.publish();
    }
  }

  /** Render the current viewport framing and projection as a PNG. */
  async renderStillFromView(): Promise<void> {
    if (this.renderBusy) {
      return;
    }
    this.renderBusy = true;
    this.projectError = null;
    this.publish();
    try {
      const view = this.renderer.captureCameraView();
      const pose: RenderCameraPose = {
        position: view.position,
        target: view.target,
        fov: view.fov,
        projection: view.projection,
        orthoScale: view.orthoScale
      };
      const fileName = `${this.projectName}-view.png`;
      const metadata = this.renderCameraMetadata(
        pose,
        null,
        'Viewport',
        fileName
      );
      const image = this.renderStillImage(
        {
          width: this.renderVirtualWidth,
          height: this.renderVirtualHeight,
          shading: this.renderShading,
          shadowMode: this.renderShadowMode,
          camera: pose,
          transparent: this.renderTransparent,
          background: this.document.background
        },
        true
      );
      await this.saveRenderImage(image, 'view', metadata);
    } catch (error) {
      const message = this.errorMessage(error);
      this.projectError = message;
      this.notify('error', 'Render failed', message);
    } finally {
      this.renderBusy = false;
      this.publish();
    }
  }

  /** Upscale and save one rendered ImageData through the shared render path. */
  private async saveRenderImage(
    image: ImageData,
    suffix: string,
    metadata: RenderCameraMetadata
  ): Promise<void> {
    const canvas = upscaleRenderImage(
      image,
      this.renderOutputWidth,
      this.renderOutputHeight,
      this.renderUpscale,
      {
        transparent: this.renderTransparent,
        background: backgroundFallbackColor(this.document.background)
      }
    );
    const fileName = `${this.projectName}-${suffix}.png`;
    const bytes = embedRenderCameraMetadata(
      await canvasToPng(canvas),
      metadata
    );
    const jsonName = cameraMetadataSidecarName(fileName);
    const saved = await savePngWithCameraMetadata(
      bytes,
      fileName,
      new TextEncoder().encode(renderMetadataJson(metadata)),
      jsonName
    );
    if (saved) {
      this.notify(
        'success',
        'Render exported',
        `${this.renderOutputWidth}×${this.renderOutputHeight} PNG + camera JSON · ${fileName}`
      );
    }
  }

  /** Capture the exact camera and render settings for one exported image. */
  private renderCameraMetadata(
    camera: RenderCameraPose,
    cameraId: string | null,
    cameraName: string,
    fileName: string
  ): RenderCameraMetadata {
    const clip = this.document.animation.activeClip;
    return createRenderCameraMetadata({
      camera,
      cameraId,
      cameraName,
      fileName,
      virtualWidth: this.renderVirtualWidth,
      virtualHeight: this.renderVirtualHeight,
      outputWidth: this.renderOutputWidth,
      outputHeight: this.renderOutputHeight,
      upscale: this.renderUpscale,
      shading: this.renderShading,
      shadowMode: this.renderShadowMode,
      transparent: this.renderTransparent,
      clipId: clip.id,
      clipName: clip.name,
      frame: this.animationFrame,
      fps: this.document.animation.fps
    });
  }

  /** Reactive-safe animation track summaries with resolved target names. */
  private activeDeformSnapshot(): {
    axis: DeformAxis;
    values: DeformValues;
    hasTrack: boolean;
    keyCount: number;
  } {
    const node = this.getActiveNode();
    if (!node || node.reference) {
      return {
        axis: 'z',
        values: { ...NEUTRAL_DEFORM },
        hasTrack: false,
        keyCount: 0
      };
    }
    const track = this.document.animation.getDeformTrack(node.id);
    const preview =
      this.deformPreview?.nodeId === node.id ? this.deformPreview : null;
    const values =
      preview?.values ??
      track?.evaluate(this.animationFrame) ?? { ...NEUTRAL_DEFORM };
    return {
      axis: preview?.axis ?? track?.axis ?? 'z',
      values,
      hasTrack: track !== null,
      keyCount: track?.keyframes.length ?? 0
    };
  }

  private animationTrackSummaries() {
    const transforms = this.document.animation.tracks
      .filter((track) => {
        if (track.targetKind === 'group') {
          return true;
        }
        return !this.document.getNode(track.targetId)?.reference;
      })
      .map((track) => ({
      id: track.id,
      kind: 'transform' as const,
      targetId: track.targetId,
      targetKind: track.targetKind,
      targetName:
        track.targetKind === 'node'
          ? (this.document.getNode(track.targetId)?.name ?? 'Missing object')
          : (this.document.getGroup(track.targetId)?.name ?? 'Missing group'),
      hasTrack: true,
      keyframes: track.keyframes.map((key) => ({
        frame: key.frame,
        interpolation: key.interpolation,
        channels: key.channels
      }))
    }));
    const activeGroup = this.getActiveGroup();
    const activeNode = activeGroup ? null : this.getActiveNode();
    if (
      (activeGroup || (activeNode && !activeNode.reference)) &&
      !this.document.animation.getTrack(activeGroup?.id ?? activeNode?.id ?? '')
    ) {
      transforms.push({
        id: `pending-transform:${activeGroup?.id ?? activeNode?.id}`,
        kind: 'transform' as const,
        targetId: activeGroup?.id ?? activeNode?.id ?? '',
        targetKind: activeGroup ? 'group' as const : 'node' as const,
        targetName: activeGroup?.name ?? activeNode?.name ?? 'Missing object',
        hasTrack: false,
        keyframes: []
      });
    }
    const weights = this.document.animation.weightTracks
      .filter((track) => !this.document.getNode(track.targetId)?.reference)
      .map((track) => {
      const node = this.document.getNode(track.targetId);
      const key = node?.shapeKeys.find((item) => item.id === track.shapeKeyId);
      return {
        id: track.id,
        kind: 'shape' as const,
        targetId: track.targetId,
        targetKind: 'node' as const,
        targetName: `${node?.name ?? 'Missing object'} · ${key?.name ?? 'Missing shape'}`,
        shapeKeyId: track.shapeKeyId,
        hasTrack: true,
        keyframes: track.keyframes.map((item) => ({
          frame: item.frame,
          interpolation: item.interpolation
        }))
      };
    });
    if (activeNode) {
      for (const key of activeNode.shapeKeys) {
        if (this.document.animation.getWeightTrack(activeNode.id, key.id)) {
          continue;
        }
        weights.push({
          id: `pending-shape:${activeNode.id}:${key.id}`,
          kind: 'shape' as const,
          targetId: activeNode.id,
          targetKind: 'node' as const,
          targetName: `${activeNode.name} · ${key.name}`,
          shapeKeyId: key.id,
          hasTrack: false,
          keyframes: []
        });
      }
    }
    const motions = this.document.animation.meshTracks
      .filter((track) => !this.document.getNode(track.targetId)?.reference)
      .map((track) => {
      const node = this.document.getNode(track.targetId);
      return {
        id: track.id,
        kind: 'mesh' as const,
        targetId: track.targetId,
        targetKind: 'node' as const,
        targetName: `${node?.name ?? 'Missing object'} · Mesh`,
        hasTrack: true,
        keyframes: track.keyframes.map((item) => ({
          frame: item.frame,
          interpolation: item.interpolation
        }))
      };
    });
    const textures = this.document.animation.textureTracks
      .filter((track) => !this.document.getNode(track.targetId)?.reference)
      .map((track) => {
      const node = this.document.getNode(track.targetId);
      return {
        id: track.id,
        kind: 'texture' as const,
        targetId: track.targetId,
        targetKind: 'node' as const,
        targetName: `${node?.name ?? 'Missing object'} · Texture`,
        hasTrack: true,
        keyframes: track.keyframes.map((item) => ({
          frame: item.frame,
          interpolation: item.interpolation
        }))
      };
    });
    if (
      activeNode &&
      !activeNode.reference &&
      !activeNode.rig &&
      this.workspace === 'animation' &&
      !this.document.animation.getTextureTrack(activeNode.id)
    ) {
      textures.push({
        id: `pending-texture:${activeNode.id}`,
        kind: 'texture' as const,
        targetId: activeNode.id,
        targetKind: 'node' as const,
        targetName: `${activeNode.name} · Texture`,
        hasTrack: false,
        keyframes: []
      });
    }
    const deformations = this.document.animation.deformTracks
      .filter((track) => !this.document.getNode(track.targetId)?.reference)
      .map((track) => {
        const node = this.document.getNode(track.targetId);
        return {
          id: track.id,
          kind: 'deform' as const,
          targetId: track.targetId,
          targetKind: 'node' as const,
          targetName: `${node?.name ?? 'Missing object'} · Deformation`,
          hasTrack: true,
          keyframes: track.keyframes.map((item) => ({
            frame: item.frame,
            interpolation: item.interpolation
          }))
        };
      });
    if (
      activeNode &&
      !activeNode.reference &&
      !activeNode.rig &&
      this.workspace === 'animation' &&
      !this.document.animation.getDeformTrack(activeNode.id)
    ) {
      deformations.push({
        id: `pending-deform:${activeNode.id}`,
        kind: 'deform' as const,
        targetId: activeNode.id,
        targetKind: 'node' as const,
        targetName: `${activeNode.name} · Deformation`,
        hasTrack: false,
        keyframes: []
      });
    }
    const cameras = this.document.animation.cameraTracks.map((track) => {
      const camera = this.document.getCamera(track.targetId);
      return {
        id: track.id,
        kind: 'camera' as const,
        targetId: track.targetId,
        targetKind: 'camera' as const,
        targetName: `Camera · ${camera?.name ?? 'Missing camera'}`,
        hasTrack: true,
        keyframes: track.keyframes.map((item) => ({
          frame: item.frame,
          interpolation: item.interpolation
        }))
      };
    });
    const lights = this.document.animation.lightTracks.map((track) => {
      const light = this.document.getLight(track.targetId);
      return {
        id: track.id,
        kind: 'light' as const,
        targetId: track.targetId,
        targetKind: 'light' as const,
        targetName: `Light · ${light?.name ?? 'Missing light'}`,
        hasTrack: true,
        keyframes: track.keyframes.map((item) => ({
          frame: item.frame,
          interpolation: item.interpolation
        }))
      };
    });
    const activeCamera = this.document.getCamera(this.activeCameraId);
    if (
      activeCamera &&
      this.workspace === 'render' &&
      !this.document.animation.getCameraTrack(activeCamera.id)
    ) {
      cameras.push({
        id: `pending-camera:${activeCamera.id}`,
        kind: 'camera' as const,
        targetId: activeCamera.id,
        targetKind: 'camera' as const,
        targetName: `Camera · ${activeCamera.name}`,
        hasTrack: false,
        keyframes: []
      });
    }
    const activeLight = this.document.getLight(this.activeLightId);
    if (
      activeLight &&
      this.workspace === 'light' &&
      !this.document.animation.getLightTrack(activeLight.id)
    ) {
      lights.push({
        id: `pending-light:${activeLight.id}`,
        kind: 'light' as const,
        targetId: activeLight.id,
        targetKind: 'light' as const,
        targetName: `Light · ${activeLight.name}`,
        hasTrack: false,
        keyframes: []
      });
    }
    return [
      ...transforms,
      ...weights,
      ...motions,
      ...textures,
      ...deformations,
      ...cameras,
      ...lights
    ];
  }

  /** Complete, current list of modulatable object, camera, light, modifier, and shape targets. */
  private modulatorTargetSummaries(): ModulatorTargetSummary[] {
    const targets: ModulatorTargetSummary[] = [];
    for (const node of this.document.nodes) {
      targets.push({
        kind: 'node',
        targetId: node.id,
        targetItemId: '',
        label: `Object · ${node.name}`,
        properties: OBJECT_MODULATOR_PROPERTIES
      });
    }
    for (const camera of this.document.cameras) {
      targets.push({
        kind: 'camera',
        targetId: camera.id,
        targetItemId: '',
        label: `Camera · ${camera.name}`,
        properties: CAMERA_MODULATOR_PROPERTIES
      });
    }
    for (const light of this.document.lights) {
      targets.push({
        kind: 'light',
        targetId: light.id,
        targetItemId: '',
        label: `Light · ${light.name}`,
        properties: LIGHT_MODULATOR_PROPERTIES
      });
    }
    for (const node of this.document.nodes) {
      node.modifiers.forEach((modifier, index) => {
        const properties = modifierModulationFields(modifier);
        if (properties.length === 0) {
          return;
        }
        targets.push({
          kind: 'modifier',
          targetId: node.id,
          targetItemId: modifier.id,
          label: `Modifier · ${node.name} · ${modifierLabel(modifier)} ${index + 1}${
            modifier.enabled ? '' : ' (off)'
          }`,
          properties
        });
      });
      for (const key of node.shapeKeys) {
        targets.push({
          kind: 'shape-key',
          targetId: node.id,
          targetItemId: key.id,
          label: `Shape key · ${node.name} · ${key.name}${
            key.visible ? '' : ' (hidden)'
          }`,
          properties: SHAPE_KEY_MODULATOR_PROPERTIES
        });
      }
    }
    return targets;
  }

  /** Return the animation track for the active node/group, if any. */
  getActiveAnimationTrack(): AnimationTrack | null {
    const target = this.getActiveGroup() ?? this.getActiveNode();
    return target ? this.document.animation.getTrack(target.id) : null;
  }

  /** Camera summaries with the active animation pose applied. */
  private posedCameraSummaries(): import('../scene/SceneCamera').CameraSummary[] {
    return this.document.cameraSummaries().map((camera) => {
      const pose = this.animationCameraPose.get(camera.id);
      return pose
        ? {
            ...camera,
            position: [...pose.position] as [number, number, number],
            target: [...pose.target] as [number, number, number],
            fov: pose.fov
          }
        : camera;
    });
  }

  /** Light summaries with the active animation pose applied. */
  private posedLightSummaries(): import('../scene/SceneLight').LightSummary[] {
    return this.document.lightSummaries().map((light) => {
      const pose = this.animationLightPose.get(light.id);
      return pose
        ? {
            ...light,
            position: [...pose.position] as [number, number, number],
            direction: [...pose.direction] as [number, number, number],
            intensity: pose.intensity
          }
        : light;
    });
  }

  /** Current camera pose used by render previews and stills. */
  private activeCameraRenderPose(): CameraPose | null {
    const camera = this.getActiveCamera();
    if (!camera) {
      return null;
    }
    const pose = this.animationCameraPose.get(camera.id);
    return {
      ...(pose ?? {
        position: [...camera.position] as [number, number, number],
        target: [...camera.target] as [number, number, number],
        fov: camera.fov
      }),
      projection: camera.projection,
      orthoScale: camera.orthoScale
    };
  }

  /** Keep topology replacement locked while any clip animates a node. */
  private refreshMotionLocks(): void {
    for (const node of this.document.nodes) {
      node.motionTracked = this.document.animation.clips.some(
        (clip) => clip.getMeshTrack(node.id) !== null
      );
    }
  }

  /** Effective texture id for a node after the current animated pose. */
  private effectiveNodeTextureId(node: MeshNode): string | null {
    return this.animationTexturePose.has(node.id)
      ? (this.animationTexturePose.get(node.id) ?? null)
      : node.textureId;
  }

  /** Evaluate and apply the current animation pose to the viewport. */
  private applyAnimationPose(): void {
    if (this.meshPoseEdit) {
      return;
    }
    const animationSeconds =
      this.animationFrame / Math.max(1, this.document.animation.fps);
    for (const node of this.document.nodes) {
      if (
        node.modifiers.some(
          (modifier) => modifier.enabled && modifier.type === 'wave'
        )
      ) {
        node.setModifierEvaluationSeconds(animationSeconds);
      }
    }
    const pose = new Map<string, NodeTransform>();
    for (const track of this.document.animation.tracks) {
      const target =
        track.targetKind === 'node'
          ? this.document.getNode(track.targetId)
          : this.document.getGroup(track.targetId);
      if (!target) {
        continue;
      }
      const transform = track.evaluate(
        this.animationFrame,
        target.transform
      );
      if (transform) {
        pose.set(track.targetId, transform);
      }
    }
    this.animationPose = pose;
    this.animationTexturePose.clear();
    for (const track of this.document.animation.textureTracks) {
      const node = this.document.getNode(track.targetId);
      if (!node || track.keyframes.length === 0) {
        continue;
      }
      this.animationTexturePose.set(node.id, track.evaluate(this.animationFrame));
    }
    this.animationCameraPose.clear();
    this.animationLightPose.clear();
    for (const track of this.document.animation.cameraTracks) {
      const camera = this.document.getCamera(track.targetId);
      const cameraPose = track.evaluate(this.animationFrame);
      if (camera && cameraPose) {
        this.animationCameraPose.set(camera.id, cameraPose);
      }
    }
    for (const track of this.document.animation.lightTracks) {
      const light = this.document.getLight(track.targetId);
      const lightPose = track.evaluate(this.animationFrame);
      if (light && lightPose) {
        this.animationLightPose.set(light.id, lightPose);
      }
    }

    const modulators = this.document.animation.activeClip.modulators;
    let modulationContext: ModulatorContext | null = null;
    if (modulators.length > 0) {
      const audio = new Map<string, AudioEnvelopeData>();
      for (const asset of this.document.audioAssets) {
        audio.set(asset.id, {
          peaks: asset.peaks,
          duration: asset.duration
        });
      }
      const context = {
        frame: this.animationFrame,
        fps: this.document.animation.fps,
        audio
      };
      modulationContext = context;
      for (const node of this.document.nodes) {
        if (
          modulators.some(
            (modulator) =>
              modulator.enabled &&
              modulator.targetKind === 'node' &&
              modulator.targetId === node.id
          )
        ) {
          const base = this.animationPose.get(node.id) ?? node.transform;
          this.animationPose.set(
            node.id,
            applyNodeModulators(base, modulators, node.id, context)
          );
        }
      }
      for (const camera of this.document.cameras) {
        if (
          !modulators.some(
            (modulator) =>
              modulator.enabled &&
              modulator.targetKind === 'camera' &&
              modulator.targetId === camera.id
          )
        ) {
          continue;
        }
        const base = this.animationCameraPose.get(camera.id) ?? {
          position: [...camera.position] as import('../geometry/HalfEdgeMesh').Vec3,
          target: [...camera.target] as import('../geometry/HalfEdgeMesh').Vec3,
          fov: camera.fov
        };
        this.animationCameraPose.set(
          camera.id,
          applyCameraModulators(base, modulators, camera.id, context)
        );
      }
      for (const light of this.document.lights) {
        if (
          !modulators.some(
            (modulator) =>
              modulator.enabled &&
              modulator.targetKind === 'light' &&
              modulator.targetId === light.id
          )
        ) {
          continue;
        }
        const base = this.animationLightPose.get(light.id) ?? {
          position: [...light.position] as import('../geometry/HalfEdgeMesh').Vec3,
          direction: [...light.direction] as import('../geometry/HalfEdgeMesh').Vec3,
          intensity: light.intensity
        };
        this.animationLightPose.set(
          light.id,
          applyLightModulators(base, modulators, light.id, context)
        );
      }
    }
    for (const node of this.document.nodes) {
      node.setMotionDeltas(null);
      node.setAnimationDeform(null);
    }
    for (const track of this.document.animation.meshTracks) {
      const node = this.document.getNode(track.targetId);
      const values = track.evaluate(this.animationFrame);
      if (!node || !values) {
        continue;
      }
      const deltas = new Float32Array(node.mesh.positions.length);
      track.vertexIndices.forEach((vertex, position) => {
        if (vertex >= node.mesh.vertexCount) {
          return;
        }
        deltas[vertex * 3] = values[position * 3];
        deltas[vertex * 3 + 1] = values[position * 3 + 1];
        deltas[vertex * 3 + 2] = values[position * 3 + 2];
      });
      node.setMotionDeltas(deltas);
    }
    const weightOverrides = new Map<string, Map<string, number>>();
    for (const track of this.document.animation.weightTracks) {
      const node = this.document.getNode(track.targetId);
      if (!node || !node.shapeKeys.some((key) => key.id === track.shapeKeyId)) {
        continue;
      }
      const weight = track.evaluate(this.animationFrame);
      if (weight === null) {
        continue;
      }
      let values = weightOverrides.get(track.targetId);
      if (!values) {
        values = new Map();
        weightOverrides.set(track.targetId, values);
      }
      values.set(track.shapeKeyId, weight);
    }
    for (const node of this.document.nodes) {
      let weights = weightOverrides.get(node.id) ?? null;
      if (
        modulationContext &&
        modulators.some(
          (modulator) =>
            modulator.enabled &&
            modulator.targetKind === 'shape-key' &&
            modulator.targetId === node.id
        )
      ) {
        if (!weights) {
          weights = new Map();
        }
        for (const key of node.shapeKeys) {
          const base = weights.get(key.id) ?? key.weight;
          weights.set(
            key.id,
            Math.min(
              1,
              Math.max(
                0,
                applyScalarModulators(
                  base,
                  modulators,
                  'shape-key',
                  node.id,
                  key.id,
                  'weight',
                  modulationContext
                )
              )
            )
          );
        }
      }
      node.setShapeWeightOverrides(weights);
    }
    for (const node of this.document.nodes) {
      if (!modulationContext) {
        node.setModifierParameterOverrides(null);
        continue;
      }
      let overrides: Map<string, Record<string, number>> | null = null;
      for (const modifier of node.modifiers) {
        for (const field of modifierModulationFields(modifier)) {
          const base = (
            modifier as unknown as Record<string, unknown>
          )[field.value];
          if (typeof base !== 'number') {
            continue;
          }
          const next = applyScalarModulators(
            base,
            modulators,
            'modifier',
            node.id,
            modifier.id,
            field.value,
            modulationContext
          );
          if (Math.abs(next - base) > 1e-9) {
            if (!overrides) {
              overrides = new Map();
            }
            const values = overrides.get(modifier.id) ?? {};
            values[field.value] = next;
            overrides.set(modifier.id, values);
          }
        }
      }
      node.setModifierParameterOverrides(overrides);
    }
    for (const track of this.document.animation.deformTracks) {
      const node = this.document.getNode(track.targetId);
      const values = track.evaluate(this.animationFrame);
      if (node && values) {
        node.setAnimationDeform({ axis: track.axis, values });
      }
    }
    if (this.deformPreview) {
      const previewNode = this.document.getNode(this.deformPreview.nodeId);
      if (previewNode) {
        previewNode.setAnimationDeform({
          axis: this.deformPreview.axis,
          values: this.deformPreview.values
        });
      }
    }
    this.syncScene();
    if (this.renderCameraView) {
      const view = this.activeCameraRenderPose();
      if (view) {
        this.renderer.setCameraView(
          view.position,
          view.target,
          view.fov,
          view.projection ?? 'perspective',
          view.orthoScale ?? 5
        );
      }
    }
    this.publish();
  }

  /** Begin editing a temporary mesh pose at the current frame. */
  beginMeshPoseEdit(): void {
    if (this.meshPoseEdit || this.shapeEdit) {
      return;
    }
    const node = this.getActiveNode();
    if (!node) {
      return;
    }
    this.stopAnimationLoop();
    const animation = this.document.animation;
    const frame = Math.round(this.animationFrame);
    const beforeAnimation = animation.snapshot();
    const track = animation.ensureMeshTrack(node.id);
    const values = track.evaluate(frame);
    const positions = node.mesh.positions.slice();
    if (values) {
      track.vertexIndices.forEach((vertex, position) => {
        if (vertex >= node.mesh.vertexCount) {
          return;
        }
        positions[vertex * 3] += values[position * 3];
        positions[vertex * 3 + 1] += values[position * 3 + 1];
        positions[vertex * 3 + 2] += values[position * 3 + 2];
      });
    }
    const baseMesh = node.mesh;
    node.motionTracked = true;
    node.setMotionDeltas(null);
    if (node.shapeKeys.length > 0) {
      node.setShapeWeightOverrides(
        new Map(node.shapeKeys.map((key) => [key.id, 0]))
      );
    }
    node.mesh = baseMesh.withPositions(positions);
    this.animationFrame = frame;
    this.lastLoopCut = null;
    this.meshPoseEdit = {
      node,
      baseMesh,
      frame,
      beforeAnimation
    };
    this.history.suspend();
    this.autosave.pause();
    this.syncScene();
    this.publish();
  }

  /** Commit the temporary mesh pose as one undoable Mesh Motion key. */
  finishMeshPoseEdit(): void {
    const session = this.meshPoseEdit;
    if (!session) {
      return;
    }
    const node = session.node;
    if (
      node.mesh.vertexCount !== session.baseMesh.vertexCount ||
      node.mesh.faceCount !== session.baseMesh.faceCount
    ) {
      this.notify(
        'error',
        'Cannot key mesh pose',
        'Mesh Motion requires unchanged topology.'
      );
      return;
    }
    const animation = this.document.animation;
    const track =
      animation.getMeshTrack(node.id) ?? animation.ensureMeshTrack(node.id);
    track.setPoseKey(
      session.frame,
      session.baseMesh.positions,
      node.mesh.positions,
      this.animationInterpolation
    );
    if (track.keyframes.length === 0) {
      animation.removeMeshTrack(node.id);
    }
    node.motionTracked = track.keyframes.length > 0;
    node.mesh = session.baseMesh;
    node.setMotionDeltas(null);
    node.setShapeWeightOverrides(null);
    this.meshPoseEdit = null;
    const after = animation.snapshot();
    this.history.resume();
    if (JSON.stringify(session.beforeAnimation) !== JSON.stringify(after)) {
      this.history.execute(
        new SetAnimationCommand(
          animation,
          session.beforeAnimation,
          after,
          'Key mesh pose'
        )
      );
    }
    void this.autosave.resume();
    this.animationFrame = session.frame;
    this.applyAnimationPose();
  }

  /** Discard a temporary mesh pose and restore the base mesh. */
  cancelMeshPoseEdit(): void {
    const session = this.meshPoseEdit;
    if (!session) {
      return;
    }
    session.node.mesh = session.baseMesh;
    session.node.setMotionDeltas(null);
    session.node.setShapeWeightOverrides(null);
    this.document.animation.apply(session.beforeAnimation);
    this.refreshMotionLocks();
    this.meshPoseEdit = null;
    this.history.resume();
    void this.autosave.resume();
    this.animationFrame = session.frame;
    this.applyAnimationPose();
  }

  /** Switch the timeline to another clip without an undo step. */
  setActiveAnimationClip(id: string): void {
    if (this.meshPoseEdit) {
      return;
    }
    if (!this.document.animation.setActiveClip(id)) {
      return;
    }
    this.stopAnimationLoop();
    this.deformPreview = null;
    this.animationFrame = Math.max(
      this.document.animation.startFrame,
      Math.min(this.document.animation.endFrame, this.animationFrame)
    );
    this.applyAnimationPose();
  }

  /** Add an empty animation clip and make it active. */
  addAnimationClip(): void {
    if (this.meshPoseEdit) {
      return;
    }
    const animation = this.document.animation;
    const before = animation.snapshot();
    animation.createClip();
    const after = animation.snapshot();
    this.history.execute(
      new SetAnimationCommand(animation, before, after, 'Add animation clip')
    );
    this.animationFrame = animation.startFrame;
    this.applyAnimationPose();
  }

  /** Duplicate the active clip with fresh key/track ids. */
  duplicateAnimationClip(): void {
    if (this.meshPoseEdit) {
      return;
    }
    const animation = this.document.animation;
    const before = animation.snapshot();
    if (!animation.duplicateClip()) {
      return;
    }
    const after = animation.snapshot();
    this.history.execute(
      new SetAnimationCommand(
        animation,
        before,
        after,
        'Duplicate animation clip'
      )
    );
    this.animationFrame = animation.startFrame;
    this.applyAnimationPose();
  }

  /** Remove one complete animation track from the active clip. */
  deleteAnimationTrack(track: AnimationTrackSummary): void {
    if (this.meshPoseEdit) {
      return;
    }
    const animation = this.document.animation;
    const before = animation.snapshot();
    switch (track.kind) {
      case 'texture':
        animation.removeTextureTrack(track.targetId);
        break;
      case 'camera':
        animation.removeCameraTrack(track.targetId);
        break;
      case 'light':
        animation.removeLightTrack(track.targetId);
        break;
      case 'deform':
        animation.removeDeformTrack(track.targetId);
        break;
      case 'mesh':
        animation.removeMeshTrack(track.targetId);
        break;
      case 'shape':
        if (track.shapeKeyId) {
          animation.removeWeightTrack(track.targetId, track.shapeKeyId);
        }
        break;
      default:
        animation.removeTrack(track.targetId);
        break;
    }
    const after = animation.snapshot();
    if (JSON.stringify(before) === JSON.stringify(after)) {
      return;
    }
    this.history.execute(
      new SetAnimationCommand(
        animation,
        before,
        after,
        'Remove animation track'
      )
    );
    if (track.kind === 'deform' && track.targetId === this.activeNodeId) {
      this.deformPreview = null;
    }
    this.applyAnimationPose();
  }

  /** Delete the active clip, keeping at least one. */
  deleteAnimationClip(): void {
    if (this.meshPoseEdit) {
      return;
    }
    const animation = this.document.animation;
    if (animation.clips.length <= 1) {
      return;
    }
    const before = animation.snapshot();
    animation.removeClip(animation.activeClipId);
    const after = animation.snapshot();
    this.history.execute(
      new SetAnimationCommand(animation, before, after, 'Delete animation clip')
    );
    this.animationFrame = animation.startFrame;
    this.applyAnimationPose();
  }

  /** Rename the active clip. */
  renameAnimationClip(name: string): void {
    const animation = this.document.animation;
    const before = animation.snapshot();
    if (!animation.renameClip(animation.activeClipId, name)) {
      return;
    }
    const after = animation.snapshot();
    if (JSON.stringify(before) === JSON.stringify(after)) {
      return;
    }
    this.history.execute(
      new SetAnimationCommand(animation, before, after, 'Rename animation clip')
    );
    this.publish();
  }

  /** Add one procedural modulator to the active clip. */
  addAnimationModulator(
    kind: AnimationModulatorKind,
    targetKind?: ModulatorTargetKind,
    targetId?: string,
    targetItemId = '',
    property?: ModulatorProperty
  ): void {
    const animation = this.document.animation;
    const target = this.resolveModulatorTarget(
      kind,
      targetKind,
      targetId,
      targetItemId
    );
    if (!target) {
      this.notify(
        'warning',
        'Modulator target unavailable',
        kind === 'orbit'
          ? 'Add or select a camera before adding an orbit modulator.'
          : 'Select an object, camera, or light before adding a modulator.'
      );
      return;
    }
    const before = animation.snapshot();
    const audioAssetId =
      this.document.animation.activeClip.audio?.assetId ??
      this.document.audioAssets[0]?.id ??
      '';
    const targetSummary = this.modulatorTargetSummaries().find(
      (item) =>
        item.kind === target.kind &&
        item.targetId === target.id &&
        item.targetItemId === target.itemId
    );
    const allowed = targetSummary?.properties ?? [];
    const chosenProperty =
      property && allowed.some((option) => option.value === property)
        ? property
        : (allowed[0]?.value ?? 'position');
    const modulator = createModulator(kind, target.kind, target.id, {
      targetItemId: target.itemId,
      property: chosenProperty,
      axis: kind === 'orbit' ? 'y' : 'z',
      blend: kind === 'orbit' ? 'replace' : 'add',
      audioAssetId
    });
    animation.activeClip.modulators.push(modulator);
    const after = animation.snapshot();
    this.history.execute(
      new SetAnimationCommand(animation, before, after, 'Add modulator')
    );
    this.applyAnimationPose();
    this.publish();
  }

  /** Edit one procedural modulator in the active clip. */
  updateAnimationModulator(
    id: string,
    patch: Partial<AnimationModulatorSnapshot>
  ): void {
    const animation = this.document.animation;
    const modulator = animation.activeClip.modulators.find(
      (candidate) => candidate.id === id
    );
    if (!modulator) {
      return;
    }
    const before = animation.snapshot();
    const index = animation.activeClip.modulators.findIndex(
      (candidate) => candidate.id === id
    );
    const next = normalizeModulator({ ...modulator, ...patch, id });
    animation.activeClip.modulators[index] = next;
    const after = animation.snapshot();
    if (JSON.stringify(before) === JSON.stringify(after)) {
      return;
    }
    this.history.execute(
      new SetAnimationCommand(animation, before, after, 'Edit modulator')
    );
    this.applyAnimationPose();
    this.publish();
  }

  /** Move one modulator within the active clip's evaluation order. */
  moveAnimationModulator(id: string, delta: -1 | 1): void {
    const animation = this.document.animation;
    const list = animation.activeClip.modulators;
    const index = list.findIndex((modulator) => modulator.id === id);
    const target = index + delta;
    if (index < 0 || target < 0 || target >= list.length) {
      return;
    }
    const before = animation.snapshot();
    const [modulator] = list.splice(index, 1);
    list.splice(target, 0, modulator);
    const after = animation.snapshot();
    this.history.execute(
      new SetAnimationCommand(animation, before, after, 'Reorder modulator')
    );
    this.applyAnimationPose();
    this.publish();
  }

  /** Remove one procedural modulator from the active clip. */
  removeAnimationModulator(id: string): void {
    const animation = this.document.animation;
    const index = animation.activeClip.modulators.findIndex(
      (modulator) => modulator.id === id
    );
    if (index < 0) {
      return;
    }
    const before = animation.snapshot();
    animation.activeClip.modulators.splice(index, 1);
    const after = animation.snapshot();
    this.history.execute(
      new SetAnimationCommand(animation, before, after, 'Remove modulator')
    );
    this.applyAnimationPose();
    this.publish();
  }

  private resolveModulatorTarget(
    kind: AnimationModulatorKind,
    targetKind?: ModulatorTargetKind,
    targetId?: string,
    targetItemId = ''
  ): { kind: ModulatorTargetKind; id: string; itemId: string } | null {
    if (kind === 'orbit') {
      const camera =
        (targetKind === 'camera' ? this.document.getCamera(targetId ?? '') : null) ??
        this.getActiveCamera();
      return camera ? { kind: 'camera', id: camera.id, itemId: '' } : null;
    }
    if (targetKind && targetId) {
      if (
        (targetKind === 'node' && this.document.getNode(targetId)) ||
        (targetKind === 'camera' && this.document.getCamera(targetId)) ||
        (targetKind === 'light' && this.document.getLight(targetId))
      ) {
        return { kind: targetKind, id: targetId, itemId: '' };
      }
      const owner = this.document.getNode(targetId);
      if (
        owner &&
        targetKind === 'modifier' &&
        owner.modifiers.some((modifier) => modifier.id === targetItemId)
      ) {
        return { kind: 'modifier', id: targetId, itemId: targetItemId };
      }
      if (
        owner &&
        targetKind === 'shape-key' &&
        owner.shapeKeys.some((key) => key.id === targetItemId)
      ) {
        return { kind: 'shape-key', id: targetId, itemId: targetItemId };
      }
    }
    const node = this.getActiveNode();
    if (node) {
      return { kind: 'node', id: node.id, itemId: '' };
    }
    const camera = this.getActiveCamera();
    if (camera) {
      return { kind: 'camera', id: camera.id, itemId: '' };
    }
    const light = this.document.getLight(this.activeLightId ?? '');
    return light ? { kind: 'light', id: light.id, itemId: '' } : null;
  }

  /** Move the playhead and evaluate the animation pose. */
  setAnimationFrame(frame: number): void {
    if (this.meshPoseEdit) {
      return;
    }
    this.stopAnimationLoop();
    this.deformPreview = null;
    const start = this.document.animation.startFrame;
    const end = this.document.animation.endFrame;
    this.animationFrame = Math.max(start, Math.min(end, frame));
    this.applyAnimationPose();
  }

  /** Set the animation frame rate and range as one undoable document edit. */
  setAnimationSettings(
    patch: Partial<{
      fps: number;
      startFrame: number;
      endFrame: number;
    }>
  ): void {
    if (this.meshPoseEdit) {
      return;
    }
    const animation = this.document.animation;
    const before = animation.snapshot();
    const clip = animation.activeClip;
    if (patch.fps !== undefined) {
      animation.fps = Math.max(1, Math.min(120, Math.round(patch.fps)));
    }
    if (patch.startFrame !== undefined) {
      clip.startFrame = Math.max(0, Math.round(patch.startFrame));
    }
    if (patch.endFrame !== undefined) {
      clip.endFrame = Math.max(1, Math.round(patch.endFrame));
    }
    if (clip.endFrame <= clip.startFrame) {
      clip.endFrame = clip.startFrame + 1;
    }
    const after = animation.snapshot();
    if (JSON.stringify(before) === JSON.stringify(after)) {
      return;
    }
    this.history.execute(
      new SetAnimationCommand(
        animation,
        before,
        after,
        'Change animation settings'
      )
    );
    this.animationFrame = Math.max(
      clip.startFrame,
      Math.min(clip.endFrame, this.animationFrame)
    );
    this.applyAnimationPose();
  }

  /** Copy selected keys from the active clip with relative frame offsets. */
  copyAnimationKeys(keys: readonly AnimationKeyReference[]): number {
    const entries = buildAnimationKeyClipboard(
      this.document.animation.activeClip,
      keys
    );
    if (entries.length === 0) {
      return 0;
    }
    this.animationKeyClipboard = entries;
    this.publish();
    return entries.length;
  }

  /** Paste the internal key clipboard at the playhead into the active clip. */
  pasteAnimationKeys(): number {
    const entries = this.animationKeyClipboard;
    if (entries.length === 0) {
      return 0;
    }
    const animation = this.document.animation;
    const clip = animation.activeClip;
    const base = animationPasteBase(clip, this.animationFrame);
    type PlannedPaste =
      | {
          kind: 'shape';
          targetId: string;
          shapeKeyId: string;
          frame: number;
          interpolation: AnimationInterpolation;
          weight: number;
        }
      | {
          kind: 'transform';
          targetId: string;
          targetKind: AnimationTargetKind;
          frame: number;
          interpolation: AnimationInterpolation;
          transform: NodeTransform;
        }
      | {
          kind: 'mesh';
          targetId: string;
          frame: number;
          interpolation: AnimationInterpolation;
          vertexIndices: readonly number[];
          values: readonly number[];
        }
      | {
          kind: 'deform';
          targetId: string;
          frame: number;
          interpolation: AnimationInterpolation;
          axis: DeformAxis;
          values: DeformValues;
        }
      | {
          kind: 'texture';
          targetId: string;
          frame: number;
          interpolation: AnimationInterpolation;
          textureId: string | null;
        }
      | {
          kind: 'camera';
          targetId: string;
          frame: number;
          interpolation: AnimationInterpolation;
          pose: CameraPose;
        }
      | {
          kind: 'light';
          targetId: string;
          frame: number;
          interpolation: AnimationInterpolation;
          pose: LightPose;
        };
    const planned: PlannedPaste[] = [];
    for (const entry of entries) {
      const frame = base + entry.offsetFrame;
      if (entry.kind === 'texture') {
        const node = this.document.getNode(entry.targetId);
        if (!node || entry.textureId === undefined) {
          continue;
        }
        planned.push({
          kind: 'texture',
          targetId: node.id,
          frame,
          interpolation: entry.interpolation,
          textureId: entry.textureId
        });
        continue;
      }
      if (entry.kind === 'mesh') {
        const node = this.document.getNode(entry.targetId);
        if (!node || !entry.vertexIndices || !entry.values) {
          continue;
        }
        planned.push({
          kind: 'mesh',
          targetId: node.id,
          frame,
          interpolation: entry.interpolation,
          vertexIndices: entry.vertexIndices,
          values: entry.values
        });
        continue;
      }
      if (entry.kind === 'deform') {
        const node = this.document.getNode(entry.targetId);
        if (
          !node ||
          node.reference ||
          !entry.deformAxis ||
          !entry.deformValues
        ) {
          continue;
        }
        planned.push({
          kind: 'deform',
          targetId: node.id,
          frame,
          interpolation: entry.interpolation,
          axis: entry.deformAxis,
          values: entry.deformValues
        });
        continue;
      }
      if (entry.kind === 'shape') {
        const node = this.document.getNode(entry.targetId);
        const shapeKey = node?.shapeKeys.find(
          (key) => key.id === entry.shapeKeyId
        );
        if (!node || !shapeKey || entry.weight === undefined) {
          continue;
        }
        planned.push({
          kind: 'shape',
          targetId: node.id,
          shapeKeyId: shapeKey.id,
          frame,
          interpolation: entry.interpolation,
          weight: entry.weight
        });
        continue;
      }
      if (entry.kind === 'camera') {
        const camera = this.document.getCamera(entry.targetId);
        if (
          !camera ||
          !entry.cameraPosition ||
          !entry.cameraTarget ||
          entry.cameraFov === undefined
        ) {
          continue;
        }
        planned.push({
          kind: 'camera',
          targetId: camera.id,
          frame,
          interpolation: entry.interpolation,
          pose: {
            position: [...entry.cameraPosition] as [number, number, number],
            target: [...entry.cameraTarget] as [number, number, number],
            fov: entry.cameraFov
          }
        });
        continue;
      }
      if (entry.kind === 'light') {
        const light = this.document.getLight(entry.targetId);
        if (
          !light ||
          !entry.lightPosition ||
          !entry.lightDirection ||
          entry.lightIntensity === undefined
        ) {
          continue;
        }
        planned.push({
          kind: 'light',
          targetId: light.id,
          frame,
          interpolation: entry.interpolation,
          pose: {
            position: [...entry.lightPosition] as [number, number, number],
            direction: [...entry.lightDirection] as [number, number, number],
            intensity: entry.lightIntensity
          }
        });
        continue;
      }
      if (entry.targetKind !== 'node' && entry.targetKind !== 'group') {
        continue;
      }
      const target =
        entry.targetKind === 'group'
          ? this.document.getGroup(entry.targetId)
          : this.document.getNode(entry.targetId);
      if (!target || !entry.transform) {
        continue;
      }
      planned.push({
        kind: 'transform',
        targetId: entry.targetId,
        targetKind: entry.targetKind,
        frame,
        interpolation: entry.interpolation,
        transform: entry.transform
      });
    }
    if (planned.length === 0) {
      return 0;
    }
    const before = animation.snapshot();
    const lastFrame = animationPasteEndFrame(
      clip,
      planned.map((entry) => entry.frame)
    );
    if (lastFrame > clip.endFrame) {
      clip.endFrame = lastFrame;
    }
    let pasted = 0;
    for (const entry of planned) {
      if (entry.kind === 'texture') {
        animation
          .ensureTextureTrack(entry.targetId)
          .setKey(entry.frame, entry.textureId, 'step');
      } else if (entry.kind === 'mesh') {
        const node = this.document.getNode(entry.targetId);
        if (!node) {
          continue;
        }
        const deltas = new Map<number, [number, number, number]>();
        entry.vertexIndices.forEach((vertex, position) => {
          if (vertex >= node.mesh.vertexCount) {
            return;
          }
          deltas.set(vertex, [
            entry.values[position * 3],
            entry.values[position * 3 + 1],
            entry.values[position * 3 + 2]
          ]);
        });
        animation
          .ensureMeshTrack(node.id)
          .setDeltasKey(entry.frame, deltas, entry.interpolation);
      } else if (entry.kind === 'camera') {
        animation
          .ensureCameraTrack(entry.targetId)
          .setKey(entry.frame, entry.pose, entry.interpolation);
      } else if (entry.kind === 'light') {
        animation
          .ensureLightTrack(entry.targetId)
          .setKey(entry.frame, entry.pose, entry.interpolation);
      } else if (entry.kind === 'deform') {
        const track = animation.ensureDeformTrack(entry.targetId);
        track.setAxis(entry.axis);
        track.setKey(entry.frame, entry.values, entry.interpolation);
      } else if (entry.kind === 'shape') {
        animation
          .ensureWeightTrack(entry.targetId, entry.shapeKeyId)
          .setKey(entry.frame, entry.weight, entry.interpolation);
      } else {
        animation
          .ensureTrack(entry.targetId, entry.targetKind)
          .setKey(entry.frame, entry.transform, entry.interpolation);
      }
      pasted += 1;
    }
    const after = animation.snapshot();
    if (JSON.stringify(before) === JSON.stringify(after)) {
      return 0;
    }
    this.history.execute(
      new SetAnimationCommand(animation, before, after, 'Paste keyframes')
    );
    this.animationFrame = base;
    this.applyAnimationPose();
    return pasted;
  }

  /** Remove several selected keys as one undoable edit. */
  deleteAnimationKeys(keys: readonly AnimationKeyReference[]): number {
    if (keys.length === 0) {
      return 0;
    }
    const animation = this.document.animation;
    const clip = animation.activeClip;
    const before = animation.snapshot();
    let removed = 0;
    const transformFrames = new Map<string, Set<number>>();
    const shapeFrames = new Map<string, Set<number>>();
    const meshFrames = new Map<string, Set<number>>();
    const textureFrames = new Map<string, Set<number>>();
    const cameraFrames = new Map<string, Set<number>>();
    const lightFrames = new Map<string, Set<number>>();
    const deformFrames = new Map<string, Set<number>>();
    for (const reference of keys) {
      if (clip.tracks.some((track) => track.id === reference.trackId)) {
        let frames = transformFrames.get(reference.trackId);
        if (!frames) {
          frames = new Set();
          transformFrames.set(reference.trackId, frames);
        }
        frames.add(reference.frame);
      } else if (
        clip.weightTracks.some((track) => track.id === reference.trackId)
      ) {
        let frames = shapeFrames.get(reference.trackId);
        if (!frames) {
          frames = new Set();
          shapeFrames.set(reference.trackId, frames);
        }
        frames.add(reference.frame);
      } else if (
        clip.textureTracks.some((track) => track.id === reference.trackId)
      ) {
        let frames = textureFrames.get(reference.trackId);
        if (!frames) {
          frames = new Set();
          textureFrames.set(reference.trackId, frames);
        }
        frames.add(reference.frame);
      } else if (
        clip.deformTracks.some((track) => track.id === reference.trackId)
      ) {
        let frames = deformFrames.get(reference.trackId);
        if (!frames) {
          frames = new Set();
          deformFrames.set(reference.trackId, frames);
        }
        frames.add(reference.frame);
      } else if (
        clip.meshTracks.some((track) => track.id === reference.trackId)
      ) {
        let frames = meshFrames.get(reference.trackId);
        if (!frames) {
          frames = new Set();
          meshFrames.set(reference.trackId, frames);
        }
        frames.add(reference.frame);
      } else if (
        clip.cameraTracks.some((track) => track.id === reference.trackId)
      ) {
        let frames = cameraFrames.get(reference.trackId);
        if (!frames) {
          frames = new Set();
          cameraFrames.set(reference.trackId, frames);
        }
        frames.add(reference.frame);
      } else if (
        clip.lightTracks.some((track) => track.id === reference.trackId)
      ) {
        let frames = lightFrames.get(reference.trackId);
        if (!frames) {
          frames = new Set();
          lightFrames.set(reference.trackId, frames);
        }
        frames.add(reference.frame);
      }
    }
    for (const [trackId, frames] of transformFrames) {
      const track = clip.tracks.find((item) => item.id === trackId);
      if (!track) {
        continue;
      }
      for (const frame of frames) {
        const hadKey = track.keyframes.some((key) => key.frame === frame);
        track.removeKey(frame);
        if (hadKey) {
          removed += 1;
        }
      }
      if (track.keyframes.length === 0) {
        animation.removeTrack(track.targetId);
      }
    }
    for (const [trackId, frames] of shapeFrames) {
      const track = clip.weightTracks.find((item) => item.id === trackId);
      if (!track) {
        continue;
      }
      for (const frame of frames) {
        const hadKey = track.keyframes.some((key) => key.frame === frame);
        track.removeKey(frame);
        if (hadKey) {
          removed += 1;
        }
      }
      if (track.keyframes.length === 0) {
        animation.removeWeightTrack(track.targetId, track.shapeKeyId);
      }
    }
    for (const [trackId, frames] of textureFrames) {
      const track = clip.textureTracks.find((item) => item.id === trackId);
      if (!track) {
        continue;
      }
      for (const frame of frames) {
        const hadKey = track.keyframes.some((key) => key.frame === frame);
        track.removeKey(frame);
        if (hadKey) {
          removed += 1;
        }
      }
      if (track.keyframes.length === 0) {
        animation.removeTextureTrack(track.targetId);
      }
    }
    for (const [trackId, frames] of meshFrames) {
      const track = clip.meshTracks.find((item) => item.id === trackId);
      if (!track) {
        continue;
      }
      for (const frame of frames) {
        const hadKey = track.keyframes.some((key) => key.frame === frame);
        track.removeKey(frame);
        if (hadKey) {
          removed += 1;
        }
      }
      if (track.keyframes.length === 0) {
        animation.removeMeshTrack(track.targetId);
      }
    }
    for (const [trackId, frames] of cameraFrames) {
      const track = clip.cameraTracks.find((item) => item.id === trackId);
      if (!track) {
        continue;
      }
      for (const frame of frames) {
        const hadKey = track.keyframes.some((key) => key.frame === frame);
        track.removeKey(frame);
        if (hadKey) {
          removed += 1;
        }
      }
      if (track.keyframes.length === 0) {
        animation.removeCameraTrack(track.targetId);
      }
    }
    for (const [trackId, frames] of lightFrames) {
      const track = clip.lightTracks.find((item) => item.id === trackId);
      if (!track) {
        continue;
      }
      for (const frame of frames) {
        const hadKey = track.keyframes.some((key) => key.frame === frame);
        track.removeKey(frame);
        if (hadKey) {
          removed += 1;
        }
      }
      if (track.keyframes.length === 0) {
        animation.removeLightTrack(track.targetId);
      }
    }
    for (const [trackId, frames] of deformFrames) {
      const track = clip.deformTracks.find((item) => item.id === trackId);
      if (!track) {
        continue;
      }
      for (const frame of frames) {
        const hadKey = track.keyframes.some((key) => key.frame === frame);
        track.removeKey(frame);
        if (hadKey) {
          removed += 1;
        }
      }
      if (track.keyframes.length === 0) {
        animation.removeDeformTrack(track.targetId);
        if (track.targetId === this.activeNodeId) {
          this.deformPreview = null;
        }
      }
    }
    if (removed === 0) {
      return 0;
    }
    this.history.execute(
      new SetAnimationCommand(
        animation,
        before,
        animation.snapshot(),
        removed === 1 ? 'Delete keyframe' : 'Delete keyframes'
      )
    );
    this.applyAnimationPose();
    return removed;
  }

  /** Snapshot-safe summary of the active clip's audio placement. */
  private activeAudioSummary(): import('./types').AudioClipSummary | null {
    const clip = this.document.animation.activeClip;
    const placement = clip.audio;
    if (!placement) {
      return null;
    }
    const asset = this.document.getAudioAsset(placement.assetId);
    if (!asset) {
      return null;
    }
    return {
      assetId: asset.id,
      name: asset.name,
      duration: asset.duration,
      startFrame: placement.startFrame,
      trimStart: placement.trimStart,
      trimEnd: placement.trimEnd,
      gain: placement.gain,
      muted: placement.muted
    };
  }

  /** Import and decode one audio file, attaching it to the active clip. */
  async importAudioFile(file: File): Promise<void> {
    if (this.fileBusy) {
      return;
    }
    this.fileBusy = true;
    this.projectError = null;
    this.publish();
    try {
      if (this.document.audioAssets.length >= MAX_AUDIO_ASSETS) {
        throw new Error(`A project supports at most ${MAX_AUDIO_ASSETS} audio assets.`);
      }
      if (file.size < 1 || file.size > MAX_AUDIO_BYTES) {
        throw new Error('Audio file is empty or larger than the 32 MB limit.');
      }
      const context = this.ensureAudioContext();
      if (!context) {
        throw new Error('Audio is not available in this WebView.');
      }
      const raw = await file.arrayBuffer();
      const buffer = await context.decodeAudioData(raw.slice(0));
      if (
        !Number.isFinite(buffer.duration) ||
        buffer.duration <= 0 ||
        buffer.duration > 600
      ) {
        throw new Error('Audio duration must be between 0 and 600 seconds.');
      }
      const channels = Array.from({ length: buffer.numberOfChannels }, (_, index) =>
        buffer.getChannelData(index)
      );
      const asset = new AudioAsset(
        file.name.replace(/\.[^.]+$/, '') || 'Audio',
        file.type,
        buffer.duration,
        new Uint8Array(raw),
        audioPeaksFromChannels(channels)
      );
      const animation = this.document.animation;
      const clip = animation.activeClip;
      const before = animation.snapshot();
      const after = this.animationSnapshotWithAudio(before, clip.id, {
        assetId: asset.id,
        startFrame: clip.startFrame,
        trimStart: 0,
        trimEnd: asset.duration,
        gain: 1,
        muted: false
      });
      this.history.execute(
        new CompositeCommand('Add audio', [
          new AudioAssetCommand(this.document, asset, true, 'Add audio'),
          new SetAnimationCommand(animation, before, after, 'Add audio')
        ])
      );
      this.audioBuffers.set(asset.id, buffer);
      this.autosave.markTextureDirty();
      if (this.animationPlaying) {
        void this.startClipAudio(this.animationFrame);
      }
      this.notify('success', 'Audio added', `${asset.name} · ${buffer.duration.toFixed(1)}s`);
    } catch (error) {
      this.projectError = this.errorMessage(error);
      this.notify('error', 'Audio import failed', this.projectError);
    } finally {
      this.fileBusy = false;
      this.publish();
    }
  }

  /** Mute or unmute the active clip's audio. */
  setClipAudioMuted(muted: boolean): void {
    this.applyClipAudio({ muted });
  }

  /** Set active clip audio gain. */
  setClipAudioGain(gain: number): void {
    if (!Number.isFinite(gain)) {
      return;
    }
    this.applyClipAudio({ gain: Math.max(0, Math.min(2, gain)) });
  }

  /** Remove the audio placement from the active clip. */
  removeClipAudio(): void {
    const animation = this.document.animation;
    const clip = animation.activeClip;
    if (!clip.audio) {
      return;
    }
    this.stopClipAudio();
    const before = animation.snapshot();
    const after = this.animationSnapshotWithAudio(before, clip.id, null);
    this.history.execute(
      new SetAnimationCommand(animation, before, after, 'Remove audio')
    );
    this.publish();
  }

  private animationSnapshotWithAudio(
    snapshot: AnimationSnapshot,
    clipId: string,
    audio: AudioClipSnapshot | null
  ): AnimationSnapshot {
    return {
      ...snapshot,
      clips: (snapshot.clips ?? []).map((clip) =>
        clip.id === clipId
          ? { ...clip, ...(audio ? { audio } : { audio: null }) }
          : clip
      )
    };
  }

  private applyClipAudio(patch: Partial<AudioClipSnapshot>): void {
    const animation = this.document.animation;
    const clip = animation.activeClip;
    const current = clip.audio;
    if (!current) {
      return;
    }
    const next = { ...current, ...patch };
    if (next.trimEnd <= next.trimStart) {
      return;
    }
    const before = animation.snapshot();
    const after = this.animationSnapshotWithAudio(before, clip.id, next);
    this.history.execute(
      new SetAnimationCommand(animation, before, after, 'Edit audio')
    );
    if (this.animationPlaying) {
      void this.startClipAudio(this.animationFrame);
    }
  }

  private ensureAudioContext(): AudioContext | null {
    if (this.audioContext) {
      return this.audioContext;
    }
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!Ctor) {
      return null;
    }
    this.audioContext = new Ctor();
    return this.audioContext;
  }

  private async audioBufferFor(asset: AudioAsset): Promise<AudioBuffer | null> {
    const cached = this.audioBuffers.get(asset.id);
    if (cached) {
      return cached;
    }
    const context = this.ensureAudioContext();
    if (!context) {
      return null;
    }
    try {
      const copy = asset.bytes.slice();
      const buffer = await context.decodeAudioData(copy.buffer);
      this.audioBuffers.clear();
      this.audioBuffers.set(asset.id, buffer);
      return buffer;
    } catch {
      return null;
    }
  }

  private stopAudioSource(): void {
    if (this.audioSource) {
      try {
        this.audioSource.stop();
      } catch {
        // A source that already ended cannot be stopped again.
      }
      this.audioSource.disconnect();
      this.audioSource = null;
    }
    if (this.audioGain) {
      this.audioGain.disconnect();
      this.audioGain = null;
    }
  }

  private stopClipAudio(): void {
    this.audioPlaybackToken += 1;
    this.stopAudioSource();
  }

  private async startClipAudio(frame: number): Promise<void> {
    this.stopAudioSource();
    const token = ++this.audioPlaybackToken;
    const clip = this.document.animation.activeClip;
    const placement = clip.audio;
    if (!placement || placement.muted) {
      return;
    }
    const asset = this.document.getAudioAsset(placement.assetId);
    if (!asset) {
      return;
    }
    const context = this.ensureAudioContext();
    if (!context) {
      return;
    }
    await context.resume();
    const buffer = await this.audioBufferFor(asset);
    if (!buffer || token !== this.audioPlaybackToken) {
      return;
    }
    const fps = Math.max(1, this.document.animation.fps);
    const at = Math.max(clip.startFrame, Math.min(clip.endFrame, frame));
    const delay = Math.max(0, (placement.startFrame - at) / fps);
    const elapsed = Math.max(0, at - placement.startFrame) / fps;
    const offset = placement.trimStart + elapsed;
    const available = placement.trimEnd - offset;
    const clipRemaining =
      (clip.endFrame - Math.max(at, placement.startFrame)) / fps;
    const duration = Math.min(available, clipRemaining);
    if (duration <= 0.001) {
      return;
    }
    const source = context.createBufferSource();
    source.buffer = buffer;
    const gain = context.createGain();
    gain.gain.value = placement.gain;
    source.connect(gain).connect(context.destination);
    this.audioSource = source;
    this.audioGain = gain;
    source.onended = () => {
      if (this.audioSource === source) {
        this.audioSource = null;
      }
    };
    source.start(context.currentTime + delay, offset, duration);
  }

  /** Set whether playback loops at the end of the range. */
  setAnimationLoop(loop: boolean): void {
    this.animationLoop = loop;
    this.publish();
  }

  /** Enable automatic transform/camera/light keying while editing. */
  setAnimationAutoKey(enabled: boolean): void {
    if (this.animationAutoKey === enabled) {
      return;
    }
    this.animationAutoKey = enabled;
    this.publish();
  }

  /** Set which transform channels explicit and automatic keying writes. */
  setTransformKeyingChannels(channels: readonly TransformChannel[]): void {
    const allowed = TRANSFORM_CHANNELS.filter((channel) =>
      channels.includes(channel)
    );
    const next = allowed.length > 0 ? allowed : [...TRANSFORM_CHANNELS];
    if (
      next.length === this.transformKeyingChannels.length &&
      next.every(
        (channel, index) => channel === this.transformKeyingChannels[index]
      )
    ) {
      return;
    }
    this.transformKeyingChannels = next;
    this.publish();
  }

  /** Choose the interpolation used by newly added keys. */
  setAnimationInterpolation(interpolation: AnimationInterpolation): void {
    this.animationInterpolation = interpolation;
    this.publish();
  }

  /** Preview keyed deformation for the active object without committing. */
  setAnimationDeform(patch: Partial<DeformValues>): void {
    const node = this.getActiveNode();
    if (!node || node.reference) {
      return;
    }
    const current = this.activeDeformSnapshot();
    this.deformPreview = {
      nodeId: node.id,
      axis: current.axis,
      values: normalizeDeformValues({
        ...current.values,
        ...patch
      })
    };
    this.applyAnimationPose();
  }

  /** Change the deformation axis for the active object's track or preview. */
  setAnimationDeformAxis(axis: DeformAxis): void {
    const node = this.getActiveNode();
    if (!node || node.reference) {
      return;
    }
    const track = this.document.animation.getDeformTrack(node.id);
    const nextAxis = normalizeDeformAxis(axis);
    const preview =
      this.deformPreview?.nodeId === node.id ? this.deformPreview : null;
    if (!track) {
      const current = this.activeDeformSnapshot();
      this.deformPreview = {
        nodeId: node.id,
        axis: nextAxis,
        values: current.values
      };
      this.applyAnimationPose();
      return;
    }
    if (track.axis === nextAxis) {
      return;
    }
    const before = this.document.animation.snapshot();
    track.setAxis(nextAxis);
    const after = this.document.animation.snapshot();
    this.deformPreview = preview
      ? { ...preview, axis: nextAxis }
      : null;
    this.history.execute(
      new SetAnimationCommand(
        this.document.animation,
        before,
        after,
        'Change deformation axis'
      )
    );
    this.applyAnimationPose();
  }

  /** Key the active object's deformation at the playhead. */
  keyActiveDeform(): void {
    if (this.meshPoseEdit) {
      return;
    }
    const node = this.getActiveNode();
    if (!node || node.reference) {
      return;
    }
    const state = this.activeDeformSnapshot();
    const before = this.document.animation.snapshot();
    const track = this.document.animation.ensureDeformTrack(node.id);
    track.setAxis(state.axis);
    track.setKey(
      Math.round(this.animationFrame),
      state.values,
      this.animationInterpolation
    );
    const after = this.document.animation.snapshot();
    this.deformPreview = null;
    this.history.execute(
      new SetAnimationCommand(
        this.document.animation,
        before,
        after,
        'Key deformation'
      )
    );
    this.applyAnimationPose();
  }

  /** Add or update the key for one timeline track at the playhead. */
  keyAnimationTrack(
    targetId: string,
    targetKind: import('../scene/SceneAnimation').AnimationTargetKind | 'camera' | 'light',
    kind: 'transform' | 'shape' | 'mesh' | 'texture' | 'camera' | 'light' | 'deform',
    shapeKeyId?: string
  ): void {
    if (this.meshPoseEdit) {
      return;
    }
    const keyFrame = Math.round(this.animationFrame);
    this.animationFrame = keyFrame;
    const before = this.document.animation.snapshot();
    if (kind === 'camera') {
      const camera = this.document.getCamera(targetId);
      if (!camera) {
        return;
      }
      const pose =
        this.animationCameraPose.get(camera.id) ?? {
          position: [...camera.position] as [number, number, number],
          target: [...camera.target] as [number, number, number],
          fov: camera.fov
        };
      this.document.animation
        .ensureCameraTrack(camera.id)
        .setKey(keyFrame, pose, this.animationInterpolation);
    } else if (kind === 'light') {
      const light = this.document.getLight(targetId);
      if (!light) {
        return;
      }
      const pose =
        this.animationLightPose.get(light.id) ?? {
          position: [...light.position] as [number, number, number],
          direction: [...light.direction] as [number, number, number],
          intensity: light.intensity
        };
      this.document.animation
        .ensureLightTrack(light.id)
        .setKey(keyFrame, pose, this.animationInterpolation);
    } else if (kind === 'texture') {
      const node = this.document.getNode(targetId);
      if (!node || node.reference) {
        return;
      }
      this.document.animation
        .ensureTextureTrack(node.id)
        .setKey(keyFrame, this.effectiveNodeTextureId(node), 'step');
    } else if (kind === 'mesh') {
      const node = this.document.getNode(targetId);
      if (!node || node.reference) {
        return;
      }
      const track = this.document.animation.getMeshTrack(node.id);
      const values = track?.evaluate(keyFrame) ?? null;
      if (track && values) {
        const deltas = new Map<number, [number, number, number]>();
        track.vertexIndices.forEach((vertex, position) => {
          deltas.set(vertex, [
            values[position * 3],
            values[position * 3 + 1],
            values[position * 3 + 2]
          ]);
        });
        track.setDeltasKey(keyFrame, deltas, this.animationInterpolation);
      } else {
        return;
      }
    } else if (kind === 'deform') {
      const node = this.document.getNode(targetId);
      if (!node || node.reference) {
        return;
      }
      const state = this.activeDeformSnapshot();
      const track = this.document.animation.ensureDeformTrack(node.id);
      track.setAxis(state.axis);
      track.setKey(keyFrame, state.values, this.animationInterpolation);
    } else if (kind === 'shape' && shapeKeyId) {
      const node = this.document.getNode(targetId);
      const key = node?.shapeKeys.find((item) => item.id === shapeKeyId);
      if (!node || node.reference || !key) {
        return;
      }
      const track = this.document.animation.ensureWeightTrack(
        node.id,
        key.id
      );
      track.setKey(
        keyFrame,
        node.shapeKeyWeight(key),
        this.animationInterpolation
      );
    } else {
      if (targetKind !== 'node' && targetKind !== 'group') {
        return;
      }
      const target =
        targetKind === 'group'
          ? this.document.getGroup(targetId)
          : this.document.getNode(targetId);
      if (!target || (target instanceof MeshNode && target.reference)) {
        return;
      }
      const track = this.document.animation.ensureTrack(targetId, targetKind);
      track.setKey(
        keyFrame,
        this.animationPose.get(targetId) ?? target.transform,
        this.animationInterpolation,
        this.transformKeyingChannels
      );
    }
    this.history.execute(
      new SetAnimationCommand(
        this.document.animation,
        before,
        this.document.animation.snapshot(),
        kind === 'shape'
          ? 'Key shape weight'
          : kind === 'mesh'
            ? 'Key mesh pose'
            : kind === 'texture'
              ? 'Key texture'
              : kind === 'camera'
                ? 'Key camera'
                : kind === 'light'
                  ? 'Key light'
                  : kind === 'deform'
                    ? 'Key deformation'
                    : 'Key transform'
      )
    );
    this.applyAnimationPose();
  }

  /** Key the active object's visible texture at the playhead. */
  keyActiveTexture(): void {
    const node = this.getActiveNode();
    if (!node) {
      return;
    }
    this.keyAnimationTrack(node.id, 'node', 'texture');
  }

  /** Set and key the active object's animated texture at the playhead. */
  setActiveTextureKey(textureId: string | null): void {
    if (this.meshPoseEdit) {
      return;
    }
    const node = this.getActiveNode();
    if (!node) {
      return;
    }
    const keyFrame = Math.round(this.animationFrame);
    this.animationFrame = keyFrame;
    const before = this.document.animation.snapshot();
    this.document.animation
      .ensureTextureTrack(node.id)
      .setKey(keyFrame, textureId, 'step');
    const after = this.document.animation.snapshot();
    if (JSON.stringify(before) === JSON.stringify(after)) {
      return;
    }
    this.history.execute(
      new SetAnimationCommand(
        this.document.animation,
        before,
        after,
        'Set texture key'
      )
    );
    this.applyAnimationPose();
  }

  /** Change the interpolation of one selected key without moving it. */
  setAnimationKeyInterpolation(
    targetId: string,
    kind: 'transform' | 'shape' | 'mesh' | 'texture' | 'camera' | 'light' | 'deform',
    shapeKeyId: string | null,
    frame: number,
    interpolation: import('../scene/SceneAnimation').AnimationInterpolation
  ): void {
    const before = this.document.animation.snapshot();
    if (kind === 'texture') {
      return;
    }
    if (kind === 'camera') {
      const track = this.document.animation.getCameraTrack(targetId);
      if (!track || !track.setInterpolation(frame, interpolation)) {
        return;
      }
    } else if (kind === 'light') {
      const track = this.document.animation.getLightTrack(targetId);
      if (!track || !track.setInterpolation(frame, interpolation)) {
        return;
      }
    } else if (kind === 'mesh') {
      const track = this.document.animation.getMeshTrack(targetId);
      if (!track || !track.setInterpolation(frame, interpolation)) {
        return;
      }
    } else if (kind === 'deform') {
      const track = this.document.animation.getDeformTrack(targetId);
      if (!track || !track.setInterpolation(frame, interpolation)) {
        return;
      }
    } else if (kind === 'shape' && shapeKeyId) {
      const track = this.document.animation.getWeightTrack(targetId, shapeKeyId);
      const key = track?.keyframes.find((item) => item.frame === frame);
      if (!track || !key || key.interpolation === interpolation) {
        return;
      }
      track.setKey(frame, key.weight, interpolation);
    } else {
      const track = this.document.animation.getTrack(targetId);
      const key = track?.keyframes.find((item) => item.frame === frame);
      if (!track || !key || key.interpolation === interpolation) {
        return;
      }
      track.setKey(frame, key.transform, interpolation);
    }
    this.history.execute(
      new SetAnimationCommand(
        this.document.animation,
        before,
        this.document.animation.snapshot(),
        'Change key interpolation'
      )
    );
    this.applyAnimationPose();
  }

  /** Remove one key from a transform or shape-weight track. */
  deleteAnimationKeyAt(
    targetId: string,
    kind: 'transform' | 'shape' | 'mesh' | 'texture' | 'camera' | 'light' | 'deform',
    shapeKeyId: string | null,
    frame: number
  ): void {
    const before = this.document.animation.snapshot();
    if (kind === 'texture') {
      const track = this.document.animation.getTextureTrack(targetId);
      if (!track) {
        return;
      }
      track.removeKey(frame);
      if (track.keyframes.length === 0) {
        this.document.animation.removeTextureTrack(targetId);
      }
    } else if (kind === 'camera') {
      const track = this.document.animation.getCameraTrack(targetId);
      if (!track) {
        return;
      }
      track.removeKey(frame);
      if (track.keyframes.length === 0) {
        this.document.animation.removeCameraTrack(targetId);
      }
    } else if (kind === 'light') {
      const track = this.document.animation.getLightTrack(targetId);
      if (!track) {
        return;
      }
      track.removeKey(frame);
      if (track.keyframes.length === 0) {
        this.document.animation.removeLightTrack(targetId);
      }
    } else if (kind === 'mesh') {
      const track = this.document.animation.getMeshTrack(targetId);
      if (!track) {
        return;
      }
      track.removeKey(frame);
      if (track.keyframes.length === 0) {
        this.document.animation.removeMeshTrack(targetId);
      }
    } else if (kind === 'deform') {
      const track = this.document.animation.getDeformTrack(targetId);
      if (!track) {
        return;
      }
      track.removeKey(frame);
      if (track.keyframes.length === 0) {
        this.document.animation.removeDeformTrack(targetId);
      }
    } else if (kind === 'shape' && shapeKeyId) {
      const track = this.document.animation.getWeightTrack(
        targetId,
        shapeKeyId
      );
      if (!track) {
        return;
      }
      track.removeKey(frame);
      if (track.keyframes.length === 0) {
        this.document.animation.removeWeightTrack(targetId, shapeKeyId);
      }
    } else {
      const track = this.document.animation.getTrack(targetId);
      if (!track) {
        return;
      }
      track.removeKey(frame);
      if (track.keyframes.length === 0) {
        this.document.animation.removeTrack(targetId);
      }
    }
    this.history.execute(
      new SetAnimationCommand(
        this.document.animation,
        before,
        this.document.animation.snapshot(),
        'Delete keyframe'
      )
    );
    this.applyAnimationPose();
  }

  /** Move one key to another integer frame as one undoable edit. */
  moveAnimationKey(
    targetId: string,
    kind: 'transform' | 'shape' | 'mesh' | 'texture' | 'camera' | 'light' | 'deform',
    shapeKeyId: string | null,
    fromFrame: number,
    toFrame: number
  ): void {
    const start = Math.min(
      this.document.animation.startFrame,
      this.document.animation.endFrame
    );
    const end = Math.max(
      this.document.animation.startFrame,
      this.document.animation.endFrame
    );
    const targetFrame = Math.max(start, Math.min(end, Math.round(toFrame)));
    if (targetFrame === fromFrame) {
      return;
    }
    const before = this.document.animation.snapshot();
    if (kind === 'texture') {
      const track = this.document.animation.getTextureTrack(targetId);
      const key = track?.keyframes.find((item) => item.frame === fromFrame);
      if (!track || !key) {
        return;
      }
      track.removeKey(fromFrame);
      track.setKey(targetFrame, key.textureId, 'step');
    } else if (kind === 'camera') {
      const track = this.document.animation.getCameraTrack(targetId);
      const key = track?.keyframes.find((item) => item.frame === fromFrame);
      if (!track || !key) {
        return;
      }
      track.removeKey(fromFrame);
      track.setKey(
        targetFrame,
        { position: key.position, target: key.target, fov: key.fov },
        key.interpolation
      );
    } else if (kind === 'light') {
      const track = this.document.animation.getLightTrack(targetId);
      const key = track?.keyframes.find((item) => item.frame === fromFrame);
      if (!track || !key) {
        return;
      }
      track.removeKey(fromFrame);
      track.setKey(
        targetFrame,
        {
          position: key.position,
          direction: key.direction,
          intensity: key.intensity
        },
        key.interpolation
      );
    } else if (kind === 'mesh') {
      const track = this.document.animation.getMeshTrack(targetId);
      const key = track?.keyframes.find((item) => item.frame === fromFrame);
      if (!track || !key) {
        return;
      }
      const deltas = new Map<number, [number, number, number]>();
      track.vertexIndices.forEach((vertex, position) => {
        deltas.set(vertex, [
          key.values[position * 3],
          key.values[position * 3 + 1],
          key.values[position * 3 + 2]
        ]);
      });
      track.removeKey(fromFrame);
      track.setDeltasKey(targetFrame, deltas, key.interpolation);
    } else if (kind === 'deform') {
      const track = this.document.animation.getDeformTrack(targetId);
      const key = track?.keyframes.find((item) => item.frame === fromFrame);
      if (!track || !key) {
        return;
      }
      track.removeKey(fromFrame);
      track.setKey(
        targetFrame,
        {
          twist: key.twist,
          stretch: key.stretch,
          bend: key.bend,
          taper: key.taper
        },
        key.interpolation
      );
    } else if (kind === 'shape' && shapeKeyId) {
      const track = this.document.animation.getWeightTrack(
        targetId,
        shapeKeyId
      );
      const key = track?.keyframes.find((item) => item.frame === fromFrame);
      if (!track || !key) {
        return;
      }
      track.removeKey(fromFrame);
      track.setKey(targetFrame, key.weight, key.interpolation);
    } else {
      const track = this.document.animation.getTrack(targetId);
      const key = track?.keyframes.find((item) => item.frame === fromFrame);
      if (!track || !key) {
        return;
      }
      track.removeKey(fromFrame);
      track.setKey(targetFrame, key.transform, key.interpolation);
    }
    this.history.execute(
      new SetAnimationCommand(
        this.document.animation,
        before,
        this.document.animation.snapshot(),
        'Move keyframe'
      )
    );
    this.animationFrame = targetFrame;
    this.applyAnimationPose();
  }

  /** Update an existing transform key when the current frame is keyed. */
  private syncAnimationTransformEdit(target: MeshNode | SceneGroup): void {
    if (this.workspace !== 'animation') {
      return;
    }
    const frame = Math.round(this.animationFrame);
    const isGroup = this.document.getGroup(target.id) !== undefined;
    const track = this.animationAutoKey
      ? this.document.animation.ensureTrack(
          target.id,
          isGroup ? 'group' : 'node'
        )
      : this.document.animation.getTrack(target.id);
    if (!track) {
      return;
    }
    if (
      !this.animationAutoKey &&
      !track.keyframes.some((key) => key.frame === frame)
    ) {
      return;
    }
    const before = this.document.animation.snapshot();
    track.setKey(
      frame,
      target.transform,
      this.animationInterpolation,
      this.transformKeyingChannels
    );
    const after = this.document.animation.snapshot();
    if (JSON.stringify(before) === JSON.stringify(after)) {
      return;
    }
    this.history.execute(
      new SetAnimationCommand(
        this.document.animation,
        before,
        after,
        this.animationAutoKey ? 'Auto-key transform' : 'Update transform key'
      )
    );
    this.applyAnimationPose();
  }

  /** Key the active object or group transform at the current frame. */
  keyActiveTransform(): void {
    const group = this.getActiveGroup();
    const node = group ? null : this.getActiveNode();
    const target = group ?? node;
    if (!target || node?.reference) {
      return;
    }
    const keyFrame = Math.round(this.animationFrame);
    this.animationFrame = keyFrame;
    const before = this.document.animation.snapshot();
    const track = this.document.animation.ensureTrack(
      target.id,
      group ? 'group' : 'node'
    );
    track.setKey(
      keyFrame,
      this.animationPose.get(target.id) ?? target.transform,
      this.animationInterpolation,
      this.transformKeyingChannels
    );
    const after = this.document.animation.snapshot();
    this.history.execute(
      new SetAnimationCommand(
        this.document.animation,
        before,
        after,
        'Key transform'
      )
    );
    this.applyAnimationPose();
  }

  /** Key the active object's shape weight at the current frame. */
  keyShapeWeight(shapeKeyId: string): void {
    const node = this.getActiveNode();
    const key = node?.shapeKeys.find((item) => item.id === shapeKeyId);
    if (!node || !key) {
      return;
    }
    const keyFrame = Math.round(this.animationFrame);
    this.animationFrame = keyFrame;
    const before = this.document.animation.snapshot();
    const track = this.document.animation.ensureWeightTrack(node.id, key.id);
    track.setKey(
      keyFrame,
      node.shapeKeyWeight(key),
      this.animationInterpolation
    );
    const after = this.document.animation.snapshot();
    this.history.execute(
      new SetAnimationCommand(
        this.document.animation,
        before,
        after,
        'Key shape weight'
      )
    );
    this.applyAnimationPose();
  }

  /** Delete the active object's shape-weight key at the current frame. */
  deleteShapeWeightKey(shapeKeyId: string): void {
    const node = this.getActiveNode();
    if (!node) {
      return;
    }
    const track = this.document.animation.getWeightTrack(node.id, shapeKeyId);
    if (!track) {
      return;
    }
    const before = this.document.animation.snapshot();
    track.removeKey(Math.round(this.animationFrame));
    if (track.keyframes.length === 0) {
      this.document.animation.removeWeightTrack(node.id, shapeKeyId);
    }
    const after = this.document.animation.snapshot();
    this.history.execute(
      new SetAnimationCommand(
        this.document.animation,
        before,
        after,
        'Delete shape-weight key'
      )
    );
    this.applyAnimationPose();
  }

  /** Delete the key at the current frame for the active target. */
  deleteActiveAnimationKey(): void {
    const track = this.getActiveAnimationTrack();
    if (!track) {
      return;
    }
    const before = this.document.animation.snapshot();
    track.removeKey(Math.round(this.animationFrame));
    if (track.keyframes.length === 0) {
      this.document.animation.removeTrack(track.targetId);
    }
    const after = this.document.animation.snapshot();
    this.history.execute(
      new SetAnimationCommand(
        this.document.animation,
        before,
        after,
        'Delete keyframe'
      )
    );
    this.applyAnimationPose();
  }

  /** Start scheduler-driven animation playback. */
  playAnimation(): void {
    if (
      this.animationPlaying ||
      this.meshPoseEdit ||
      !this.hasAnimationContent()
    ) {
      return;
    }
    const settings = this.document.animation;
    if (this.animationFrame >= settings.endFrame) {
      this.animationFrame = settings.startFrame;
    }
    this.animationPlaying = true;
    this.animationClockStart = performance.now();
    this.animationClockFrame = this.animationFrame;
    void this.startClipAudio(this.animationFrame);
    this.publish();
    const tick = (now: number): void => {
      if (!this.animationPlaying) {
        return;
      }
      const elapsed = (now - this.animationClockStart) / 1000;
      const previousFrame = this.animationFrame;
      let next =
        this.animationClockFrame + elapsed * this.document.animation.fps;
      const duration =
        this.document.animation.endFrame - this.document.animation.startFrame;
      if (next > this.document.animation.endFrame) {
        if (this.animationLoop && duration > 0) {
          next =
            this.document.animation.startFrame +
            ((next - this.document.animation.startFrame) % duration);
        } else {
          next = this.document.animation.endFrame;
        }
      }
      this.animationFrame = next;
      if (next < previousFrame) {
        void this.startClipAudio(next);
      }
      this.applyAnimationPose();
      if (next >= this.document.animation.endFrame && !this.animationLoop) {
        this.stopAnimationLoop();
        this.publish();
        return;
      }
      this.animationRaf = requestAnimationFrame(tick);
    };
    this.animationRaf = requestAnimationFrame(tick);
  }

  /** Stop playback and return the playhead to the clip start. */
  rewindAnimation(): void {
    this.pauseAnimation();
    this.setAnimationFrame(this.document.animation.startFrame);
  }

  /** Stop animation playback and release its scheduler frame. */
  pauseAnimation(): void {
    const wasPlaying = this.animationPlaying;
    this.stopAnimationLoop();
    if (wasPlaying) {
      this.publish();
    }
  }

  private stopAnimationLoop(): void {
    if (this.animationRaf) {
      cancelAnimationFrame(this.animationRaf);
      this.animationRaf = 0;
    }
    this.animationPlaying = false;
    this.stopClipAudio();
  }

  /** Clear the preview pose when leaving animation-oriented views. */
  private clearAnimationPose(): void {
    this.deformPreview = null;
    this.animationPose.clear();
    this.animationTexturePose.clear();
    this.animationCameraPose.clear();
    this.animationLightPose.clear();
    for (const node of this.document.nodes) {
      node.setShapeWeightOverrides(null);
      node.setMotionDeltas(null);
      node.setAnimationDeform(null);
      node.setModifierParameterOverrides(null);
      node.setModifierEvaluationSeconds(0);
    }
    this.syncScene();
  }

  /**
   * Draw the current scene through the active render camera into a live pane.
   *
   * The virtual-resolution render is upscaled into the supplied 2D canvas. It
   * runs only after a render-relevant snapshot change, never from an idle loop.
   */
  drawRenderPreview(
    canvas: HTMLCanvasElement,
    width: number,
    height: number
  ): void {
    if (width <= 0 || height <= 0 || this.renderBusy) {
      return;
    }
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    const pixelWidth = Math.max(1, Math.round(width * pixelRatio));
    const pixelHeight = Math.max(1, Math.round(height * pixelRatio));
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth;
      canvas.height = pixelHeight;
    }
    const context = canvas.getContext('2d');
    if (!context) {
      return;
    }
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    context.clearRect(0, 0, width, height);

    const camera = this.getActiveCamera();
    const view = this.activeCameraRenderPose();
    if (!camera || !view) {
      return;
    }
    let image: ImageData;
    try {
      image = this.renderStillImage({
        width: this.renderVirtualWidth,
        height: this.renderVirtualHeight,
        shading: this.renderShading,
        shadowMode: 'pcf',
        camera: view,
        transparent: this.renderTransparent,
        background: this.document.background
      });
    } catch {
      return;
    }

    const source =
      this.renderPreviewSource ?? (this.renderPreviewSource = document.createElement('canvas'));
    if (source.width !== image.width || source.height !== image.height) {
      source.width = image.width;
      source.height = image.height;
    }
    const sourceContext = source.getContext('2d');
    if (!sourceContext) {
      return;
    }
    sourceContext.putImageData(image, 0, 0);
    const outputFrame = fitRect(
      this.renderOutputWidth,
      this.renderOutputHeight,
      width,
      height
    );
    if (!this.renderTransparent) {
      context.fillStyle = backgroundFallbackColor(this.document.background);
      context.fillRect(
        outputFrame.x,
        outputFrame.y,
        outputFrame.width,
        outputFrame.height
      );
    }
    const fitted = fitRect(
      image.width,
      image.height,
      outputFrame.width,
      outputFrame.height
    );
    context.imageSmoothingEnabled = this.renderUpscale !== 'nearest';
    context.drawImage(
      source,
      outputFrame.x + fitted.x,
      outputFrame.y + fitted.y,
      fitted.width,
      fitted.height
    );
  }

  /** Update the active camera from the current navigation view. */
  setActiveCameraFromView(): void {
    const camera = this.getActiveCamera();
    if (!camera) {
      return;
    }
    const view = this.renderer.captureCameraView();
    this.finishCameraViewState();
    this.updateCamera(camera.id, {
      position: view.position,
      target: view.target,
      fov: view.fov,
      projection: view.projection,
      orthoScale: view.orthoScale
    });
  }

  /** Render a deterministic PNG frame sequence from the current viewport. */
  async renderFramesFromView(): Promise<void> {
    const view = this.renderer.captureCameraView();
    await this.renderFrames({
      position: view.position,
      target: view.target,
      fov: view.fov,
      projection: view.projection,
      orthoScale: view.orthoScale
    });
  }

  /** Render a deterministic PNG frame sequence, optionally from a fixed view. */
  async renderFrames(fixedView: RenderCameraPose | null = null): Promise<void> {
    if (this.renderBusy) {
      return;
    }
    const camera = this.getActiveCamera();
    if (!camera && fixedView === null) {
      this.projectError = 'Add a camera before rendering.';
      this.notify('warning', 'Render unavailable', 'Add a camera before rendering.');
      this.publish();
      return;
    }
    const start = Math.min(this.renderStartFrame, this.renderEndFrame);
    const end = Math.max(this.renderStartFrame, this.renderEndFrame);
    if (end - start + 1 > 1200) {
      this.projectError = 'The frame sequence is limited to 1200 frames.';
      this.notify('warning', 'Frame sequence limited', 'The maximum is 1200 frames.');
      this.publish();
      return;
    }
    this.renderBusy = true;
    this.projectError = null;
    this.pauseAnimation();
    const originalFrame = this.animationFrame;
    this.publish();
    const total = end - start + 1;
    this.beginJob(
      'render',
      'Exporting PNG frames',
      `${this.renderOutputWidth} × ${this.renderOutputHeight}`,
      total
    );
    await this.yieldForJobPaint();
    const frames: { name: string; bytes: Uint8Array }[] = [];
    const metadataFrames: RenderCameraMetadata[] = [];
    try {
      const base = (this.projectName || 'render')
        .replace(/[^a-z0-9_-]+/gi, '-')
        .replace(/^-+|-+$/g, '') || 'render';
      for (let frame = start; frame <= end; frame += 1) {
        this.throwIfJobCancelled();
        this.prepareRenderFrame(frame);
        const view = fixedView ?? this.activeCameraRenderPose();
        if (!view) {
          throw new Error('The active render camera is unavailable.');
        }
        const fileName = `${base}_${String(frame - start).padStart(4, '0')}.png`;
        const metadata = this.renderCameraMetadata(
          view,
          fixedView === null ? (camera?.id ?? null) : null,
          fixedView === null ? (camera?.name ?? 'Camera') : 'Viewport',
          fileName
        );
        const image = this.renderStillImage({
          width: this.renderVirtualWidth,
          height: this.renderVirtualHeight,
          shading: this.renderShading,
          shadowMode: this.renderShadowMode,
          camera: view,
          transparent: this.renderTransparent,
          background: this.document.background
        }, frame === start);
        const canvas = upscaleRenderImage(
          image,
          this.renderOutputWidth,
          this.renderOutputHeight,
          this.renderUpscale,
          {
            transparent: this.renderTransparent,
            background: backgroundFallbackColor(this.document.background)
          }
        );
        frames.push({
          name: fileName,
          bytes: embedRenderCameraMetadata(await canvasToPng(canvas), metadata)
        });
        metadataFrames.push(metadata);
        this.updateJob(frame - start + 1);
      }
      this.throwIfJobCancelled();
      frames.push({
        name: 'render-manifest.json',
        bytes: new TextEncoder().encode(
          renderManifestJson(createRenderMetadataManifest(metadataFrames))
        )
      });
      this.endJob();
      const saved = await saveFrameSequence(frames, `${base}-frames.zip`);
      if (saved) {
        this.notify(
          'success',
          'Frame sequence exported',
          `${metadataFrames.length} PNG frame${metadataFrames.length === 1 ? '' : 's'} + camera manifest`
        );
      }
    } catch (error) {
      if (error instanceof JobCancelledError) {
        this.notify('info', 'Frame export cancelled', 'No files were written.');
      } else {
        const message = this.errorMessage(error);
        this.projectError = message;
        this.notify('error', 'Frame export failed', message);
      }
    } finally {
      this.endJob();
      this.setAnimationFrame(originalFrame);
      this.renderBusy = false;
      this.publish();
    }
  }

  /** Build a MediaStream audio track scheduled against the render range. */
  private async prepareExportAudio(
    start: number,
    end: number,
    repeats = 1
  ): Promise<{
    stream: MediaStream;
    start: () => void;
    stop: () => void;
  } | null> {
    const clip = this.document.animation.activeClip;
    const placement = clip.audio;
    if (!placement || placement.muted) {
      return null;
    }
    const asset = this.document.getAudioAsset(placement.assetId);
    if (!asset) {
      return null;
    }
    const context = this.ensureAudioContext();
    if (!context) {
      return null;
    }
    await context.resume();
    const buffer = await this.audioBufferFor(asset);
    if (!buffer) {
      return null;
    }
    const plan = planAudioExport(
      placement,
      start,
      end,
      Math.max(1, this.document.animation.fps)
    );
    if (!plan) {
      return null;
    }
    const destination = context.createMediaStreamDestination();
    const fps = Math.max(1, this.document.animation.fps);
    const loopDuration = (end - start + 1) / fps;
    const loopCount = Math.max(1, Math.round(repeats));
    const sources: AudioBufferSourceNode[] = [];
    const gain = context.createGain();
    gain.gain.value = plan.gain;
    gain.connect(destination);
    for (let index = 0; index < loopCount; index += 1) {
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.connect(gain);
      sources.push(source);
    }
    let started = false;
    return {
      stream: destination.stream,
      start: () => {
        if (started) {
          return;
        }
        started = true;
        const now = context.currentTime;
        for (let index = 0; index < sources.length; index += 1) {
          sources[index].start(
            now + plan.delay + index * loopDuration,
            plan.offset,
            plan.duration
          );
        }
      },
      stop: () => {
        for (const source of sources) {
          try {
            source.stop();
          } catch {
            // The source may already have ended.
          }
          source.disconnect();
        }
        gain.disconnect();
        destination.disconnect();
        destination.stream.getTracks().forEach((track) => track.stop());
      }
    };
  }

  /**
   * Encode the current render range as a looping 256-color GIF.
   *
   * GIF has one-bit alpha and no audio. Frames use the same clean-render,
   * post-effect, and resolution path as PNG/video output. The frame delay is
   * accumulated in centiseconds to avoid timing drift at arbitrary FPS.
   */
  async renderGif(): Promise<void> {
    if (this.renderBusy) {
      return;
    }
    const camera = this.getActiveCamera();
    if (!camera) {
      this.projectError = 'Add a camera before rendering.';
      this.notify('warning', 'Render unavailable', 'Add a camera before rendering.');
      this.publish();
      return;
    }
    const start = Math.min(this.renderStartFrame, this.renderEndFrame);
    const end = Math.max(this.renderStartFrame, this.renderEndFrame);
    const sourceFrames = end - start + 1;
    if (sourceFrames > GIF_MAX_FRAMES) {
      this.projectError = `GIF export is limited to ${GIF_MAX_FRAMES} frames.`;
      this.notify(
        'warning',
        'GIF limited',
        `The maximum is ${GIF_MAX_FRAMES} source frames.`
      );
      this.publish();
      return;
    }
    this.renderBusy = true;
    this.projectError = null;
    this.pauseAnimation();
    const originalFrame = this.animationFrame;
    const fps = Math.max(1, this.document.animation.fps);
    const base =
      (this.projectName || 'render')
        .replace(/[^a-z0-9_-]+/gi, '-')
        .replace(/^-+|-+$/g, '') || 'render';
    const fileName = `${base}.gif`;
    this.publish();
    this.beginJob(
      'video',
      'Rendering animated GIF',
      `${this.renderOutputWidth} × ${this.renderOutputHeight} · ${sourceFrames} frame${
        sourceFrames === 1 ? '' : 's'
      }`,
      sourceFrames
    );
    try {
      await this.yieldForJobPaint();
      const encoder = createGifEncoder();
      const metadataFrames: RenderCameraMetadata[] = [];
      for (let frame = start; frame <= end; frame += 1) {
        this.throwIfJobCancelled();
        this.prepareRenderFrame(frame);
        const view = this.activeCameraRenderPose();
        if (!view) {
          throw new Error('The active render camera is unavailable.');
        }
        const metadata = this.renderCameraMetadata(
          view,
          camera.id,
          camera.name,
          fileName
        );
        const image = this.renderStillImage(
          {
            width: this.renderVirtualWidth,
            height: this.renderVirtualHeight,
            shading: this.renderShading,
            shadowMode: this.renderShadowMode,
            camera: view,
            transparent: this.renderTransparent,
            background: this.document.background
          },
          frame === start
        );
        const canvas = upscaleRenderImage(
          image,
          this.renderOutputWidth,
          this.renderOutputHeight,
          this.renderUpscale,
          {
            transparent: this.renderTransparent,
            background: backgroundFallbackColor(this.document.background)
          }
        );
        const context = canvas.getContext('2d');
        if (!context) {
          throw new Error('The GIF frame canvas could not be read.');
        }
        const pixels = context.getImageData(
          0,
          0,
          this.renderOutputWidth,
          this.renderOutputHeight
        ).data;
        writeGifFrame(
          encoder,
          encodeGifFrame(pixels, this.renderTransparent),
          this.renderOutputWidth,
          this.renderOutputHeight,
          gifFrameDelayMilliseconds(frame - start, fps)
        );
        metadataFrames.push(metadata);
        this.updateJob(frame - start + 1);
      }
      this.throwIfJobCancelled();
      encoder.finish();
      const bytes = encoder.bytes();
      this.endJob();
      const manifestBytes = new TextEncoder().encode(
        renderManifestJson(createRenderMetadataManifest(metadataFrames))
      );
      const saved = await saveBinaryWithCameraMetadata(
        bytes,
        fileName,
        'gif',
        'Animated GIF',
        manifestBytes,
        cameraMetadataSidecarName(fileName)
      );
      if (saved) {
        this.notify(
          'success',
          'Animated GIF exported',
          `${sourceFrames} frame${
            sourceFrames === 1 ? '' : 's'
          } · ${this.renderOutputWidth}×${this.renderOutputHeight} · loops forever · camera manifest`
        );
      }
    } catch (error) {
      if (error instanceof JobCancelledError) {
        this.notify('info', 'GIF export cancelled', 'No file was written.');
      } else {
        const message = this.errorMessage(error);
        this.projectError = message;
        this.notify('error', 'GIF export failed', message);
      }
    } finally {
      this.endJob();
      this.setAnimationFrame(originalFrame);
      this.renderBusy = false;
      this.publish();
    }
  }

  /** Encode the render range to WebM or MP4 through native or WebView paths. */
  async renderVideo(): Promise<void> {
    if (this.renderBusy) {
      return;
    }
    const camera = this.getActiveCamera();
    if (!camera) {
      this.projectError = 'Add a camera before rendering.';
      this.notify('warning', 'Render unavailable', 'Add a camera before rendering.');
      this.publish();
      return;
    }
    const format = this.renderKind === 'mp4' ? 'mp4' : 'webm';
    const nativeMp4 = format === 'mp4' && (await nativeMp4Available());
    const mime = nativeMp4 ? null : videoMimeFor(format);
    if (!nativeMp4 && !mime) {
      this.projectError = `${videoLabel(format)} recording is not supported on this platform. Use a PNG frame sequence instead.`;
      this.notify(
        'warning',
        `${videoLabel(format)} unavailable`,
        'Use a PNG frame sequence instead.'
      );
      this.publish();
      return;
    }
    const start = Math.min(this.renderStartFrame, this.renderEndFrame);
    const end = Math.max(this.renderStartFrame, this.renderEndFrame);
    const sourceFrames = end - start + 1;
    if (sourceFrames > 1200) {
      this.projectError = 'The video source range is limited to 1200 frames.';
      this.notify('warning', 'Video limited', 'The maximum is 1200 frames.');
      this.publish();
      return;
    }
    const loopPlan = planVideoLoops(sourceFrames, this.renderRepeats);
    if (loopPlan.limited) {
      this.notify(
        'warning',
        'Loop repeats limited',
        `${loopPlan.sourceFrames} source frames allow ${loopPlan.repeats} loops within 1200 output frames.`
      );
    }
    const repeats = loopPlan.repeats;
    if (nativeMp4) {
      await this.renderNativeMp4(camera, start, end, repeats);
      return;
    }
    if (mime === null) {
      return;
    }
    this.renderBusy = true;
    this.projectError = null;
    this.pauseAnimation();
    const originalFrame = this.animationFrame;
    this.publish();
    const sourceFrameCount = end - start + 1;
    const outputFrameCount = sourceFrameCount * repeats;
    this.beginJob(
      'video',
      `Rendering ${videoLabel(format)}`,
      `${this.renderOutputWidth} × ${this.renderOutputHeight} · ${repeats}× loop`,
      sourceFrameCount + outputFrameCount
    );
    const output = document.createElement('canvas');
    output.width = this.renderOutputWidth;
    output.height = this.renderOutputHeight;
    const context = output.getContext('2d');
    if (!context) {
      this.projectError = 'The video canvas could not be created.';
      this.renderBusy = false;
      this.endJob();
      this.publish();
      return;
    }
    let activeRecorder: MediaRecorder | null = null;
    let activeStream: MediaStream | null = null;
    let exportAudio: Awaited<ReturnType<EditorRuntime['prepareExportAudio']>> = null;
    try {
      const fps = Math.max(1, this.document.animation.fps);
      await this.yieldForJobPaint();

      // Render the complete frame set before starting MediaRecorder. Ray
      // traced frames can take seconds each; feeding them live makes
      // MediaRecorder timestamps depend on render time (and can produce no
      // data at all). Pre-rendering decouples expensive frames from capture.
      const renderedFrames: Blob[] = [];
      for (let frame = start; frame <= end; frame += 1) {
        this.throwIfJobCancelled();
        this.prepareRenderFrame(frame);
        const pose = this.activeCameraRenderPose() ?? {
          position: camera.position,
          target: camera.target,
          fov: camera.fov,
          projection: camera.projection,
          orthoScale: camera.orthoScale
        };
        const image = this.renderStillImage({
          width: this.renderVirtualWidth,
          height: this.renderVirtualHeight,
          shading: this.renderShading,
          shadowMode: this.renderShadowMode,
          camera: pose,
          transparent: false,
          background: this.document.background
        }, frame === start);
        const frameCanvas = upscaleRenderImage(
          image,
          this.renderOutputWidth,
          this.renderOutputHeight,
          this.renderUpscale,
          {
            transparent: this.renderTransparent,
            background: backgroundFallbackColor(this.document.background)
          }
        );
        const frameBytes = await canvasToJpeg(frameCanvas, 0.95);
        renderedFrames.push(
          new Blob([frameBytes as unknown as BlobPart], { type: 'image/jpeg' })
        );
        this.updateJob(frame - start + 1, 'Rendering frames');
      }
      this.throwIfJobCancelled();
      await this.yieldForJobPaint();

      // The frames are already rendered. Use a timed canvas capture stream so
      // MediaRecorder sees a normal video cadence instead of requestFrame()
      // bursts, which some browser MP4 encoders drop entirely.
      const videoStream = output.captureStream(fps);
      exportAudio = await this.prepareExportAudio(start, end, repeats);
      const stream = exportAudio
        ? new MediaStream([
            ...videoStream.getVideoTracks(),
            ...exportAudio.stream.getAudioTracks()
          ])
        : videoStream;
      activeStream = stream;
      let recorder: MediaRecorder;
      try {
        recorder = new MediaRecorder(stream, {
          mimeType: mime,
          videoBitsPerSecond: 8_000_000,
          ...(exportAudio ? { audioBitsPerSecond: 128_000 } : {})
        });
      } catch (error) {
        if (!exportAudio) {
          throw error;
        }
        exportAudio.stop();
        exportAudio = null;
        activeStream = videoStream;
        this.notify(
          'warning',
          'Audio track unavailable',
          'Recording video without audio.'
        );
        recorder = new MediaRecorder(videoStream, {
          mimeType: mime,
          videoBitsPerSecond: 8_000_000
        });
      }
      activeRecorder = recorder;
      const chunks: Blob[] = [];
      recorder.addEventListener('dataavailable', (event) => {
        if (event.data.size > 0) {
          chunks.push(event.data);
        }
      });
      const stopped = new Promise<void>((resolve, reject) => {
        recorder.addEventListener('stop', () => resolve());
        recorder.addEventListener('error', () =>
          reject(new Error('The video recorder failed.'))
        );
      });
      recorder.start(250);
      exportAudio?.start();
      const framePeriod = 1000 / fps;
      const startedAt = performance.now();
      for (let index = 0; index < outputFrameCount; index += 1) {
        this.throwIfJobCancelled();
        const deadline = startedAt + index * framePeriod;
        const wait = deadline - performance.now();
        if (wait > 0) {
          await new Promise((resolve) => window.setTimeout(resolve, wait));
        }
        this.throwIfJobCancelled();
        const bitmap = await createImageBitmap(
          renderedFrames[index % sourceFrameCount]
        );
        context.drawImage(bitmap, 0, 0, output.width, output.height);
        bitmap.close();
        this.updateJob(sourceFrameCount + index + 1, 'Encoding video');
      }
      // Let the capture stream emit one final frame period, then stop. This
      // is enough for the final chunk without extending the video.
      await new Promise((resolve) =>
        window.setTimeout(resolve, Math.max(700, framePeriod * 2))
      );
      this.throwIfJobCancelled();
      recorder.stop();
      await stopped;
      const bytes = new Uint8Array(await new Blob(chunks, { type: mime }).arrayBuffer());
      if (bytes.length === 0) {
        throw new Error(
          'The video recorder produced no data. Use WebM or a PNG frame sequence instead.'
        );
      }
      this.endJob();
      const base = (this.projectName || 'render')
        .replace(/[^a-z0-9_-]+/gi, '-')
        .replace(/^-+|-+$/g, '') || 'render';
      const saved = await saveBinaryFile(
        bytes,
        `${base}.${videoExtension(format)}`,
        videoExtension(format),
        `${videoLabel(format)} video`
      );
      if (saved) {
        this.notify(
          'success',
          `${videoLabel(format)} exported`,
          `${outputFrameCount} frames${repeats > 1 ? ` · ${repeats} loops` : ''}${exportAudio ? ' · audio' : ''}`
        );
      }
    } catch (error) {
      if (error instanceof JobCancelledError) {
        this.notify('info', 'Video export cancelled', 'No file was written.');
      } else {
        const message = this.errorMessage(error);
        this.projectError = message;
        this.notify('error', 'Video export failed', message);
      }
    } finally {
      if (activeRecorder && activeRecorder.state !== 'inactive') {
        activeRecorder.stop();
      }
      activeStream?.getTracks().forEach((track) => track.stop());
      exportAudio?.stop();
      this.endJob();
      this.setAnimationFrame(originalFrame);
      this.renderBusy = false;
      this.publish();
    }
  }

  /** Mux the active clip's audio into a finished native MP4. */
  private async muxNativeAudio(
    videoPath: string,
    start: number,
    end: number,
    repeats = 1
  ): Promise<boolean> {
    const clip = this.document.animation.activeClip;
    const placement = clip.audio;
    if (!placement || placement.muted) {
      return false;
    }
    const plan = planAudioExport(
      placement,
      start,
      end,
      Math.max(1, this.document.animation.fps)
    );
    if (!plan) {
      return false;
    }
    const asset = this.document.getAudioAsset(placement.assetId);
    if (!asset) {
      return false;
    }
    const nameExtension = asset.name.split('.').pop()?.toLowerCase() ?? '';
    const allowed = new Set(['wav', 'mp3', 'm4a', 'aac', 'ogg', 'flac', 'webm']);
    const extension = allowed.has(nameExtension)
      ? nameExtension
      : asset.mime.includes('mpeg')
        ? 'mp3'
        : asset.mime.includes('mp4') || asset.mime.includes('aac')
          ? 'm4a'
          : asset.mime.includes('ogg')
            ? 'ogg'
            : asset.mime.includes('flac')
              ? 'flac'
              : asset.mime.includes('webm')
                ? 'webm'
                : 'wav';
    let tempPath: string | null = null;
    try {
      tempPath = await writeNativeAudioTemp(asset.bytes, extension);
      await muxNativeMp4(
        videoPath,
        tempPath,
        plan.delay,
        plan.duration,
        plan.offset,
        plan.gain,
        (end - start + 1) / Math.max(1, this.document.animation.fps),
        repeats
      );
      return true;
    } catch (error) {
      this.notify(
        'warning',
        'Audio mux failed',
        `${this.errorMessage(error)} The MP4 was kept without audio.`
      );
      return false;
    }
  }

  /** Stream rendered frames into AVFoundation on Apple platforms. */
  private async renderNativeMp4(
    camera: SceneCamera,
    start: number,
    end: number,
    repeats = 1
  ): Promise<void> {
    const width = this.renderOutputWidth;
    const height = this.renderOutputHeight;
    if (width % 2 !== 0 || height % 2 !== 0) {
      this.projectError = 'MP4 output width and height must be even.';
      this.notify(
        'warning',
        'MP4 output unavailable',
        'Set even output dimensions for H.264 MP4.'
      );
      this.publish();
      return;
    }
    const base = (this.projectName || 'render')
      .replace(/[^a-z0-9_-]+/gi, '-')
      .replace(/^-+|-+$/g, '') || 'render';
    const chosen = await chooseNativeMp4Path(`${base}.mp4`);
    if (!chosen) {
      return;
    }
    const path = chosen.toLowerCase().endsWith('.mp4')
      ? chosen
      : `${chosen}.mp4`;
    const fps = Math.max(1, this.document.animation.fps);
    this.renderBusy = true;
    this.projectError = null;
    this.pauseAnimation();
    const originalFrame = this.animationFrame;
    this.publish();
    const sourceFrames = end - start + 1;
    const outputFrames = sourceFrames * repeats;
    this.beginJob(
      'video',
      'Encoding MP4',
      `${width} × ${height} · ${repeats}× loop`,
      sourceFrames + outputFrames + (repeats > 1 ? 1 : 0)
    );
    let session: string | null = null;
    try {
      session = await beginNativeMp4(path, width, height, fps);
      await this.yieldForJobPaint();
      for (let frame = start; frame <= end; frame += 1) {
        this.throwIfJobCancelled();
        this.prepareRenderFrame(frame);
        const pose = this.activeCameraRenderPose() ?? {
          position: camera.position,
          target: camera.target,
          fov: camera.fov,
          projection: camera.projection,
          orthoScale: camera.orthoScale
        };
        const image = this.renderStillImage({
          width: this.renderVirtualWidth,
          height: this.renderVirtualHeight,
          shading: this.renderShading,
          shadowMode: this.renderShadowMode,
          camera: pose,
          transparent: false,
          background: this.document.background
        }, frame === start);
        const canvas = upscaleRenderImage(
          image,
          width,
          height,
          this.renderUpscale,
          {
            transparent: false,
            background: backgroundFallbackColor(this.document.background)
          }
        );
        await appendNativeMp4(session, await canvasToJpeg(canvas));
        this.updateJob(frame - start + 1);
      }
      this.throwIfJobCancelled();
      await finishNativeMp4(session);
      session = null;
      this.throwIfJobCancelled();
      if (repeats > 1) {
        this.updateJob(sourceFrames, 'Repeating video');
        await loopNativeMp4(path, repeats);
      }
      this.throwIfJobCancelled();
      this.updateJob(sourceFrames + outputFrames, 'Muxing audio');
      const muxedAudio = await this.muxNativeAudio(path, start, end, repeats);
      this.endJob();
      this.notify(
        'success',
        'MP4 exported',
        `${outputFrames} frames${repeats > 1 ? ` · ${repeats} loops` : ''} · ${width} × ${height}${muxedAudio ? ' · audio' : ''}`
      );
    } catch (error) {
      if (session !== null) {
        await cancelNativeMp4(session).catch(() => undefined);
      }
      if (error instanceof JobCancelledError) {
        this.notify('info', 'MP4 export cancelled', 'The partial file was removed.');
      } else {
        const message = this.errorMessage(error);
        this.projectError = message;
        this.notify('error', 'MP4 export failed', message);
      }
    } finally {
      this.endJob();
      this.setAnimationFrame(originalFrame);
      this.renderBusy = false;
      this.publish();
    }
  }

  /** Choose an OBJ file, then let the UI confirm its source units. */
  async importObj(): Promise<void> {
    if (this.fileBusy) {
      return;
    }
    this.fileBusy = true;
    this.projectError = null;
    this.publish();
    try {
      const file = await openModelFile(['obj'], 'Wavefront OBJ');
      if (!file) {
        return;
      }
      const text = new TextDecoder().decode(file.bytes);
      this.pendingObjImportFile = { name: file.name, text };
      this.notify('info', 'OBJ ready', 'Choose the file’s source units to import.');
    } catch (error) {
      const message = this.errorMessage(error);
      this.projectError = message;
      this.notify('error', 'OBJ open failed', message);
    } finally {
      this.fileBusy = false;
      this.publish();
    }
  }

  /** Import the staged OBJ using its declared source unit. */
  async confirmObjImport(unit: LengthUnit): Promise<void> {
    const pending = this.pendingObjImportFile;
    if (!pending || this.fileBusy || !isLengthUnit(unit)) {
      return;
    }
    this.fileBusy = true;
    this.projectError = null;
    this.publish();
    try {
      const nodes = importObjNodes(pending.text, '', {
        upAxis: 'y',
        scale: LENGTH_UNIT_METERS[unit]
      });
      const start = this.document.nodes.length;
      const commands = nodes.map(
        (node, index) =>
          new CreateMeshNodeCommand(this.document, node, start + index)
      );
      this.history.execute(new CompositeCommand('Import OBJ', commands));
      this.activeGroupId = null;
      this.activeNodeId = nodes[0]?.id ?? this.activeNodeId;
      this.selectedNodeIds.clear();
      if (this.activeNodeId) {
        this.selectedNodeIds.add(this.activeNodeId);
      }
      this.selection.setContext(this.activeNodeId, 'vertex');
      this.renderer.frameActiveNode();
      this.pendingObjImportFile = null;
      this.notify(
        'success',
        'OBJ imported',
        `${nodes.length} object${nodes.length === 1 ? '' : 's'} · ${unit} source`
      );
    } catch (error) {
      const message = this.errorMessage(error);
      this.projectError = message;
      this.notify('error', 'OBJ import failed', message);
    } finally {
      this.fileBusy = false;
      this.publish();
    }
  }

  /** Dismiss the staged OBJ without changing the scene. */
  cancelObjImport(): void {
    if (!this.pendingObjImportFile || this.fileBusy) {
      return;
    }
    this.pendingObjImportFile = null;
    this.publish();
  }

  /** Import a binary glTF as one undoable scene transaction. */
  async importGlb(): Promise<void> {
    if (this.fileBusy) {
      return;
    }
    this.fileBusy = true;
    this.projectError = null;
    this.publish();
    try {
      const file = await openModelFile(['glb'], 'Binary glTF');
      if (!file) {
        return;
      }
      const buffer = file.bytes.buffer.slice(
        file.bytes.byteOffset,
        file.bytes.byteOffset + file.bytes.byteLength
      ) as ArrayBuffer;
      const imported = await importGlb(buffer, this.document.animation.fps);
      const nodes = imported.nodes;
      const cameras = imported.cameras.map((snapshot) =>
        SceneCamera.fromSnapshot(snapshot)
      );
      const lights = imported.lights.map((snapshot) =>
        SceneLight.fromSnapshot(snapshot)
      );
      const start = this.document.nodes.length;
      const cameraStart = this.document.cameras.length;
      const lightStart = this.document.lights.length;
      const commands: import('./commands/EditorCommand').EditorCommand[] =
        nodes.map(
          (node, index) =>
            new CreateMeshNodeCommand(this.document, node, start + index)
        );
      commands.push(
        ...cameras.map(
          (camera, index) =>
            new CreateCameraCommand(
              this.document,
              camera,
              cameraStart + index
            )
        ),
        ...lights.map(
          (light, index) =>
            new CreateLightCommand(this.document, light, lightStart + index)
        )
      );
      if (imported.clips.length > 0) {
        const animation = this.document.animation;
        const beforeAnimation = animation.snapshot();
        const afterAnimation = {
          ...beforeAnimation,
          clips: [...(beforeAnimation.clips ?? []), ...imported.clips],
          activeClipId: imported.clips[0].id
        };
        commands.push(
          new SetAnimationCommand(
            animation,
            beforeAnimation,
            afterAnimation,
            'Import GLB animation'
          )
        );
      }
      this.history.execute(new CompositeCommand('Import GLB', commands));
      if (imported.clips.length > 0) {
        this.animationFrame = this.document.animation.startFrame;
        if (
          this.workspace === 'animation' ||
          this.workspace === 'render' ||
          this.workspace === 'light'
        ) {
          this.applyAnimationPose();
        }
      }
      this.activeGroupId = null;
      this.activeNodeId = nodes[0]?.id ?? this.activeNodeId;
      this.activeCameraId = cameras[0]?.id ?? this.activeCameraId;
      this.activeLightId = lights[0]?.id ?? this.activeLightId;
      this.selectedNodeIds.clear();
      if (this.activeNodeId) {
        this.selectedNodeIds.add(this.activeNodeId);
      }
      this.selection.setContext(this.activeNodeId, 'vertex');
      this.renderer.frameActiveNode();
      const parts = [
        `${nodes.length} object${nodes.length === 1 ? '' : 's'}`,
        ...(cameras.length > 0
          ? [`${cameras.length} camera${cameras.length === 1 ? '' : 's'}`]
          : []),
        ...(lights.length > 0
          ? [`${lights.length} light${lights.length === 1 ? '' : 's'}`]
          : []),
        ...(imported.clips.length > 0
          ? [
              `${imported.clips.length} animation clip${imported.clips.length === 1 ? '' : 's'}`
            ]
          : [])
      ];
      this.notify('success', 'GLB imported', parts.join(' · '));
      this.publish();
    } catch (error) {
      const message = this.errorMessage(error);
      this.projectError = message;
      this.notify('error', 'GLB import failed', message);
    } finally {
      this.fileBusy = false;
      this.publish();
    }
  }

  /** Import a skinned GLB as a render-only animated scene node. */
  async importRiggedGlb(): Promise<void> {
    if (this.fileBusy) {
      return;
    }
    this.fileBusy = true;
    this.projectError = null;
    this.publish();
    try {
      const file = await openModelFile(['glb'], 'Rigged binary glTF');
      if (!file) {
        return;
      }
      const buffer = file.bytes.buffer.slice(
        file.bytes.byteOffset,
        file.bytes.byteOffset + file.bytes.byteLength
      ) as ArrayBuffer;
      const imported = await inspectRiggedGlb(
        buffer,
        file.name.replace(/\.[^.]+$/, '')
      );
      if (this.workspace === 'uv' || this.workspace === 'paint') {
        this.setWorkspace('model');
      }
      const asset = rigAssetFromImport(imported);
      const proxy = rigProxyMesh(asset.bounds);
      const node = new MeshNode(
        proxy,
        'imported',
        this.document.uniqueNodeName(asset.name)
      );
      node.setRig({
        assetId: asset.id,
        clipBindings:
          asset.clips.length > 0
            ? Object.fromEntries(
                this.document.animation.clips.map((clip) => [
                  clip.id,
                  asset.clips[0].index
                ])
              )
            : {},
        materialMode: 'loupoli'
      });
      const start = this.document.nodes.length;
      this.history.execute(
        new CompositeCommand('Import rigged GLB', [
          new CreateRigAssetCommand(this.document, asset),
          new CreateMeshNodeCommand(this.document, node, start)
        ])
      );
      this.activeGroupId = null;
      this.activeNodeId = node.id;
      this.selectedNodeIds.clear();
      this.selectedNodeIds.add(node.id);
      this.selection.setContext(node.id, 'vertex');
      this.animationFrame = this.document.animation.startFrame;
      this.applyAnimationPose();
      this.syncScene();
      this.renderer.frameActiveNode();
      this.publish();
      void this.autosave.resume();
      this.notify(
        'success',
        'Rigged asset imported',
        `${asset.clips.length} clip${asset.clips.length === 1 ? '' : 's'} · render-only`
      );
    } catch (error) {
      const message = this.errorMessage(error);
      this.projectError = message;
      this.notify('error', 'Rigged GLB import failed', message);
    } finally {
      this.fileBusy = false;
      this.publish();
    }
  }

  /** Bind one imported rig clip to the current project animation clip. */
  setRigClipBinding(
    nodeId: string,
    projectClipId: string,
    clipIndex: number | null
  ): void {
    const node = this.document.getNode(nodeId);
    if (!node?.rig) {
      return;
    }
    const asset = this.document.getRigAsset(node.rig.assetId);
    if (!asset) {
      return;
    }
    const bindings = { ...node.rig.clipBindings };
    if (clipIndex === null) {
      delete bindings[projectClipId];
    } else if (asset.clips[clipIndex]) {
      bindings[projectClipId] = clipIndex;
    } else {
      return;
    }
    const before = node.rig;
    const after = { ...before, clipBindings: bindings };
    this.history.execute(new RigSettingsCommand(node, before, after));
    this.applyAnimationPose();
    this.publish();
  }

  /** Switch imported rigs between source materials and loupoli-compatible materials. */
  setRigMaterialMode(nodeId: string, mode: 'source' | 'loupoli'): void {
    const node = this.document.getNode(nodeId);
    if (!node?.rig || node.rig.materialMode === mode) {
      return;
    }
    const before = node.rig;
    const after = { ...before, materialMode: mode };
    this.history.execute(new RigSettingsCommand(node, before, after));
    this.syncScene();
    this.publish();
  }

  /** Whether the active project clip has any playable content. */
  private hasAnimationContent(): boolean {
    if (this.document.animation.hasActiveContent()) {
      return true;
    }
    if (
      this.document.nodes.some((node) =>
        node.modifiers.some(
          (modifier) =>
            modifier.enabled &&
            modifier.type === 'wave' &&
            Math.abs(modifier.speed) > 1e-9
        )
      )
    ) {
      return true;
    }
    return this.document.nodes.some((node) => {
      if (!node.rig) {
        return false;
      }
      const asset = this.document.getRigAsset(node.rig.assetId);
      return (
        asset !== null &&
        asset.clips.length > 0 &&
        Object.keys(node.rig.clipBindings).length > 0
      );
    });
  }

  /** Dispatch the shared export dialog to OBJ or GLB. */
  async exportModel(options: ModelExportOptions): Promise<void> {
    if (options.format === 'obj') {
      await this.exportObj(options.scope, options.includeTextures, options);
    } else {
      await this.exportGlb(options);
    }
  }

  /** Export visible objects as a triangulated binary GLB. */
  async exportGlb(options?: ModelExportOptions): Promise<void> {
    if (this.fileBusy) {
      return;
    }
    this.fileBusy = true;
    this.projectError = null;
    this.publish();
    try {
      const base = this.exportBaseName(this.projectName);
      const exportNodes = this.nodesForExportScope(
        options?.scope ?? 'scene',
        this.getActiveNode()
      );
      const atlas = await this.buildAtlasForExport(exportNodes, options, base);
      const textures = options?.includeTextures === false
        ? new Map<string, GlbTextureFile>()
        : await this.exportTextureFiles(exportNodes, base);
      if (atlas) {
        textures.set(atlas.textureId, {
          name: atlas.fileName,
          bytes: atlas.bytes,
          filter: atlas.filter,
          alphaMode: atlas.alphaMode
        });
      }
      const exportableClips = this.document.animation.clips.filter(
        (clip) =>
          clip.tracks.length > 0 ||
          clip.weightTracks.length > 0 ||
          clip.meshTracks.length > 0 ||
          clip.cameraTracks.length > 0 ||
          clip.lightTracks.length > 0 ||
          clip.modulators.some(
            (modulator) =>
              modulator.targetKind === 'node' ||
              modulator.targetKind === 'camera' ||
              modulator.targetKind === 'light'
          )
      ).length;
      const selectedClip =
        options?.clipMode === 'active'
          ? this.document.animation.getClip(options.clipId ?? '') ??
            this.document.animation.activeClip
          : null;
      const clips =
        options?.includeAnimation === false
          ? []
          : selectedClip
            ? [selectedClip]
            : this.document.animation.clips;
      const bytes = await exportGlb(
        exportNodes,
        this.document.groups,
        textures,
        {
          clips,
          fps: this.document.animation.fps,
          cameras:
            options?.includeCameras === false
              ? []
              : this.document.cameraSummaries(),
          lights:
            options?.includeLights === false
              ? []
              : this.document.lightSummaries(),
          ...(options
            ? {
                rangeMode: options.rangeMode,
                startFrame: options.startFrame,
                endFrame: options.endFrame,
                sampleFps: options.sampleFps,
                bakeModulators: options.bakeModulators,
                audio:
                  options.bakeModulators === false
                    ? new Map<string, AudioEnvelopeData>()
                    : new Map(
                        this.document.audioAssets.map((asset) => [
                          asset.id,
                          { peaks: asset.peaks, duration: asset.duration }
                        ])
                      )
              }
            : {})
        },
        {
          ...(options?.watertight ? { watertight: true } : {}),
          ...(atlas
            ? {
                uvTransforms: atlas.transforms,
                atlasTextureId: atlas.textureId
              }
            : {})
        }
      );
      const saved = await saveBinaryFile(
        bytes,
        `${base}.glb`,
        'glb',
        'Binary glTF'
      );
      if (saved) {
        this.notify(
          'success',
          'GLB exported',
          `${base}.glb${exportableClips > 0 ? ` · ${exportableClips} clip${exportableClips === 1 ? '' : 's'}` : ''}${textures.size > 0 ? ` · ${textures.size} embedded texture${textures.size === 1 ? '' : 's'}` : ''}`
        );
      }
    } catch (error) {
      const message = this.errorMessage(error);
      this.projectError = message;
      this.notify('error', 'GLB export failed', message);
    } finally {
      this.fileBusy = false;
      this.publish();
    }
  }

  /** Export the active object or scene as OBJ/MTL, optionally with textures. */
  async exportObj(
    scope: ObjExportScope = 'scene',
    includeTextures = false,
    options?: ModelExportOptions
  ): Promise<void> {
    if (this.fileBusy) {
      return;
    }
    const active = this.getActiveNode();
    const requested = this.nodesForExportScope(scope, active);
    if (requested.length === 0 || requested.every((node) => !node.visible)) {
      this.projectError =
        scope === 'scene'
          ? 'There are no visible objects to export.'
          : 'Select at least one visible object before exporting.';
      this.notify('warning', 'Nothing to export', this.projectError);
      this.publish();
      return;
    }
    this.fileBusy = true;
    this.projectError = null;
    this.publish();
    try {
      const base = this.exportBaseName(
        scope === 'active' ? active?.name : this.projectName
      );
      const atlas = await this.buildAtlasForExport(requested, options, base);
      const textures = includeTextures
        ? await this.exportTextureFiles(requested, base)
        : new Map<string, GlbTextureFile>();
      const result = exportObj(requested, this.document.groups, {
        upAxis: options?.upAxis ?? 'y',
        scale:
          (options?.scale ?? 1) * lengthExportScale(options?.objUnit ?? 'm'),
        mtlName: `${base}.mtl`,
        includeTextures,
        textures,
        uvTransforms: atlas?.transforms,
        atlasTexture: atlas
          ? { name: atlas.fileName, bytes: atlas.bytes }
          : undefined
      });
      const saved = await saveFrameSequence(
        [
          { name: `${base}.obj`, bytes: new TextEncoder().encode(result.obj) },
          { name: `${base}.mtl`, bytes: new TextEncoder().encode(result.mtl) },
          ...result.textures.map((texture) => ({
            name: texture.name,
            bytes: texture.bytes
          }))
        ],
        `${base}-obj.zip`
      );
      if (saved) {
        this.notify(
          'success',
          'OBJ exported',
          `${requested.length} object${requested.length === 1 ? '' : 's'}${result.textures.length > 0 ? ` · ${result.textures.length} PNG` : ''}`
        );
      }
    } catch (error) {
      const message = this.errorMessage(error);
      this.projectError = message;
      this.notify('error', 'OBJ export failed', message);
    } finally {
      this.fileBusy = false;
      this.publish();
    }
  }

  /** Export selected animation frames as a shared-MTL OBJ sequence. */
  async exportObjFrames(options: ObjFrameExportOptions): Promise<void> {
    if (this.fileBusy || this.meshPoseEdit || this.shapeEdit) {
      return;
    }
    const animation = this.document.animation;
    const clip = animation.getClip(options.clipId) ?? animation.activeClip;
    const scope: ObjExportScope = options.scope;
    const active = this.getActiveNode();
    const requested = this.nodesForExportScope(scope, active);
    if (requested.length === 0 || requested.every((node) => !node.visible)) {
      this.notify(
        'warning',
        'Nothing to export',
        scope === 'scene'
          ? 'There are no visible objects to export.'
          : 'Select at least one visible object before exporting.'
      );
      return;
    }
    const frames = animationExportFrames(clip, {
      startFrame: options.startFrame,
      endFrame: options.endFrame,
      step: options.step,
      keyedOnly: options.keyedOnly
    });
    if (frames.length === 0) {
      this.notify(
        'warning',
        'No frames to export',
        options.keyedOnly
          ? 'The selected range has no keyed frames.'
          : 'Choose a valid frame range.'
      );
      return;
    }
    if (frames.length > MAX_OBJ_FRAME_EXPORT) {
      this.notify(
        'warning',
        'Too many frames',
        `OBJ frame export is limited to ${MAX_OBJ_FRAME_EXPORT} frames.`
      );
      return;
    }

    const previousClipId = animation.activeClipId;
    const previousFrame = this.animationFrame;
    const restorePose =
      this.workspace === 'animation' || this.workspace === 'render';
    this.fileBusy = true;
    this.projectError = null;
    this.pauseAnimation();
    this.publish();
    try {
      const base = this.exportBaseName(
        scope === 'active' ? active?.name : this.projectName
      );
      const mtlName = `${base}.mtl`;
      const atlas = await this.buildAtlasForExport(
        requested,
        {
          unifyTextures: options.unifyTextures,
          includeTextures: options.includeTextures,
          atlasSize: options.atlasSize
        },
        base
      );
      const textures = options.includeTextures
        ? await this.exportTextureFiles(requested, base)
        : new Map<string, ObjTextureFile>();
      const includeTextures = textures.size > 0 || atlas !== null;
      const files: { name: string; bytes: Uint8Array }[] = [];
      let mtlWritten = false;
      animation.setActiveClip(clip.id);
      for (const frame of frames) {
        this.setAnimationFrame(frame);
        const result = exportObj(requested, this.document.groups, {
          upAxis: 'y',
          mtlName,
          scale: lengthExportScale(options.objUnit ?? 'm'),
          includeTextures,
          textures,
          pose: this.animationPose,
          uvTransforms: atlas?.transforms,
          atlasTexture: atlas
            ? { name: atlas.fileName, bytes: atlas.bytes }
            : undefined
        });
        if (!mtlWritten) {
          files.push({
            name: mtlName,
            bytes: new TextEncoder().encode(result.mtl)
          });
          if (atlas) {
            files.push({ name: atlas.fileName, bytes: atlas.bytes });
          }
          for (const texture of result.textures) {
            if (!atlas || texture.name !== atlas.fileName) {
              files.push({ name: texture.name, bytes: texture.bytes });
            }
          }
          mtlWritten = true;
        }
        files.push({
          name: `${base}_${String(frame).padStart(4, '0')}.obj`,
          bytes: new TextEncoder().encode(result.obj)
        });
      }
      const saved = await saveFrameSequence(
        files,
        `${base}-obj-frames.zip`
      );
      if (saved) {
        this.notify(
          'success',
          'OBJ frames exported',
          `${frames.length} frame${frames.length === 1 ? '' : 's'} · shared MTL${includeTextures ? ' + PNG' : ''}`
        );
      }
    } catch (error) {
      const message = this.errorMessage(error);
      this.projectError = message;
      this.notify('error', 'OBJ frame export failed', message);
    } finally {
      animation.setActiveClip(previousClipId);
      this.animationFrame = previousFrame;
      if (restorePose) {
        this.applyAnimationPose();
      } else {
        this.clearAnimationPose();
      }
      this.fileBusy = false;
      this.publish();
    }
  }

  /** Build a temporary atlas for textured export nodes, or return null. */
  private async buildAtlasForExport(
    nodes: readonly MeshNode[],
    options:
      | Pick<ModelExportOptions, 'unifyTextures' | 'includeTextures' | 'atlasSize'>
      | undefined,
    base: string
  ): Promise<ExportAtlasResult | null> {
    if (
      !options?.unifyTextures ||
      !options.includeTextures
    ) {
      return null;
    }
    const entries = [];
    for (const node of nodes) {
      if (node.reference || !node.textureId) {
        continue;
      }
      const asset = this.textureLibrary.get(node.textureId);
      if (!asset || asset.role === 'reference') {
        continue;
      }
      const evaluated = node.getEvaluatedMesh();
      if (evaluated.error) {
        throw new Error(`${node.name}: ${evaluated.error}`);
      }
      entries.push({ nodeId: node.id, mesh: evaluated.mesh, asset });
    }
    if (entries.length === 0) {
      return null;
    }
    return buildExportAtlas(entries, options.atlasSize, base);
  }

  /** Resolve the object subset requested by an export scope. */
  private nodesForExportScope(
    scope: ObjExportScope,
    active: MeshNode | null
  ): MeshNode[] {
    const proxies = this.prefabProxyNodesForScene().filter(
      (node) =>
        node.visible &&
        (node.parentId === null ||
          this.document.getGroup(node.parentId)?.visible === true)
    );
    if (scope === 'active') {
      if (active && !active.reference && !active.rig) {
        return [active];
      }
      if (this.activeGroupId !== null) {
        return proxies.filter((node) => node.parentId === this.activeGroupId);
      }
      return [];
    }
    if (scope === 'selected') {
      if (this.activeGroupId !== null) {
        return proxies.filter((node) => node.parentId === this.activeGroupId);
      }
      return this.document.nodes.filter(
        (node) =>
          !node.reference && !node.rig && this.selectedNodeIds.has(node.id)
      );
    }
    const instanceSources = new Set(
      this.document.groups
        .map((group) => group.sourceGroupId)
        .filter((id): id is string => id !== null)
    );
    return [
      ...this.document.nodes.filter(
        (node) =>
          !node.reference &&
          !node.rig &&
          (node.parentId === null || !instanceSources.has(node.parentId))
      ),
      ...proxies
    ];
  }

  /** Sanitize a project or object name for export file names. */
  private exportBaseName(value: string | null | undefined): string {
    return (
      (value || 'loupoli')
        .replace(/[^a-z0-9_-]+/gi, '-')
        .replace(/^-+|-+$/g, '') || 'loupoli'
    );
  }

  /** Encode the assigned composite textures as PNG files for OBJ. */
  private async exportTextureFiles(
    nodes: readonly MeshNode[],
    base: string
  ): Promise<Map<string, GlbTextureFile>> {
    const files = new Map<string, GlbTextureFile>();
    const usedNames = new Set<string>();
    for (const node of nodes) {
      if (node.reference || !node.textureId || files.has(node.textureId)) {
        continue;
      }
      const asset = this.textureLibrary.get(node.textureId);
      if (!asset) {
        continue;
      }
      const blob = await new Promise<Blob | null>((resolve) => {
        asset.image.toBlob(resolve, 'image/png');
      });
      if (!blob) {
        throw new Error(`Could not encode texture "${asset.name}" as PNG.`);
      }
      const assetBase =
        asset.name
          .replace(/[^a-z0-9_-]+/gi, '-')
          .replace(/^-+|-+$/g, '') || 'texture';
      let name = `${base}-${assetBase}.png`;
      let suffix = 2;
      while (usedNames.has(name)) {
        name = `${base}-${assetBase}-${suffix}.png`;
        suffix += 1;
      }
      usedNames.add(name);
      files.set(node.textureId, {
        name,
        bytes: new Uint8Array(await blob.arrayBuffer()),
        filter: asset.textureFilter,
        alphaMode: asset.textureAlphaMode
      });
    }
    return files;
  }

  private cloneShapeKeys(node: MeshNode) {
    return node.shapeKeys.map((key) => ({
      ...key,
      targetPositions: key.targetPositions.slice()
    }));
  }

  /** Rename one shape key as an undoable list edit. */
  renameShapeKey(id: string, name: string): void {
    const node = this.getActiveNode();
    if (!node || !node.shapeKeys.some((key) => key.id === id)) {
      return;
    }
    const before = this.cloneShapeKeys(node);
    node.renameShapeKey(id, name);
    this.history.execute(
      new SetShapeKeysCommand(node, before, node.shapeKeys, 'Rename shape key')
    );
    this.publish();
  }

  /** Toggle one shape key's visibility without changing its weight. */
  setShapeKeyVisible(id: string, visible: boolean): void {
    const node = this.getActiveNode();
    if (!node || !node.shapeKeys.some((key) => key.id === id)) {
      return;
    }
    const before = this.cloneShapeKeys(node);
    node.setShapeKeyVisible(id, visible);
    this.history.execute(
      new SetShapeKeysCommand(
        node,
        before,
        node.shapeKeys,
        visible ? 'Show shape key' : 'Hide shape key'
      )
    );
    this.publish();
  }

  /** Reorder one shape key in the list as an undoable edit. */
  reorderShapeKeys(sourceId: string, targetId: string, after: boolean): void {
    const node = this.getActiveNode();
    if (!node) {
      return;
    }
    const before = this.cloneShapeKeys(node);
    node.reorderShapeKeys(sourceId, targetId, after);
    this.history.execute(
      new SetShapeKeysCommand(node, before, node.shapeKeys, 'Reorder shape keys')
    );
    this.publish();
  }

  /** Add an identity shape key to the active object. */
  addShapeKey(): void {
    const node = this.getActiveNode();
    if (!node) {
      return;
    }
    const before = this.cloneShapeKeys(node);
    const key = node.addShapeKey();
    this.activeShapeKeyId = key.id;
    this.history.execute(
      new SetShapeKeysCommand(node, before, node.shapeKeys, `Add ${key.name}`)
    );
    this.publish();
  }

  /** Select one shape key for the contextual controls. */
  selectShapeKey(id: string): void {
    const node = this.getActiveNode();
    if (!node?.shapeKeys.some((key) => key.id === id)) {
      return;
    }
    this.activeShapeKeyId = id;
    this.publish();
  }

  /** Remove one shape key from the active object. */
  removeShapeKey(id: string): void {
    const node = this.getActiveNode();
    if (!node) {
      return;
    }
    const before = this.cloneShapeKeys(node);
    node.removeShapeKey(id);
    this.history.execute(
      new SetShapeKeysCommand(node, before, node.shapeKeys, 'Remove shape key')
    );
    if (this.activeShapeKeyId === id) {
      this.activeShapeKeyId = node.shapeKeys[0]?.id ?? null;
    }
    const track = this.document.animation.getWeightTrack(node.id, id);
    if (track) {
      const animationBefore = this.document.animation.snapshot();
      this.document.animation.removeWeightTrack(node.id, id);
      this.history.execute(
        new SetAnimationCommand(
          this.document.animation,
          animationBefore,
          this.document.animation.snapshot(),
          'Remove shape-weight track'
        )
      );
    }
    this.applyAnimationPose();
  }

  /** Change one shape-key weight. */
  setShapeKeyWeight(id: string, weight: number): void {
    const node = this.getActiveNode();
    if (!node) {
      return;
    }
    const before = this.cloneShapeKeys(node);
    node.setShapeKeyWeight(id, weight);
    this.history.execute(
      new SetShapeKeysCommand(node, before, node.shapeKeys, 'Shape key weight')
    );
    if (this.workspace === 'animation') {
      const track = this.document.animation.getWeightTrack(node.id, id);
      if (track) {
        const animationBefore = this.document.animation.snapshot();
        track.setKey(
          Math.round(this.animationFrame),
          weight,
          this.animationInterpolation
        );
        this.history.execute(
          new SetAnimationCommand(
            this.document.animation,
            animationBefore,
            this.document.animation.snapshot(),
            'Shape key weight'
          )
        );
      }
      this.applyAnimationPose();
    } else {
      this.publish();
    }
  }

  /** Enter a live, transactional edit session for one captured shape key. */
  beginShapeEdit(id: string): void {
    if (this.shapeEdit) {
      return;
    }
    const node = this.getActiveNode();
    const key = node?.shapeKeys.find((item) => item.id === id);
    if (!node || !key) {
      return;
    }
    this.activeShapeKeyId = id;
    const beforeKeys = this.cloneShapeKeys(node);
    const baseMesh = node.mesh;
    node.mesh = baseMesh.withPositions(key.targetPositions);
    node.setShapeWeightOverrides(
      new Map(node.shapeKeys.map((item) => [item.id, 0]))
    );
    this.shapeEdit = { node, keyId: id, baseMesh, beforeKeys };
    this.history.suspend();
    this.autosave.pause();
    this.syncScene();
    this.publish();
  }

  /** Commit the live shape edit as one undoable capture. */
  finishShapeEdit(): void {
    const session = this.shapeEdit;
    if (!session) {
      return;
    }
    const edited = session.node.mesh.positions.slice();
    const afterKeys = session.beforeKeys.map((key) =>
      key.id === session.keyId
        ? { ...key, targetPositions: edited }
        : { ...key, targetPositions: key.targetPositions.slice() }
    );
    session.node.mesh = session.baseMesh;
    session.node.setShapeKeys(session.beforeKeys);
    session.node.setShapeWeightOverrides(null);
    this.shapeEdit = null;
    this.history.resume();
    this.history.execute(
      new CaptureShapeKeyCommand(
        session.node,
        session.baseMesh,
        session.baseMesh,
        session.beforeKeys,
        afterKeys
      )
    );
    void this.autosave.resume();
    if (this.workspace === 'animation') {
      this.applyAnimationPose();
    } else {
      this.syncScene();
    }
  }

  /** Abort a live shape edit and restore the original target/base. */
  cancelShapeEdit(): void {
    const session = this.shapeEdit;
    if (!session) {
      return;
    }
    session.node.mesh = session.baseMesh;
    session.node.setShapeKeys(session.beforeKeys);
    session.node.setShapeWeightOverrides(null);
    this.shapeEdit = null;
    this.history.resume();
    void this.autosave.resume();
    if (this.workspace === 'animation') {
      this.applyAnimationPose();
    } else {
      this.syncScene();
    }
  }

  /** Capture the edited base mesh into a key and restore the source base. */
  captureShapeKeyFromMesh(id: string): void {
    const node = this.getActiveNode();
    if (!node) {
      return;
    }
    const beforeKeys = this.cloneShapeKeys(node);
    const beforeMesh = node.mesh;
    node.captureShapeKeyFromMesh(id);
    const afterMesh = node.mesh;
    this.history.execute(
      new CaptureShapeKeyCommand(
        node,
        beforeMesh,
        afterMesh,
        beforeKeys,
        node.shapeKeys
      )
    );
    this.publish();
  }

  /** Capture the current base mesh into a shape key. */
  updateShapeKeyFromMesh(id: string): void {
    const node = this.getActiveNode();
    if (!node) {
      return;
    }
    const before = this.cloneShapeKeys(node);
    node.updateShapeKeyFromMesh(id);
    this.history.execute(
      new SetShapeKeysCommand(node, before, node.shapeKeys, 'Update shape key')
    );
    this.publish();
  }

  /** Dismiss the bake-atlas confirmation without changing the scene. */
  dismissBakeAtlasPrompt(): void {
    if (this.bakeAtlasPrompt === null) {
      return;
    }
    this.bakeAtlasPrompt = null;
    this.publish();
  }

  /**
   * Create a hidden-source duplicate with a unique bake atlas.
   *
   * The original object and texture remain untouched. Every layer is resampled
   * into a larger unique UV layout, then the copy is baked immediately.
   */
  async prepareBakeAtlas(): Promise<void> {
    if (this.bakeBusy) {
      return;
    }
    const prompt = this.bakeAtlasPrompt;
    const node = prompt
      ? this.document.getNode(prompt.nodeId)
      : this.getActiveNode();
    if (!node || node.reference) {
      this.projectError = 'Select a model object before preparing a bake atlas.';
      this.bakeAtlasPrompt = null;
      this.publish();
      return;
    }
    const source = this.textureLibrary.get(node.textureId);
    if (!source) {
      this.projectError = 'Assign a texture to the object before preparing a bake atlas.';
      this.bakeAtlasPrompt = null;
      this.publish();
      return;
    }
    const target = bakeAtlasTargetSize(source.width, source.height);
    this.bakeBusy = true;
    this.bakeAtlasPrompt = null;
    this.projectError = null;
    this.publish();
    this.beginJob(
      'bake',
      'Preparing bake atlas',
      `${target.width} × ${target.height}`,
      1
    );
    let asset: TextureAsset | null = null;
    let inserted = false;
    let shouldBake = false;
    try {
      await new Promise((resolve) => setTimeout(resolve, 0));
      this.throwIfJobCancelled();
      if (source.layerCount >= 8 && source.lightingLayerId() === null) {
        throw new Error(
          'This texture already has eight layers. Remove a layer before creating a bake atlas.'
        );
      }
      const plan = buildBakeAtlasPlan(
        node.mesh,
        target.width,
        target.height
      );
      if (!plan) {
        throw new Error(
          'The UV charts could not be packed into a unique atlas at the supported texture size.'
        );
      }
      this.throwIfJobCancelled();
      const data = await source.exportData();
      const resampled = await resampleTextureDataForBakeAtlas(
        data,
        plan,
        source.textureFilter
      );
      this.throwIfJobCancelled();
      asset = this.textureLibrary.build(
        plan.width,
        plan.height,
        `${source.name} Bake`.slice(0, 64),
        source.textureFilter
      );
      await asset.importData(withFreshTextureLayerIds(resampled));
      this.throwIfJobCancelled();
      asset.setAlphaMode(source.textureAlphaMode);

      const mesh = node.mesh.withPositions(node.mesh.positions);
      mesh.setAllCornerUvs(plan.uvs);
      const bakeNode = cloneMeshNode(node, {
        name: this.document.uniqueNodeName(`${node.name} Bake`),
        mesh,
        textureId: asset.id,
        textureOwned: true,
        visible: true,
        scatterBatchId: null
      });
      if (hasUvOverlap(bakeNode.getEvaluatedMesh().mesh)) {
        throw new Error(
          'The repacked atlas still contains overlapping UV faces. The object needs different seams before baking.'
        );
      }
      const animationBefore = this.document.animation.snapshot();
      this.document.animation.cloneNodeTracks(node.id, bakeNode.id, false);
      const animationAfter = this.document.animation.snapshot();
      const index = this.document.nodes.indexOf(node);
      const commands: import('./commands/EditorCommand').EditorCommand[] = [
        new CreateTextureAssetCommand(this.textureLibrary, asset),
        new CreateMeshNodeCommand(this.document, bakeNode, index + 1),
        new SetAnimationCommand(
          this.document.animation,
          animationBefore,
          animationAfter,
          'Copy baked animation'
        )
      ];
      if (node.visible) {
        commands.push(new SetNodeVisibilityCommand(node, false));
      }
      this.history.execute(
        new CompositeCommand('Prepare bake atlas', commands)
      );
      inserted = true;
      this.activeGroupId = null;
      this.activeNodeId = bakeNode.id;
      this.selectedNodeIds.clear();
      this.selectedNodeIds.add(bakeNode.id);
      this.selection.clear();
      this.selection.setContext(bakeNode.id, this.selection.mode);
      this.textureLibrary.setActive(asset.id);
      this.uvSelection.clear();
      this.uvPins.clear();
      this.uvRevision += 1;
      this.renderer.refreshTexture();
      this.syncScene();
      this.applyAnimationPose();
      this.updateJob(1);
      this.publish();
      shouldBake = true;
      this.notify(
        'info',
        'Bake copy ready',
        `${plan.width}×${plan.height} · Baking lighting`
      );
    } catch (error) {
      if (!inserted) {
        asset?.dispose();
      }
      if (error instanceof JobCancelledError) {
        this.notify('info', 'Bake atlas cancelled', 'The scene was not changed.');
      } else {
        const message = this.errorMessage(error);
        this.projectError = message;
        this.notify('error', 'Bake atlas failed', message);
      }
    } finally {
      this.endJob();
      this.bakeBusy = false;
      this.publish();
    }
    if (shouldBake) {
      await this.bakeLighting();
    }
  }

  /** Bake direct lights into the active object's texture lighting layer. */
  async bakeLighting(): Promise<void> {
    if (this.bakeBusy) {
      return;
    }
    const node = this.getActiveNode();
    if (!node || node.reference) {
      this.projectError = 'Select a model object before baking lighting.';
      this.publish();
      return;
    }
    const source = this.textureLibrary.get(node.textureId);
    if (!source) {
      this.projectError = 'Assign a texture to the active object before baking lighting.';
      this.publish();
      return;
    }
    const bakeMesh = node.getEvaluatedMesh().mesh;
    const coverage = uvCoverage(bakeMesh);
    if (hasUvOverlap(bakeMesh)) {
      if (source.layerCount >= 8 && source.lightingLayerId() === null) {
        this.projectError =
          'This texture already has eight layers. Remove a layer before baking or preparing a bake atlas.';
        this.publish();
        return;
      }
      const target = bakeAtlasTargetSize(source.width, source.height);
      const plan = buildBakeAtlasPlan(bakeMesh, target.width, target.height);
      if (!plan) {
        this.projectError =
          'The UV layers could not be packed into a bake atlas at the supported texture size.';
        this.publish();
        return;
      }
      this.bakeAtlasPrompt = {
        nodeId: node.id,
        nodeName: node.name,
        textureName: source.name,
        fromWidth: source.width,
        fromHeight: source.height,
        targetWidth: plan.width,
        targetHeight: plan.height,
        layerCount: source.layerCount,
        chartCount: plan.charts.length,
        estimatedBytes:
          plan.width * plan.height * 4 * Math.max(1, source.layerCount)
      };
      this.projectError = null;
      this.publish();
      return;
    }
    if (coverage < 1e-6) {
      this.projectError = 'The object has no UV-covered surface to bake.';
      this.publish();
      return;
    }
    const shared = this.document.nodes.filter(
      (item) => item.textureId === source.id
    ).length > 1;
    if (source.layerCount >= 8 && source.lightingLayerId() === null) {
      this.projectError = 'The texture layer limit prevents adding a baked lighting layer.';
      this.publish();
      return;
    }
    this.bakeBusy = true;
    this.projectError = null;
    this.publish();
    this.beginJob(
      'bake',
      'Baking lighting',
      `${source.width} × ${source.height}`,
      Math.max(1, bakeMesh.faceCount)
    );
    let copy: TextureAsset | null = null;
    try {
      // Yield one frame so the busy state can paint before CPU rasterization.
      await new Promise((resolve) => setTimeout(resolve, 0));
      this.throwIfJobCancelled();
      let target = source;
      if (shared) {
        copy = this.textureLibrary.build(
          source.width,
          source.height,
          `${source.name} Baked`,
          source.textureFilter
        );
        await copy.importData(
          withFreshTextureLayerIds(await source.exportData())
        );
        copy.setFilter(source.textureFilter);
        copy.setAlphaMode(source.textureAlphaMode);
        if (copy.layerCount >= 8 && copy.lightingLayerId() === null) {
          copy.dispose();
          copy = null;
          throw new Error('The copied texture has no free layer for baked lighting.');
        }
        target = copy;
      }
      const existingLayerId = target.lightingLayerId();
      const before = existingLayerId
        ? target.getLayerPixels(existingLayerId)
        : null;
      this.throwIfJobCancelled();
      const after = await bakeLighting(
        {
          mesh: bakeMesh,
          node,
          parent: this.document.getGroup(node.parentId) ?? null,
          lights: this.document.lightSummaries(),
          ambientColor: this.document.ambientColor,
          ambientIntensity: this.document.ambientIntensity,
          width: target.width,
          height: target.height,
          occluders: this.bakeOccluders(),
          shadowSamples: 32,
          ambientOcclusion: this.document.ambientOcclusion
        },
        {
          shouldCancel: () => this.jobCancelled,
          onProgress: (completed) =>
            this.updateJob(
              completed,
              `${target.width} × ${target.height}`
            )
        }
      );
      if (!after) {
        throw new Error('The object has no UV-covered surface to bake.');
      }
      this.throwIfJobCancelled();
      const commands: import('./commands/EditorCommand').EditorCommand[] = [];
      if (copy) {
        commands.push(new CreateTextureAssetCommand(this.textureLibrary, copy));
        commands.push(new AssignTextureCommand([node], copy.id));
      }
      commands.push(
        new BakeLightingCommand(target, existingLayerId, before, after)
      );
      const bakeCommand =
        commands.length === 1
          ? commands[0]
          : new CompositeCommand('Bake lighting', commands);
      this.history.execute(
        new WithShadingCommand(
          bakeCommand,
          (mode) => this.setShadingMode(mode),
          this.shading,
          'unlit'
        )
      );
      this.textureLibrary.setActive(target.id);
      this.autosave.markTextureDirty();
      this.renderer.refreshTexture();
      this.publish();
      this.notify(
        'success',
        'Lighting baked',
        `${target.width}×${target.height} · Baked lighting`
      );
    } catch (error) {
      copy?.dispose();
      if (
        error instanceof BakeCancelledError ||
        error instanceof JobCancelledError
      ) {
        this.notify('info', 'Lighting bake cancelled', 'The texture was not changed.');
      } else {
        this.projectError = this.errorMessage(error);
      }
    } finally {
      this.endJob();
      this.bakeBusy = false;
      this.publish();
    }
  }

  /** Delete the selected light and choose a deterministic fallback. */
  deleteActiveLight(): void {
    const light = this.getActiveLight();
    if (!light) {
      return;
    }
    const index = this.document.lights.indexOf(light);
    const fallback =
      this.document.lights[index + 1] ??
      this.document.lights[index - 1] ??
      null;
    this.history.execute(new DeleteLightCommand(this.document, light, index));
    this.activeLightId = fallback?.id ?? null;
    this.publish();
  }

  /** Toggle one light's visibility without changing selection. */
  setLightEnabled(id: string, enabled: boolean): void {
    this.updateLight(id, { enabled });
  }

  /** Edit one light as a single undoable command. */
  updateLight(
    id: string,
    patch: Partial<
      Pick<
        LightSnapshot,
        'name' | 'color' | 'intensity' | 'enabled' | 'castShadows' | 'shadowSoftness' | 'position' | 'direction'
      >
    >
  ): void {
    const light = this.document.getLight(id);
    if (!light) {
      return;
    }
    const before = light.snapshot();
    const baseAfter: LightSnapshot = {
      ...before,
      ...(patch.name !== undefined ? { name: patch.name.trim().slice(0, 64) } : {}),
      ...(patch.color !== undefined ? { color: patch.color } : {}),
      ...(patch.enabled !== undefined ? { enabled: patch.enabled } : {}),
      ...(patch.castShadows !== undefined ? { castShadows: patch.castShadows } : {}),
      ...(patch.shadowSoftness !== undefined
        ? { shadowSoftness: Math.max(0, Math.min(1, patch.shadowSoftness)) }
        : {})
    };
    if (baseAfter.name.length === 0) {
      return;
    }
    if (JSON.stringify(before) !== JSON.stringify(baseAfter)) {
      this.history.execute(new UpdateLightCommand(light, before, baseAfter));
    }
    const posed =
      this.animationLightPose.get(light.id) ?? {
        position: [...before.position] as [number, number, number],
        direction: [...before.direction] as [number, number, number],
        intensity: before.intensity
      };
    if (
      patch.position !== undefined ||
      patch.direction !== undefined ||
      patch.intensity !== undefined
    ) {
      const nextPose: LightPose = {
        position:
          patch.position !== undefined
            ? ([...patch.position] as [number, number, number])
            : posed.position,
        direction:
          patch.direction !== undefined
            ? ([...patch.direction] as [number, number, number])
            : posed.direction,
        intensity:
          patch.intensity !== undefined
            ? Math.max(0, Math.min(20, patch.intensity))
            : posed.intensity
      };
      if (
        this.autoKeyLightPose(light, nextPose, {
          ...baseAfter,
          position: [...before.position] as [number, number, number],
          direction: [...before.direction] as [number, number, number],
          intensity: before.intensity
        })
      ) {
        return;
      }
      const after: LightSnapshot = {
        ...baseAfter,
        position: nextPose.position,
        direction: [...nextPose.direction] as [number, number, number],
        intensity: nextPose.intensity
      };
      if (JSON.stringify(baseAfter) !== JSON.stringify(after)) {
        this.history.execute(new UpdateLightCommand(light, baseAfter, after));
      } else {
        this.publish();
      }
      return;
    }
    if (JSON.stringify(before) === JSON.stringify(baseAfter)) {
      return;
    }
    this.publish();
  }

  /** Edit the selected light as one undoable command. */
  updateActiveLight(
    patch: Partial<
      Pick<
        LightSnapshot,
        'name' | 'color' | 'intensity' | 'enabled' | 'castShadows' | 'shadowSoftness' | 'position' | 'direction'
      >
    >
  ): void {
    if (this.activeLightId) {
      this.updateLight(this.activeLightId, patch);
    }
  }

  /** Set document ambient color. */
  setAmbientColor(color: string): void {
    if (!/^#[0-9a-fA-F]{6}$/.test(color) || color === this.document.ambientColor) {
      return;
    }
    this.setAmbientLighting({ color, intensity: this.document.ambientIntensity });
  }

  /** Set document ambient intensity. */
  setAmbientIntensity(intensity: number): void {
    if (!Number.isFinite(intensity) || intensity < 0) {
      return;
    }
    this.setAmbientLighting({
      color: this.document.ambientColor,
      intensity: Math.min(10, intensity)
    });
  }

  /** Update the document's AO bake settings as one undoable edit. */
  setAmbientOcclusion(
    patch: Partial<AmbientOcclusionSettings>
  ): void {
    const before = { ...this.document.ambientOcclusion };
    const after = normalizeAmbientOcclusion({ ...before, ...patch });
    if (JSON.stringify(before) === JSON.stringify(after)) {
      return;
    }
    this.history.execute(
      new SetAmbientOcclusionCommand(this.document, before, after)
    );
    this.renderer.setAmbientOcclusion(this.document.ambientOcclusion);
    this.publish();
  }

  /** Update the document's scene-fog settings as one undoable edit. */
  setFog(patch: Partial<FogSettings>): void {
    const before = { ...this.document.fog };
    const after = normalizeFog({ ...before, ...patch });
    if (JSON.stringify(before) === JSON.stringify(after)) {
      return;
    }
    this.history.execute(new SetFogCommand(this.document, before, after));
    this.renderer.setFog(this.document.fog);
    this.publish();
  }

  /** Update the document's environment background as one undoable edit. */
  setBackground(patch: Partial<SceneBackground>): void {
    const before = { ...this.document.background };
    const after = normalizeSceneBackground({ ...before, ...patch });
    if (JSON.stringify(before) === JSON.stringify(after)) {
      return;
    }
    this.history.execute(
      new SetBackgroundCommand(this.document, before, after)
    );
    this.renderer.setEnvironmentBackground(this.document.background);
    this.publish();
  }

  private setAmbientLighting(after: AmbientLightSnapshot): void {
    const before: AmbientLightSnapshot = {
      color: this.document.ambientColor,
      intensity: this.document.ambientIntensity
    };
    if (before.color === after.color && before.intensity === after.intensity) {
      return;
    }
    this.history.execute(new SetAmbientLightCommand(this.document, before, after));
    this.publish();
  }

  /** Select a group as the active transform target. */
  selectGroup(groupId: string): void {
    if (this.meshPoseEdit) {
      return;
    }
    const group = this.document.getGroup(groupId);
    if (!group) {
      return;
    }
    const previousActiveNodeId = this.activeNodeId;
    const previousActiveLightId = this.activeLightId;
    const blockedBefore = this.selectionSyncIsBlocked();
    if (this.drag || this.gizmoDrag) {
      this.cancelToolPointer();
    }
    this.activeGroupId = group.id;
    this.activeNodeId = null;
    this.activeLightId = null;
    this.selectedNodeIds.clear();
    this.selection.clear();
    this.selection.setContext(null, this.selection.mode);
    this.axisLock = null;
    if (
      this.canUseSelectionFastPath(
        previousActiveNodeId,
        previousActiveLightId,
        blockedBefore
      )
    ) {
      this.syncSelectionScene();
    } else {
      this.syncScene();
    }
    this.publish();
  }

  /** Group all object-selected ungrouped mesh nodes under one transform. */
  /** Create a transform-only instance of the active authored group. */
  createGroupInstance(): void {
    const source = this.getActiveGroup();
    if (!source || source.sourceGroupId !== null) {
      return;
    }
    try {
      const command = new CreateGroupInstanceCommand(
        this.document,
        source,
        this.document.groups.length
      );
      this.history.execute(command);
      this.activeGroupId = command.group.id;
      this.activeNodeId = null;
      this.selectedNodeIds.clear();
      this.selection.clear();
      this.selection.setContext(null, this.selection.mode);
      this.notify(
        'success',
        'Group instance created',
        `Linked to ${source.name}`
      );
      this.publish();
    } catch (error) {
      this.notify(
        'warning',
        'Group instance unavailable',
        this.errorMessage(error)
      );
    }
  }

  /** Select the authored source group of the active group instance. */
  editGroupInstanceSource(): void {
    const group = this.getActiveGroup();
    if (!group?.sourceGroupId) {
      return;
    }
    const source = this.document.getGroup(group.sourceGroupId);
    if (!source) {
      return;
    }
    if (!source.visible) {
      this.history.execute(new SetGroupVisibilityCommand(source, true));
    }
    this.activeGroupId = source.id;
    this.activeNodeId = null;
    this.selectedNodeIds.clear();
    this.selection.clear();
    this.selection.setContext(null, this.selection.mode);
    this.syncScene();
    this.publish();
  }

  /**
   * Derive render-only child nodes for group instances.
   *
   * Instances never own topology. Each proxy points at the current source
   * child's evaluated mesh and material state, while its transform is
   * parent-local to the instance group.
   */
  private prefabProxyNodesForScene(): MeshNode[] {
    const keep = new Set<string>();
    const proxies: MeshNode[] = [];
    for (const group of this.document.groups) {
      if (group.sourceGroupId === null) {
        continue;
      }
      const source = this.document.getGroup(group.sourceGroupId);
      if (!source || source.sourceGroupId !== null) {
        continue;
      }
      const children = this.document.nodes.filter(
        (node) => node.parentId === source.id && !node.reference
      );
      for (const child of children) {
        const id = `prefab-${group.id}-${child.id}`;
        keep.add(id);
        let proxy = this.prefabProxyNodes.get(id);
        if (!proxy) {
          proxy = new MeshNode(
            child.mesh,
            child.primitive,
            child.name,
            id,
            child.textureId,
            child.materialPalette
          );
          this.prefabProxyNodes.set(id, proxy);
        }
        proxy.prefabSourceNodeId = child.id;
        proxy.setRenderSource(child);
        proxy.parentId = group.id;
        proxy.name = child.name;
        proxy.visible = child.visible;
        proxy.textureId = child.textureId;
        proxy.doubleSided = child.doubleSided;
        proxy.surfaceShading = child.surfaceShading;
        proxy.materialPalette = [...child.materialPalette];
        proxy.modifiers = cloneModifiers(child.modifiers);
        proxy.setTransform(this.animationPose.get(child.id) ?? child.transform);
        proxies.push(proxy);
      }
    }
    for (const id of [...this.prefabProxyNodes.keys()]) {
      if (!keep.has(id)) {
        this.prefabProxyNodes.delete(id);
      }
    }
    return proxies;
  }

  groupSelectedNodes(): void {
    if (this.meshPoseEdit) {
      return;
    }
    const selected = this.document.nodes.filter((node) =>
      this.selectedNodeIds.has(node.id)
    );
    if (selected.length === 0) {
      return;
    }
    if (selected.some((node) => node.parentId !== null)) {
      this.projectError =
        'Ungroup the selected objects before grouping them again.';
      this.publish();
      return;
    }
    const group = this.document.createGroup();
    const pivot = selected.reduce(
      (sum, node) => {
        sum[0] += node.transform.position[0];
        sum[1] += node.transform.position[1];
        sum[2] += node.transform.position[2];
        return sum;
      },
      [0, 0, 0] as [number, number, number]
    );
    pivot[0] /= selected.length;
    pivot[1] /= selected.length;
    pivot[2] /= selected.length;
    group.setTransform({
      position: pivot,
      rotation: [0, 0, 0],
      scale: [1, 1, 1]
    });

    const children: GroupChildChange[] = selected.map((node) => {
      const beforeTransform = this.cloneTransform(node.transform);
      const afterTransform = this.cloneTransform(node.transform);
      afterTransform.position = [
        beforeTransform.position[0] - pivot[0],
        beforeTransform.position[1] - pivot[1],
        beforeTransform.position[2] - pivot[2]
      ];
      return {
        node,
        beforeParentId: node.parentId,
        beforeTransform,
        afterParentId: group.id,
        afterTransform
      };
    });

    this.activeGroupId = group.id;
    this.activeNodeId = null;
    this.selectedNodeIds.clear();
    this.selection.clear();
    this.selection.setContext(null, this.selection.mode);
    this.axisLock = null;
    this.history.execute(
      new CreateGroupCommand(
        this.document,
        group,
        this.document.groups.length,
        children
      )
    );
    this.publish();
  }

  /** Dissolve the active group, baking its transform into every child. */
  ungroupActiveGroup(): void {
    const group = this.getActiveGroup();
    if (!group) {
      return;
    }
    if (
      group.sourceGroupId === null &&
      this.document.groups.some((item) => item.sourceGroupId === group.id)
    ) {
      this.notify(
        'warning',
        'Source group is in use',
        'Delete its instances before ungrouping this source group.'
      );
      return;
    }
    const children = this.document.nodes
      .filter((node) => node.parentId === group.id)
      .map((node) => {
        const beforeTransform = this.cloneTransform(node.transform);
        return {
          node,
          beforeParentId: group.id,
          beforeTransform,
          afterParentId: null,
          afterTransform: bakeGroupTransform(
            group.transform,
            beforeTransform
          )
        };
      });
    const index = this.document.groups.indexOf(group);
    const first = children[0]?.node ?? null;
    this.activeGroupId = null;
    this.activeNodeId = first?.id ?? null;
    this.selectedNodeIds.clear();
    if (first) {
      this.selectedNodeIds.add(first.id);
    }
    this.selection.clear();
    this.selection.setContext(first?.id ?? null, this.selection.mode);
    this.history.execute(
      new UngroupGroupCommand(this.document, group, index, children)
    );
    this.publish();
  }

  /** Toggle one mesh node's visibility through undoable document state. */
  setNodeVisibility(nodeId: string, visible: boolean): void {
    const node = this.document.getNode(nodeId);
    if (!node || node.visible === visible) {
      return;
    }
    this.history.execute(new SetNodeVisibilityCommand(node, visible));
  }

  /** Toggle a group's visibility through undoable document state. */
  setGroupVisibility(groupId: string, visible: boolean): void {
    const group = this.document.getGroup(groupId);
    if (!group || group.visible === visible) {
      return;
    }
    this.history.execute(new SetGroupVisibilityCommand(group, visible));
  }

  /** Move a node before/after another node in the same scene parent. */
  reorderNode(nodeId: string, targetId: string, placeAfter: boolean): void {
    if (nodeId === targetId) {
      return;
    }
    const source = this.document.getNode(nodeId);
    const target = this.document.getNode(targetId);
    if (!source || !target || source.parentId !== target.parentId) {
      return;
    }
    const from = this.document.nodes.indexOf(source);
    const targetIndex = this.document.nodes.indexOf(target);
    let to = targetIndex + (placeAfter ? 1 : 0);
    if (from < to) {
      to -= 1;
    }
    to = Math.max(0, Math.min(to, this.document.nodes.length - 1));
    if (to === from) {
      return;
    }
    this.history.execute(
      new ReorderNodeCommand(this.document, source, from, to)
    );
  }

  /** Move a group before/after another group in the scene group list. */
  reorderGroup(groupId: string, targetId: string, placeAfter: boolean): void {
    if (groupId === targetId) {
      return;
    }
    const source = this.document.getGroup(groupId);
    const target = this.document.getGroup(targetId);
    if (!source || !target) {
      return;
    }
    const from = this.document.groups.indexOf(source);
    const targetIndex = this.document.groups.indexOf(target);
    let to = targetIndex + (placeAfter ? 1 : 0);
    if (from < to) {
      to -= 1;
    }
    to = Math.max(0, Math.min(to, this.document.groups.length - 1));
    if (to === from) {
      return;
    }
    this.history.execute(
      new ReorderGroupCommand(this.document, source, from, to)
    );
  }

  setAdditiveNodeSelection(enabled: boolean): void {
    if (this.additiveNodeSelection === enabled) {
      return;
    }
    this.additiveNodeSelection = enabled;
    this.publish();
  }

  selectNode(nodeId: string, additive = false): void {
    const previousActiveNodeId = this.activeNodeId;
    const previousActiveLightId = this.activeLightId;
    const blockedBefore = this.selectionSyncIsBlocked();
    const candidate = this.document.getNode(nodeId);
    if (
      candidate?.rig &&
      (this.workspace === 'uv' || this.workspace === 'paint')
    ) {
      this.notify(
        'warning',
        'Select a mesh object',
        'Rigged assets are render-only and have no editable UVs or paint surface.'
      );
      return;
    }
    if (this.meshPoseEdit && nodeId !== this.activeNodeId) {
      return;
    }
    if (!this.document.getNode(nodeId)) {
      return;
    }
    if (this.workspace === 'paint' && nodeId !== this.activeNodeId) {
      this.disposePaintSelection();
    }
    if (nodeId !== this.activeNodeId) {
      this.clearPaintCloneSource(false);
    }
    this.deformPreview = null;
    this.activeGroupId = null;
    this.activeLightId = null;

    if (additive || this.additiveNodeSelection) {
      if (this.selectedNodeIds.has(nodeId)) {
        this.selectedNodeIds.delete(nodeId);
      } else {
        this.selectedNodeIds.add(nodeId);
      }
      if (!this.selectedNodeIds.has(nodeId) && this.activeNodeId === nodeId) {
        this.activeNodeId =
          this.selectedNodeIds.values().next().value ?? null;
      } else {
        this.activeNodeId = nodeId;
      }
    } else {
      this.selectedNodeIds.clear();
      this.selectedNodeIds.add(nodeId);
      this.activeNodeId = nodeId;
    }

    if (this.activeNodeId !== nodeId) {
      this.uvPins.clear();
    }
    if (previousActiveNodeId !== this.activeNodeId) {
      this.subdivisionResultView = false;
    }
    this.selection.setContext(this.activeNodeId, this.selection.mode);
    this.syncPaintTextureToActiveNode();
    if (
      this.canUseSelectionFastPath(
        previousActiveNodeId,
        previousActiveLightId,
        blockedBefore
      )
    ) {
      this.syncSelectionScene();
    } else {
      this.syncScene();
    }
    this.publish();
  }

  /** Create a new primitive, place it at the origin, and select it. */
  createPrimitive(
    kind: PrimitiveKind,
    parameters?: PrimitiveParameters
  ): { id: string; name: string } | null {
    this.clearPrimitivePreview();
    if (this.meshPoseEdit) {
      return null;
    }
    let node: MeshNode;
    try {
      node = this.document.createNode(kind, null, parameters);
    } catch (error) {
      this.notify(
        'warning',
        'Primitive not created',
        this.errorMessage(error)
      );
      return null;
    }
    // Every authored primitive starts with its own paintable texture. The
    // ownership flag lets deletion clean up this texture without touching
    // textures the user later assigns by hand.
    const texture = this.textureLibrary.build(
      512,
      512,
      `${node.name} texture`.slice(0, 64)
    );
    node.textureId = texture.id;
    node.textureOwned = true;
    // New primitives always begin at the world origin; overlapping an existing
    // object is expected and leaves placement entirely under user control.
    node.setPosition([0, 0, 0]);
    const index = this.document.nodes.length;

    // Set the session target before the command reaches history so the
    // synchronous history listener can render the new active node.
    this.activeGroupId = null;
    this.activeNodeId = node.id;
    this.selectedNodeIds.clear();
    this.selectedNodeIds.add(node.id);
    this.selection.setContext(node.id, 'vertex');
    this.history.execute(
      new CompositeCommand(`Add ${node.name}`, [
        new CreateTextureAssetCommand(this.textureLibrary, texture),
        new CreateMeshNodeCommand(this.document, node, index)
      ])
    );
    this.textureLibrary.setActive(texture.id);
    this.syncPaintTextureToActiveNode();
    this.autosave.markTextureDirty();
    this.renderer.frameActiveNode();
    this.renderer.refreshTexture();
    this.publish();
    return { id: node.id, name: node.name };
  }

  /**
   * Update the transient viewport-only preview for the primitive builder.
   * The preview is excluded from the document, history, and autosave.
   */
  setPrimitivePreview(
    kind: PrimitiveKind,
    parameters?: PrimitiveParameters
  ): void {
    if (this.meshPoseEdit || this.shapeEdit) {
      this.clearPrimitivePreview();
      return;
    }
    try {
      const mesh = createPrimitiveMesh(kind, parameters);
      this.renderer.setPrimitivePreview(mesh);
      this.primitivePreviewActive = true;
    } catch {
      this.clearPrimitivePreview();
    }
  }

  /** Remove the transient viewport-only primitive preview. */
  clearPrimitivePreview(): void {
    if (!this.primitivePreviewActive) {
      return;
    }
    this.primitivePreviewActive = false;
    this.renderer.setPrimitivePreview(null);
  }

  /** Frame the transient primitive preview without committing it. */
  framePrimitivePreview(): void {
    this.renderer.framePrimitivePreview();
  }

  /**
   * Validate one scene recipe.
   *
   * Version 1 recipes append native mesh objects as one undoable transaction.
   * Version 2 recipes are complete scene snapshots and replace the document.
   */
  async applySceneRecipe(
    input: unknown,
    sourceName = ''
  ): Promise<SceneRecipeApplication | null> {
    if (this.meshPoseEdit || this.shapeEdit) {
      this.notify(
        'warning',
        'Scene recipe blocked',
        'Finish the active mesh or shape edit first.'
      );
      return null;
    }
    if (
      typeof input === 'object' &&
      input !== null &&
      (input as { version?: unknown }).version === SCENE_RECIPE_VERSION_V2
    ) {
      return this.applySceneRecipeV2(input, sourceName);
    }
    return this.applySceneRecipeV1(input, sourceName);
  }

  /**
   * Synchronous v1 entry retained for the stable automation API.
   *
   * Version 2 recipes need texture decoding and are applied through the async
   * import path instead.
   */
  applySceneRecipeSync(
    input: unknown,
    sourceName = ''
  ): SceneRecipeApplication | null {
    if (this.meshPoseEdit || this.shapeEdit) {
      this.notify(
        'warning',
        'Scene recipe blocked',
        'Finish the active mesh or shape edit first.'
      );
      return null;
    }
    if (
      typeof input === 'object' &&
      input !== null &&
      (input as { version?: unknown }).version === SCENE_RECIPE_VERSION_V2
    ) {
      this.notify(
        'warning',
        'Scene recipe needs async import',
        'Version 2 recipes decode embedded textures and must be applied asynchronously.'
      );
      return null;
    }
    return this.applySceneRecipeV1(input, sourceName);
  }

  /** Append one validated v1 recipe as one undoable transaction. */
  private applySceneRecipeV1(
    input: unknown,
    sourceName: string
  ): SceneRecipeApplication | null {
    let recipe: SceneRecipe;
    let nodes: MeshNode[];
    try {
      recipe = parseSceneRecipe(input);
      nodes = buildSceneRecipeNodes(this.document, recipe);
    } catch (error) {
      this.notify(
        'error',
        'Scene recipe failed',
        this.errorMessage(error)
      );
      return null;
    }

    const start = this.document.nodes.length;
    const commands = nodes.map(
      (node, index) =>
        new CreateMeshNodeCommand(this.document, node, start + index)
    );
    this.history.execute(
      new CompositeCommand(`Add recipe ${recipe.name}`, commands)
    );

    const last = nodes[nodes.length - 1];
    this.selectNode(last.id);
    this.renderer.frameActiveNode();
    this.renderer.refreshTexture();
    this.notify(
      'success',
      'Scene recipe applied',
      `${nodes.length} object${nodes.length === 1 ? '' : 's'} · ${recipe.name}${sourceName ? ` · ${sourceName}` : ''}`
    );
    this.publish();
    return {
      recipe: recipe.name,
      objects: nodes.map((node) => ({
        id: node.id,
        name: node.name,
        primitive: node.primitive
      }))
    };
  }

  /**
   * Load one complete v2 scene recipe, replacing the document on success.
   *
   * Texture PNGs decode before the scene replacement, and autosave starts a new
   * checkpoint once the new document and texture library are installed.
   */
  private async applySceneRecipeV2(
    input: unknown,
    sourceName: string
  ): Promise<SceneRecipeApplication | null> {
    if (this.recoveryAvailable) {
      this.notify(
        'warning',
        'Scene recipe blocked',
        'Recover or discard the available autosave before replacing the scene.'
      );
      return null;
    }
    let recipe: SceneRecipeV2;
    let document: SceneDocument;
    let textureRecords: TextureAssetRecord[];
    try {
      recipe = parseSceneRecipeV2(input);
      document = buildSceneRecipeV2Document(recipe);
      textureRecords = recipe.textures.map((texture) => ({
        id: texture.id,
        name: texture.name,
        width: texture.width,
        height: texture.height,
        filter: texture.filter,
        alphaMode: texture.alphaMode,
        role: texture.role,
        activeId: texture.active,
        layers: texture.layers.map((layer) => ({
          id: layer.id,
          name: layer.name,
          visible: layer.visible,
          opacity: layer.opacity,
          color: layer.color,
          pattern: layer.pattern,
          blendMode: layer.blendMode,
          kind: layer.kind,
          role: layer.role,
          png: base64ToBytes(layer.png)
        }))
      }));
    } catch (error) {
      this.notify(
        'error',
        'Scene recipe failed',
        this.errorMessage(error)
      );
      return null;
    }
    try {
      await this.textureLibrary.importRecords(textureRecords);
      this.applyLoadedDocument(
        {
          document,
          settings: this.getSettings()
        },
        recipe.name,
        true
      );
      const active = this.textureLibrary.get(
        this.getActiveNode()?.textureId ?? null
      );
      const modelAsset =
        active && (active.role ?? 'model') === 'model'
          ? active.id
          : this.textureLibrary
              .summaries()
              .find((asset) => (asset.role ?? 'model') === 'model')?.id ?? null;
      if (modelAsset) {
        this.textureLibrary.setActive(modelAsset);
      }
      this.renderer.refreshTexture();
    } catch (error) {
      this.notify(
        'error',
        'Scene recipe failed',
        this.errorMessage(error)
      );
      return null;
    }
    try {
      this.recovered = false;
      this.recoveryAvailable = false;
      this.recoveryUpdatedAt = null;
      this.pendingRecovery = null;
      await this.autosave.clear();
      const checkpoint = await this.makeCheckpoint();
      await this.autosave.start(checkpoint.bytes, checkpoint.settings);
    } catch (error) {
      this.autosaveError = this.errorMessage(error);
      this.autosaveStatus = 'error';
    }
    this.notify(
      'success',
      'Scene recipe loaded',
      `${this.document.nodes.length} object${this.document.nodes.length === 1 ? '' : 's'} · ${recipe.name}${sourceName ? ` · ${sourceName}` : ''}`
    );
    this.publish();
    return {
      recipe: recipe.name,
      objects: this.document.nodes.map((node) => ({
        id: node.id,
        name: node.name,
        primitive: node.primitive
      }))
    };
  }

  /** Read a JSON recipe file and append its objects to the open scene. */
  async importSceneRecipeFile(file: File): Promise<void> {
    if (this.fileBusy) {
      return;
    }
    this.fileBusy = true;
    this.projectError = null;
    this.publish();
    try {
      if (file.size > MAX_SCENE_RECIPE_BYTES) {
        throw new Error('Scene recipe file is larger than 25 MB.');
      }
      const text = await file.text();
      let input: unknown;
      try {
        input = JSON.parse(text);
      } catch {
        throw new Error('File is not valid JSON.');
      }
      await this.applySceneRecipe(input, file.name);
    } catch (error) {
      const message = this.errorMessage(error);
      this.projectError = message;
      this.notify('error', 'Scene recipe failed', message);
    } finally {
      this.fileBusy = false;
      this.publish();
    }
  }

  /** Export the complete scene as a self-contained v2 scene recipe JSON file. */
  async exportSceneRecipe(): Promise<void> {
    if (this.fileBusy) {
      return;
    }
    if (this.meshPoseEdit || this.shapeEdit) {
      this.notify(
        'warning',
        'Scene recipe export blocked',
        'Finish the active mesh or shape edit first.'
      );
      return;
    }
    this.fileBusy = true;
    this.projectError = null;
    this.publish();
    try {
      const textures = await this.textureLibrary.exportRecords();
      const recipe = exportSceneRecipeV2(
        this.document,
        textures,
        this.projectName
      );
      const bytes = new TextEncoder().encode(JSON.stringify(recipe, null, 2));
      if (bytes.byteLength > MAX_SCENE_RECIPE_BYTES) {
        throw new Error(
          'The exported scene recipe would exceed the 25 MB import limit. Reduce texture size or split the scene.'
        );
      }
      const baseName =
        this.projectName
          .replace(/\.(lpoli|lpoly)$/i, '')
          .trim()
          .replace(/[\\/:*?"<>|]+/g, '-') || 'scene';
      const saved = await saveBinaryFile(
        bytes,
        `${baseName}.scene-recipe`,
        'json',
        'Scene recipe'
      );
      if (saved) {
        this.notify(
          'success',
          'Scene recipe exported',
          `${this.document.nodes.length} object${this.document.nodes.length === 1 ? '' : 's'} · ${recipe.name}`
        );
      }
    } catch (error) {
      this.notify(
        'error',
        'Scene recipe export failed',
        this.errorMessage(error)
      );
    } finally {
      this.fileBusy = false;
      this.publish();
    }
  }

  /** Duplicate the active mesh node in place as one undoable command. */
  duplicateActiveNode(): void {
    if (this.meshPoseEdit || this.shapeEdit) {
      return;
    }
    const node = this.getActiveNode();
    if (!node || node.reference) {
      return;
    }
    const snapshot = snapshotNode(node);
    const clone = restoreNode({
      ...snapshot,
      id: createNodeId(),
      name: this.document.uniqueNodeName(`${node.name} Copy`),
      linkGroupId: null
    });
    const index = this.document.nodes.indexOf(node) + 1;
    this.activeGroupId = null;
    this.activeNodeId = clone.id;
    this.selectedNodeIds.clear();
    this.selectedNodeIds.add(clone.id);
    this.selection.setContext(clone.id, 'vertex');
    this.history.execute(new CreateMeshNodeCommand(this.document, clone, index));
    this.publish();
  }

  /** Add a linked copy whose editable topology is shared with the active node. */
  duplicateLinkedActiveNode(): void {
    if (this.meshPoseEdit || this.shapeEdit) {
      return;
    }
    const node = this.getActiveNode();
    if (!node || node.reference) {
      return;
    }
    try {
      const index = this.document.nodes.indexOf(node) + 1;
      const command = new CreateLinkedNodeCommand(this.document, node, index);
      this.activeGroupId = null;
      this.activeNodeId = command.node.id;
      this.selectedNodeIds.clear();
      this.selectedNodeIds.add(command.node.id);
      this.selection.setContext(command.node.id, 'vertex');
      this.history.execute(command);
      this.publish();
    } catch (error) {
      this.notify('warning', 'Linked copy unavailable', this.errorMessage(error));
    }
  }

  /** Clone the active linked copy's mesh and detach it from the group. */
  makeActiveNodeUnique(): void {
    const node = this.getActiveNode();
    if (!node || !node.linked) {
      return;
    }
    try {
      this.history.execute(new MakeNodeUniqueCommand(node));
      this.publish();
    } catch (error) {
      this.notify('warning', 'Make unique unavailable', this.errorMessage(error));
    }
  }

  /** Scatter linked copies of the chosen prototypes across emitter vertices. */
  scatterInstances(
    emitterId: string,
    prototypeIds: readonly string[],
    options: ScatterOptions
  ): void {
    const emitter = this.document.getNode(emitterId);
    if (!emitter || emitter.reference) {
      this.notify('warning', 'Scatter unavailable', 'Choose a mesh emitter.');
      return;
    }
    const prototypes = prototypeIds
      .map((id) => this.document.getNode(id))
      .filter((node): node is MeshNode => node !== undefined);
    try {
      const command = new ScatterInstancesCommand(
        this.document,
        emitter,
        prototypes,
        options
      );
      this.history.execute(command);
      this.activeGroupId = null;
      this.activeNodeId = emitter.id;
      this.selectedNodeIds.clear();
      this.selectedNodeIds.add(emitter.id);
      this.selection.setContext(emitter.id, this.selection.mode);
      this.notify(
        'success',
        'Scattered linked copies',
        `${command.nodes.length} instances · edit a prototype to update its copies`
      );
      this.publish();
    } catch (error) {
      this.notify('warning', 'Scatter unavailable', this.errorMessage(error));
    }
  }

  /** Move the active object's local origin without moving its geometry. */
  setOrigin(anchor: OriginAnchor): void {
    const node = this.getActiveNode();
    if (!node || node.reference || this.meshPoseEdit) {
      return;
    }
    let pivot: [number, number, number] | null = null;
    if (anchor === 'selection') {
      const selected = this.modalSelectedVertices(node);
      if (!selected) {
        this.notify(
          'warning',
          'Origin unchanged',
          'Select at least one vertex, edge, or face first.'
        );
        return;
      }
      const sum = [0, 0, 0];
      for (const vertex of selected.vertices) {
        sum[0] += node.mesh.positions[vertex * 3];
        sum[1] += node.mesh.positions[vertex * 3 + 1];
        sum[2] += node.mesh.positions[vertex * 3 + 2];
      }
      pivot = [
        sum[0] / selected.vertices.length,
        sum[1] / selected.vertices.length,
        sum[2] / selected.vertices.length
      ];
    } else {
      const bounds = node.getEvaluatedMesh().mesh.getBounds();
      pivot =
        anchor === 'bounds-bottom'
          ? [
              (bounds.min[0] + bounds.max[0]) / 2,
              (bounds.min[1] + bounds.max[1]) / 2,
              bounds.min[2]
            ]
          : [
              (bounds.min[0] + bounds.max[0]) / 2,
              (bounds.min[1] + bounds.max[1]) / 2,
              (bounds.min[2] + bounds.max[2]) / 2
            ];
    }
    if (!pivot.every(Number.isFinite) || Math.hypot(...pivot) < 1e-9) {
      return;
    }
    const label =
      anchor === 'selection'
        ? 'Set origin to selection'
        : anchor === 'bounds-bottom'
          ? 'Set origin to bounds bottom'
          : 'Set origin to bounds center';
    for (const peer of [node, ...node.linkedNodes]) {
      this.customTransformPivots.delete(peer.id);
    }
    this.history.execute(new SetOriginCommand(node, pivot, label));
    this.publish();
  }

  /** Set flat or smooth normal interpolation on the active mesh object. */
  setActiveNodeSurfaceShading(shading: 'flat' | 'smooth'): void {
    const node = this.getActiveNode();
    if (
      !node ||
      node.reference ||
      node.surfaceShading === shading
    ) {
      return;
    }
    this.history.execute(
      new SetNodeSurfaceShadingCommand(node, node.surfaceShading, shading)
    );
    this.publish();
  }

  /** Toggle two-sided rendering for the active mesh object. */
  setActiveNodeDoubleSided(doubleSided: boolean): void {
    const node = this.getActiveNode();
    if (!node || node.reference || node.doubleSided === doubleSided) {
      return;
    }
    this.history.execute(new SetNodeDoubleSidedCommand(node, doubleSided));
    this.publish();
  }

  /** Rename the active object or group. */
  renameActiveObject(name: string): void {
    const trimmed = name.trim();
    if (trimmed.length === 0 || trimmed.length > 64) {
      return;
    }
    const group = this.getActiveGroup();
    if (group) {
      if (group.name === trimmed) {
        return;
      }
      this.history.execute(new RenameGroupCommand(group, group.name, trimmed));
      this.publish();
      return;
    }
    const node = this.getActiveNode();
    if (!node || node.name === trimmed) {
      return;
    }
    this.history.execute(new RenameNodeCommand(node, node.name, trimmed));
    this.publish();
  }

  /** Delete the active node while keeping its restoration state in history. */
  deleteActiveNode(): void {
    if (this.meshPoseEdit) {
      return;
    }
    const node = this.getActiveNode();
    if (!node) {
      return;
    }
    const index = this.document.nodes.indexOf(node);
    const fallback =
      this.document.nodes[index + 1] ??
      this.document.nodes[index - 1] ??
      null;
    this.activeNodeId = fallback?.id ?? null;
    this.subdivisionResultView = false;
    this.selectedNodeIds.clear();
    if (fallback) {
      this.selectedNodeIds.add(fallback.id);
    }
    this.selection.setContext(fallback?.id ?? null, this.selection.mode);
    this.syncPaintTextureToActiveNode();
    const referenceAsset = node.reference
      ? this.textureLibrary.get(node.textureId)
      : null;
    if (referenceAsset?.role === 'reference') {
      const beforeAnnotations = this.document.annotations.snapshot();
      const afterAnnotations = beforeAnnotations.filter(
        (stroke) => stroke.referenceNodeId !== node.id
      );
      const commands: import('./commands/EditorCommand').EditorCommand[] = [
        new DeleteMeshNodeCommand(this.document, node, index),
        new DeleteTextureAssetCommand(this.textureLibrary, referenceAsset)
      ];
      if (afterAnnotations.length !== beforeAnnotations.length) {
        commands.push(
          new SetAnnotationsCommand(
            this.document.annotations,
            beforeAnnotations,
            afterAnnotations,
            'Delete reference annotations'
          )
        );
      }
      this.history.execute(
        new CompositeCommand('Delete reference image', commands)
      );
      const modelAsset =
        this.textureLibrary
          .summaries()
          .find((item) => (item.role ?? 'model') === 'model')?.id ?? null;
      if (modelAsset) {
        this.textureLibrary.setActive(modelAsset);
      }
      this.autosave.markTextureDirty();
    } else {
      const autoTexture =
        node.textureOwned && node.textureId
          ? this.textureLibrary.get(node.textureId)
          : null;
      const textureUsedElsewhere =
        autoTexture !== null &&
        this.document.nodes.some(
          (other) => other !== node && other.textureId === autoTexture.id
        );
      const commands: import('./commands/EditorCommand').EditorCommand[] = [
        new DeleteMeshNodeCommand(this.document, node, index)
      ];
      if (autoTexture && !textureUsedElsewhere) {
        commands.push(new DeleteTextureAssetCommand(this.textureLibrary, autoTexture));
      }
      this.history.execute(
        commands.length > 1
          ? new CompositeCommand(`Delete ${node.name}`, commands)
          : commands[0]
      );
      if (autoTexture && !textureUsedElsewhere) {
        this.renderer.clearTextureMaterials(autoTexture.id);
        this.autosave.markTextureDirty();
      }
      this.syncPaintTextureToActiveNode();
    }
    this.renderer.frameActiveNode();
    this.renderer.refreshTexture();
    this.publish();
  }

  /** Delete the selected faces, or all faces incident to selected edges/vertices. */
  deleteSelection(): void {
    if (this.meshPoseEdit) {
      return;
    }
    if (this.drag || this.gizmoDrag) {
      this.cancelToolPointer();
    }
    const node = this.getActiveNode();
    if (!node || node.reference || this.selection.count === 0) {
      return;
    }
    const mode = this.selection.mode;
    const indices = this.selection.values();
    try {
      const after = deleteSelectedElements(node.mesh, mode, indices);
      const command = new ReplaceMeshCommand(
        node,
        node.mesh,
        after,
        deletionLabel(mode, indices.length)
      );
      this.selection.clear();
      this.history.execute(command);
    } catch (error) {
      this.projectError = this.errorMessage(error);
      this.publish();
    }
  }

  /** Join all object-selected mesh nodes into the active target object. */
  joinSelectedNodes(): void {
    if (this.meshPoseEdit) {
      return;
    }
    const selected = this.document.nodes.filter((node) =>
      this.selectedNodeIds.has(node.id)
    );
    if (selected.length < 2) {
      return;
    }
    if (selected.some((node) => node.rig)) {
      this.projectError = 'Rigged assets cannot be joined.';
      this.publish();
      return;
    }
    if (selected.some((node) => node.parentId !== null)) {
      this.projectError = 'Ungroup objects before joining them.';
      this.publish();
      return;
    }
    if (
      selected.some((node) => node.getEvaluatedMesh().modifiersActive)
    ) {
      this.projectError = 'Disable modifiers before joining objects.';
      this.publish();
      return;
    }
    const active = this.getActiveNode();
    const target =
      active && selected.includes(active) ? active : selected[0];
    try {
      const after = joinMeshNodes(selected, target);
      const sources: JoinedSource[] = selected
        .filter((node) => node !== target)
        .map((node) => ({
          node,
          index: this.document.nodes.indexOf(node)
        }));
      const command = new JoinNodesCommand(
        this.document,
        target,
        target.mesh,
        after,
        sources
      );
      this.activeNodeId = target.id;
      this.selectedNodeIds.clear();
      this.selectedNodeIds.add(target.id);
      this.selection.clear();
      this.selection.setContext(target.id, this.selection.mode);
      this.syncPaintTextureToActiveNode();
      this.history.execute(command);
      this.renderer.frameActiveNode();
      this.publish();
    } catch (error) {
      this.projectError = this.errorMessage(error);
      this.publish();
    }
  }

  /** Extrude the selected face region along its average normal. */
  extrudeSelectedFaces(): void {
    const node = this.getActiveNode();
    if (
      !node ||
      this.selection.mode !== 'face' ||
      this.selection.count === 0
    ) {
      return;
    }
    const indices = this.selection.values();
    try {
      const result = extrudeFaceRegion(node.mesh, indices);
      const command = new ReplaceMeshCommand(
        node,
        node.mesh,
        result.mesh,
        `Extrude ${indices.length} face${indices.length === 1 ? '' : 's'}`
      );
      this.selection.clear();
      this.history.execute(command);
      this.selection.setContext(node.id, 'face');
      this.selection.setValues(result.capFaces);
      this.selectUvCornersForFaces(node, result.capFaces);
      this.syncScene();
      this.publish();
    } catch (error) {
      this.projectError = this.errorMessage(error);
      this.publish();
    }
  }

  /** Inset each selected face independently toward its own centroid. */
  insetSelectedFace(): void {
    const node = this.getActiveNode();
    if (!node || this.selection.mode !== 'face' || this.selection.count === 0) {
      return;
    }
    const faces = this.selection.values();
    try {
      const after = insetSelectedFaces(node.mesh, faces, 0.2);
      const command = new ReplaceMeshCommand(
        node,
        node.mesh,
        after,
        faces.length === 1 ? 'Inset face' : `Inset ${faces.length} faces`
      );
      this.selection.clear();
      this.history.execute(command);
    } catch (error) {
      this.projectError = this.errorMessage(error);
      this.publish();
    }
  }

  /** Toggle UV seam flags on the selected edges as one undoable command. */
  toggleSelectedSeams(): void {
    if (!workspaceCan(this.workspace, 'seamAuthoring')) {
      return;
    }
    const node = this.getActiveNode();
    if (!node) {
      return;
    }
    let edges: readonly number[] = [];
    if (this.selection.mode === 'edge' && this.selection.count > 0) {
      edges = this.selection.values();
    } else if (
      this.workspace === 'uv' &&
      this.uvSelectionMode === 'edge' &&
      this.uvSelection.size > 0
    ) {
      edges = meshEdgesForUvCorners(node.mesh, [...this.uvSelection]);
    }
    if (edges.length === 0) {
      return;
    }
    const mark = edges.some((edge) => !node.mesh.isEdgeSeam(edge));
    const command = new SetEdgeSeamsCommand(node.mesh, node.id, edges, mark);
    if (!command.noop) {
      this.history.execute(command);
    }
  }

  /** Clear every UV seam on the active mesh as one undoable command. */
  clearAllSeams(): void {
    if (!workspaceCan(this.workspace, 'seamAuthoring')) {
      return;
    }
    const node = this.getActiveNode();
    if (!node) {
      return;
    }
    const seams: number[] = [];
    for (let edge = 0; edge < node.mesh.edgeCount; edge += 1) {
      if (node.mesh.isEdgeSeam(edge)) {
        seams.push(edge);
      }
    }
    if (seams.length === 0) {
      return;
    }
    const command = new SetEdgeSeamsCommand(node.mesh, node.id, seams, false);
    if (!command.noop) {
      this.history.execute(command);
    }
  }

  /** Faces named by a UV face or island selection for seam actions. */
  private selectedSeamFaces(node: MeshNode): Set<number> {
    const faces = new Set<number>();
    if (
      this.uvSelectionMode !== 'face' &&
      this.uvSelectionMode !== 'island'
    ) {
      return faces;
    }
    for (const corner of this.uvSelection) {
      if (corner < 0 || corner >= node.mesh.halfEdgeCount) {
        continue;
      }
      const face = node.mesh.heFace[corner];
      if (face >= 0) {
        faces.add(face);
      }
    }
    return faces;
  }

  /** Mark the boundary of the selected UV face region as seams. */
  markFaceBoundarySeams(): void {
    if (!workspaceCan(this.workspace, 'seamAuthoring')) {
      return;
    }
    const node = this.getActiveNode();
    if (!node || node.reference) {
      return;
    }
    const faces = this.selectedSeamFaces(node);
    if (faces.size === 0) {
      this.notify(
        'info',
        'Select faces first',
        'Face-boundary seams use the current UV face or island selection.'
      );
      return;
    }
    const candidates = faceBoundarySeamCandidates(node.mesh, faces);
    if (candidates.length === 0) {
      this.notify(
        'info',
        'No boundary seams to add',
        'The selected face boundary is already seamed or has no unselected neighbor.'
      );
      return;
    }
    this.history.execute(
      new SetEdgeSeamsCommand(node.mesh, node.id, candidates, true)
    );
  }

  private angleSeamEdgesForScope(
    node: MeshNode,
    angleDegrees: number,
    scope: SeamAngleScope
  ): number[] {
    if (scope === 'selected-faces') {
      const faces = this.selectedSeamFaces(node);
      if (faces.size === 0) {
        return [];
      }
      return angleSeamCandidates(node.mesh, angleDegrees, faces);
    }
    return angleSeamCandidates(node.mesh, angleDegrees);
  }

  /** Count the new seams that the angle popover would add. */
  seamAnglePreview(angleDegrees: number, scope: SeamAngleScope): number {
    if (!workspaceCan(this.workspace, 'seamAuthoring')) {
      return 0;
    }
    const node = this.getActiveNode();
    if (!node || node.reference) {
      return 0;
    }
    return this.angleSeamEdgesForScope(node, angleDegrees, scope).length;
  }

  /** Mark new seams on sharp edges selected by the angle scope. */
  markSeamsByAngle(angleDegrees: number, scope: SeamAngleScope): void {
    if (!workspaceCan(this.workspace, 'seamAuthoring')) {
      return;
    }
    const node = this.getActiveNode();
    if (!node || node.reference) {
      return;
    }
    const edges = this.angleSeamEdgesForScope(node, angleDegrees, scope);
    if (edges.length === 0) {
      this.notify(
        'info',
        'No seams added',
        'No unseamed edges meet this angle for the chosen scope.'
      );
      return;
    }
    this.history.execute(new SetEdgeSeamsCommand(node.mesh, node.id, edges, true));
  }

  /** Cut one quad edge loop through the single selected edge. */
  loopCut(): void {
    const node = this.getActiveNode();
    if (
      !node ||
      this.selection.mode !== 'edge' ||
      this.selection.count !== 1
    ) {
      return;
    }
    const [edge] = this.selection.values();
    const before = node.mesh;
    try {
      const after = loopCutFromEdge(before, edge);
      const previous = this.loopContext();
      const command = new ReplaceMeshCommand(
        node,
        before,
        after,
        'Loop cut',
        {
          before: previous,
          after: {
            nodeId: node.id,
            edge,
            baseMesh: before,
            t: 0.5
          }
        }
      );
      this.selection.clear();
      this.history.execute(command);
    } catch (error) {
      this.projectError = this.errorMessage(error);
      this.publish();
    }
  }

  /** Arm a one-shot ActionDock operation; the next viewport drag applies it. */
  armAction(kind: MeshActionKind): void {
    if (this.meshPoseEdit) {
      return;
    }
    if (this.uvOpen) {
      return;
    }
    if (this.actionDrag || this.modalTransform) {
      return;
    }
    if (this.armedAction === kind) {
      this.armedAction = null;
      this.publish();
      return;
    }
    if (kind === 'subdivide') {
      this.subdivideActiveMesh(1, 0);
      return;
    }
    const node = this.getActiveNode();
    if (!node || !this.actionAvailable(kind, node)) {
      if (kind === 'loop-slide') {
        this.notify(
          'warning',
          'Loop Slide unavailable',
          'Select an edge loop first; Loop Slide then moves that loop.'
        );
      }
      return;
    }
    this.projectError = null;
    this.armedAction = kind;
    this.publish();
  }

  /** Whether every face around a vertex is present on both sides of its edges. */
  private isInteriorVertex(mesh: HalfEdgeMesh, vertex: number): boolean {
    const start = mesh.vertexOut[vertex];
    if (start < 0) {
      return false;
    }
    let halfEdge = start;
    do {
      if (
        mesh.heFace[halfEdge] < 0 ||
        mesh.heTwin[halfEdge] < 0 ||
        mesh.heFace[mesh.heTwin[halfEdge]] < 0
      ) {
        return false;
      }
      let previous = halfEdge;
      while (mesh.heNext[previous] !== halfEdge) {
        previous = mesh.heNext[previous];
      }
      const twin = mesh.heTwin[previous];
      if (twin < 0) {
        return false;
      }
      halfEdge = twin;
    } while (halfEdge !== start);
    return true;
  }

  /** True when every selected edge is on an open boundary. */
  private canExtrudeEdges(): boolean {
    const node = this.getActiveNode();
    if (
      !node ||
      node.reference ||
      this.selection.mode !== 'edge' ||
      this.selection.count === 0
    ) {
      return false;
    }
    for (const edge of this.selection.values()) {
      if (edge < 0 || edge >= node.mesh.edgeCount) {
        return false;
      }
      const halfEdge = node.mesh.edgeHalfEdge[edge];
      if (
        node.mesh.heFace[halfEdge] !== -1 &&
        node.mesh.heFace[node.mesh.heTwin[halfEdge]] !== -1
      ) {
        return false;
      }
    }
    return true;
  }

  /**
   * Edges targeted by a bevel.
   *
   * Edge mode uses the selected edge set. Face mode uses every unique edge of
   * the selected faces, matching Blender's face-selection bevel behavior. The
   * result is shared by validation, arming, and the width default so all three
   * paths cannot disagree.
   */
  private bevelTargetEdges(node: MeshNode): readonly number[] {
    if (this.selection.mode === 'edge') {
      return this.selection.values();
    }
    if (this.selection.mode === 'face' && this.selection.count > 0) {
      return faceBevelEdgeIndices(node.mesh, this.selection.values());
    }
    return [];
  }

  private canBevelSelection(): boolean {
    const node = this.getActiveNode();
    if (
      !node ||
      this.getActiveGroup() !== null ||
      node.reference ||
      node.shapeKeys.length > 0 ||
      node.motionTracked
    ) {
      return false;
    }
    const edges = this.bevelTargetEdges(node);
    if (edges.length === 0) {
      return false;
    }
    for (const edge of edges) {
      if (edge < 0 || edge >= node.mesh.edgeCount) {
        return false;
      }
      const halfEdge = node.mesh.edgeHalfEdge[edge];
      const twin = node.mesh.heTwin[halfEdge];
      if (
        twin < 0 ||
        node.mesh.heFace[halfEdge] < 0 ||
        node.mesh.heFace[twin] < 0
      ) {
        return false;
      }
      if (
        !this.isInteriorVertex(
          node.mesh,
          node.mesh.heOrigin[halfEdge]
        ) ||
        !this.isInteriorVertex(
          node.mesh,
          node.mesh.heOrigin[node.mesh.heNext[halfEdge]]
        )
      ) {
        return false;
      }
    }
    return true;
  }

  private meshActionAvailability(): Record<MeshActionKind, MeshActionAvailability> {
    const node = this.getActiveNode();
    const state = (kind: MeshActionKind, reason: string): MeshActionAvailability => {
      if (!node || this.getActiveGroup() !== null) {
        return { available: false, reason: 'Select a mesh object first.' };
      }
      const available = this.actionAvailable(kind, node);
      return { available, reason: available ? null : reason };
    };
    const count = this.selection.count;
    return {
      extrude: state(
        'extrude',
        this.selection.mode === 'edge'
          ? 'Select a face or boundary edge to extrude.'
          : 'Select one or more faces to extrude.'
      ),
      inset: state('inset', 'Select one or more faces to inset.'),
      bevel: state(
        'bevel',
        'Select interior manifold edges or faces with valid endpoints.'
      ),
      'loop-cut': state(
        'loop-cut',
        this.selection.mode === 'edge' && count > 0
          ? 'Loop Cut cannot run on this edge selection.'
          : 'Select an edge or edge loop.'
      ),
      'loop-slide': state('loop-slide', 'Select an edge loop.'),
      subdivide: state('subdivide', 'Select a mesh object.')
    };
  }

  private actionAvailable(kind: MeshActionKind, _node: MeshNode): boolean {
    if (this.getActiveGroup() !== null) {
      return false;
    }
    if (kind === 'bevel') {
      return this.canBevelSelection();
    }
    if (kind === 'loop-slide') {
      return this.activeLoopSlidePlan() !== null;
    }
    if (kind === 'subdivide') {
      return true;
    }
    if (this.selection.mode === 'face') {
      if (kind === 'extrude') {
        return this.selection.count > 0;
      }
      if (kind === 'inset') {
        return this.selection.count > 0;
      }
      return false;
    }
    if (this.selection.mode === 'edge') {
      if (kind === 'extrude') {
        return this.canExtrudeEdges();
      }
      if (kind === 'loop-cut') {
        return this.selection.count >= 1;
      }
    }
    return false;
  }

  /** Selected edge loop ready for a position-only slide. */
  private activeLoopSlidePlan(): EdgeLoopSlidePlan | null {
    if (this.getActiveGroup() !== null) {
      return null;
    }
    const node = this.getActiveNode();
    if (
      !node ||
      node.reference ||
      this.selection.mode !== 'edge' ||
      this.selection.count < 2
    ) {
      return null;
    }
    return edgeLoopSlidePlan(node.mesh, this.selection.values());
  }

  private defaultActionValue(kind: MeshActionKind): number {
    if (kind === 'extrude') {
      return 0.25;
    }
    if (kind === 'inset') {
      return 0.2;
    }
    if (kind === 'bevel') {
      return 0.1;
    }
    if (kind === 'loop-slide') {
      return 0.5;
    }
    return 0.5;
  }

  private actionSnapshot(): MeshActionSnapshot | null {
    if (this.actionDrag) {
      return {
        kind: this.actionDrag.kind,
        phase:
          this.actionDrag.pointerId === null ? 'adjusting' : 'dragging',
        value: this.actionDrag.value
      };
    }
    if (this.armedAction) {
      return {
        kind: this.armedAction,
        phase: 'armed',
        value: this.defaultActionValue(this.armedAction)
      };
    }
    return null;
  }

  private beginActionGesture(
    sample: PointerSample,
    node: MeshNode,
    pointerId: number | null = sample.pointerId
  ): boolean {
    const kind = this.armedAction;
    if (!kind) {
      return false;
    }
    let faceIndex: number | null = null;
    let edgeIndex: number | null = null;
    let slide: LoopSlideDrag | null = null;
    let selection: readonly number[] = [];
    let value = this.defaultActionValue(kind);

    if (kind === 'extrude') {
      if (
        (this.selection.mode === 'face' && this.selection.count > 0) ||
        (this.selection.mode === 'edge' && this.canExtrudeEdges())
      ) {
        selection = this.selection.values();
      } else {
        this.armedAction = null;
        this.publish();
        return false;
      }
    } else if (kind === 'inset') {
      if (this.selection.mode !== 'face' || this.selection.count === 0) {
        this.armedAction = null;
        this.publish();
        return false;
      }
      selection = this.selection.values();
      faceIndex = selection[0] ?? null;
    } else if (kind === 'bevel') {
      const targets = this.bevelTargetEdges(node);
      if (targets.length === 0) {
        this.armedAction = null;
        this.publish();
        return false;
      }
      selection = targets;
      let shortest = Infinity;
      for (const edge of selection) {
        const halfEdge = node.mesh.edgeHalfEdge[edge];
        const from = node.mesh.heOrigin[halfEdge];
        const to = node.mesh.heOrigin[node.mesh.heNext[halfEdge]];
        shortest = Math.min(
          shortest,
          Math.hypot(
            node.mesh.positions[to * 3] - node.mesh.positions[from * 3],
            node.mesh.positions[to * 3 + 1] - node.mesh.positions[from * 3 + 1],
            node.mesh.positions[to * 3 + 2] - node.mesh.positions[from * 3 + 2]
          )
        );
      }
      value = Math.max(0.001, Math.min(0.1, shortest * 0.1));
    } else if (kind === 'loop-cut') {
      if (this.selection.mode !== 'edge' || this.selection.count < 1) {
        this.armedAction = null;
        this.publish();
        return false;
      }
      selection = this.selection.values();
      edgeIndex = selection[0];
    } else {
      const plan = this.activeLoopSlidePlan();
      if (!plan) {
        this.armedAction = null;
        this.publish();
        return false;
      }
      selection = this.selection.values();
      slide = {
        plan,
        targets: null,
        directionX: 0,
        directionY: 0,
        length: 0,
        sign: 0
      };
      value = 0;
    }

    const direction =
      edgeIndex !== null
        ? this.screenEdgeDirection(node, node.mesh, edgeIndex)
        : { x: 0, y: -1, length: 200 };
    const drag: ActionDrag = {
      kind,
      node,
      pointerId,
      before: node.mesh,
      selection,
      selectionMode: this.selection.mode,
      startX: sample.clientX,
      startY: sample.clientY,
      startValue: value,
      faceIndex,
      edgeIndex,
      dragX: direction.x,
      dragY: direction.y,
      dragLength: direction.length,
      slide,
      bevelSegments: selection.length === 1 ? this.bevelSegments : 1,
      bevelProfile: this.bevelProfile,
      numeric: '',
      value
    };
    try {
      const preview = this.buildActionMesh(drag, value);
      this.armedAction = null;
      this.actionDrag = drag;
      node.setMesh(preview);
      this.updateActionPreviewLine(drag, preview);
      if (drag.kind !== 'loop-slide') {
        this.selection.clear();
      }
      this.projectError = null;
      this.syncScene();
      this.publish();
      return true;
    } catch (error) {
      this.armedAction = null;
      this.projectError = this.errorMessage(error);
      this.publish();
      return false;
    }
  }

  private buildActionMesh(
    drag: ActionDrag,
    value: number
  ): HalfEdgeMesh {
    if (drag.kind === 'extrude') {
      return drag.selectionMode === 'edge'
        ? extrudeSelectedEdges(drag.before, drag.selection, value)
        : extrudeSelectedFaces(drag.before, drag.selection, value);
    }
    if (drag.kind === 'inset') {
      const faces =
        drag.selection.length > 0
          ? drag.selection
          : drag.faceIndex === null
            ? []
            : [drag.faceIndex];
      if (faces.length === 0) {
        throw new Error('Inset requires a face selection.');
      }
      return insetSelectedFaces(drag.before, faces, value);
    }
    if (drag.kind === 'bevel') {
      return bevelEdges(drag.before, drag.selection, value, {
        segments: drag.bevelSegments,
        profile: drag.bevelProfile
      }).mesh;
    }
    if (drag.kind === 'loop-cut') {
      if (drag.edgeIndex === null) {
        throw new Error('Loop cut requires one edge.');
      }
      return loopCutFromEdge(drag.before, drag.edgeIndex, value);
    }
    if (drag.kind === 'loop-slide') {
      if (!drag.slide) {
        throw new Error('Loop slide has no selected loop.');
      }
      const targets = drag.slide.targets;
      if (!targets || targets.size === 0) {
        return drag.before;
      }
      const positions = drag.before.positions.slice();
      for (const vertex of drag.slide.plan.vertices) {
        const target = targets.get(vertex);
        if (target === undefined) {
          continue;
        }
        const from = vertex * 3;
        const to = target * 3;
        positions[from] =
          drag.before.positions[from] +
          (drag.before.positions[to] - drag.before.positions[from]) * value;
        positions[from + 1] =
          drag.before.positions[from + 1] +
          (drag.before.positions[to + 1] - drag.before.positions[from + 1]) * value;
        positions[from + 2] =
          drag.before.positions[from + 2] +
          (drag.before.positions[to + 2] - drag.before.positions[from + 2]) * value;
      }
      return drag.before.withPositions(positions);
    }
    throw new Error('Loop action requires one edge.');
  }

  /** Screen-space direction and length of one mesh edge. */
  private screenEdgeDirection(
    node: MeshNode,
    mesh: HalfEdgeMesh,
    edge: number
  ): { x: number; y: number; length: number } {
    const [from, to] = mesh.getEdgeVertices(edge);
    const parent = this.document.getGroup(node.parentId);
    const matrix = transformMatrix(
      worldTransformForNode(node.transform, parent?.transform ?? null)
    );
    const fromPoint = this.renderer.worldToClient(
      new Vector3(
        mesh.positions[from * 3],
        mesh.positions[from * 3 + 1],
        mesh.positions[from * 3 + 2]
      ).applyMatrix4(matrix)
    );
    const toPoint = this.renderer.worldToClient(
      new Vector3(
        mesh.positions[to * 3],
        mesh.positions[to * 3 + 1],
        mesh.positions[to * 3 + 2]
      ).applyMatrix4(matrix)
    );
    if (!fromPoint || !toPoint) {
      return { x: 0, y: -1, length: 200 };
    }
    const dx = toPoint.x - fromPoint.x;
    const dy = toPoint.y - fromPoint.y;
    const length = Math.hypot(dx, dy);
    if (length < 8) {
      return { x: 0, y: -1, length: 200 };
    }
    return { x: dx / length, y: dy / length, length };
  }

  /** One policy snapshot for every pointer-driven snap domain. */
  private get snapPolicy(): SnapPolicy {
    return new SnapPolicy({
      enabled: this.snapEnabled,
      worldStep: this.snapStep,
      uvStep: this.uvSnapStep,
      rotationStep: this.rotationSnapStep,
      scaleStep: this.scaleSnapStep
    });
  }

  /** Snap a world-space point used by camera, target, and light handles. */
  private snapWorldPoint(point: Vector3): Vector3 {
    const policy = this.snapPolicy;
    if (!policy.enabled) {
      return point;
    }
    const snapped = policy.worldPoint({ x: point.x, y: point.y, z: point.z });
    return new Vector3(snapped.x, snapped.y, snapped.z);
  }

  /** Snap a light direction in azimuth/elevation to the rotation increment. */
  private snapLightDirection(direction: Vector3): Vector3 {
    const policy = this.snapPolicy;
    if (!policy.enabled) {
      return direction;
    }
    const azimuth = Math.atan2(direction.y, direction.x);
    const elevation = Math.asin(
      Math.max(-1, Math.min(1, direction.z))
    );
    const nextAzimuth = policy.rotation(azimuth);
    const nextElevation = policy.rotation(elevation);
    return new Vector3(
      Math.cos(nextElevation) * Math.cos(nextAzimuth),
      Math.cos(nextElevation) * Math.sin(nextAzimuth),
      Math.sin(nextElevation)
    );
  }

  /** Apply grid/normalized snapping to a pointer-driven action amount. */
  private snapActionValue(
    kind: MeshActionKind,
    value: number,
    minimum: number,
    maximum: number
  ): number {
    const snapped = this.snapPolicy.action(kind, value);
    return Math.min(maximum, Math.max(minimum, snapped));
  }

  private updateActionPointer(sample: PointerSample): void {
    const drag = this.actionDrag;
    if (!drag || drag.pointerId !== sample.pointerId) {
      return;
    }
    if (drag.kind === 'loop-slide') {
      const previousSign = drag.slide?.sign ?? 0;
      const rawValue = this.updateLoopSlideValue(drag, sample);
      const value =
        rawValue === null
          ? null
          : this.snapActionValue('loop-slide', rawValue, 0, 0.95);
      if (
        value === null ||
        (Math.abs(value - drag.value) < 1e-6 &&
          previousSign === (drag.slide?.sign ?? 0))
      ) {
        return;
      }
      try {
        const preview = this.buildActionMesh(drag, value);
        drag.value = value;
        drag.node.setMesh(preview);
        this.updateActionPreviewLine(drag, preview);
        this.projectError = null;
        this.syncScene();
        this.publish();
      } catch (error) {
        this.projectError = this.errorMessage(error);
        this.publish();
      }
      return;
    }
    let value: number;
    let rawSign = 1;
    if (drag.kind === 'bevel') {
      const travel =
        drag.startY -
        sample.clientY +
        (sample.clientX - drag.startX) * 0.5;
      value = Math.min(4, Math.max(0.001, drag.startValue + travel * 0.002));
    } else if (drag.kind === 'loop-cut') {
      const projection =
        (sample.clientX - drag.startX) * drag.dragX +
        (sample.clientY - drag.startY) * drag.dragY;
      value = Math.min(
        0.95,
        Math.max(
          0.05,
          drag.startValue + projection / Math.max(16, drag.dragLength)
        )
      );
    } else {
      const travel =
        drag.startY -
        sample.clientY +
        (sample.clientX - drag.startX) * 0.5;
      if (drag.kind === 'extrude') {
        const raw = drag.startValue + travel * 0.005;
        rawSign = raw < 0 ? -1 : 1;
        const bounded = Math.min(8, Math.max(-8, raw));
        value =
          Math.abs(bounded) < 0.001
            ? raw < 0
              ? -0.001
              : 0.001
            : bounded;
      } else {
        value = Math.min(0.9, Math.max(0.01, drag.startValue + travel * 0.002));
      }
    }
    if (drag.kind === 'bevel') {
      value = this.snapActionValue('bevel', value, 0.001, 4);
    } else if (drag.kind === 'loop-cut') {
      value = this.snapActionValue('loop-cut', value, 0.05, 0.95);
    } else if (drag.kind === 'extrude') {
      value = this.snapActionValue('extrude', value, -8, 8);
      if (Math.abs(value) < 0.001) {
        value = rawSign < 0 ? -0.001 : 0.001;
      }
    } else {
      value = this.snapActionValue('inset', value, 0.01, 0.9);
    }
    if (Math.abs(value - drag.value) < 1e-6) {
      return;
    }
    try {
      const preview = this.buildActionMesh(drag, value);
      drag.value = value;
      drag.node.setMesh(preview);
      this.updateActionPreviewLine(drag, preview);
      this.projectError = null;
      this.syncScene();
      this.publish();
    } catch (error) {
      this.projectError = this.errorMessage(error);
      this.publish();
    }
  }

  /**
   * Bind a stable screen-space slide axis from the initial drag.
   *
   * The axis is derived from neighboring vertex candidates, so the loop
   * follows the geometry rather than a generic screen direction. Once bound,
   * signed projection along this axis decides which side of the loop slides.
   */
  private bindLoopSlideAxis(
    drag: ActionDrag,
    sample: PointerSample
  ): void {
    const slide = drag.slide;
    if (!slide || slide.length > 0) {
      return;
    }
    const dx = sample.clientX - drag.startX;
    const dy = sample.clientY - drag.startY;
    if (Math.hypot(dx, dy) < 3) {
      return;
    }
    const node = drag.node;
    const parent = this.document.getGroup(node.parentId);
    const matrix = transformMatrix(
      worldTransformForNode(node.transform, parent?.transform ?? null)
    );
    let sumX = 0;
    let sumY = 0;
    let sumLength = 0;
    let sampled = 0;
    for (const vertex of slide.plan.vertices) {
      const base = new Vector3(
        drag.before.positions[vertex * 3],
        drag.before.positions[vertex * 3 + 1],
        drag.before.positions[vertex * 3 + 2]
      ).applyMatrix4(matrix);
      const baseScreen = this.renderer.worldToClient(base);
      if (!baseScreen) {
        continue;
      }
      const candidates = slide.plan.candidates.get(vertex) ?? [];
      let bestX = 0;
      let bestY = 0;
      let bestScore = -Infinity;
      for (const candidate of candidates) {
        const screen = this.renderer.worldToClient(
          new Vector3(
            drag.before.positions[candidate * 3],
            drag.before.positions[candidate * 3 + 1],
            drag.before.positions[candidate * 3 + 2]
          ).applyMatrix4(matrix)
        );
        if (!screen) {
          continue;
        }
        const vx = screen.x - baseScreen.x;
        const vy = screen.y - baseScreen.y;
        const length = Math.hypot(vx, vy);
        if (length < 1e-4) {
          continue;
        }
        const score = (vx * dx + vy * dy) / length;
        if (score > bestScore) {
          bestScore = score;
          bestX = vx;
          bestY = vy;
        }
      }
      if (bestScore !== -Infinity) {
        sumX += bestX;
        sumY += bestY;
        sumLength += Math.hypot(bestX, bestY);
        sampled += 1;
      }
    }
    const axisLength = Math.hypot(sumX, sumY);
    if (axisLength > 1e-4) {
      slide.directionX = sumX / axisLength;
      slide.directionY = sumY / axisLength;
    } else if (Math.hypot(dx, dy) > 1e-4) {
      slide.directionX = dx / Math.hypot(dx, dy);
      slide.directionY = dy / Math.hypot(dx, dy);
    }
    slide.length = sampled > 0 ? Math.max(24, sumLength / sampled) : 120;
  }

  /**
   * Choose the candidate side for the current signed pointer projection.
   *
   * A negative projection selects the opposite side of the loop and returns
   * the loop toward its original position, allowing a bidirectional slide.
   */
  private updateLoopSlideValue(
    drag: ActionDrag,
    sample: PointerSample
  ): number | null {
    const slide = drag.slide;
    if (!slide) {
      return null;
    }
    this.bindLoopSlideAxis(drag, sample);
    if (slide.length <= 0) {
      return null;
    }
    const dx = sample.clientX - drag.startX;
    const dy = sample.clientY - drag.startY;
    const projection =
      dx * slide.directionX + dy * slide.directionY;
    const amount = Math.min(
      0.95,
      Math.max(0, Math.abs(projection) / Math.max(24, slide.length))
    );
    if (amount <= 0.001) {
      slide.targets = null;
      slide.sign = 0;
      return 0;
    }

    const sign = projection >= 0 ? 1 : -1;
    const axisX = slide.directionX * sign;
    const axisY = slide.directionY * sign;
    const node = drag.node;
    const parent = this.document.getGroup(node.parentId);
    const matrix = transformMatrix(
      worldTransformForNode(node.transform, parent?.transform ?? null)
    );
    const targets = new Map<number, number>();
    for (const vertex of slide.plan.vertices) {
      const base = new Vector3(
        drag.before.positions[vertex * 3],
        drag.before.positions[vertex * 3 + 1],
        drag.before.positions[vertex * 3 + 2]
      ).applyMatrix4(matrix);
      const baseScreen = this.renderer.worldToClient(base);
      if (!baseScreen) {
        continue;
      }
      const candidates = slide.plan.candidates.get(vertex) ?? [];
      let best: number | null = null;
      let bestScore = -Infinity;
      for (const candidate of candidates) {
        const screen = this.renderer.worldToClient(
          new Vector3(
            drag.before.positions[candidate * 3],
            drag.before.positions[candidate * 3 + 1],
            drag.before.positions[candidate * 3 + 2]
          ).applyMatrix4(matrix)
        );
        if (!screen) {
          continue;
        }
        const vx = screen.x - baseScreen.x;
        const vy = screen.y - baseScreen.y;
        const length = Math.hypot(vx, vy);
        if (length < 1e-4) {
          continue;
        }
        const score = (vx * axisX + vy * axisY) / length;
        if (score > bestScore || (score === bestScore && candidate < (best ?? Infinity))) {
          best = candidate;
          bestScore = score;
        }
      }
      if (best !== null) {
        targets.set(vertex, best);
      }
    }
    if (targets.size !== slide.plan.vertices.length) {
      slide.targets = null;
      return 0;
    }
    slide.targets = targets;
    slide.sign = sign;
    return amount;
  }

  private updateActionPreviewLine(
    drag: ActionDrag,
    preview: HalfEdgeMesh
  ): void {
    if (drag.kind !== 'loop-cut' || drag.node.getEvaluatedMesh().modifiersActive) {
      this.renderer.setActionPreviewLine(null);
      return;
    }
    const source = drag.before;
    if (!source) {
      this.renderer.setActionPreviewLine(null);
      return;
    }
    const positions = this.loopCutPreviewLine(source, preview);
    this.renderer.setActionPreviewLine(
      positions.length > 0 ? positions : null
    );
  }

  private loopCutPreviewLine(
    source: HalfEdgeMesh,
    after: HalfEdgeMesh
  ): Float32Array {
    const key = (mesh: HalfEdgeMesh, vertex: number): string => {
      const offset = vertex * 3;
      return `${Math.fround(mesh.positions[offset])}|${Math.fround(
        mesh.positions[offset + 1]
      )}|${Math.fround(mesh.positions[offset + 2])}`;
    };
    const sourcePositions = new Set<string>();
    for (let vertex = 0; vertex < source.vertexCount; vertex += 1) {
      sourcePositions.add(key(source, vertex));
    }
    const newVertices = new Set<number>();
    for (let vertex = 0; vertex < after.vertexCount; vertex += 1) {
      if (!sourcePositions.has(key(after, vertex))) {
        newVertices.add(vertex);
      }
    }
    const positions: number[] = [];
    for (let edge = 0; edge < after.edgeCount; edge += 1) {
      const halfEdge = after.edgeHalfEdge[edge];
      const from = after.heOrigin[halfEdge];
      const to = after.heOrigin[after.heNext[halfEdge]];
      if (!newVertices.has(from) || !newVertices.has(to)) {
        continue;
      }
      const fromOffset = from * 3;
      const toOffset = to * 3;
      positions.push(
        after.positions[fromOffset],
        after.positions[fromOffset + 1],
        after.positions[fromOffset + 2],
        after.positions[toOffset],
        after.positions[toOffset + 1],
        after.positions[toOffset + 2]
      );
    }
    return new Float32Array(positions);
  }

  private finishActionGesture(): void {
    const drag = this.actionDrag;
    if (!drag) {
      return;
    }
    this.actionDrag = null;
    this.armedAction = null;
    this.renderer.setActionPreviewLine(null);
    const after = drag.node.mesh;

    if (drag.kind === 'loop-slide') {
      const plan = drag.slide?.plan;
      const targets = drag.slide?.targets;
      if (!plan || !targets) {
        drag.node.setMesh(drag.before);
        this.selection.setValues(drag.selection);
        this.syncScene();
        this.publish();
        return;
      }
      const beforePositions = plan.vertices.map((vertex) =>
        drag.before.getVertexPosition(vertex)
      );
      const afterPositions = plan.vertices.map((vertex) =>
        after.getVertexPosition(vertex)
      );
      const changed = afterPositions.some((position, index) =>
        position.some(
          (value, component) =>
            Math.abs(value - beforePositions[index][component]) > 1e-7
        )
      );
      if (changed) {
        this.history.execute(
          new TransformVerticesCommand(
            after,
            plan.vertices,
            beforePositions,
            afterPositions,
            drag.node.id,
            'Loop slide',
            drag.node
          )
        );
      }
      this.selection.setValues(drag.selection);
      this.syncScene();
      this.publish();
      return;
    }

    const label =
      drag.kind === 'extrude'
        ? drag.selection.length === 1
          ? drag.selectionMode === 'edge'
            ? 'Extrude 1 edge'
            : 'Extrude 1 face'
          : drag.selectionMode === 'edge'
            ? `Extrude ${drag.selection.length} edges`
            : `Extrude ${drag.selection.length} faces`
        : drag.kind === 'inset'
          ? 'Inset face'
          : drag.kind === 'bevel'
            ? drag.selection.length === 1
              ? 'Bevel edge'
              : `Bevel ${drag.selection.length} edges`
            : 'Loop cut';
    const capFaces =
      drag.kind === 'extrude' && drag.selectionMode === 'face'
        ? Array.from(
            { length: drag.selection.length },
            (_, index) => drag.before.faceCount - drag.selection.length + index
          )
        : null;
    const bevelFaces =
      drag.kind === 'bevel'
        ? bevelEdges(drag.before, drag.selection, drag.value, {
            segments: drag.bevelSegments,
            profile: drag.bevelProfile
          }).faces
        : null;
    this.selection.clear();
    const loopTransition: ReplaceMeshLoopTransition | null =
      drag.kind === 'loop-cut' && drag.edgeIndex !== null
        ? {
            before: this.loopContext(),
            after: {
              nodeId: drag.node.id,
              edge: drag.edgeIndex,
              baseMesh: drag.before,
              t: drag.value
            }
          }
        : null;
    this.history.execute(
      new ReplaceMeshCommand(
        drag.node,
        drag.before,
        after,
        label,
        loopTransition
      )
    );
    if (drag.kind === 'loop-cut') {
      const loop = this.newLoopEdges(drag.before, after);
      if (loop.length > 0) {
        this.selection.setValues(loop);
        this.syncScene();
        this.publish();
      }
    } else if (capFaces) {
      this.selection.setContext(drag.node.id, 'face');
      this.selection.setValues(capFaces);
      this.selectUvCornersForFaces(drag.node, capFaces);
      this.syncScene();
      this.publish();
    } else if (bevelFaces && bevelFaces.length > 0) {
      this.selection.setContext(drag.node.id, 'face');
      this.selection.setValues(bevelFaces);
      this.selectUvCornersForFaces(drag.node, bevelFaces);
      this.syncScene();
      this.publish();
    }
  }

  /** Edges whose endpoints were created by the latest topology replacement. */
  private newLoopEdges(
    source: HalfEdgeMesh,
    after: HalfEdgeMesh
  ): number[] {
    const key = (mesh: HalfEdgeMesh, vertex: number): string => {
      const offset = vertex * 3;
      return `${Math.fround(mesh.positions[offset])}|${Math.fround(
        mesh.positions[offset + 1]
      )}|${Math.fround(mesh.positions[offset + 2])}`;
    };
    const sourcePositions = new Set<string>();
    for (let vertex = 0; vertex < source.vertexCount; vertex += 1) {
      sourcePositions.add(key(source, vertex));
    }
    const newVertices = new Set<number>();
    for (let vertex = 0; vertex < after.vertexCount; vertex += 1) {
      if (!sourcePositions.has(key(after, vertex))) {
        newVertices.add(vertex);
      }
    }
    const edges: number[] = [];
    for (let edge = 0; edge < after.edgeCount; edge += 1) {
      const halfEdge = after.edgeHalfEdge[edge];
      const from = after.heOrigin[halfEdge];
      const to = after.heOrigin[after.heNext[halfEdge]];
      if (newVertices.has(from) && newVertices.has(to)) {
        edges.push(edge);
      }
    }
    return edges;
  }

  private cancelActionGesture(): void {
    const drag = this.actionDrag;
    if (!drag) {
      return;
    }
    this.actionDrag = null;
    this.armedAction = null;
    this.renderer.setActionPreviewLine(null);
    drag.node.setMesh(drag.before);
    this.selection.setValues(drag.selection);
    this.syncScene();
    this.publish();
  }

  /** Apply a parameterized Subdivide from the mesh action dialog. */
  subdivide(cuts: number, smoothness: number): void {
    this.subdivideActiveMesh(cuts, smoothness);
  }

  /**
   * Split selected edges with an optional cut count and curvature blend.
   *
   * Face selection subdivides every included edge, edge selection subdivides
   * only those edges, vertex selection subdivides incident edges, and no
   * selection splits every edge. Child faces of a face selection stay selected.
   */
  private subdivideActiveMesh(cuts: number, smoothness: number): void {
    const node = this.getActiveNode();
    if (
      !node ||
      node.reference ||
      this.getActiveGroup() !== null ||
      this.meshPoseEdit ||
      this.drag ||
      this.gizmoDrag ||
      this.modalTransform ||
      this.actionDrag
    ) {
      return;
    }
    try {
      let selectedFaces: Set<number> | undefined;
      let selectedEdges: Set<number> | undefined;
      if (this.selection.mode === 'face' && this.selection.count > 0) {
        selectedFaces = new Set(
          this.selection
            .values()
            .filter(
              (face) =>
                Number.isInteger(face) &&
                face >= 0 &&
                face < node.mesh.faceCount
            )
        );
        selectedEdges = new Set(
          faceBevelEdgeIndices(node.mesh, [...selectedFaces])
        );
      } else if (this.selection.mode === 'edge' && this.selection.count > 0) {
        selectedEdges = new Set(
          this.selection
            .values()
            .filter(
              (edge) =>
                Number.isInteger(edge) &&
                edge >= 0 &&
                edge < node.mesh.edgeCount
            )
        );
      } else if (
        this.selection.mode === 'vertex' &&
        this.selection.count > 0
      ) {
        const vertices = new Set(this.selection.values());
        selectedEdges = new Set<number>();
        for (let edge = 0; edge < node.mesh.edgeCount; edge += 1) {
          const halfEdge = node.mesh.edgeHalfEdge[edge];
          if (halfEdge < 0) {
            continue;
          }
          const from = node.mesh.heOrigin[halfEdge];
          const to = node.mesh.heOrigin[node.mesh.heNext[halfEdge]];
          if (vertices.has(from) || vertices.has(to)) {
            selectedEdges.add(edge);
          }
        }
      }
      if (selectedEdges && selectedEdges.size === 0) {
        this.notify(
          'warning',
          'Subdivide unavailable',
          'Select at least one face, edge, or vertex with connected geometry.'
        );
        return;
      }
      const detailed = subdivideMeshDetailed(node.mesh, {
        faces: selectedFaces,
        edges: selectedEdges,
        cuts,
        smoothness
      });
      const after = detailed.mesh;
      const before = node.mesh;
      this.selection.clear();
      this.history.execute(
        new ReplaceMeshCommand(node, before, after, 'Subdivide mesh')
      );
      if (detailed.faces.length > 0) {
        this.selection.setContext(node.id, 'face');
        this.selection.setValues([...detailed.faces]);
        this.selectUvCornersForFaces(node, detailed.faces);
      }
      this.syncScene();
      this.publish();
      this.notify(
        'success',
        'Mesh subdivided',
        `${after.faceCount} faces created from ${before.faceCount}${
          cuts > 1 ? ` · ${cuts} cuts` : ''
        }${smoothness > 0 ? ` · ${Math.round(smoothness * 100)}% smooth` : ''}.`
      );
    } catch (error) {
      this.projectError = this.errorMessage(error);
      this.publish();
    }
  }

  /** Weld the selected vertices to their centroid. */
  mergeSelectedVertices(): void {
    const node = this.getActiveNode();
    if (
      !node ||
      this.selection.mode !== 'vertex' ||
      this.selection.count < 2
    ) {
      return;
    }
    const indices = this.selection.values();
    try {
      const after = mergeSelectedVertices(node.mesh, indices);
      const command = new ReplaceMeshCommand(
        node,
        node.mesh,
        after,
        `Merge ${indices.length} vertices`
      );
      this.selection.clear();
      this.history.execute(command);
    } catch (error) {
      this.projectError = this.errorMessage(error);
      this.publish();
    }
  }

  /** Dissolve the current selection, merging its surrounding faces. */
  dissolveSelection(): void {
    const node = this.getActiveNode();
    if (
      !workspaceCan(this.workspace, 'editTopology') ||
      !node ||
      node.reference ||
      this.getActiveGroup() !== null
    ) {
      return;
    }
    if (this.selection.count === 0) {
      this.projectError = 'Dissolve requires selected geometry.';
      this.publish();
      return;
    }
    const indices = this.selection.values();
    this.projectError = null;
    try {
      const mode = this.selection.mode;
      const result =
        mode === 'vertex'
          ? dissolveSelectedVertices(node.mesh, indices)
          : mode === 'edge'
            ? dissolveSelectedEdges(node.mesh, indices)
            : dissolveSelectedFaces(node.mesh, indices);
      const label =
        mode === 'vertex'
          ? 'Dissolve vertices'
          : mode === 'edge'
            ? 'Dissolve edges'
            : 'Dissolve faces';
      this.selection.clear();
      this.history.execute(
        new ReplaceMeshCommand(node, node.mesh, result.mesh, label)
      );
      this.selection.setContext(node.id, 'face');
      this.selection.setValues(result.faces);
      this.selectUvCornersForFaces(node, result.faces);
      this.syncScene();
      this.publish();
    } catch (error) {
      this.projectError = this.errorMessage(error);
      this.publish();
    }
  }

  /** Fill every boundary loop touched by the selected rim edges. */
  fillSelectedBoundaryLoops(): void {
    const node = this.getActiveNode();
    if (
      !workspaceCan(this.workspace, 'editTopology') ||
      !node ||
      node.reference ||
      this.getActiveGroup() !== null
    ) {
      return;
    }
    if (this.selection.mode !== 'edge' || this.selection.count === 0) {
      this.projectError = 'Fill requires a boundary edge selection.';
      this.publish();
      return;
    }
    const indices = this.selection.values();
    this.projectError = null;
    try {
      const filled = fillBoundaryLoops(node.mesh, indices);
      const label =
        filled.faces.length === 1
          ? 'Fill boundary'
          : `Fill ${filled.faces.length} boundaries`;
      this.selection.clear();
      this.history.execute(
        new ReplaceMeshCommand(node, node.mesh, filled.mesh, label)
      );
      this.selection.setContext(node.id, 'face');
      this.selection.setValues(filled.faces);
      this.selectUvCornersForFaces(node, filled.faces);
      this.syncScene();
      this.publish();
    } catch (error) {
      this.projectError = this.errorMessage(error);
      this.publish();
    }
  }

  /** Triangulate every boundary loop touched by selected rim edges. */
  triangulateSelectedBoundaryLoops(): void {
    const node = this.getActiveNode();
    if (
      !workspaceCan(this.workspace, 'editTopology') ||
      !node ||
      node.reference ||
      this.getActiveGroup() !== null
    ) {
      return;
    }
    if (this.selection.mode !== 'edge' || this.selection.count === 0) {
      this.projectError = 'Tri Fill requires a boundary edge selection.';
      this.publish();
      return;
    }
    const indices = this.selection.values();
    this.projectError = null;
    try {
      const filled = triangulatedFillBoundary(node.mesh, indices);
      this.selection.clear();
      this.history.execute(
        new ReplaceMeshCommand(
          node,
          node.mesh,
          filled.mesh,
          filled.faces.length === 1
            ? 'Triangulate fill'
            : `Triangulate ${filled.faces.length} faces`
        )
      );
      this.selection.setContext(node.id, 'face');
      this.selection.setValues(filled.faces);
      this.selectUvCornersForFaces(node, filled.faces);
      this.syncScene();
      this.publish();
    } catch (error) {
      this.projectError = this.errorMessage(error);
      this.publish();
    }
  }

  /** Grid-fill a four-sided boundary loop with quads. */
  gridFillSelectedBoundaryLoop(): void {
    const node = this.getActiveNode();
    if (
      !workspaceCan(this.workspace, 'editTopology') ||
      !node ||
      node.reference ||
      this.getActiveGroup() !== null
    ) {
      return;
    }
    if (this.selection.mode !== 'edge' || this.selection.count === 0) {
      this.projectError = 'Grid Fill requires a boundary edge selection.';
      this.publish();
      return;
    }
    const indices = this.selection.values();
    this.projectError = null;
    try {
      const filled = gridFillBoundary(node.mesh, indices);
      this.selection.clear();
      this.history.execute(
        new ReplaceMeshCommand(
          node,
          node.mesh,
          filled.mesh,
          filled.faces.length === 1 ? 'Grid fill' : `Grid fill ${filled.faces.length} faces`
        )
      );
      this.selection.setContext(node.id, 'face');
      this.selection.setValues(filled.faces);
      this.selectUvCornersForFaces(node, filled.faces);
      this.syncScene();
      this.publish();
    } catch (error) {
      this.projectError = this.errorMessage(error);
      this.publish();
    }
  }

  /** Bridge two selected boundary edges with one new quad. */
  bridgeSelectedEdges(): void {
    const node = this.getActiveNode();
    if (
      !node ||
      this.selection.mode !== 'edge' ||
      this.selection.count < 2
    ) {
      return;
    }
    const indices = this.selection.values();
    try {
      const after = bridgeSelectedEdges(node.mesh, indices);
      const command = new ReplaceMeshCommand(
        node,
        node.mesh,
        after,
        'Bridge 2 edges'
      );
      this.selection.clear();
      this.history.execute(command);
    } catch (error) {
      this.projectError = this.errorMessage(error);
      this.publish();
    }
  }

  snapView(axis: AxisName, sign: 1 | -1): void {
    this.renderer.viewAxis(axis, sign);
  }

  resetView(): void {
    this.renderer.resetOrientation();
  }

  frameSelection(): void {
    this.renderer.frameActiveNode();
  }

  undo(): void {
    if (this.shapeEdit || this.meshPoseEdit) {
      return;
    }
    if (this.drag || this.gizmoDrag) {
      this.cancelToolPointer();
      return;
    }
    this.history.undo();
  }

  redo(): void {
    if (this.shapeEdit || this.meshPoseEdit) {
      return;
    }
    if (this.drag || this.gizmoDrag) {
      this.cancelToolPointer();
      return;
    }
    this.history.redo();
  }

  /** Load the autosave checkpoint plus its deltas. */
  async recoverAutosave(): Promise<void> {
    if (!this.pendingRecovery || this.fileBusy) {
      return;
    }
    this.fileBusy = true;
    this.projectError = null;
    this.publish();
    try {
      const decoded = decodeLpoly(this.pendingRecovery.checkpoint);
      for (const patch of this.pendingRecovery.deltas) {
        applyJournalPatch(decoded.document, patch);
      }
      this.applyLoadedDocument(decoded, 'Recovered project');
      await this.applyProjectTextures(decoded);
      this.recovered = true;
      this.recoveryAvailable = false;
      this.recoveryUpdatedAt = null;
      this.pendingRecovery = null;
      const checkpoint = await this.makeCheckpoint();
      await this.autosave.start(checkpoint.bytes, checkpoint.settings, true);
      this.notify('success', 'Project recovered', this.projectName);
    } catch (error) {
      const message = this.errorMessage(error);
      this.projectError = message;
      this.notify('error', 'Recovery failed', message);
    } finally {
      this.fileBusy = false;
      this.publish();
    }
  }

  /** Discard autosaved work and begin a fresh autosave baseline. */
  async discardRecovery(): Promise<void> {
    if (this.fileBusy) {
      return;
    }
    this.fileBusy = true;
    this.projectError = null;
    this.publish();
    try {
      this.pendingRecovery = null;
      this.recoveryAvailable = false;
      this.recoveryUpdatedAt = null;
      this.recovered = false;
      await this.autosave.clear();
      const checkpoint = await this.makeCheckpoint();
      await this.autosave.start(checkpoint.bytes, checkpoint.settings);
    } catch (error) {
      this.projectError = this.errorMessage(error);
    } finally {
      this.fileBusy = false;
      this.publish();
    }
  }

  /** Encode and save the current project through the platform adapter. */
  /** Enable or pause background autosave without affecting manual saves. */
  setAutosaveEnabled(enabled: boolean): void {
    if (this.autosaveEnabled === enabled) {
      return;
    }
    this.autosaveEnabled = enabled;
    this.autosaveError = null;
    try {
      window.localStorage.setItem(AUTOSAVE_ENABLED_KEY, String(enabled));
    } catch {
      // UI preference only; autosave still works for this session.
    }
    this.autosave.setUserEnabled(enabled);
    if (!enabled) {
      this.autosaveStatus = 'unavailable';
    }
    this.publish();
  }

  async saveProject(): Promise<void> {
    if (this.meshPoseEdit) {
      this.notify(
        'warning',
        'Finish or cancel the mesh pose',
        'The temporary pose cannot be saved as the base mesh.'
      );
      return;
    }
    if (this.fileBusy) {
      return;
    }
    if (this.shapeEdit) {
      this.projectError = 'Finish or cancel shape editing before saving.';
      this.publish();
      return;
    }
    if (this.recoveryAvailable) {
      this.projectError = 'Recover or discard the available autosave before saving.';
      this.publish();
      return;
    }
    this.fileBusy = true;
    this.projectError = null;
    this.publish();
    try {
      const checkpoint = await this.makeCheckpoint();
      const saved = await saveProjectFile(
        checkpoint.bytes,
        `${this.projectName}.${PROJECT_EXTENSION}`
      );
      if (saved) {
        this.recovered = false;
        this.projectName = this.projectName || 'Untitled';
        // The file write is the save result. Restarting the local autosave
        // journal is a separate best-effort step: native document pickers and
        // iOS share sheets can suspend IndexedDB work while the user returns
        // to the app, and that must not turn a successful write into an error.
        this.notify(
          'success',
          hasNativeProjectFiles() ? 'Project saved' : 'Project downloaded',
          `${this.projectName}.${PROJECT_EXTENSION}`
        );
        void this.restartAutosaveAfterSave(checkpoint);
      }
    } catch (error) {
      const message = this.errorMessage(error);
      this.projectError = message;
      this.notify('error', 'Save failed', message);
    } finally {
      this.fileBusy = false;
      this.publish();
    }
  }

  /**
   * Restart the autosave journal after a successful manual save without
   * changing the file-save result. Failures remain visible in autosave status.
   */
  private async restartAutosaveAfterSave(checkpoint: {
    bytes: Uint8Array;
    settings: ProjectSettings;
  }): Promise<void> {
    try {
      await this.autosave.clear();
      await this.autosave.start(checkpoint.bytes, checkpoint.settings);
    } catch (error) {
      this.autosaveError = this.errorMessage(error);
      this.autosaveStatus = 'error';
      this.publish();
    }
  }

  /** Open a project through the platform adapter, replacing the scene on success. */
  async openProject(): Promise<void> {
    if (this.meshPoseEdit) {
      this.notify(
        'warning',
        'Finish or cancel the mesh pose',
        'Close the temporary pose before opening another project.'
      );
      return;
    }
    if (this.fileBusy) {
      return;
    }
    if (this.shapeEdit) {
      this.projectError = 'Finish or cancel shape editing before opening another project.';
      this.publish();
      return;
    }
    if (this.recoveryAvailable) {
      this.projectError = 'Recover or discard the available autosave before opening another project.';
      this.publish();
      return;
    }
    this.fileBusy = true;
    this.projectError = null;
    this.publish();
    try {
      const file = await openProjectFile();
      if (!file) {
        return;
      }
      const decoded = decodeLpoly(file.bytes);
      const name = file.name.replace(/\.(lpoli|lpoly)$/i, '') || 'Untitled';
      this.applyLoadedDocument(decoded, name);
      await this.applyProjectTextures(decoded);
      this.recovered = false;
      this.recoveryAvailable = false;
      this.recoveryUpdatedAt = null;
      this.pendingRecovery = null;
      await this.autosave.clear();
      const currentSettings = this.getSettings();
      // A current-format file already encodes the state we just loaded. Use
      // its bytes as the autosave baseline instead of re-encoding every layer;
      // older formats can migrate while decoding, so they take the full path.
      const checkpoint =
        canReuseLpolyAsCheckpoint(file.bytes) &&
        projectSettingsMatch(decoded.settings, currentSettings)
          ? { bytes: file.bytes, settings: currentSettings }
          : await this.makeCheckpoint();
      await this.autosave.start(checkpoint.bytes, checkpoint.settings);
      this.notify('success', 'Project opened', name);
    } catch (error) {
      const message = this.errorMessage(error);
      this.projectError = message;
      this.notify('error', 'Open failed', message);
    } finally {
      this.fileBusy = false;
      this.publish();
    }
  }

  /** Dismiss the last project-level error shown in the UI. */
  dismissProjectError(): void {
    this.projectError = null;
    this.publish();
  }

  /** Add a transient notification; the newest few remain visible. */
  notify(
    kind: ToastKind,
    message: string,
    detail?: string,
    timeoutMs = kind === 'error' ? 7000 : 4200
  ): void {
    if (kind === 'error') {
      // The toast carries the same failure; do not leave a duplicate
      // persistent project-error card behind when it expires.
      this.projectError = null;
    }
    const id = `toast-${++this.toastSequence}`;
    this.toasts = [...this.toasts, { id, kind, message, detail }].slice(-4);
    const timer = window.setTimeout(() => this.dismissToast(id), timeoutMs);
    this.toastTimers.set(id, timer);
    this.toastDeadlines.set(id, Date.now() + timeoutMs);
    this.publish();
  }

  /** Remove transient notifications whose deadline passed while suspended. */
  private pruneExpiredToasts(): void {
    const now = Date.now();
    const expired = [...this.toastDeadlines.entries()]
      .filter(([, deadline]) => deadline <= now)
      .map(([id]) => id);
    if (expired.length === 0) {
      return;
    }
    for (const id of expired) {
      const timer = this.toastTimers.get(id);
      if (timer !== undefined) {
        window.clearTimeout(timer);
        this.toastTimers.delete(id);
      }
      this.toastDeadlines.delete(id);
    }
    const expiredIds = new Set(expired);
    this.toasts = this.toasts.filter((toast) => !expiredIds.has(toast.id));
    this.publish();
  }

  /** Dismiss one transient notification. */
  dismissToast(id: string): void {
    const timer = this.toastTimers.get(id);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      this.toastTimers.delete(id);
    }
    this.toastDeadlines.delete(id);
    if (!this.toasts.some((toast) => toast.id === id)) {
      return;
    }
    this.toasts = this.toasts.filter((toast) => toast.id !== id);
    this.publish();
  }

  /** Return the viewport render count for development idle-loop checks. */
  getRenderCount(): number {
    return this.renderer.getRenderCount();
  }

  /** Remove all listeners and GPU resources. */
  dispose(): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    this.disposePaintSelection();
    this.clearPaintCloneSource(false);
    if (this.imagePlacement) {
      this.imagePlacement.bitmap.close();
      this.imagePlacement = null;
    }
    this.unsubscribeHistory();
    for (const timer of this.toastTimers.values()) {
      window.clearTimeout(timer);
    }
    this.toastTimers.clear();
    this.toastDeadlines.clear();
    this.input.dispose();
    this.history.dispose();
    this.autosave.dispose();
    this.renderer.dispose();
    this.textureLibrary.dispose();
    this.stopClipAudio();
    this.audioBuffers.clear();
    void this.audioContext?.close();
    this.audioContext = null;
    this.renderPreviewSource = null;
  }

  private getActiveNode(): MeshNode | null {
    return this.document.getNode(this.activeNodeId) ?? null;
  }

  private getActiveGroup(): SceneGroup | null {
    return this.document.getGroup(this.activeGroupId) ?? null;
  }

  private getActiveLight(): import('../scene/SceneLight').SceneLight | null {
    return this.document.getLight(this.activeLightId) ?? null;
  }

  private tapSelect(
    clientX: number,
    clientY: number,
    additive = false
  ): void {
    const before = this.captureSelection();
    if (this.resolvePendingElementClick()) {
      this.recordSelection(before, 'Select element');
      return;
    }
    // A touch down on a topology handle selects immediately. Do not duplicate
    // that selection when the same gesture resolves as a tap.
    if (this.pointerSelectionHit) {
      this.pointerSelectionHit = false;
      return;
    }
    if (this.workspace === 'light') {
      const lightId = this.renderer.pickLight(clientX, clientY);
      if (lightId) {
        this.selectLight(lightId);
        return;
      }
    }
    const rigHit = this.renderer.pickRigNode(clientX, clientY);
    if (rigHit) {
      const staticHit = this.renderer.pickFaceAcrossScene(clientX, clientY);
      if (!staticHit || rigHit.distance < staticHit.distance) {
        this.selectNode(rigHit.nodeId, additive);
        return;
      }
    }
    const node = this.getActiveNode();
    if (!node || node.reference) {
      return;
    }
    this.selectEvaluatedElementAt(
      clientX,
      clientY,
      additive ? 'add' : this.selectionCombineMode,
      node
    );
    this.recordSelection(before, 'Select element');
  }

  /**
   * Resolve a Pencil tap after its editing gesture ends.
   *
   * Pencil immediately selects handles, so only a tap that did not hit
   * anything may clear the selection. Paint, annotate, light, and render
   * workspaces are never selection gestures.
   */
  private finishPenClick(): void {
    const before = this.captureSelection();
    if (this.resolvePendingElementClick()) {
      this.recordSelection(before, 'Select element');
      return;
    }
    if (this.pointerSelectionHit) {
      this.pointerSelectionHit = false;
      return;
    }
    if (
      this.workspace === 'paint' ||
      this.workspace === 'light' ||
      this.workspace === 'render' ||
      this.annotationMode ||
      this.selection.count === 0
    ) {
      return;
    }
    const node = this.getActiveNode();
    if (!node) {
      return;
    }
    this.selection.clear();
    this.syncScene();
    this.publish();
    this.recordSelection(before, 'Clear selection');
  }

  /**
   * Resolve a camera release that did not move.
   *
   * Edge/face picks are deferred until release so an orbit cannot change the
   * selection. Only a deliberate empty LMB/touch click may clear; MMB, Alt, and
   * touch navigation never reach this path with selectOnClick enabled.
   */
  finishOrbitClick(
    moved: boolean,
    additive: boolean,
    selectOnClick: boolean,
    clientX: number,
    clientY: number
  ): void {
    if (moved || !selectOnClick) {
      this.pendingElementClick = null;
      return;
    }
    this.tapSelect(clientX, clientY, additive);
  }

  /** Pick the base element index for the current selection mode. */
  private pickBaseSelection(
    sample: PointerSample,
    node: MeshNode
  ): number | null {
    const evaluated = this.displayEvaluation(node);
    if (this.selection.mode === 'edge') {
      const evaluatedIndex = this.renderer.pickEdge(
        sample.clientX,
        sample.clientY
      );
      return evaluatedIndex === null
        ? null
        : (evaluated.provenance?.edgeBase[evaluatedIndex] ?? evaluatedIndex);
    }
    if (this.selection.mode === 'face') {
      const evaluatedIndex = this.renderer.pickFace(
        sample.clientX,
        sample.clientY
      );
      return evaluatedIndex === null
        ? null
        : (evaluated.provenance?.faceBase[evaluatedIndex] ?? evaluatedIndex);
    }
    const evaluatedIndex = this.renderer.pickVertex(
      sample.clientX,
      sample.clientY
    );
    return evaluatedIndex === null
      ? null
      : (evaluated.provenance?.vertexBase[evaluatedIndex] ?? evaluatedIndex);
  }

  /** Resolve a deferred selected-element click after a no-move release. */
  private resolvePendingElementClick(): boolean {
    const pending = this.pendingElementClick;
    if (!pending) {
      return false;
    }
    this.pendingElementClick = null;
    this.selectEvaluatedElementAt(
      pending.clientX,
      pending.clientY,
      pending.combine,
      pending.node
    );
    return true;
  }

  private selectEvaluatedElementAt(
    clientX: number,
    clientY: number,
    combine: SelectionCombineMode,
    node: MeshNode,
    clearOnMiss = true
  ): void {
    const evaluated = this.displayEvaluation(node);
    let evaluatedIndex: number | null;
    let baseIndex: number;

    if (this.selection.mode === 'edge') {
      evaluatedIndex = this.renderer.pickEdge(clientX, clientY);
      baseIndex =
        evaluatedIndex === null
          ? -1
          : (evaluated.provenance?.edgeBase[evaluatedIndex] ?? evaluatedIndex);
    } else if (this.selection.mode === 'face') {
      evaluatedIndex = this.renderer.pickFace(clientX, clientY);
      baseIndex =
        evaluatedIndex === null
          ? -1
          : (evaluated.provenance?.faceBase[evaluatedIndex] ?? evaluatedIndex);
    } else {
      evaluatedIndex = this.renderer.pickVertex(clientX, clientY);
      baseIndex =
        evaluatedIndex === null
          ? -1
          : (evaluated.provenance?.vertexBase[evaluatedIndex] ??
            evaluatedIndex);
    }

    if (evaluatedIndex === null) {
      if (clearOnMiss) {
        this.selection.clear();
      }
    } else if (baseIndex < 0) {
      if (
        node.modifiers.some((modifier) => modifier.enabled) &&
        Date.now() - this.lastGeneratedSeamNoticeAt > 3000
      ) {
        this.lastGeneratedSeamNoticeAt = Date.now();
        this.notify(
          'warning',
          'Generated modifier geometry',
          'Apply geometry modifiers to make this seam editable.'
        );
      }
    } else {
      this.pointerSelectionHit = true;
      if (this.selection.mode === 'edge' && this.loopSelect) {
        const loop = collectEdgeLoop(evaluated.mesh, evaluatedIndex);
        const provenance = evaluated.provenance;
        const edges = [
          ...new Set(
            loop.edges.map((edge) => provenance?.edgeBase[edge] ?? edge)
          )
        ];
        this.applyEdgeSelection(edges, combine);
      } else if (combine === 'subtract') {
        this.selection.remove(baseIndex);
      } else {
        this.selection.pick(baseIndex, combine === 'add');
      }
    }
    this.syncScene();
    this.publish();
  }

  /** Map base selection indices to the currently displayed geometry stage. */
  private displaySelectionValues(): readonly number[] {
    const node = this.getActiveNode();
    const values = this.selection.values();
    if (!node) {
      return values;
    }
    const evaluated = this.displayEvaluation(node);
    const provenance = evaluated.provenance;
    if (!evaluated.modifiersActive || !provenance) {
      return values;
    }
    const source =
      this.selection.mode === 'vertex'
        ? provenance.vertexBase
        : this.selection.mode === 'edge'
          ? provenance.edgeBase
          : provenance.faceBase;
    const selected = new Set(values);
    const result: number[] = [];
    for (let index = 0; index < source.length; index += 1) {
      if (selected.has(source[index])) {
        result.push(index);
      }
    }
    return result;
  }

  /** Apply one or more edge picks under Replace, Add, or Sub. */
  private applyEdgeSelection(
    edges: readonly number[],
    combine: SelectionCombineMode
  ): void {
    if (edges.length === 0) {
      return;
    }
    if (combine === 'subtract') {
      for (const edge of edges) {
        this.selection.remove(edge);
      }
      return;
    }
    if (combine === 'add') {
      const next = new Set(this.selection.values());
      const allSelected = edges.every((edge) => next.has(edge));
      if (allSelected) {
        for (const edge of edges) {
          next.delete(edge);
        }
      } else {
        for (const edge of edges) {
          next.add(edge);
        }
      }
      this.selection.setValues([...next]);
      return;
    }
    this.selection.setValues(edges);
  }

  private beginCameraDrag(sample: PointerSample): boolean {
    const targetId = this.renderer.pickCameraTarget(
      sample.clientX,
      sample.clientY
    );
    if (targetId) {
      const camera = this.document.getCamera(targetId);
      if (!camera) {
        return false;
      }
      this.selectCamera(camera.id);
      const baseBefore = camera.snapshot();
      const cameraPose = this.animationCameraPose.get(camera.id);
      if (cameraPose) {
        camera.apply({
          ...baseBefore,
          position: [...cameraPose.position] as [number, number, number],
          target: [...cameraPose.target] as [number, number, number],
          fov: cameraPose.fov
        });
      }
      const point = new Vector3(...camera.target);
      const plane = this.renderer.createCameraFacingPlane(point);
      if (
        !this.renderer.intersectPointerPlane(
          sample.clientX,
          sample.clientY,
          plane
        )
      ) {
        camera.apply(baseBefore);
        return false;
      }
      this.animationCameraPose.delete(camera.id);
      this.cameraTargetDrag = {
        pointerId: sample.pointerId,
        camera,
        before: camera.snapshot(),
        baseBefore,
        plane
      };
      return true;
    }
    const cameraId = this.renderer.pickCamera(
      sample.clientX,
      sample.clientY
    );
    if (!cameraId) {
      return false;
    }
    const camera = this.document.getCamera(cameraId);
    if (!camera) {
      return false;
    }
    this.selectCamera(camera.id);
    const baseBefore = camera.snapshot();
    const cameraPose = this.animationCameraPose.get(camera.id);
    if (cameraPose) {
      camera.apply({
        ...baseBefore,
        position: [...cameraPose.position] as [number, number, number],
        target: [...cameraPose.target] as [number, number, number],
        fov: cameraPose.fov
      });
    }
    const point = new Vector3(...camera.position);
    const plane = this.renderer.createCameraFacingPlane(point);
    const hit = this.renderer.intersectPointerPlane(
      sample.clientX,
      sample.clientY,
      plane
    );
    if (!hit) {
      camera.apply(baseBefore);
      return false;
    }
    this.animationCameraPose.delete(camera.id);
    this.cameraDrag = {
      pointerId: sample.pointerId,
      camera,
      before: camera.snapshot(),
      baseBefore,
      plane,
      offset: point.sub(hit)
    };
    return true;
  }

  private moveCameraTargetDrag(sample: PointerSample): void {
    const drag = this.cameraTargetDrag;
    if (!drag || drag.pointerId !== sample.pointerId) {
      return;
    }
    const hit = this.renderer.intersectPointerPlane(
      sample.clientX,
      sample.clientY,
      drag.plane
    );
    if (!hit) {
      return;
    }
    const snapped = this.snapWorldPoint(hit);
    drag.camera.target = [snapped.x, snapped.y, snapped.z];
    this.syncScene();
    this.publish();
  }

  private finishCameraTargetDrag(): void {
    const drag = this.cameraTargetDrag;
    if (!drag) {
      return;
    }
    this.cameraTargetDrag = null;
    const after = drag.camera.snapshot();
    if (JSON.stringify(drag.before) !== JSON.stringify(after)) {
      if (
        this.autoKeyCameraPose(
          drag.camera,
          {
            position: [...after.position] as [number, number, number],
            target: [...after.target] as [number, number, number],
            fov: after.fov
          },
          drag.baseBefore
        )
      ) {
        return;
      }
      this.history.execute(
        new UpdateCameraCommand(drag.camera, drag.baseBefore, after)
      );
    } else {
      drag.camera.apply(drag.baseBefore);
      this.applyAnimationPose();
    }
  }

  private moveCameraDrag(sample: PointerSample): void {
    const drag = this.cameraDrag;
    if (!drag || drag.pointerId !== sample.pointerId) {
      return;
    }
    const hit = this.renderer.intersectPointerPlane(
      sample.clientX,
      sample.clientY,
      drag.plane
    );
    if (!hit) {
      return;
    }
    hit.add(drag.offset);
    const snapped = this.snapWorldPoint(hit);
    drag.camera.position = [snapped.x, snapped.y, snapped.z];
    this.syncScene();
    this.publish();
  }

  private finishCameraDrag(): void {
    const drag = this.cameraDrag;
    if (!drag) {
      return;
    }
    this.cameraDrag = null;
    const after = drag.camera.snapshot();
    if (JSON.stringify(drag.before) !== JSON.stringify(after)) {
      if (
        this.autoKeyCameraPose(
          drag.camera,
          {
            position: [...after.position] as [number, number, number],
            target: [...after.target] as [number, number, number],
            fov: after.fov
          },
          drag.baseBefore
        )
      ) {
        return;
      }
      this.history.execute(
        new UpdateCameraCommand(drag.camera, drag.baseBefore, after)
      );
    } else {
      drag.camera.apply(drag.baseBefore);
      this.applyAnimationPose();
    }
  }

  private beginLightDrag(sample: PointerSample): boolean {
    const directionLightId = this.renderer.pickLightDirection(
      sample.clientX,
      sample.clientY
    );
    if (directionLightId) {
      return this.beginLightDirectionDrag(sample, directionLightId);
    }
    const lightId = this.renderer.pickLight(sample.clientX, sample.clientY);
    if (!lightId) {
      return false;
    }
    const light = this.document.getLight(lightId);
    if (!light) {
      return false;
    }
    this.selectLight(light.id);
    const baseBefore = light.snapshot();
    const lightPose = this.animationLightPose.get(light.id);
    if (lightPose) {
      light.apply({
        ...baseBefore,
        position: [...lightPose.position] as [number, number, number],
        direction: [...lightPose.direction] as [number, number, number],
        intensity: lightPose.intensity
      });
    }
    const point = new Vector3(
      light.position[0],
      light.position[1],
      light.position[2]
    );
    const plane = this.renderer.createCameraFacingPlane(point);
    const hit = this.renderer.intersectPointerPlane(
      sample.clientX,
      sample.clientY,
      plane
    );
    if (!hit) {
      light.apply(baseBefore);
      return false;
    }
    this.animationLightPose.delete(light.id);
    this.lightDrag = {
      pointerId: sample.pointerId,
      light,
      before: light.snapshot(),
      baseBefore,
      plane,
      offset: point.sub(hit)
    };
    return true;
  }

  private beginLightDirectionDrag(
    sample: PointerSample,
    lightId: string
  ): boolean {
    const light = this.document.getLight(lightId);
    if (!light) {
      return false;
    }
    this.selectLight(light.id);
    const baseBefore = light.snapshot();
    const lightPose = this.animationLightPose.get(light.id);
    if (lightPose) {
      light.apply({
        ...baseBefore,
        position: [...lightPose.position] as [number, number, number],
        direction: [...lightPose.direction] as [number, number, number],
        intensity: lightPose.intensity
      });
    }
    const direction = new Vector3(...light.direction).normalize();
    const tip = new Vector3(...light.position).addScaledVector(direction, 1.55);
    const plane = this.renderer.createCameraFacingPlane(tip);
    if (
      !this.renderer.intersectPointerPlane(sample.clientX, sample.clientY, plane)
    ) {
      light.apply(baseBefore);
      return false;
    }
    this.animationLightPose.delete(light.id);
    this.lightDirectionDrag = {
      pointerId: sample.pointerId,
      light,
      before: light.snapshot(),
      baseBefore,
      plane
    };
    return true;
  }

  private moveLightDirectionDrag(sample: PointerSample): void {
    const drag = this.lightDirectionDrag;
    if (!drag || drag.pointerId !== sample.pointerId) {
      return;
    }
    const hit = this.renderer.intersectPointerPlane(
      sample.clientX,
      sample.clientY,
      drag.plane
    );
    if (!hit) {
      return;
    }
    const origin = new Vector3(...drag.light.position);
    const direction = hit.sub(origin);
    if (direction.lengthSq() < 1e-8) {
      return;
    }
    direction.normalize();
    const snapped = this.snapLightDirection(direction);
    drag.light.direction = [snapped.x, snapped.y, snapped.z];
    this.syncScene();
    this.publish();
  }

  private finishLightDirectionDrag(): void {
    const drag = this.lightDirectionDrag;
    if (!drag) {
      return;
    }
    this.lightDirectionDrag = null;
    const after = drag.light.snapshot();
    if (JSON.stringify(drag.before) !== JSON.stringify(after)) {
      if (
        this.autoKeyLightPose(
          drag.light,
          {
            position: [...after.position] as [number, number, number],
            direction: [...after.direction] as [number, number, number],
            intensity: after.intensity
          },
          drag.baseBefore
        )
      ) {
        return;
      }
      this.history.execute(
        new UpdateLightCommand(drag.light, drag.baseBefore, after)
      );
    } else {
      drag.light.apply(drag.baseBefore);
      this.applyAnimationPose();
    }
  }

  private moveLightDrag(sample: PointerSample): void {
    const drag = this.lightDrag;
    if (!drag || drag.pointerId !== sample.pointerId) {
      return;
    }
    const hit = this.renderer.intersectPointerPlane(
      sample.clientX,
      sample.clientY,
      drag.plane
    );
    if (!hit) {
      return;
    }
    hit.add(drag.offset);
    const snapped = this.snapWorldPoint(hit);
    drag.light.position = [snapped.x, snapped.y, snapped.z];
    this.syncScene();
    this.publish();
  }

  private finishLightDrag(): void {
    const drag = this.lightDrag;
    if (!drag) {
      return;
    }
    this.lightDrag = null;
    const after = drag.light.snapshot();
    if (JSON.stringify(drag.before) !== JSON.stringify(after)) {
      if (
        this.autoKeyLightPose(
          drag.light,
          {
            position: [...after.position] as [number, number, number],
            direction: [...after.direction] as [number, number, number],
            intensity: after.intensity
          },
          drag.baseBefore
        )
      ) {
        return;
      }
      this.history.execute(
        new UpdateLightCommand(drag.light, drag.baseBefore, after)
      );
    } else {
      drag.light.apply(drag.baseBefore);
      this.syncScene();
      this.publish();
    }
  }

  private beginToolPointer(sample: PointerSample): boolean {
    this.pointerSelectionHit = false;
    this.pendingElementClick = null;
    const before = this.captureSelection();
    const result = this.beginToolPointerInternal(sample);
    this.recordSelection(before, 'Select element');
    return result;
  }

  private beginToolPointerInternal(sample: PointerSample): boolean {
    if (
      this.drag ||
      this.gizmoDrag ||
      this.lightDrag ||
      this.lightDirectionDrag ||
      this.cameraDrag ||
      this.cameraTargetDrag
    ) {
      this.cancelToolPointer();
    }

    if (this.annotationMode) {
      if (this.workspace === 'render' && this.renderCameraView) {
        return false;
      }
      return this.beginAnnotationStroke(sample);
    }

    if (this.workspace === 'render') {
      return this.beginCameraDrag(sample);
    }

    if (this.workspace === 'light') {
      return this.beginLightDrag(sample);
    }

    if (this.workspace === 'paint') {
      return this.beginProjectionPaint(sample);
    }
    if (!workspaceCan(this.workspace, 'select3d')) {
      return false;
    }
    const allowEdit = workspaceCan(this.workspace, 'edit3d');

    if (allowEdit && this.armedAction) {
      const actionNode = this.getActiveNode();
      if (actionNode) {
        return this.beginActionGesture(sample, actionNode);
      }
      this.armedAction = null;
      this.publish();
      return false;
    }

    const node = this.getActiveNode();
    const group = this.getActiveGroup();
    const target = group ?? node;
    if (!target) {
      return false;
    }
    if (node?.reference && this.armedAction) {
      this.armedAction = null;
      this.renderer.setActionPreviewLine(null);
      this.publish();
      return false;
    }

    if (allowEdit && this.transformMode !== 'select') {
      const gizmoHit = this.renderer.pickGizmo(
        sample.clientX,
        sample.clientY
      );
      if (gizmoHit) {
        if (
          node &&
          this.selection.count > 0 &&
          this.getActiveGroup() === null &&
          this.beginSelectionGizmoDrag(gizmoHit, sample, node)
        ) {
          return true;
        }
        if (this.beginGizmoDrag(gizmoHit, sample, target)) {
          return true;
        }
      }
    }

    if (!node || node.reference) {
      return false;
    }

    const modifierAdd =
      sample.shiftKey || sample.metaKey || sample.ctrlKey;
    const combine: SelectionCombineMode = modifierAdd
      ? 'add'
      : this.selectionCombineMode;
    const additive = combine === 'add';
    const subtract = combine === 'subtract';
    const modifiersActive = this.displayEvaluation(node).modifiersActive;

    // Defer a Multi/Subtract click on an already selected element until
    // release. This lets the same gesture become a camera orbit or a drag
    // without toggling the set on pointer-down.
    if (combine !== 'replace' && !modifiersActive) {
      const baseIndex = this.pickBaseSelection(sample, node);
      if (
        baseIndex !== null &&
        this.selection.has(baseIndex)
      ) {
        this.pendingElementClick = {
          clientX: sample.clientX,
          clientY: sample.clientY,
          combine,
          node
        };
        return false;
      }
    }

    if (modifiersActive) {
      if (this.selection.mode === 'vertex' && combine === 'replace') {
        const evaluatedVertex = this.renderer.pickVertex(
          sample.clientX,
          sample.clientY
        );
        const evaluated = this.displayEvaluation(node);
        if (
          evaluatedVertex !== null &&
          evaluated.provenance !== null
        ) {
          const baseVertex =
            evaluated.provenance.vertexBase[evaluatedVertex] ?? -1;
          if (baseVertex >= 0) {
            this.pointerSelectionHit = true;
            this.selection.pick(baseVertex, false);
            this.syncScene();
            this.publish();
            if (
              allowEdit &&
              this.beginMappedVertexDrag(
                node,
                baseVertex,
                evaluatedVertex,
                sample
              )
            ) {
              return true;
            }
          }
        }
      }
      if (sample.pointerType !== 'pen' && this.selection.mode !== 'vertex') {
        // Edge/face selection waits for release so an orbit drag that starts
        // over geometry cannot mutate the existing selection.
        return false;
      }
      this.selectEvaluatedElementAt(
        sample.clientX,
        sample.clientY,
        combine,
        node,
        false
      );
      return false;
    }

    if (this.selection.mode === 'edge') {
      const edge = this.renderer.pickEdge(sample.clientX, sample.clientY);
      if (edge === null) {
        return false;
      }
      if (sample.pointerType !== 'pen') {
        return false;
      }
      this.pointerSelectionHit = true;
      const edges = this.loopSelect
        ? collectEdgeLoop(node.mesh, edge).edges
        : [edge];
      this.applyEdgeSelection(edges, combine);
      this.syncScene();
      this.publish();
      return false;
    }

    if (this.selection.mode === 'face') {
      const face = this.renderer.pickFace(sample.clientX, sample.clientY);
      if (face === null) {
        return false;
      }
      if (sample.pointerType !== 'pen') {
        return false;
      }
      this.pointerSelectionHit = true;
      if (subtract) {
        this.selection.remove(face);
      } else {
        this.selection.pick(face, additive);
      }
      this.syncScene();
      this.publish();
      return false;
    }

    const vertex = this.renderer.pickVertex(sample.clientX, sample.clientY);
    if (vertex === null) {
      return false;
    }

    if (combine !== 'replace') {
      this.pointerSelectionHit = true;
      if (subtract) {
        this.selection.remove(vertex);
      } else {
        this.selection.pick(vertex, true);
      }
      this.syncScene();
      this.publish();
      return false;
    }

    this.pointerSelectionHit = true;
    this.selection.pick(vertex, false);
    if (!allowEdit) {
      this.syncScene();
      this.publish();
      return false;
    }
    const original = node.mesh.getVertexPosition(vertex);
    const world = this.renderer.getVertexWorldPosition(vertex);
    const plane = this.renderer.createCameraFacingPlane(world);
    const grabPoint = this.renderer.intersectPointerPlane(
      sample.clientX,
      sample.clientY,
      plane
    );
    const offset = grabPoint ? world.clone().sub(grabPoint) : new Vector3();
    const proportional = this.proportionalVertexPlan(node, [vertex]);

    this.syncScene();
    this.drag = {
      pointerId: sample.pointerId,
      node,
      vertex,
      original,
      originalWorld: world.clone(),
      evaluatedVertex: vertex,
      evaluatedOriginal: original,
      inverseLinear: null,
      startClientX: sample.clientX,
      startClientY: sample.clientY,
      plane,
      offset,
      moved: false,
      proportional
    };
    this.publish();
    return true;
  }

  /** Handle one pointermove's coalesced samples for tool gestures. */
  private moveToolPointerBatch(
    samples: readonly PointerSample[]
  ): void {
    if (samples.length === 0) {
      return;
    }
    if (this.paintScreenSelection) {
      const sample = samples[samples.length - 1];
      if (sample) {
        this.updatePaintScreenSelection(sample);
      }
      return;
    }
    if (this.projectedPaint || this.projectedShape) {
      this.projectedPending.push(...samples);
      if (this.projectedPending.length > 512) {
        this.projectedPending.splice(0, this.projectedPending.length - 512);
      }
      this.scheduleProjectedFrame();
      return;
    }
    const finalSample = samples[samples.length - 1];
    if (finalSample) {
      this.moveToolPointer(finalSample);
    }
  }

  private moveToolPointer(sample: PointerSample): void {
    if (this.annotationStroke && this.annotationStroke.pointerId === sample.pointerId) {
      this.moveAnnotationStroke(sample);
      return;
    }
    if (this.cameraTargetDrag && this.cameraTargetDrag.pointerId === sample.pointerId) {
      this.moveCameraTargetDrag(sample);
      return;
    }
    if (this.cameraDrag && this.cameraDrag.pointerId === sample.pointerId) {
      this.moveCameraDrag(sample);
      return;
    }
    if (
      this.lightDirectionDrag &&
      this.lightDirectionDrag.pointerId === sample.pointerId
    ) {
      this.moveLightDirectionDrag(sample);
      return;
    }
    if (this.lightDrag && this.lightDrag.pointerId === sample.pointerId) {
      this.moveLightDrag(sample);
      return;
    }
    if (this.paintScreenSelection) {
      this.updatePaintScreenSelection(sample);
      return;
    }
    if (this.projectedPaint || this.projectedShape) {
      this.projectedPending.push(sample);
      this.scheduleProjectedFrame();
      return;
    }
    if (this.actionDrag) {
      this.updateActionPointer(sample);
      return;
    }

    if (
      this.selectionGizmoDrag &&
      this.selectionGizmoDrag.pointerId === sample.pointerId
    ) {
      this.updateSelectionGizmoDrag(sample);
      return;
    }

    if (this.gizmoDrag && this.gizmoDrag.pointerId === sample.pointerId) {
      this.updateGizmoDrag(sample);
      return;
    }

    if (!this.drag || this.drag.pointerId !== sample.pointerId) {
      return;
    }
    if (
      !this.drag.moved &&
      !exceedsVertexDragThreshold(
        sample.clientX,
        sample.clientY,
        this.drag.startClientX,
        this.drag.startClientY
      )
    ) {
      return;
    }
    this.drag.moved = true;

    if (this.drag.inverseLinear) {
      const hit = this.renderer.intersectPointerPlane(
        sample.clientX,
        sample.clientY,
        this.drag.plane
      );
      if (!hit) {
        return;
      }
      const local = this.renderer.worldToActiveNodeLocal(
        hit.add(this.drag.offset)
      );
      if (!local) {
        return;
      }
      const delta = applyLinearTransform(this.drag.inverseLinear, [
        local.x - this.drag.evaluatedOriginal[0],
        local.y - this.drag.evaluatedOriginal[1],
        local.z - this.drag.evaluatedOriginal[2]
      ]);
      const next: Vec3 = [
        this.drag.original[0] + delta[0],
        this.drag.original[1] + delta[1],
        this.drag.original[2] + delta[2]
      ];
      const current = this.drag.node.mesh.getVertexPosition(this.drag.vertex);
      if (
        Math.abs(next[0] - current[0]) < 1e-7 &&
        Math.abs(next[1] - current[1]) < 1e-7 &&
        Math.abs(next[2] - current[2]) < 1e-7
      ) {
        return;
      }
      this.setDragVertexTarget(this.drag, next);
      this.syncScene();
      this.publish();
      return;
    }

    const geometryCandidate = this.axisLock
      ? (this.clearSnapMarker(), null)
      : this.geometrySnapCandidate(
          sample.clientX,
          sample.clientY,
          new Set([this.drag.node.id])
        );
    let world: Vector3;
    if (this.axisLock) {
      const ray = this.renderer.getPointerRay(sample.clientX, sample.clientY);
      const startRay = this.renderer.getPointerRay(
        this.drag.startClientX,
        this.drag.startClientY
      );
      if (!ray || !startRay) {
        return;
      }
      const direction = worldAxis(this.axisLock, new Quaternion());
      const start = closestAxisParameter(
        startRay,
        this.drag.originalWorld,
        direction
      );
      const current = closestAxisParameter(
        ray,
        this.drag.originalWorld,
        direction
      );
      if (start === null || current === null) {
        return;
      }
      world = this.drag.originalWorld
        .clone()
        .addScaledVector(direction, current - start);
      if (this.snapEnabled) {
        const index = this.axisLock === 'x' ? 0 : this.axisLock === 'y' ? 1 : 2;
        const value = snapScalar(world.getComponent(index), this.snapStep);
        world.setComponent(index, value);
      }
    } else {
      const hit = this.renderer.intersectPointerPlane(
        sample.clientX,
        sample.clientY,
        this.drag.plane
      );
      if (!hit) {
        return;
      }
      world = hit.add(this.drag.offset);
      if (geometryCandidate) {
        world = geometryCandidate.point.clone();
      } else if (this.snapEnabled) {
        world.set(
          snapScalar(world.x, this.snapStep),
          snapScalar(world.y, this.snapStep),
          snapScalar(world.z, this.snapStep)
        );
      }
    }
    const local = this.renderer.worldToActiveNodeLocal(world);
    if (!local) {
      return;
    }

    const current = this.drag.node.mesh.getVertexPosition(this.drag.vertex);
    if (
      Math.abs(local.x - current[0]) < 1e-7 &&
      Math.abs(local.y - current[1]) < 1e-7 &&
      Math.abs(local.z - current[2]) < 1e-7
    ) {
      return;
    }

    this.setDragVertexTarget(this.drag, [
      local.x,
      local.y,
      local.z
    ]);
    this.renderer.refreshNode(this.drag.node.id);
    this.updateSelectionGizmoFrame();
    this.publish();
  }

  /** Apply the same base-space delta, weighted for proportional neighbors. */
  private setDragVertexTarget(drag: VertexDrag, target: Vec3): void {
    if (!drag.proportional) {
      drag.node.mesh.setVertexPosition(drag.vertex, target);
      return;
    }
    const delta = [
      target[0] - drag.original[0],
      target[1] - drag.original[1],
      target[2] - drag.original[2]
    ] as Vec3;
    for (
      let index = 0;
      index < drag.proportional.vertices.length;
      index += 1
    ) {
      const before = drag.proportional.before[index];
      const weight = drag.proportional.weights[index] ?? 1;
      drag.node.mesh.setVertexPosition(drag.proportional.vertices[index], [
        before[0] + delta[0] * weight,
        before[1] + delta[1] * weight,
        before[2] + delta[2] * weight
      ]);
    }
  }

  private endToolPointer(sample: PointerSample): void {
    if (this.annotationStroke && this.annotationStroke.pointerId === sample.pointerId) {
      this.finishAnnotationStroke();
      return;
    }
    if (this.cameraTargetDrag && this.cameraTargetDrag.pointerId === sample.pointerId) {
      this.finishCameraTargetDrag();
      return;
    }
    if (this.cameraDrag && this.cameraDrag.pointerId === sample.pointerId) {
      this.finishCameraDrag();
      return;
    }
    if (
      this.lightDirectionDrag &&
      this.lightDirectionDrag.pointerId === sample.pointerId
    ) {
      this.finishLightDirectionDrag();
      return;
    }
    if (this.lightDrag && this.lightDrag.pointerId === sample.pointerId) {
      this.finishLightDrag();
      return;
    }
    if (this.paintScreenSelection) {
      this.finishPaintScreenSelection();
      return;
    }
    if (this.projectedPaint || this.projectedShape) {
      this.flushProjectedFrame();
      this.finishProjectionPaint();
      return;
    }
    if (this.actionDrag) {
      this.finishActionGesture();
      return;
    }

    if (
      this.selectionGizmoDrag &&
      this.selectionGizmoDrag.pointerId === sample.pointerId
    ) {
      this.finishSelectionGizmoDrag();
      return;
    }

    if (this.gizmoDrag && this.gizmoDrag.pointerId === sample.pointerId) {
      this.finishGizmoDrag();
      return;
    }

    if (!this.drag || this.drag.pointerId !== sample.pointerId) {
      return;
    }

    const drag = this.drag;
    this.drag = null;
    this.clearSnapMarker();
    if (!drag.moved) {
      this.publish();
      return;
    }
    const vertices = drag.proportional?.vertices ?? [drag.vertex];
    const before = drag.proportional?.before ?? [drag.original];
    const after = vertices.map((vertex) =>
      drag.node.mesh.getVertexPosition(vertex)
    );
    const changed = after.some((position, index) =>
      position.some(
        (value, component) =>
          Math.abs(value - before[index][component]) > 1e-7
      )
    );

    if (changed) {
      if (drag.proportional) {
        this.history.execute(
          new TransformVerticesCommand(
            drag.node.mesh,
            vertices,
            before,
            after,
            drag.node.id,
            `Proportional move ${vertices.length} vertices`,
            drag.node
          )
        );
      } else {
        this.history.execute(
          new MoveVertexCommand(
            drag.node.mesh,
            drag.vertex,
            drag.original,
            after[0],
            drag.node.id,
            drag.node
          )
        );
      }
    } else {
      this.publish();
    }
  }

  private cancelToolPointer(): void {
    if (this.paintScreenSelection !== null) {
      this.paintScreenSelection = null;
      this.publish();
      return;
    }
    if (this.annotationStroke) {
      this.cancelAnnotationStroke();
      return;
    }
    if (this.cameraTargetDrag) {
      const drag = this.cameraTargetDrag;
      this.cameraTargetDrag = null;
      drag.camera.apply(drag.baseBefore);
      this.applyAnimationPose();
      return;
    }
    if (this.cameraDrag) {
      const drag = this.cameraDrag;
      this.cameraDrag = null;
      drag.camera.apply(drag.baseBefore);
      this.applyAnimationPose();
      return;
    }
    if (this.lightDirectionDrag) {
      const drag = this.lightDirectionDrag;
      this.lightDirectionDrag = null;
      drag.light.apply(drag.baseBefore);
      this.applyAnimationPose();
      return;
    }
    if (this.lightDrag) {
      const drag = this.lightDrag;
      this.lightDrag = null;
      drag.light.apply(drag.baseBefore);
      this.applyAnimationPose();
      return;
    }
    if (this.projectedPaint || this.projectedShape) {
      this.discardProjectedFrame();
      this.cancelProjectionPaint();
      return;
    }
    if (this.modalTransform) {
      this.cancelModalTransform();
      return;
    }

    if (this.actionDrag) {
      this.cancelActionGesture();
      return;
    }

    if (this.armedAction) {
      this.armedAction = null;
      this.publish();
      return;
    }

    if (this.selectionGizmoDrag) {
      this.cancelSelectionGizmoDrag();
      return;
    }

    if (this.gizmoDrag) {
      const drag = this.gizmoDrag;
      this.gizmoDrag = null;
      this.clearSnapMarker();
      drag.target.setTransform(drag.restBefore);
      if (drag.animationTargetKind !== null) {
        this.applyAnimationPose();
      } else {
        this.syncScene();
        this.publish();
      }
      return;
    }

    if (!this.drag) {
      return;
    }
    const drag = this.drag;
    this.drag = null;
    this.clearSnapMarker();
    if (drag.proportional) {
      for (
        let index = 0;
        index < drag.proportional.vertices.length;
        index += 1
      ) {
        drag.node.mesh.setVertexPosition(
          drag.proportional.vertices[index],
          drag.proportional.before[index]
        );
      }
    } else {
      drag.node.mesh.setVertexPosition(drag.vertex, drag.original);
    }
    if (drag.inverseLinear) {
      this.syncScene();
    } else {
      this.renderer.refreshNode(drag.node.id);
      this.syncScene();
    }
    this.publish();
  }

  private beginMappedVertexDrag(
    node: MeshNode,
    baseVertex: number,
    evaluatedVertex: number,
    sample: PointerSample
  ): boolean {
    const evaluated = this.displayEvaluation(node);
    if (!evaluated.provenance) {
      return false;
    }
    const linear = Array.from(
      evaluated.provenance.vertexLinear.subarray(
        evaluatedVertex * 9,
        evaluatedVertex * 9 + 9
      )
    );
    const inverseLinear = invertLinearTransform(linear);
    if (!inverseLinear) {
      return false;
    }
    const evaluatedOriginal =
      evaluated.mesh.getVertexPosition(evaluatedVertex);
    const original = node.mesh.getVertexPosition(baseVertex);
    const world = this.renderer.getVertexWorldPosition(evaluatedVertex);
    const plane = this.renderer.createCameraFacingPlane(world);
    const grabPoint = this.renderer.intersectPointerPlane(
      sample.clientX,
      sample.clientY,
      plane
    );
    const offset = grabPoint ? world.clone().sub(grabPoint) : new Vector3();
    const proportional = this.proportionalVertexPlan(node, [baseVertex]);
    this.drag = {
      pointerId: sample.pointerId,
      node,
      vertex: baseVertex,
      original,
      originalWorld: world.clone(),
      evaluatedVertex,
      evaluatedOriginal,
      inverseLinear,
      startClientX: sample.clientX,
      startClientY: sample.clientY,
      plane,
      offset,
      moved: false,
      proportional
    };
    this.publish();
    return true;
  }

  private modalSnapshot(): ModalTransformSnapshot | null {
    const modal = this.modalTransform;
    if (!modal) {
      return null;
    }
    return {
      kind: modal.kind,
      axis: modal.axis,
      orientation: modal.orientation,
      target: modal.targetLabel,
      numeric: modal.numeric,
      value: modal.value
    };
  }

  private modalSelectedVertices(
    node: MeshNode
  ): { vertices: number[]; mode: SelectionMode; count: number } | null {
    if (this.selection.count === 0) {
      return null;
    }
    const selected = new Set<number>();
    const mesh = node.mesh;
    for (const value of this.selection.values()) {
      if (this.selection.mode === 'vertex') {
        if (value >= 0 && value < mesh.vertexCount) {
          selected.add(value);
        }
      } else if (this.selection.mode === 'edge') {
        if (value < 0 || value >= mesh.edgeCount) {
          continue;
        }
        const halfEdge = mesh.edgeHalfEdge[value];
        const next = mesh.heNext[halfEdge];
        selected.add(mesh.heOrigin[halfEdge]);
        selected.add(mesh.heOrigin[next]);
      } else {
        if (value < 0 || value >= mesh.faceCount) {
          continue;
        }
        const start = mesh.faceHalfEdge[value];
        let current = start;
        do {
          selected.add(mesh.heOrigin[current]);
          current = mesh.heNext[current];
        } while (current !== start);
      }
    }
    if (selected.size === 0) {
      return null;
    }
    return {
      vertices: Array.from(selected).sort((a, b) => a - b),
      mode: this.selection.mode,
      count: this.selection.count
    };
  }

  private beginModalTransform(
    kind: ModalTransformKind,
    clientX: number,
    clientY: number
  ): boolean {
    if (this.meshPoseEdit) {
      return false;
    }
    if (this.modalTransform) {
      return true;
    }
    if (this.activeEditor !== '3d' || this.armedAction || this.actionDrag) {
      return false;
    }
    const node = this.getActiveNode();
    const group = this.getActiveGroup();
    const selection = node ? this.modalSelectedVertices(node) : null;
    const useElements = node !== null && selection !== null;
    const target = useElements ? node : (group ?? node);
    if (!target || this.gizmoDrag || this.drag) {
      return false;
    }
    const restBefore = this.cloneTransform(target.transform);
    const posed =
      !useElements && this.workspace === 'animation'
        ? this.animationPose.get(target.id)
        : undefined;
    if (posed) {
      target.setTransform(posed);
      this.animationPose.delete(target.id);
      this.syncScene();
    }
    const parent =
      'primitive' in target && target.parentId !== null
        ? this.document.getGroup(target.parentId)
        : null;
    const parentQuaternion = parent
      ? new Quaternion().setFromEuler(
          new Euler(
            parent.transform.rotation[0],
            parent.transform.rotation[1],
            parent.transform.rotation[2],
            'XYZ'
          )
        )
      : new Quaternion();
    const localQuaternion = new Quaternion().setFromEuler(
      new Euler(
        target.transform.rotation[0],
        target.transform.rotation[1],
        target.transform.rotation[2],
        'XYZ'
      )
    );
    const worldQuaternion = parentQuaternion.clone().multiply(localQuaternion);

    let element: ElementTransform | null = null;
    let origin: Vector3;
    let targetLabel: string;
    if (useElements && node && selection) {
      const selectedBefore = selection.vertices.map((vertex) =>
        node.mesh.getVertexPosition(vertex)
      );
      const pivot = this.selectionTransformPivot(node, selectedBefore);
      const proportional = this.proportionalVertexPlan(
        node,
        selection.vertices
      );
      const before = proportional?.before ?? selectedBefore;
      const weights =
        proportional?.weights ?? new Array<number>(before.length).fill(1);
      const worldMatrix = parent
        ? transformMatrix(parent.transform).multiply(
            transformMatrix(node.transform)
          )
        : transformMatrix(node.transform);
      const inverseWorld = worldMatrix.clone().invert();
      const inverseWorldLinear = new Matrix3().setFromMatrix4(inverseWorld);
      origin = new Vector3(pivot[0], pivot[1], pivot[2]).applyMatrix4(
        worldMatrix
      );
      element = {
        node,
        vertices: proportional?.vertices ?? selection.vertices,
        before,
        weights,
        selectedVertices: [...selection.vertices],
        pivot,
        worldMatrix,
        inverseWorld,
        inverseWorldLinear,
        selectionMode: selection.mode,
        selectionCount: selection.count,
        modifiersActive: node.getEvaluatedMesh().modifiersActive
      };
      const singular =
        selection.mode === 'vertex'
          ? 'vertex'
          : selection.mode === 'edge'
            ? 'edge'
            : 'face';
      targetLabel = `${selection.count} ${singular}${
        selection.count === 1 ? '' : 's'
      }${element.modifiersActive ? ' (base)' : ''}`;
    } else {
      const frame = this.renderer.getGizmoFrame();
      if (!frame) {
        return false;
      }
      origin = frame.origin.clone();
      targetLabel = group ? 'Group' : 'Object';
    }

    const plane = this.renderer.createCameraFacingPlane(origin);
    const startHit =
      this.renderer.intersectPointerPlane(clientX, clientY, plane) ??
      origin.clone();
    const pivotScreen = this.renderer.worldToClient(origin);
    this.modalTransform = {
      kind,
      target,
      element,
      targetLabel,
      before: this.cloneTransform(target.transform),
      restBefore,
      animationTargetKind: posed
        ? ('primitive' in target ? 'node' : 'group')
        : null,
      orientation: this.transformOrientation,
      axis: null,
      startX: clientX,
      startY: clientY,
      lastX: clientX,
      lastY: clientY,
      origin,
      plane,
      startHit,
      parentQuaternion,
      localQuaternion,
      worldQuaternion,
      // The camera-facing plane normal points into the screen. Rotate around
      // the opposite direction so a positive modal angle reads counterclockwise.
      viewAxis: plane.normal.clone().normalize().negate(),
      pivotScreen,
      numeric: '',
      value: 0
    };
    this.projectError = null;
    this.publish();
    return true;
  }

  private moveModalTransform(sample: PointerSample): void {
    const modal = this.modalTransform;
    if (!modal) {
      return;
    }
    modal.lastX = sample.clientX;
    modal.lastY = sample.clientY;
    this.updateModalTransform();
  }

  private handleModalTransformKey(key: string): void {
    const modal = this.modalTransform;
    if (!modal) {
      return;
    }
    const lower = key.toLowerCase();
    if (lower === 'escape') {
      this.cancelModalTransform();
      return;
    }
    if (lower === 'enter') {
      this.commitModalTransform();
      return;
    }
    if (lower === 'x' || lower === 'y' || lower === 'z') {
      modal.axis = modal.axis === lower ? null : lower;
      this.updateModalTransform();
      return;
    }
    if (key === 'Backspace') {
      modal.numeric = modal.numeric.slice(0, -1);
      this.updateModalTransform();
      return;
    }
    if (key.length === 1) {
      if (key === '-' && modal.numeric.length === 0) {
        modal.numeric = '-';
      } else if (key === '.' && !modal.numeric.includes('.')) {
        modal.numeric += '.';
      } else if (/^[0-9]$/.test(key)) {
        modal.numeric += key;
      }
      this.updateModalTransform();
    }
  }

  /** True while the ActionDock is armed or an action preview exists. */
  private hasActiveAction(): boolean {
    return this.armedAction !== null || this.actionDrag !== null;
  }

  /**
   * Route keyboard input to a one-shot action.
   *
   * Armed actions accept digits (starting a numeric preview), Enter, and
   * Escape. Numeric previews consume every key so modal transform shortcuts
   * cannot start underneath them.
   */
  private handleActionKey(key: string): boolean {
    const lower = key.toLowerCase();
    if (this.armedAction) {
      if (lower === 'escape') {
        this.armedAction = null;
        this.publish();
        return true;
      }
      if (key.length === 1 && (/^[0-9]$/.test(key) || key === '.' || key === '-')) {
        if (!this.beginNumericAction()) {
          return true;
        }
        this.appendActionNumeric(key);
        return true;
      }
      if (lower === 'enter') {
        return true;
      }
      return false;
    }

    const drag = this.actionDrag;
    if (!drag) {
      return false;
    }
    if (lower === 'escape') {
      this.cancelActionGesture();
      return true;
    }
    if (lower === 'enter') {
      this.finishActionGesture();
      return true;
    }
    if (drag.pointerId !== null) {
      return false;
    }
    if (key === 'Backspace') {
      drag.numeric = drag.numeric.slice(0, -1);
      this.applyActionNumeric();
      return true;
    }
    if (key.length === 1 && (/^[0-9]$/.test(key) || key === '.' || key === '-')) {
      this.appendActionNumeric(key);
      return true;
    }
    return true;
  }

  private beginNumericAction(): boolean {
    const kind = this.armedAction;
    const node = this.getActiveNode();
    if (!kind || !node) {
      return false;
    }
    const sample: PointerSample = {
      pointerId: -1,
      pointerType: 'mouse',
      clientX: 0,
      clientY: 0,
      pressure: 0,
      tiltX: 0,
      tiltY: 0,
      shiftKey: false,
      altKey: false,
      metaKey: false,
      ctrlKey: false
    };
    return this.beginActionGesture(sample, node, null);
  }

  private appendActionNumeric(key: string): void {
    const drag = this.actionDrag;
    if (!drag) {
      return;
    }
    if (key === '-' && drag.numeric.length === 0) {
      drag.numeric = '-';
    } else if (key === '.' && !drag.numeric.includes('.')) {
      drag.numeric += '.';
    } else if (/^[0-9]$/.test(key)) {
      drag.numeric += key;
    }
    this.applyActionNumeric();
  }

  private applyActionNumeric(): void {
    const drag = this.actionDrag;
    if (!drag) {
      return;
    }
    const parsedDisplay = Number(drag.numeric);
    let value = drag.startValue;
    if (drag.numeric.length > 0 && Number.isFinite(parsedDisplay)) {
      if (drag.kind === 'extrude' || drag.kind === 'bevel') {
        const parsed = toMeters(parsedDisplay, this.lengthUnit);
        if (drag.kind === 'extrude') {
          value = Math.min(8, Math.max(-8, parsed));
          if (Math.abs(value) < 0.001) {
            value = parsed < 0 ? -0.001 : 0.001;
          }
        } else {
          value = Math.min(4, Math.max(0.001, parsed));
        }
      } else {
        const parsed = parsedDisplay;
        value = Math.min(0.95, Math.max(0.01, parsed / 100));
        if (drag.kind === 'inset') {
          value = Math.min(0.9, value);
        }
      }
    }
    try {
      const preview = this.buildActionMesh(drag, value);
      drag.value = value;
      drag.node.setMesh(preview);
      this.updateActionPreviewLine(drag, preview);
      this.projectError = null;
      this.syncScene();
      this.publish();
    } catch (error) {
      this.projectError = this.errorMessage(error);
      this.publish();
    }
  }

  /** Resolve a modal scale factor from the pointer distance to the pivot. */
  private modalScaleFactor(modal: ModalTransform, numeric: number | null): number {
    if (numeric !== null) {
      return Math.max(0.001, numeric);
    }
    if (modal.axis === null && modal.pivotScreen) {
      const radial = screenScaleFactor(
        modal.pivotScreen.x,
        modal.pivotScreen.y,
        modal.startX,
        modal.startY,
        modal.lastX,
        modal.lastY
      );
      if (radial !== null) {
        return radial;
      }
    }
    return Math.max(
      0.001,
      1 +
        (modal.lastX - modal.startX - (modal.lastY - modal.startY)) /
          200
    );
  }

  /** Resolve a modal rotation in degrees, using radial pointer motion on screen. */
  private modalRotationDegrees(modal: ModalTransform, numeric: number | null): number {
    if (numeric !== null) {
      return numeric;
    }
    if (modal.axis === null && modal.pivotScreen) {
      const radial = screenRotationDegrees(
        modal.pivotScreen.x,
        modal.pivotScreen.y,
        modal.startX,
        modal.startY,
        modal.lastX,
        modal.lastY
      );
      if (radial !== null) {
        return radial;
      }
    }
    return (modal.lastX - modal.startX - (modal.lastY - modal.startY)) * 0.5;
  }

  /** Find a geometry target under the pointer and update the marker. */
  private geometrySnapCandidate(
    clientX: number,
    clientY: number,
    exclude: ReadonlySet<string> = new Set()
  ): GeometrySnapCandidate | null {
    if (
      !this.snapEnabled ||
      !this.geometrySnapEnabled ||
      this.activeEditor !== '3d'
    ) {
      this.renderer.setSnapCandidate(null);
      return null;
    }
    const candidate = this.renderer.findSnapCandidate(
      clientX,
      clientY,
      this.geometrySnapTarget,
      exclude
    );
    this.renderer.setSnapCandidate(candidate?.point ?? null);
    return candidate;
  }

  /** Exclude a transformed object (or group children) from self-snapping. */
  private snapExclusionsFor(target: MeshNode | SceneGroup): ReadonlySet<string> {
    if ('primitive' in target) {
      return new Set([target.id]);
    }
    return new Set(
      this.document.nodes
        .filter((node) => node.parentId === target.id)
        .map((node) => node.id)
    );
  }

  /** Convert a world snap point to a transform's parent-local position. */
  private snapPositionFor(
    world: Vector3,
    target: MeshNode | SceneGroup
  ): [number, number, number] {
    if ('primitive' in target && target.parentId !== null) {
      const parent = this.document.getGroup(target.parentId);
      if (parent) {
        const local = world
          .clone()
          .applyMatrix4(transformMatrix(parent.transform).invert());
        return [local.x, local.y, local.z];
      }
    }
    return [world.x, world.y, world.z];
  }

  /** Clear any transient snap marker before committing or cancelling. */
  private clearSnapMarker(): void {
    this.renderer.setSnapCandidate(null);
  }

  private updateModalTransform(): void {
    const modal = this.modalTransform;
    if (!modal) {
      return;
    }
    const next = this.cloneTransform(modal.before);
    const numericDisplay =
      modal.numeric.length > 0 && Number.isFinite(Number(modal.numeric))
        ? Number(modal.numeric)
        : null;
    const numeric =
      numericDisplay !== null && modal.kind === 'translate'
        ? toMeters(numericDisplay, this.lengthUnit)
        : numericDisplay;
    const parentInverse = modal.parentQuaternion.clone().invert();
    const axisVector = modal.axis ? GIZMO_AXIS_VECTORS[modal.axis] : null;
    const axisWorld = axisVector
      ? modal.orientation === 'local'
        ? axisVector.clone().applyQuaternion(modal.worldQuaternion).normalize()
        : axisVector.clone()
      : null;
    let value = 0;
    const geometryCandidate =
      modal.kind === 'translate' && numeric === null
        ? this.geometrySnapCandidate(
            modal.lastX,
            modal.lastY,
            this.snapExclusionsFor(modal.target)
          )
        : (this.clearSnapMarker(), null);

    if (modal.element) {
      modal.value = this.updateElementModal(
        modal,
        modal.element,
        numeric,
        axisVector,
        axisWorld
      );
      if (modal.element.modifiersActive) {
        this.syncScene();
      } else {
        this.renderer.refreshNode(modal.element.node.id);
        this.updateSelectionGizmoFrame();
      }
      this.publish();
      return;
    }

    if (modal.kind === 'translate') {
      const hit =
        this.renderer.intersectPointerPlane(
          modal.lastX,
          modal.lastY,
          modal.plane
        ) ?? modal.startHit;
      const worldDelta = hit.clone().sub(modal.startHit);
      if (axisWorld && axisVector) {
        let amount =
          numeric !== null
            ? numeric
            : worldDelta.dot(axisWorld);
        if (geometryCandidate) {
          const projected = modal.origin
            .clone()
            .addScaledVector(
              axisWorld,
              geometryCandidate.point.clone().sub(modal.origin).dot(axisWorld)
            );
          amount = projected.clone().sub(modal.origin).dot(axisWorld);
          this.renderer.setSnapCandidate(projected);
        } else if (numeric === null && this.snapEnabled) {
          amount = snapScalar(amount, this.snapStep);
        }
        const localDirection = axisWorld
          .clone()
          .applyQuaternion(parentInverse)
          .normalize();
        next.position = [
          modal.before.position[0] + localDirection.x * amount,
          modal.before.position[1] + localDirection.y * amount,
          modal.before.position[2] + localDirection.z * amount
        ];
        value = amount;
      } else {
        const localDelta = worldDelta.clone().applyQuaternion(parentInverse);
        next.position = [
          modal.before.position[0] + localDelta.x,
          modal.before.position[1] + localDelta.y,
          modal.before.position[2] + localDelta.z
        ];
        if (geometryCandidate) {
          next.position = this.snapPositionFor(
            geometryCandidate.point,
            modal.target
          );
        } else if (this.snapEnabled) {
          next.position = next.position.map((component) =>
            snapScalar(component, this.snapStep)
          ) as [number, number, number];
        }
        value = localDelta.length();
      }
    } else if (modal.kind === 'rotate') {
      let angleDegrees = this.modalRotationDegrees(modal, numeric);
      if (numeric === null) {
        angleDegrees =
          (snapRotationRadians(
            (angleDegrees * Math.PI) / 180,
            this.rotationSnapStep,
            this.snapEnabled
          ) *
            180) /
          Math.PI;
      }
      const radians = (angleDegrees * Math.PI) / 180;
      const rotationAxis = axisWorld ?? modal.viewAxis;
      let rotated: Quaternion;
      if (axisVector && modal.orientation === 'local') {
        rotated = modal.localQuaternion
          .clone()
          .multiply(
            new Quaternion().setFromAxisAngle(axisVector, radians)
          );
      } else {
        const delta = new Quaternion().setFromAxisAngle(
          rotationAxis,
          radians
        );
        const world = delta.multiply(modal.worldQuaternion);
        rotated = parentInverse.clone().multiply(world);
      }
      const euler = new Euler().setFromQuaternion(rotated, 'XYZ');
      next.rotation = [euler.x, euler.y, euler.z];
      value = angleDegrees;
    } else {
      let factor = this.modalScaleFactor(modal, numeric);
      if (numeric === null && this.snapEnabled) {
        factor = snapScaleFactor(factor, this.scaleSnapStep, true);
      }
      next.scale = [...modal.before.scale];
      if (modal.axis) {
        const index =
          modal.axis === 'x' ? 0 : modal.axis === 'y' ? 1 : 2;
        next.scale[index] = Math.max(
          0.001,
          modal.before.scale[index] * factor
        );
      } else {
        next.scale = clampScale(
          next.scale.map((component) => component * factor) as [
            number,
            number,
            number
          ]
        );
      }
      value = factor;
    }

    modal.value = value;
    modal.target.setTransform(next);
    this.syncScene();
    this.publish();
  }

  private updateElementModal(
    modal: ModalTransform,
    element: ElementTransform,
    numeric: number | null,
    axisVector: Vector3 | null,
    axisWorld: Vector3 | null
  ): number {
    const positions: Vec3[] = element.before.map(
      (position) => [...position] as Vec3
    );
    let value = 0;
    const geometryCandidate =
      modal.kind === 'translate' && numeric === null
        ? this.geometrySnapCandidate(
            modal.lastX,
            modal.lastY,
            new Set([element.node.id])
          )
        : (this.clearSnapMarker(), null);

    if (modal.kind === 'translate') {
      const hit =
        this.renderer.intersectPointerPlane(
          modal.lastX,
          modal.lastY,
          modal.plane
        ) ?? modal.startHit;
      const worldDelta = hit.clone().sub(modal.startHit);
      if (axisVector && axisWorld) {
        let amount =
          numeric !== null ? numeric : worldDelta.dot(axisWorld);
        if (geometryCandidate) {
          const pivotWorld = new Vector3(
            element.pivot[0],
            element.pivot[1],
            element.pivot[2]
          ).applyMatrix4(element.worldMatrix);
          const projected = pivotWorld
            .clone()
            .addScaledVector(
              axisWorld,
              geometryCandidate.point
                .clone()
                .sub(pivotWorld)
                .dot(axisWorld)
            );
          amount = projected.clone().sub(pivotWorld).dot(axisWorld);
          this.renderer.setSnapCandidate(projected);
        } else if (numeric === null && this.snapEnabled) {
          amount = snapScalar(amount, this.snapStep);
        }
        const localDirection =
          modal.orientation === 'local'
            ? axisVector.clone()
            : axisWorld.clone().applyMatrix3(element.inverseWorldLinear);
        for (let index = 0; index < positions.length; index += 1) {
          const weight = element.weights[index] ?? 1;
          positions[index] = [
            element.before[index][0] + localDirection.x * amount * weight,
            element.before[index][1] + localDirection.y * amount * weight,
            element.before[index][2] + localDirection.z * amount * weight
          ];
        }
        value = amount;
      } else {
        const localDelta = worldDelta
          .clone()
          .applyMatrix3(element.inverseWorldLinear);
        if (geometryCandidate) {
          const target = geometryCandidate.point
            .clone()
            .applyMatrix4(element.inverseWorld);
          localDelta.set(
            target.x - element.pivot[0],
            target.y - element.pivot[1],
            target.z - element.pivot[2]
          );
        } else if (this.snapEnabled) {
          localDelta.set(
            snapScalar(localDelta.x, this.snapStep),
            snapScalar(localDelta.y, this.snapStep),
            snapScalar(localDelta.z, this.snapStep)
          );
        }
        for (let index = 0; index < positions.length; index += 1) {
          const weight = element.weights[index] ?? 1;
          positions[index] = [
            element.before[index][0] + localDelta.x * weight,
            element.before[index][1] + localDelta.y * weight,
            element.before[index][2] + localDelta.z * weight
          ];
        }
        value = localDelta.length();
      }
    } else if (modal.kind === 'rotate') {
      let angleDegrees = this.modalRotationDegrees(modal, numeric);
      if (numeric === null) {
        angleDegrees =
          (snapRotationRadians(
            (angleDegrees * Math.PI) / 180,
            this.rotationSnapStep,
            this.snapEnabled
          ) *
            180) /
          Math.PI;
      }
      const radians = (angleDegrees * Math.PI) / 180;
      if (axisVector && modal.orientation === 'local') {
        for (let index = 0; index < positions.length; index += 1) {
          const weight = element.weights[index] ?? 1;
          const rotation = new Quaternion().setFromAxisAngle(
            axisVector,
            radians * weight
          );
          const offset = new Vector3(
            element.before[index][0] - element.pivot[0],
            element.before[index][1] - element.pivot[1],
            element.before[index][2] - element.pivot[2]
          ).applyQuaternion(rotation);
          positions[index] = [
            element.pivot[0] + offset.x,
            element.pivot[1] + offset.y,
            element.pivot[2] + offset.z
          ];
        }
      } else {
        const rotationAxis = axisWorld ?? modal.viewAxis;
        const pivotWorld = new Vector3(
          element.pivot[0],
          element.pivot[1],
          element.pivot[2]
        ).applyMatrix4(element.worldMatrix);
        for (let index = 0; index < positions.length; index += 1) {
          const weight = element.weights[index] ?? 1;
          const rotation = new Quaternion().setFromAxisAngle(
            rotationAxis,
            radians * weight
          );
          const world = new Vector3(
            element.before[index][0],
            element.before[index][1],
            element.before[index][2]
          ).applyMatrix4(element.worldMatrix);
          const offset = world.sub(pivotWorld).applyQuaternion(rotation);
          const result = pivotWorld.clone().add(offset).applyMatrix4(
            element.inverseWorld
          );
          positions[index] = [result.x, result.y, result.z];
        }
      }
      value = angleDegrees;
    } else {
      const factor = this.modalScaleFactor(modal, numeric);
      const axisIndex = modal.axis
        ? modal.axis === 'x'
          ? 0
          : modal.axis === 'y'
            ? 1
            : 2
        : null;
      if (modal.orientation === 'local') {
        for (let index = 0; index < positions.length; index += 1) {
          const weight = element.weights[index] ?? 1;
          const weightedFactor = 1 + (factor - 1) * weight;
          const offset = [
            element.before[index][0] - element.pivot[0],
            element.before[index][1] - element.pivot[1],
            element.before[index][2] - element.pivot[2]
          ];
          for (let component = 0; component < 3; component += 1) {
            if (axisIndex === null || axisIndex === component) {
              offset[component] *= weightedFactor;
            }
          }
          positions[index] = [
            element.pivot[0] + offset[0],
            element.pivot[1] + offset[1],
            element.pivot[2] + offset[2]
          ];
        }
      } else {
        const pivotWorld = new Vector3(
          element.pivot[0],
          element.pivot[1],
          element.pivot[2]
        ).applyMatrix4(element.worldMatrix);
        for (let index = 0; index < positions.length; index += 1) {
          const weight = element.weights[index] ?? 1;
          const weightedFactor = 1 + (factor - 1) * weight;
          const world = new Vector3(
            element.before[index][0],
            element.before[index][1],
            element.before[index][2]
          ).applyMatrix4(element.worldMatrix);
          const offset = world.sub(pivotWorld);
          if (axisIndex === null) {
            offset.multiplyScalar(weightedFactor);
          } else {
            offset.setComponent(
              axisIndex,
              offset.getComponent(axisIndex) * weightedFactor
            );
          }
          const result = pivotWorld
            .clone()
            .add(offset)
            .applyMatrix4(element.inverseWorld);
          positions[index] = [result.x, result.y, result.z];
        }
      }
      value = factor;
    }

    for (let index = 0; index < element.vertices.length; index += 1) {
      element.node.mesh.setVertexPosition(
        element.vertices[index],
        positions[index]
      );
    }
    return value;
  }

  private commitModalTransform(): void {
    const modal = this.modalTransform;
    if (!modal) {
      return;
    }
    this.modalTransform = null;
    this.clearSnapMarker();
    if (modal.element) {
      const element = modal.element;
      const after = element.vertices.map((vertex) =>
        element.node.mesh.getVertexPosition(vertex)
      );
      const changed = after.some((position, index) =>
        position.some(
          (value, component) =>
            Math.abs(value - element.before[index][component]) > 1e-7
        )
      );
      if (changed) {
        const operation =
          modal.kind === 'translate'
            ? 'Move'
            : modal.kind === 'rotate'
              ? 'Rotate'
              : 'Scale';
        this.history.execute(
          new TransformVerticesCommand(
            element.node.mesh,
            element.vertices,
            element.before,
            after,
            element.node.id,
            `${operation} ${modal.targetLabel}`,
            element.node
          )
        );
      } else {
        this.publish();
      }
      return;
    }
    const after = this.cloneTransform(modal.target.transform);
    const changed =
      after.position.some(
        (value, index) =>
          Math.abs(value - modal.before.position[index]) > 1e-7
      ) ||
      after.rotation.some(
        (value, index) =>
          Math.abs(value - modal.before.rotation[index]) > 1e-7
      ) ||
      after.scale.some(
        (value, index) => Math.abs(value - modal.before.scale[index]) > 1e-7
      );
    if (changed) {
      this.history.execute(
        'primitive' in modal.target
          ? new TransformNodeCommand(modal.target, modal.restBefore, after)
          : new TransformGroupCommand(modal.target, modal.restBefore, after)
      );
      this.syncAnimationTransformEdit(modal.target);
    } else if (modal.animationTargetKind !== null) {
      modal.target.setTransform(modal.restBefore);
      this.applyAnimationPose();
    } else {
      this.publish();
    }
  }

  private cancelModalTransform(): void {
    const modal = this.modalTransform;
    if (!modal) {
      return;
    }
    this.modalTransform = null;
    this.clearSnapMarker();
    if (modal.element) {
      for (let index = 0; index < modal.element.vertices.length; index += 1) {
        modal.element.node.mesh.setVertexPosition(
          modal.element.vertices[index],
          modal.element.before[index]
        );
      }
      if (modal.element.modifiersActive) {
        this.syncScene();
      } else {
        this.renderer.refreshNode(modal.element.node.id);
        this.updateSelectionGizmoFrame();
      }
      this.publish();
      return;
    }
    modal.target.setTransform(modal.restBefore);
    if (modal.animationTargetKind !== null) {
      this.applyAnimationPose();
    } else {
      this.syncScene();
      this.publish();
    }
  }

  private selectionGizmoLabel(
    mode: GizmoMode,
    count: number,
    selectionMode: SelectionMode
  ): string {
    const singular =
      selectionMode === 'vertex'
        ? 'vertex'
        : selectionMode === 'edge'
          ? 'edge'
          : 'face';
    const verb =
      mode === 'translate' ? 'Move' : mode === 'rotate' ? 'Rotate' : 'Scale';
    return `${verb} ${count} ${singular}${count === 1 ? '' : 's'}`;
  }

  private beginSelectionGizmoDrag(
    hit: GizmoHit,
    sample: PointerSample,
    node: MeshNode
  ): boolean {
    const selected = this.modalSelectedVertices(node);
    const frame = this.renderer.getGizmoFrame();
    const ray = this.renderer.getPointerRay(sample.clientX, sample.clientY);
    if (!selected || !frame || !ray) {
      return false;
    }
    const parent =
      node.parentId !== null
        ? this.document.getGroup(node.parentId)
        : null;
    const worldMatrix = parent
      ? transformMatrix(parent.transform).multiply(
          transformMatrix(node.transform)
        )
      : transformMatrix(node.transform);
    const inverseWorld = worldMatrix.clone().invert();
    const inverseWorldLinear = new Matrix3().setFromMatrix4(inverseWorld);
    const selectedBefore = selected.vertices.map((vertex) =>
      node.mesh.getVertexPosition(vertex)
    );
    const pivot = this.selectionTransformPivot(node, selectedBefore);
    const proportional = this.proportionalVertexPlan(
      node,
      selected.vertices
    );
    const before = proportional?.before ?? selectedBefore;
    const weights =
      proportional?.weights ?? new Array<number>(before.length).fill(1);
    if (hit.axis === 'view' && hit.mode === 'rotate') {
      return false;
    }
    const axisWorld =
      hit.axis === 'view'
        ? null
        : worldAxis(hit.axis, frame.quaternion).normalize();
    let startParameter = 0;
    let plane: Plane | null = null;
    let basis: { u: Vector3; v: Vector3 } | null = null;
    let startAngle = 0;
    let startHit: Vector3 | null = null;
    let startDistance = 0;
    if (hit.mode === 'rotate' && axisWorld) {
      plane = new Plane().setFromNormalAndCoplanarPoint(
        axisWorld,
        frame.origin
      );
      const point = ray.intersectPlane(plane, new Vector3());
      if (!point) {
        return false;
      }
      basis = planeBasis(axisWorld);
      startAngle = angleAroundAxis(point, frame.origin, basis);
    } else if (hit.axis === 'view' && hit.mode === 'translate') {
      plane = this.renderer.createCameraFacingPlane(frame.origin);
      startHit = ray.intersectPlane(plane, new Vector3());
      if (!startHit) {
        return false;
      }
    } else if (!axisWorld && hit.mode !== 'scale') {
      return false;
    } else if (!axisWorld) {
      const pivot = this.renderer.worldToClient(frame.origin);
      if (!pivot) {
        return false;
      }
      startDistance = Math.hypot(
        sample.clientX - pivot.x,
        sample.clientY - pivot.y
      );
    } else if (axisWorld) {
      const parameter = closestAxisParameter(
        ray,
        frame.origin,
        axisWorld
      );
      if (parameter === null) {
        return false;
      }
      startParameter = parameter;
    }
    this.selectionGizmoDrag = {
      pointerId: sample.pointerId,
      mode: hit.mode,
      axis: hit.axis,
      orientation: this.transformOrientation,
      node,
      vertices: proportional?.vertices ?? selected.vertices,
      before,
      weights,
      pivot,
      worldMatrix,
      inverseWorld,
      inverseWorldLinear,
      selectionMode: selected.mode,
      selectionCount: selected.count,
      origin: frame.origin.clone(),
      axisWorld,
      size: frame.size,
      startParameter,
      startX: sample.clientX,
      startY: sample.clientY,
      startDistance,
      startHit,
      plane,
      basis,
      startAngle
    };
    this.publish();
    return true;
  }

  private updateSelectionGizmoDrag(sample: PointerSample): void {
    const drag = this.selectionGizmoDrag;
    if (!drag) {
      return;
    }
    const ray = this.renderer.getPointerRay(sample.clientX, sample.clientY);
    if (!ray) {
      return;
    }
    const positions: Vec3[] = drag.before.map(
      (position) => [...position] as Vec3
    );
    const geometryCandidate =
      drag.mode === 'translate'
        ? this.geometrySnapCandidate(
            sample.clientX,
            sample.clientY,
            new Set([drag.node.id])
          )
        : (this.clearSnapMarker(), null);
    if (drag.mode === 'translate') {
      if (drag.axis === 'view') {
        if (!drag.plane || !drag.startHit) {
          return;
        }
        const point = ray.intersectPlane(drag.plane, new Vector3());
        if (!point) {
          return;
        }
        let localDelta = point
          .sub(drag.startHit)
          .applyMatrix3(drag.inverseWorldLinear);
        if (geometryCandidate) {
          const target = geometryCandidate.point
            .clone()
            .applyMatrix4(drag.inverseWorld);
          localDelta = new Vector3(
            target.x - drag.pivot[0],
            target.y - drag.pivot[1],
            target.z - drag.pivot[2]
          );
        } else if (this.snapEnabled) {
          localDelta.set(
            snapScalar(localDelta.x, this.snapStep),
            snapScalar(localDelta.y, this.snapStep),
            snapScalar(localDelta.z, this.snapStep)
          );
        }
        for (let index = 0; index < positions.length; index += 1) {
          const weight = drag.weights[index] ?? 1;
          positions[index] = [
            drag.before[index][0] + localDelta.x * weight,
            drag.before[index][1] + localDelta.y * weight,
            drag.before[index][2] + localDelta.z * weight
          ];
        }
      } else {
        if (!drag.axisWorld) {
          return;
        }
        const parameter = closestAxisParameter(
          ray,
          drag.origin,
          drag.axisWorld
        );
        if (parameter === null) {
          return;
        }
        let delta = parameter - drag.startParameter;
        if (geometryCandidate) {
          const projected = drag.origin
            .clone()
            .addScaledVector(
              drag.axisWorld,
              geometryCandidate.point
                .clone()
                .sub(drag.origin)
                .dot(drag.axisWorld)
            );
          delta = projected.clone().sub(drag.origin).dot(drag.axisWorld);
          this.renderer.setSnapCandidate(projected);
        } else if (this.snapEnabled) {
          delta = snapScalar(delta, this.snapStep);
        }
        const localDelta = drag.axisWorld
          .clone()
          .multiplyScalar(delta)
          .applyMatrix3(drag.inverseWorldLinear);
        for (let index = 0; index < positions.length; index += 1) {
          const weight = drag.weights[index] ?? 1;
          positions[index] = [
            drag.before[index][0] + localDelta.x * weight,
            drag.before[index][1] + localDelta.y * weight,
            drag.before[index][2] + localDelta.z * weight
          ];
        }
      }
    } else if (drag.mode === 'scale') {
      const uniform = drag.axis === 'view';
      let factor = 1;
      let axisIndex = 0;
      if (uniform) {
        const pivot = this.renderer.worldToClient(drag.origin);
        if (!pivot) {
          return;
        }
        const distance = Math.hypot(
          sample.clientX - pivot.x,
          sample.clientY - pivot.y
        );
        factor = radialScaleFactor(drag.startDistance, distance);
      } else {
        if (!drag.axisWorld) {
          return;
        }
        const parameter = closestAxisParameter(
          ray,
          drag.origin,
          drag.axisWorld
        );
        if (parameter === null) {
          return;
        }
        factor = Math.max(
          0.001,
          1 + (parameter - drag.startParameter) / (drag.size * 0.9)
        );
        axisIndex = drag.axis === 'x' ? 0 : drag.axis === 'y' ? 1 : 2;
      }
      if (this.snapEnabled) {
        factor = snapScaleFactor(factor, this.scaleSnapStep, true);
      }
      if (uniform || drag.orientation === 'local') {
        for (let index = 0; index < positions.length; index += 1) {
          const weight = drag.weights[index] ?? 1;
          const weightedFactor = 1 + (factor - 1) * weight;
          const offset = [
            drag.before[index][0] - drag.pivot[0],
            drag.before[index][1] - drag.pivot[1],
            drag.before[index][2] - drag.pivot[2]
          ];
          if (uniform) {
            offset[0] *= weightedFactor;
            offset[1] *= weightedFactor;
            offset[2] *= weightedFactor;
          } else {
            offset[axisIndex] *= weightedFactor;
          }
          positions[index] = [
            drag.pivot[0] + offset[0],
            drag.pivot[1] + offset[1],
            drag.pivot[2] + offset[2]
          ];
        }
      } else {
        const pivotWorld = new Vector3(
          drag.pivot[0],
          drag.pivot[1],
          drag.pivot[2]
        ).applyMatrix4(drag.worldMatrix);
        for (let index = 0; index < positions.length; index += 1) {
          const weight = drag.weights[index] ?? 1;
          const weightedFactor = 1 + (factor - 1) * weight;
          const world = new Vector3(
            drag.before[index][0],
            drag.before[index][1],
            drag.before[index][2]
          ).applyMatrix4(drag.worldMatrix);
          const offset = world.sub(pivotWorld);
          offset.setComponent(
            axisIndex,
            offset.getComponent(axisIndex) * weightedFactor
          );
          const result = pivotWorld
            .clone()
            .add(offset)
            .applyMatrix4(drag.inverseWorld);
          positions[index] = [result.x, result.y, result.z];
        }
      }
    } else {
      if (drag.axis === 'view' || !drag.plane || !drag.basis) {
        return;
      }
      const point = ray.intersectPlane(drag.plane, new Vector3());
      if (!point) {
        return;
      }
      const angle = angleAroundAxis(point, drag.origin, drag.basis);
      let radians = shortestAngleDelta(drag.startAngle, angle);
      radians = snapRotationRadians(
        radians,
        this.rotationSnapStep,
        this.snapEnabled
      );
      const axisVector = GIZMO_AXIS_VECTORS[drag.axis];
      if (drag.orientation === 'local') {
        for (let index = 0; index < positions.length; index += 1) {
          const weight = drag.weights[index] ?? 1;
          const rotation = new Quaternion().setFromAxisAngle(
            axisVector,
            radians * weight
          );
          const offset = new Vector3(
            drag.before[index][0] - drag.pivot[0],
            drag.before[index][1] - drag.pivot[1],
            drag.before[index][2] - drag.pivot[2]
          ).applyQuaternion(rotation);
          positions[index] = [
            drag.pivot[0] + offset.x,
            drag.pivot[1] + offset.y,
            drag.pivot[2] + offset.z
          ];
        }
      } else {
        if (!drag.axisWorld) {
          return;
        }
        const pivotWorld = new Vector3(
          drag.pivot[0],
          drag.pivot[1],
          drag.pivot[2]
        ).applyMatrix4(drag.worldMatrix);
        for (let index = 0; index < positions.length; index += 1) {
          const weight = drag.weights[index] ?? 1;
          const rotation = new Quaternion().setFromAxisAngle(
            drag.axisWorld,
            radians * weight
          );
          const world = new Vector3(
            drag.before[index][0],
            drag.before[index][1],
            drag.before[index][2]
          ).applyMatrix4(drag.worldMatrix);
          const offset = world.sub(pivotWorld).applyQuaternion(rotation);
          const result = pivotWorld
            .clone()
            .add(offset)
            .applyMatrix4(drag.inverseWorld);
          positions[index] = [result.x, result.y, result.z];
        }
      }
    }
    for (let index = 0; index < drag.vertices.length; index += 1) {
      drag.node.mesh.setVertexPosition(drag.vertices[index], positions[index]);
    }
    this.updateSelectionGizmoFrame();
    if (drag.node.getEvaluatedMesh().modifiersActive) {
      this.syncScene();
    } else {
      this.renderer.refreshNode(drag.node.id);
    }
    this.publish();
  }

  private finishSelectionGizmoDrag(): void {
    const drag = this.selectionGizmoDrag;
    if (!drag) {
      return;
    }
    this.selectionGizmoDrag = null;
    this.clearSnapMarker();
    const after = drag.vertices.map((vertex) =>
      drag.node.mesh.getVertexPosition(vertex)
    );
    const changed = after.some((position, index) =>
      position.some(
        (value, component) =>
          Math.abs(value - drag.before[index][component]) > 1e-7
      )
    );
    if (changed) {
      this.history.execute(
        new TransformVerticesCommand(
          drag.node.mesh,
          drag.vertices,
          drag.before,
          after,
          drag.node.id,
          this.selectionGizmoLabel(
            drag.mode,
            drag.selectionCount,
            drag.selectionMode
          ),
          drag.node
        )
      );
    } else {
      this.publish();
    }
  }

  private cancelSelectionGizmoDrag(): void {
    const drag = this.selectionGizmoDrag;
    if (!drag) {
      return;
    }
    this.selectionGizmoDrag = null;
    this.clearSnapMarker();
    for (let index = 0; index < drag.vertices.length; index += 1) {
      drag.node.mesh.setVertexPosition(drag.vertices[index], drag.before[index]);
    }
    this.updateSelectionGizmoFrame();
    if (drag.node.getEvaluatedMesh().modifiersActive) {
      this.syncScene();
    } else {
      this.renderer.refreshNode(drag.node.id);
    }
    this.publish();
  }

  private beginGizmoDrag(
    hit: GizmoHit,
    sample: PointerSample,
    target: MeshNode | SceneGroup
  ): boolean {
    if (this.meshPoseEdit) {
      return false;
    }
    const frame = this.renderer.getGizmoFrame();
    const ray = this.renderer.getPointerRay(sample.clientX, sample.clientY);
    if (!frame || !ray) {
      return false;
    }
    if (hit.axis === 'view' && hit.mode !== 'scale') {
      return false;
    }
    const axisWorld =
      hit.axis === 'view'
        ? null
        : worldAxis(hit.axis, frame.quaternion).normalize();
    let startParameter = 0;
    let startDistance = 0;
    let plane: Plane | null = null;
    let basis: { u: Vector3; v: Vector3 } | null = null;
    let startAngle = 0;

    if (hit.axis === 'view') {
      const pivot = this.renderer.worldToClient(frame.origin);
      if (!pivot) {
        return false;
      }
      startDistance = Math.hypot(
        sample.clientX - pivot.x,
        sample.clientY - pivot.y
      );
    } else if (!axisWorld) {
      return false;
    } else if (hit.mode === 'rotate') {
      plane = new Plane().setFromNormalAndCoplanarPoint(axisWorld, frame.origin);
      const point = ray.intersectPlane(plane, new Vector3());
      if (!point) {
        return false;
      }
      basis = planeBasis(axisWorld);
      startAngle = angleAroundAxis(point, frame.origin, basis);
    } else {
      const parameter = closestAxisParameter(ray, frame.origin, axisWorld);
      if (parameter === null) {
        return false;
      }
      startParameter = parameter;
    }

    const restBefore = this.cloneTransform(target.transform);
    const posed =
      this.workspace === 'animation'
        ? this.animationPose.get(target.id)
        : undefined;
    const before = posed
      ? this.cloneTransform(posed)
      : this.cloneTransform(target.transform);
    if (posed) {
      // Edit from the visible animated pose. The edit becomes the rest
      // transform immediately and the stale preview pose is removed; press
      // Key to write it back into the animation track.
      target.setTransform(before);
      this.animationPose.delete(target.id);
      this.syncScene();
    }
    this.gizmoDrag = {
      pointerId: sample.pointerId,
      mode: hit.mode,
      axis: hit.axis,
      orientation: this.transformOrientation,
      target,
      before,
      restBefore,
      animationTargetKind: posed
        ? ('primitive' in target ? 'node' : 'group')
        : null,
      origin: frame.origin,
      axisWorld,
      size: frame.size,
      startParameter,
      startDistance,
      plane,
      basis,
      startAngle,
      dragged: false
    };
    this.publish();
    return true;
  }

  private updateGizmoDrag(sample: PointerSample): void {
    const drag = this.gizmoDrag;
    if (!drag) {
      return;
    }
    const ray = this.renderer.getPointerRay(sample.clientX, sample.clientY);
    if (!ray) {
      return;
    }
    const next = this.cloneTransform(drag.before);
    const geometryCandidate =
      drag.mode === 'translate'
        ? this.geometrySnapCandidate(
            sample.clientX,
            sample.clientY,
            this.snapExclusionsFor(drag.target)
          )
        : (this.clearSnapMarker(), null);

    if (drag.mode === 'translate') {
      if (!drag.axisWorld) {
        return;
      }
      const parameter = closestAxisParameter(ray, drag.origin, drag.axisWorld);
      if (parameter === null) {
        return;
      }
      let delta = parameter - drag.startParameter;
      let worldDelta = drag.axisWorld.clone().multiplyScalar(delta);
      if (geometryCandidate) {
        const projected = drag.origin
          .clone()
          .addScaledVector(
            drag.axisWorld,
            geometryCandidate.point
              .clone()
              .sub(drag.origin)
              .dot(drag.axisWorld)
          );
        worldDelta = projected.clone().sub(drag.origin);
        this.renderer.setSnapCandidate(projected);
      } else if (this.snapEnabled) {
        const components = [
          Math.abs(drag.axisWorld.x),
          Math.abs(drag.axisWorld.y),
          Math.abs(drag.axisWorld.z)
        ];
        const dominant = components.indexOf(Math.max(...components));
        if (components[dominant] > 0.999) {
          const targetWorld = drag.origin.clone().add(worldDelta);
          const snapped = snapScalar(
            targetWorld.getComponent(dominant),
            this.snapStep
          );
          targetWorld.setComponent(dominant, snapped);
          worldDelta = targetWorld.sub(drag.origin);
        } else {
          delta = snapScalar(delta, this.snapStep);
          worldDelta = drag.axisWorld.clone().multiplyScalar(delta);
        }
      }

      if ('primitive' in drag.target && drag.target.parentId !== null) {
        const parent = this.document.getGroup(drag.target.parentId);
        if (parent) {
          worldDelta.applyMatrix3(
            new Matrix3().setFromMatrix4(
              transformMatrix(parent.transform).invert()
            )
          );
        }
      }
      next.position = [
        drag.before.position[0] + worldDelta.x,
        drag.before.position[1] + worldDelta.y,
        drag.before.position[2] + worldDelta.z
      ];
    } else if (drag.mode === 'scale') {
      let factor: number;
      if (drag.axis === 'view') {
        const pivot = this.renderer.worldToClient(drag.origin);
        if (!pivot) {
          return;
        }
        const distance = Math.hypot(
          sample.clientX - pivot.x,
          sample.clientY - pivot.y
        );
        factor = radialScaleFactor(drag.startDistance, distance);
      } else {
        if (!drag.axisWorld) {
          return;
        }
        const parameter = closestAxisParameter(ray, drag.origin, drag.axisWorld);
        if (parameter === null) {
          return;
        }
        const delta = parameter - drag.startParameter;
        factor = Math.max(0.001, 1 + delta / (drag.size * 0.9));
      }
      if (this.snapEnabled) {
        factor = snapScaleFactor(factor, this.scaleSnapStep, true);
      }
      next.scale = [...drag.before.scale];
      if (drag.axis === 'view') {
        next.scale = [
          clampScaleComponent(drag.before.scale[0] * factor),
          clampScaleComponent(drag.before.scale[1] * factor),
          clampScaleComponent(drag.before.scale[2] * factor)
        ];
      } else {
        const axisIndex = drag.axis === 'x' ? 0 : drag.axis === 'y' ? 1 : 2;
        next.scale[axisIndex] = clampScaleComponent(
          drag.before.scale[axisIndex] * factor
        );
      }
    } else {
      if (!drag.plane || !drag.basis || drag.axis === 'view') {
        return;
      }
      const point = ray.intersectPlane(drag.plane, new Vector3());
      if (!point) {
        return;
      }
      const angle = angleAroundAxis(point, drag.origin, drag.basis);
      let delta = shortestAngleDelta(drag.startAngle, angle);
      delta = snapRotationRadians(
        delta,
        this.rotationSnapStep,
        this.snapEnabled
      );
      const start = new Quaternion().setFromEuler(
        new Euler(
          drag.before.rotation[0],
          drag.before.rotation[1],
          drag.before.rotation[2],
          'XYZ'
        )
      );
      let rotated: Quaternion;
      if (drag.orientation === 'global') {
        let parent = new Quaternion();
        if ('primitive' in drag.target && drag.target.parentId !== null) {
          const group = this.document.getGroup(drag.target.parentId);
          if (group) {
            parent = new Quaternion().setFromEuler(
              new Euler(
                group.transform.rotation[0],
                group.transform.rotation[1],
                group.transform.rotation[2],
                'XYZ'
              )
            );
          }
        }
        const startWorld = parent.clone().multiply(start);
        const worldAxis = GIZMO_AXIS_VECTORS[drag.axis];
        const deltaWorld = new Quaternion().setFromAxisAngle(
          worldAxis,
          delta
        );
        const newWorld = deltaWorld.multiply(startWorld);
        rotated = parent.invert().multiply(newWorld);
      } else {
        const local = GIZMO_AXIS_VECTORS[drag.axis];
        const deltaQuaternion = new Quaternion().setFromAxisAngle(
          local,
          delta
        );
        rotated = start.multiply(deltaQuaternion);
      }
      const euler = new Euler().setFromQuaternion(rotated, 'XYZ');
      next.rotation = [euler.x, euler.y, euler.z];
    }

    const current = drag.target.transform;
    const changed =
      next.position.some((value, i) => Math.abs(value - current.position[i]) > 1e-7) ||
      next.rotation.some((value, i) => Math.abs(value - current.rotation[i]) > 1e-7) ||
      next.scale.some((value, i) => Math.abs(value - current.scale[i]) > 1e-7);
    if (!changed) {
      return;
    }
    drag.target.setTransform(next);
    drag.dragged = true;
    this.syncScene();
    this.publish();
  }

  private finishGizmoDrag(): void {
    const drag = this.gizmoDrag;
    if (!drag) {
      return;
    }
    this.gizmoDrag = null;
    this.clearSnapMarker();
    const after = this.cloneTransform(drag.target.transform);
    const changed =
      drag.dragged ||
      after.position.some(
        (value, i) => Math.abs(value - drag.before.position[i]) > 1e-7
      ) ||
      after.rotation.some(
        (value, i) => Math.abs(value - drag.before.rotation[i]) > 1e-7
      ) ||
      after.scale.some(
        (value, i) => Math.abs(value - drag.before.scale[i]) > 1e-7
      );
    if (changed) {
      this.history.execute(
        'primitive' in drag.target
          ? new TransformNodeCommand(drag.target, drag.restBefore, after)
          : new TransformGroupCommand(drag.target, drag.restBefore, after)
      );
      this.syncAnimationTransformEdit(drag.target);
    } else if (drag.animationTargetKind !== null) {
      drag.target.setTransform(drag.restBefore);
      this.applyAnimationPose();
    } else {
      this.publish();
    }
  }

  private setPointerReading(sample: PointerSample | null): void {
    this.pointer = sample
      ? {
          type: sample.pointerType,
          pressure: sample.pressure,
          tiltX: sample.tiltX,
          tiltY: sample.tiltY
        }
      : null;

    // A drag move will publish with fresh position data immediately after this
    // diagnostic update; avoid a redundant reactive pass in that path.
    if (!this.drag) {
      this.publish();
    }
  }

  private loopContext(): ReplaceMeshLoopTransition['before'] {
    if (!this.lastLoopCut) {
      return null;
    }
    return {
      nodeId: this.lastLoopCut.node.id,
      edge: this.lastLoopCut.edge,
      baseMesh: this.lastLoopCut.baseMesh,
      t: this.lastLoopCut.t
    };
  }

  private afterDocumentChanged(event: HistoryEvent): void {
    this.refreshMotionLocks();
    this.pruneUvSelection();
    this.renderer.refreshTexture();
    if (
      event.command instanceof AudioAssetCommand ||
      (event.command instanceof CompositeCommand &&
        event.command.label === 'Add audio')
    ) {
      this.autosave.markTextureDirty();
    }
    if (
      event.command instanceof TextureAssetCommand ||
      event.command instanceof PaintTextureCommand ||
      event.command instanceof CreateTextureAssetCommand ||
      event.command instanceof DeleteTextureAssetCommand ||
      event.command instanceof SetTextureFilterCommand ||
      event.command instanceof SetTextureAlphaModeCommand ||
      event.command instanceof RenameTextureAssetCommand ||
      event.command instanceof BakeLightingCommand ||
      (event.command instanceof CompositeCommand &&
        (event.command.label === 'Bake lighting' ||
          event.command.label === 'Prepare bake atlas'))
    ) {
      this.autosave.markTextureDirty();
    }
    if (event.command instanceof SetTextureAlphaModeCommand) {
      this.renderer.clearAllTextureMaterials();
    }
    this.uvRevision += 1;
    if (event.command instanceof ReplaceMeshCommand) {
      const loopContext =
        event.action === 'undo'
          ? event.command.loopContextBefore
          : event.command.loopContextAfter;
      const loopNode = loopContext
        ? this.document.getNode(loopContext.nodeId)
        : null;
      this.lastLoopCut =
        loopContext && loopNode
          ? {
              node: loopNode,
              edge: loopContext.edge,
              baseMesh: loopContext.baseMesh,
              t: loopContext.t
            }
          : null;
    } else if (
      event.command instanceof MoveVertexCommand ||
      event.command instanceof TransformVerticesCommand ||
      event.command instanceof JoinNodesCommand
    ) {
      this.lastLoopCut = null;
    } else if (
      this.lastLoopCut !== null &&
      !this.document.getNode(this.lastLoopCut.node.id)
    ) {
      this.lastLoopCut = null;
    }
    this.armedAction = null;
    if (this.activeLightId !== null && !this.document.getLight(this.activeLightId)) {
      this.activeLightId = null;
    }
    if (this.activeGroupId !== null && !this.document.getGroup(this.activeGroupId)) {
      this.activeGroupId = null;
    }
    if (this.activeGroupId !== null) {
      this.activeNodeId = null;
      this.selectedNodeIds.clear();
      this.selection.clear();
      this.selection.setContext(null, this.selection.mode);
    } else {
      const liveIds = new Set(this.document.nodes.map((node) => node.id));
      for (const id of [...this.selectedNodeIds]) {
        if (!liveIds.has(id)) {
          this.selectedNodeIds.delete(id);
        }
      }
      if (this.activeNodeId === null || !liveIds.has(this.activeNodeId)) {
        this.activeNodeId =
          [...this.selectedNodeIds][0] ?? this.document.nodes[0]?.id ?? null;
      }
      if (this.activeNodeId === null) {
        this.selectedNodeIds.clear();
      } else if (!this.selectedNodeIds.has(this.activeNodeId)) {
        this.selectedNodeIds.add(this.activeNodeId);
      }
    }

    if (
      this.activeNodeId === null ||
      (this.activeNodeId !== null && !this.document.getNode(this.activeNodeId))
    ) {
      this.selection.setContext(this.activeNodeId, this.selection.mode);
    }

    const active = this.getActiveNode();
    if (active) {
      if (this.selection.nodeId !== active.id) {
        this.selection.setContext(active.id, this.selection.mode);
      }
      const limit =
        this.selection.mode === 'vertex'
          ? active.mesh.vertexCount
          : this.selection.mode === 'edge'
            ? active.mesh.edgeCount
            : active.mesh.faceCount;
      this.selection.prune(limit);
    } else {
      this.selection.setContext(null, this.selection.mode);
    }

    if (event.command.journalPatch && this.shapeEdit === null) {
      try {
        const direction = event.action === 'undo' ? 'backward' : 'forward';
        const patch = event.command.journalPatch(direction);
        if (patch) {
          if (Array.isArray(patch)) {
            for (const item of patch as readonly import('../project/journal').JournalPatch[]) {
              this.autosave.record(item);
            }
          } else {
            this.autosave.record(patch as import('../project/journal').JournalPatch);
          }
        }
      } catch (error) {
        // Autosave is safety infrastructure; a journal failure must not break
        // undo or leave the viewport out of sync with the document.
        this.autosaveError = this.errorMessage(error);
      }
    }

    const animationChanged =
      event.command instanceof SetAnimationCommand ||
      (event.command instanceof CompositeCommand &&
        event.command.label === 'Import GLB');
    const geometryModulationRefresh =
      (this.workspace === 'animation' ||
        this.workspace === 'render' ||
        this.workspace === 'light') &&
      (this.document.animation.activeClip.modulators.some(
        (modulator) =>
          modulator.enabled &&
          (modulator.targetKind === 'modifier' ||
            modulator.targetKind === 'shape-key')
      ) ||
        this.document.nodes.some((node) =>
          node.modifiers.some(
            (modifier) => modifier.enabled && modifier.type === 'wave'
          )
        ));
    if (
      (animationChanged || geometryModulationRefresh) &&
      this.meshPoseEdit === null
    ) {
      if (
        this.workspace === 'animation' ||
        this.workspace === 'render' ||
        this.workspace === 'light'
      ) {
        this.applyAnimationPose();
      } else {
        this.clearAnimationPose();
        this.publish();
      }
      return;
    }
    this.syncScene();
    this.publish();
  }

  private updateSelectionGizmoFrame(): void {
    const node = this.getActiveNode();
    const parent =
      node && node.parentId !== null
        ? this.document.getGroup(node.parentId)
        : null;
    const worldMatrix = node
      ? parent
        ? transformMatrix(parent.transform).multiply(
            transformMatrix(node.transform)
          )
        : transformMatrix(node.transform)
      : null;
    const customPivot =
      node &&
      worldMatrix &&
      this.transformPivotMode === 'custom' &&
      workspaceCan(this.workspace, 'edit3d')
        ? this.customTransformPivots.get(node.id) ?? null
        : null;
    this.renderer.setCustomTransformPivotMarker(
      customPivot && worldMatrix
        ? new Vector3(
            customPivot[0],
            customPivot[1],
            customPivot[2]
          ).applyMatrix4(worldMatrix)
        : null
    );
    const selected =
      node && this.getActiveGroup() === null
        ? this.modalSelectedVertices(node)
        : null;
    const selectedPositions =
      node && selected
        ? selected.vertices.map((vertex) =>
            node.mesh.getVertexPosition(vertex)
          )
        : null;
    if (
      this.proportionalEditing &&
      workspaceCan(this.workspace, 'edit3d') &&
      worldMatrix &&
      selectedPositions &&
      selectedPositions.length > 0
    ) {
      const guideCenter = transformPivot(selectedPositions, 'median');
      this.renderer.setProportionalGuide(
        new Vector3(
          guideCenter[0],
          guideCenter[1],
          guideCenter[2]
        ).applyMatrix4(worldMatrix),
        this.proportionalRadius
      );
    } else {
      this.renderer.setProportionalGuide(null);
    }
    if (!node || !worldMatrix || !selectedPositions || selectedPositions.length === 0) {
      this.renderer.setSelectionGizmoFrame(null, null);
      return;
    }
    const pivot = this.selectionTransformPivot(node, selectedPositions);
    const parentQuaternion = parent
      ? new Quaternion().setFromEuler(
          new Euler(
            parent.transform.rotation[0],
            parent.transform.rotation[1],
            parent.transform.rotation[2],
            'XYZ'
          )
        )
      : new Quaternion();
    const localQuaternion = new Quaternion().setFromEuler(
      new Euler(
        node.transform.rotation[0],
        node.transform.rotation[1],
        node.transform.rotation[2],
        'XYZ'
      )
    );
    const worldQuaternion = parentQuaternion.multiply(localQuaternion);
    const origin = new Vector3(
      pivot[0],
      pivot[1],
      pivot[2]
    ).applyMatrix4(worldMatrix);
    this.renderer.setSelectionGizmoFrame(
      origin,
      this.transformOrientation === 'global'
        ? new Quaternion()
        : worldQuaternion
    );
  }

  /** Build world-space annotation segments, including the live stroke. */
  private syncAnnotationOverlay(): void {
    const show =
      annotationsVisible(this.workspace, this.renderCameraView) &&
      (this.document.annotations.all.length > 0 || this.annotationStroke !== null);
    if (!show) {
      this.renderer.setAnnotationSegments(null);
      return;
    }
    const positions: number[] = [];
    const appendStroke = (stroke: AnnotationStrokeSnapshot): void => {
      if (stroke.points.length < 2) {
        return;
      }
      let matrix: Matrix4 | null = null;
      if (stroke.referenceNodeId) {
        const node = this.document.getNode(stroke.referenceNodeId);
        if (!node) {
          return;
        }
        const parent = node.parentId
          ? this.document.getGroup(node.parentId)
          : null;
        matrix = transformMatrix(
          worldTransformForNode(node.transform, parent?.transform ?? null)
        );
      }
      for (let index = 0; index < stroke.points.length - 1; index += 1) {
        const a = new Vector3(...stroke.points[index]);
        const b = new Vector3(...stroke.points[index + 1]);
        if (matrix) {
          a.applyMatrix4(matrix);
          b.applyMatrix4(matrix);
        }
        positions.push(a.x, a.y, a.z, b.x, b.y, b.z);
      }
    };
    for (const stroke of this.document.annotations.all) {
      appendStroke(stroke);
    }
    if (this.annotationStroke) {
      appendStroke({
        id: 'live-annotation',
        referenceNodeId: this.annotationStroke.referenceNodeId,
        points: this.annotationStroke.points
      });
    }
    this.renderer.setAnnotationSegments(
      positions.length > 0 ? new Float32Array(positions) : null
    );
  }

  /** Enable or disable the Pencil/mouse annotation overlay tool. Touch is excluded. */
  setAnnotationMode(enabled: boolean): void {
    if (this.annotationMode === enabled) {
      return;
    }
    if (enabled && this.workspace === 'render' && this.renderCameraView) {
      this.notify(
        'warning',
        'Annotation unavailable',
        'Exit the camera view to annotate the scene.'
      );
      return;
    }
    if (this.annotationStroke) {
      this.annotationStroke = null;
    }
    if (this.modalTransform) {
      this.cancelModalTransform();
    }
    if (this.armedAction) {
      this.armedAction = null;
      this.renderer.setActionPreviewLine(null);
    }
    this.annotationMode = enabled;
    this.lassoMode = false;
    if (enabled) {
      this.transformMode = 'select';
    }
    this.syncScene();
    this.publish();
  }

  /** Remove the most recent annotation stroke. */
  undoLastAnnotation(): void {
    const before = this.document.annotations.snapshot();
    const last = before[before.length - 1];
    if (!last) {
      return;
    }
    const after = before.slice(0, -1);
    this.document.annotations.apply(after);
    this.history.execute(
      new SetAnnotationsCommand(
        this.document.annotations,
        before,
        after,
        'Undo annotation'
      )
    );
    this.syncAnnotationOverlay();
    this.publish();
  }

  /** Remove all annotation strokes as one undoable edit. */
  clearAnnotations(): void {
    const before = this.document.annotations.snapshot();
    if (before.length === 0) {
      return;
    }
    this.document.annotations.clear();
    this.history.execute(
      new SetAnnotationsCommand(
        this.document.annotations,
        before,
        [],
        'Clear annotations'
      )
    );
    this.syncAnnotationOverlay();
    this.publish();
  }

  /** Drawing plane and optional reference-space attachment for annotations. */
  private annotationPlane(): {
    plane: Plane;
    referenceNodeId: string | null;
    inverse: Matrix4 | null;
  } | null {
    const node = this.getActiveNode();
    if (node?.reference) {
      const parent = node.parentId
        ? this.document.getGroup(node.parentId)
        : null;
      const matrix = transformMatrix(
        worldTransformForNode(node.transform, parent?.transform ?? null)
      );
      const origin = new Vector3().setFromMatrixPosition(matrix);
      const normal = new Vector3(0, 0, 1).transformDirection(matrix);
      return {
        plane: new Plane().setFromNormalAndCoplanarPoint(normal, origin),
        referenceNodeId: node.id,
        inverse: matrix.clone().invert()
      };
    }
    const group = this.getActiveGroup();
    const target = group ?? node;
    let point = new Vector3();
    if (target) {
      const parent =
        target instanceof MeshNode
          ? this.document.getGroup(target.parentId)
          : null;
      point = new Vector3().setFromMatrixPosition(
        transformMatrix(
          worldTransformForNode(
            target.transform,
            parent?.transform ?? null
          )
        )
      );
    } else {
      const view = this.renderer.captureCameraView();
      point = new Vector3(...view.target);
    }
    return {
      plane: this.renderer.createCameraFacingPlane(point),
      referenceNodeId: null,
      inverse: null
    };
  }

  private beginAnnotationStroke(sample: PointerSample): boolean {
    if (
      this.annotationStroke ||
      (sample.pointerType !== 'pen' && sample.pointerType !== 'mouse')
    ) {
      // Annotation is deliberately Pencil/mouse only; finger touch remains
      // navigation/selection.
      return false;
    }
    const target = this.annotationPlane();
    if (!target) {
      return false;
    }
    const hit = this.renderer.intersectPointerPlane(
      sample.clientX,
      sample.clientY,
      target.plane
    );
    if (!hit) {
      return false;
    }
    const point = target.inverse
      ? hit.applyMatrix4(target.inverse)
      : hit;
    this.annotationStroke = {
      pointerId: sample.pointerId,
      points: [[point.x, point.y, point.z]],
      referenceNodeId: target.referenceNodeId
    };
    this.syncAnnotationOverlay();
    this.publish();
    return true;
  }

  private moveAnnotationStroke(sample: PointerSample): void {
    const stroke = this.annotationStroke;
    if (!stroke || stroke.pointerId !== sample.pointerId) {
      return;
    }
    const target = this.annotationPlane();
    if (!target) {
      return;
    }
    const hit = this.renderer.intersectPointerPlane(
      sample.clientX,
      sample.clientY,
      target.plane
    );
    if (!hit) {
      return;
    }
    const point = target.inverse
      ? hit.applyMatrix4(target.inverse)
      : hit;
    const last = stroke.points[stroke.points.length - 1];
    if (
      Math.hypot(
        point.x - last[0],
        point.y - last[1],
        point.z - last[2]
      ) < 0.003
    ) {
      return;
    }
    if (stroke.points.length >= 4096) {
      return;
    }
    stroke.points.push([point.x, point.y, point.z]);
    this.syncAnnotationOverlay();
    this.publish();
  }

  private finishAnnotationStroke(): void {
    const stroke = this.annotationStroke;
    if (!stroke) {
      return;
    }
    this.annotationStroke = null;
    if (stroke.points.length < 2) {
      this.syncAnnotationOverlay();
      this.publish();
      return;
    }
    const before = this.document.annotations.snapshot();
    this.document.annotations.add(stroke.points, stroke.referenceNodeId);
    const after = this.document.annotations.snapshot();
    this.history.execute(
      new SetAnnotationsCommand(
        this.document.annotations,
        before,
        after,
        'Add annotation'
      )
    );
    this.syncAnnotationOverlay();
    this.publish();
  }

  private cancelAnnotationStroke(): void {
    if (!this.annotationStroke) {
      return;
    }
    this.annotationStroke = null;
    this.syncAnnotationOverlay();
    this.publish();
  }

  /**
   * Selection overlays stay visible in Paint whenever a paint selection
   * exists; the selection tool mode only controls pointer behavior.
   */
  private selectionOverlayVisible(): boolean {
    return (
      workspaceCan(this.workspace, 'select3d') &&
      (this.workspace !== 'paint' ||
        this.paintSelection?.active === true ||
        this.selection.count > 0)
    );
  }

  /** Orbit guide for the active camera in Render. */
  private activeCameraOrbitGuide(): CameraOrbitGuide | null {
    if (
      this.workspace !== 'render' ||
      this.renderCameraView ||
      this.activeCameraId === null
    ) {
      return null;
    }
    const modulator = this.document.animation.activeClip.modulators.find(
      (item) =>
        item.enabled &&
        item.kind === 'orbit' &&
        item.targetKind === 'camera' &&
        item.targetId === this.activeCameraId
    );
    return modulator
      ? {
          pivot: [...modulator.pivot] as [number, number, number],
          radius: modulator.radius,
          height: modulator.height
        }
      : null;
  }

  /** Interaction/edit states that make a full scene reconciliation unsafe. */
  private selectionSyncIsBlocked(): boolean {
    return (
      this.animationPlaying ||
      this.shapeEdit !== null ||
      this.meshPoseEdit !== null ||
      this.deformPreview !== null ||
      this.modalTransform !== null ||
      this.drag !== null ||
      this.gizmoDrag !== null ||
      this.imagePlacement !== null
    );
  }

  /** Nodes whose selection state is self-contained in their node view. */
  private selectionNodeIsFastPathSafe(node: MeshNode | null): boolean {
    return (
      node === null ||
      (node.rig === null &&
        !node.reference &&
        !node.modifiers.some((modifier) => modifier.enabled))
    );
  }

  /**
   * Whether selection-only renderer reconciliation is safe.
   *
   * Modifiers, rigs, references, active previews, and light highlighting can
   * affect renderer state beyond node interactions, so those cases keep the
   * full scene-sync path.
   */
  private canUseSelectionFastPath(
    previousNodeId: string | null,
    previousLightId: string | null,
    blockedBefore: boolean
  ): boolean {
    if (
      blockedBefore ||
      this.selectionSyncIsBlocked() ||
      (previousLightId !== null && this.activeLightId === null)
    ) {
      return false;
    }
    const previous =
      (previousNodeId !== null
        ? this.document.getNode(previousNodeId)
        : null) ?? null;
    return (
      this.selectionNodeIsFastPathSafe(previous) &&
      this.selectionNodeIsFastPathSafe(this.getActiveNode())
    );
  }

  /** Update only selection-dependent renderer state, not scene geometry. */
  private syncSelectionScene(): void {
    this.updateSelectionGizmoFrame();
    const overlayVisible = this.selectionOverlayVisible();
    this.renderer.syncSelection(
      this.activeNodeId,
      this.activeGroupId,
      this.selection.mode,
      overlayVisible ? this.displaySelectionValues() : [],
      workspaceCan(this.workspace, 'edit3d') ? this.transformMode : 'select',
      this.transformOrientation,
      overlayVisible
    );
  }

  private syncScene(): void {
    this.updateSelectionGizmoFrame();
    const rigAssets = new Map(
      this.document.rigAssets.map((asset) => [asset.id, asset])
    );
    const activeClip = this.document.animation.activeClip;
    const clipTime = Math.max(
      0,
      (this.animationFrame - activeClip.startFrame) /
        Math.max(1, this.document.animation.fps)
    );
    const rigPoses = new Map<
      string,
      { clipIndex: number | null; time: number }
    >();
    for (const node of this.document.nodes) {
      if (node.rig === null) {
        continue;
      }
      const binding = node.rig.clipBindings[activeClip.id] ?? null;
      rigPoses.set(node.id, {
        clipIndex: binding !== null && binding >= 0 ? binding : null,
        time: clipTime
      });
    }
    this.renderer.setLighting(
      this.posedLightSummaries(),
      this.document.ambientColor,
      this.document.ambientIntensity,
      this.activeLightId,
      this.workspace === 'light'
    );
    this.renderer.setAmbientOcclusion(this.document.ambientOcclusion);
    this.renderer.setFog(this.document.fog);
    this.renderer.setEnvironmentBackground(this.document.background);
    this.renderer.syncScene(
      [...this.document.nodes, ...this.prefabProxyNodesForScene()],
      this.document.groups,
      this.activeNodeId,
      this.activeGroupId,
      this.selection.mode,
      this.selectionOverlayVisible()
        ? this.displaySelectionValues()
        : [],
      workspaceCan(this.workspace, 'edit3d') ? this.transformMode : 'select',
      this.transformOrientation,
      this.selectionOverlayVisible(),
      this.animationPose,
      this.isSubdivisionCageNode(this.getActiveNode())
        ? this.activeNodeId
        : null,
      rigAssets,
      rigPoses
    );
    this.renderer.setCameraGizmos(
      this.posedCameraSummaries(),
      this.activeCameraId,
      this.workspace === 'render' && !this.renderCameraView,
      this.renderVirtualWidth / Math.max(1, this.renderVirtualHeight)
    );
    this.renderer.setCameraOrbitGuide(this.activeCameraOrbitGuide());
    this.syncAnnotationOverlay();
  }

  /** Current object size in local axes, in internal meters. */
  private activeDimensionsSnapshot(
    poseScale?: readonly [number, number, number]
  ): [number, number, number] | null {
    const node = this.activeGroupId === null ? this.getActiveNode() : null;
    if (!node || node.reference) {
      return null;
    }
    if (node.rig) {
      const asset = this.document.getRigAsset(node.rig.assetId);
      if (!asset) {
        return null;
      }
      const scale = poseScale ?? node.transform.scale;
      const dimensions: [number, number, number] = [
        Math.abs(asset.bounds.max[0] - asset.bounds.min[0]) *
          Math.abs(scale[0]),
        Math.abs(asset.bounds.max[1] - asset.bounds.min[1]) *
          Math.abs(scale[1]),
        Math.abs(asset.bounds.max[2] - asset.bounds.min[2]) *
          Math.abs(scale[2])
      ];
      return dimensions.every(Number.isFinite) ? dimensions : null;
    }
    const evaluated = node.getEvaluatedMesh();
    if (evaluated.error) {
      return null;
    }
    const bounds = evaluated.mesh.getBounds();
    const scale = poseScale ?? node.transform.scale;
    const dimensions: [number, number, number] = [
      Math.abs(bounds.max[0] - bounds.min[0]) * Math.abs(scale[0]),
      Math.abs(bounds.max[1] - bounds.min[1]) * Math.abs(scale[1]),
      Math.abs(bounds.max[2] - bounds.min[2]) * Math.abs(scale[2])
    ];
    return dimensions.every(Number.isFinite) ? dimensions : null;
  }

  private cloneTransform(transform: NodeTransform): NodeTransform {
    return {
      position: [...transform.position],
      rotation: [...transform.rotation],
      scale: [...transform.scale]
    };
  }

  private getSettings(): ProjectSettings {
    return {
      shading: this.shading,
      ps1Snap: this.ps1Snap,
      ps1Affine: this.ps1Affine,
      renderEffects: this.renderEffects.map((effect) => ({ ...effect })),
      lengthUnit: this.lengthUnit
    };
  }

  private async makeCheckpoint(): Promise<{
    bytes: Uint8Array;
    settings: ProjectSettings;
  }> {
    const settings = this.getSettings();
    const textures = await this.textureLibrary.exportRecords();
    return {
      bytes: encodeLpoly(this.document, settings, textures),
      settings
    };
  }

  private async initializePersistence(): Promise<void> {
    const recovery = await this.autosave.findRecovery();
    if (this.disposed) {
      return;
    }
    if (recovery) {
      this.pendingRecovery = recovery;
      this.recoveryAvailable = true;
      this.recoveryUpdatedAt = recovery.updatedAt;
      this.publish();
      return;
    }
    const checkpoint = await this.makeCheckpoint();
    await this.autosave.start(checkpoint.bytes, checkpoint.settings);
    this.publish();
  }

  private receiveAutosaveState(state: AutosaveState): void {
    this.autosaveStatus = state.status;
    this.lastAutosavedAt = state.lastSavedAt;
    this.autosaveError = state.error;
    this.publish();
  }

  private async applyProjectTextures(decoded: DecodedProject): Promise<void> {
    if (decoded.textures) {
      this.renderer.clearAllTextureMaterials();
      await this.textureLibrary.importRecords(decoded.textures);
    }
    const active = this.getActiveNode();
    const activeAsset = this.textureLibrary.get(active?.textureId ?? null);
    if (activeAsset && (activeAsset.role ?? 'model') === 'model') {
      this.textureLibrary.setActive(activeAsset.id);
    } else {
      const modelAsset =
        this.textureLibrary
          .summaries()
          .find((asset) => (asset.role ?? 'model') === 'model')?.id ?? null;
      if (modelAsset) {
        this.textureLibrary.setActive(modelAsset);
      }
    }
    this.syncScene();
    this.renderer.refreshTexture();
    this.publish();
  }

  private applyLoadedDocument(
    decoded: DecodedProject,
    name: string,
    preserveTextures = false
  ): void {
    this.disposePaintSelection();
    this.clearPaintCloneSource(false);
    this.paintSelectionMode = null;
    this.paintSelectionOverlayCache = null;
    this.renderer.clearAllTextureMaterials();
    if (!preserveTextures) {
      this.textureLibrary.reset(512);
    }
    this.document.replaceRigAssets(decoded.document.rigAssets);
    this.document.replaceNodes(decoded.document.nodes);
    this.document.replaceGroups(decoded.document.groups);
    this.document.replaceLights(decoded.document.lights);
    this.document.replaceCameras(decoded.document.cameras);
    this.document.replaceAnimation(decoded.document.animation);
    this.document.annotations.apply(decoded.document.annotations.snapshot());
    this.lastLoopCut = null;
    this.armedAction = null;
    this.renderer.setActionPreviewLine(null);
    this.refreshMotionLocks();
    this.stopAnimationLoop();
    this.deformPreview = null;
    this.animationFrame = decoded.document.animation.startFrame;
    this.animationPose.clear();
    this.document.ambientColor = decoded.document.ambientColor;
    this.document.ambientIntensity = decoded.document.ambientIntensity;
    this.document.ambientOcclusion = { ...decoded.document.ambientOcclusion };
    this.document.fog = { ...decoded.document.fog };
    this.document.background = { ...decoded.document.background };
    this.projectName = name;
    this.lengthUnit = normalizeLengthUnit(decoded.settings.lengthUnit);
    this.pendingObjImportFile = null;
    this.activeGroupId = null;
    this.subdivisionResultView = false;
    this.activeLightId = this.document.lights[0]?.id ?? null;
    this.activeCameraId = this.document.cameras[0]?.id ?? null;
    this.activeNodeId = this.document.nodes[0]?.id ?? null;
    this.selectedNodeIds.clear();
    if (this.activeNodeId) {
      this.selectedNodeIds.add(this.activeNodeId);
    }
    this.selection.setContext(this.activeNodeId, 'vertex');
    this.selectedVertexDragClear();
    this.history.clear();
    this.workspaceShading = { ...DEFAULT_WORKSPACE_SHADING };
    this.timelineVisible = false;
    this.workspaceShading[this.workspace] = decoded.settings.shading;
    this.shading = decoded.settings.shading;
    const legacyEffects: RenderEffect[] = [];
    if (decoded.settings.ps1Snap) {
      legacyEffects.push(
        createRenderEffect('vertex-snap', 'legacy-vertex-snap')
      );
    }
    if (decoded.settings.ps1Affine) {
      legacyEffects.push(
        createRenderEffect('affine-texture', 'legacy-affine-texture')
      );
    }
    this.renderEffects = decoded.settings.renderEffects
      ? decoded.settings.renderEffects.map((effect) => ({ ...effect }))
      : legacyEffects;
    const material = materialEffectSettings(this.renderEffects);
    this.ps1Snap = material.snap;
    this.ps1Affine = material.affine;
    if (material.snap || material.affine) {
      if (!isPs1ShadingMode(this.shading)) {
        this.shading = 'texture-wire';
        this.workspaceShading[this.workspace] = this.shading;
      }
      this.renderShading = 'texture';
    }
    this.ps1PreviousShading = null;
    this.ps1PreviousRenderShading = null;
    this.renderer.setShadingMode(this.shading);
    this.renderer.setPs1Options(
      this.ps1Snap,
      this.ps1Affine,
      material.resolution
    );
    this.syncScene();
    this.renderer.resetCameraOrientation();
    this.renderer.frameActiveNode();
  }

  private selectedVertexDragClear(): void {
    if (this.drag) {
      this.drag = null;
    }
  }

  private errorMessage(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
  }

  private publish(): void {
    if (!this.disposed) {
      this.validatePaintCloneSource();
      this.validatePaintSelectionContext();
      if (this.workspace === 'render') {
        this.renderPreviewRevision += 1;
      }
      this.syncUvSelectionIfChanged();
      this.onSnapshot(this.getSnapshot());
    }
  }

  /**
   * Link the UV corner selection to the current 3D element selection.
   *
   * The signature check keeps a UV-only selection edit from being overwritten:
   * only a change in active node, element mode, or selected 3D elements rebuilds
   * the UV set.
   */
  private uvSourceSignature(): string {
    return `${this.getActiveNode()?.id ?? ''}|${this.selection.mode}|${this.selection.values().join(',')}`;
  }

  private syncUvSelectionIfChanged(): void {
    if (!this.uvOpen) {
      return;
    }
    const signature = this.uvSourceSignature();
    if (signature === this.lastUvSourceSignature) {
      return;
    }
    this.lastUvSourceSignature = signature;
    this.rebuildUvSelection();
  }

  /** Select all corners of the given faces in the UV editor. */
  private selectUvCornersForFaces(node: MeshNode, faces: readonly number[]): void {
    this.uvSelection.clear();
    const selected = new Set(faces);
    let chart: number | null = null;
    const charts = extractUvCharts(node.mesh);
    for (let index = 0; index < charts.length; index += 1) {
      if (charts[index].faces.some((face) => selected.has(face))) {
        chart = index;
        break;
      }
    }
    for (const face of faces) {
      const start = node.mesh.faceHalfEdge[face];
      let current = start;
      do {
        this.uvSelection.add(current);
        current = node.mesh.heNext[current];
      } while (current !== start);
    }
    this.uvActiveChart = chart;
    this.uvRevision += 1;
  }

  /**
   * Highlight the 3D faces owning the selected UV corners.
   *
   * The UV set is intentionally not rebuilt from those faces: a UV pick on one
   * corner should not silently expand to every corner of the linked face. The
   * source signature is advanced before the publish so the normal 3D-to-UV sync
   * does not overwrite the precise UV selection.
   */
  private linkUvSelectionTo3d(): void {
    const node = this.getActiveNode();
    if (!node) {
      return;
    }
    if (this.uvSelection.size === 0) {
      this.selection.clear();
      this.lastUvSourceSignature = this.uvSourceSignature();
      this.syncScene();
      return;
    }
    const faces = new Set<number>();
    for (const corner of this.uvSelection) {
      if (corner < 0 || corner >= node.mesh.halfEdgeCount) {
        continue;
      }
      const face = node.mesh.heFace[corner];
      if (face >= 0) {
        faces.add(face);
      }
    }
    if (faces.size === 0) {
      return;
    }
    if (this.selection.mode !== 'face') {
      this.selection.setMode('face');
      if (this.axisLock !== null) {
        this.axisLock = null;
      }
    }
    this.selection.setValues(Array.from(faces).sort((a, b) => a - b));
    this.lastUvSourceSignature = this.uvSourceSignature();
    this.syncScene();
  }

  private rebuildUvSelection(): void {
    this.uvSelection.clear();
    const node = this.getActiveNode();
    if (!node || this.selection.count === 0) {
      this.uvRevision += 1;
      return;
    }
    const mesh = node.mesh;
    const selected = new Set(this.selection.values());
    if (this.selection.mode === 'face') {
      for (const face of selected) {
        if (face < 0 || face >= mesh.faceCount) {
          continue;
        }
        const start = mesh.faceHalfEdge[face];
        let halfEdge = start;
        do {
          this.uvSelection.add(halfEdge);
          halfEdge = mesh.heNext[halfEdge];
        } while (halfEdge !== start);
      }
    } else if (this.selection.mode === 'vertex') {
      for (let halfEdge = 0; halfEdge < mesh.halfEdgeCount; halfEdge += 1) {
        if (selected.has(mesh.heOrigin[halfEdge])) {
          this.uvSelection.add(halfEdge);
        }
      }
    } else {
      for (const edge of selected) {
        if (edge < 0 || edge >= mesh.edgeCount) {
          continue;
        }
        const halfEdge = mesh.edgeHalfEdge[edge];
        for (const side of [halfEdge, mesh.heTwin[halfEdge]]) {
          if (side < 0) {
            continue;
          }
          this.uvSelection.add(side);
          this.uvSelection.add(mesh.heNext[side]);
        }
      }
    }
    this.uvRevision += 1;
  }

  private pruneUvSelection(): void {
    const node = this.getActiveNode();
    const limit = node?.mesh.halfEdgeCount ?? 0;
    for (const corner of this.uvSelection) {
      if (corner < 0 || corner >= limit) {
        this.uvSelection.delete(corner);
      }
    }
    for (const corner of this.uvPins) {
      if (corner < 0 || corner >= limit) {
        this.uvPins.delete(corner);
      }
    }
  }
}
