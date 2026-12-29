import {
  AlwaysStencilFunc,
  AmbientLight,
  Box3,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  ClampToEdgeWrapping,
  Color,
  DirectionalLight,
  DoubleSide,
  Fog,
  FogExp2,
  FrontSide,
  EquirectangularReflectionMapping,
  Group as ThreeGroup,
  KeepStencilOp,
  LineBasicMaterial,
  LineSegments,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  PCFShadowMap,
  OrthographicCamera,
  PerspectiveCamera,
  Plane,
  PointLight,
  Points,
  PointsMaterial,
  Quaternion,
  ReplaceStencilOp,
  Raycaster,
  Scene,
  SRGBColorSpace,
  LinearFilter,
  LinearMipmapLinearFilter,
  RepeatWrapping,
  Texture,
  type Ray,
  ShaderMaterial,
  type Material,
  Vector2,
  Vector3,
  WebGLRenderer,
  WebGLRenderTarget,
  type WebGLRendererParameters
} from 'three';
import type { Theme } from '../../design/theme';
import type { MeshNode, NodeTransform, SelectionMode } from '../scene/MeshNode';
import type { HalfEdgeMesh } from '../geometry/HalfEdgeMesh';
import type { SceneGroup } from '../scene/SceneGroup';
import type { LightSummary } from '../scene/SceneLight';
import {
  RENDER_ORTHOGRAPHIC_FAR,
  RENDER_ORTHOGRAPHIC_NEAR,
  RENDER_PERSPECTIVE_FAR,
  RENDER_PERSPECTIVE_NEAR,
  type RenderStillOptions
} from './renderSettings';
import {
  FinalShadowTracer,
  type FinalAlphaMask,
  type FinalCasterGeometry,
  type FinalShadowLight
} from './FinalShadowTracer';
import type {
  ShadingMode,
  TransformMode,
  TransformOrientation
} from '../editor/types';
import { ObjectGizmo, type GizmoHit } from './ObjectGizmo';
import type { SurfaceHit } from './SurfaceHit';
import type { ProjectedPaintMesh } from './PaintProjection';
import type {
  GeometrySnapCandidate,
  GeometrySnapTarget
} from '../editor/snapping';
import {
  CameraRig,
  type AxisProjection,
  type AxisName,
  type ProjectionMode
} from './CameraRig';
import { ViewportGrid } from './Grid';
import {
  ScatterBatchView,
  type ScatterBatchInstance
} from './ScatterBatchView';
import { RigNodeView } from './RigNodeView';
import type { RigAsset } from '../scene/RigAsset';
import { MeshNodeView } from './MeshNodeView';
import { FrontWireBatch } from './FrontWireBatch';
import { StaticSurfaceBatcher } from './StaticSurfaceBatcher';
import type { OutlineModifier } from '../geometry/modifiers';
import { LightGizmos } from './LightGizmos';
import { CameraGizmos } from './CameraGizmos';
import { CameraOrbitGizmo, type CameraOrbitGuide } from './CameraOrbitGizmo';
import { TransformPivotMarker } from './TransformPivotMarker';
import { ProportionalRadiusGizmo } from './ProportionalRadiusGizmo';
import { SubdivisionGhostView } from './SubdivisionGhostView';
import { ambientVisibility, bakeNormalSign } from '../lighting/bake';
import {
  DEFAULT_AMBIENT_OCCLUSION,
  type AmbientOcclusionSettings
} from '../lighting/ao';
import { AnnotationOverlay } from './AnnotationOverlay';
import {
  applyPs1Fog,
  createViewportMaterials,
  disposeViewportMaterials,
  type Ps1Uniforms,
  type ViewportMaterials
} from './materials';
import { DEFAULT_FOG, fogAmount, type FogSettings } from './fog';
import {
  backgroundFallbackColor,
  buildSkyboxImage,
  hexToRgbBytes,
  sampleGradientScreen,
  sampleSkyboxImage,
  sceneBackgroundKey,
  type SceneBackground
} from './background';

/** Screen-space radius, in CSS pixels, used for topology picking. */
export const PICK_RADIUS_CSS = 16;


/** Convert one 0–255 sRGB channel to linear light. */
function srgbToLinear(channel: number): number {
  const value = channel / 255;
  return value <= 0.04045
    ? value / 12.92
    : Math.pow((value + 0.055) / 1.055, 2.4);
}

/** Convert linear light to one 0–255 sRGB channel. */
function linearToSrgb(value: number): number {
  const clamped = Math.max(0, Math.min(1, value));
  const channel =
    clamped <= 0.0031308
      ? clamped * 12.92
      : 1.055 * Math.pow(clamped, 1 / 2.4) - 0.055;
  return Math.round(channel * 255);
}

const DESKTOP_PIXEL_RATIO_CAP = 2;
const TOUCH_PIXEL_RATIO_CAP = 1.5;
/** AO preview is CPU-facing; keep the interactive budget bounded. */
const MAX_AO_PREVIEW_FACES = 16000;
const DIRECTIONAL_SHADOW_MAP_SIZE = 2048;
const POINT_SHADOW_MAP_SIZE = 512;
/** Cap the offline mask so iPad final renders stay bounded. */
const MAX_FINAL_MASK_WIDTH = 640;

/** Optional callbacks for the editor runtime that owns this viewport. */
interface ViewportRendererOptions {
  readonly onViewChanged?: (orientation: readonly AxisProjection[]) => void;
  readonly resolveNodeTexture?: (node: MeshNode) => Texture | null;
  readonly resolveNodeTextureId?: (node: MeshNode) => string | null;
  readonly resolveNodeAlphaMode?: (node: MeshNode) => 'opaque' | 'cutout' | 'blend';
  readonly resolveNodeAlphaMask?: (node: MeshNode) => FinalAlphaMask | null;
}

/**
 * Owns the WebGL2 viewport, scene, camera, materials, and on-demand scheduler.
 *
 * The renderer never owns document state. Each `MeshNodeView` derives and owns
 * only its GPU resources; the editor runtime remains the source of truth for
 * nodes, active object, selection, and history.
 */
export class ViewportRenderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly cameraRig = new CameraRig();
  private readonly grid: ViewportGrid;
  private readonly materials: ViewportMaterials;
  private fog: FogSettings = { ...DEFAULT_FOG };
  private environmentBackgroundKey = '';
  private environmentBackgroundTexture: Texture | null = null;
  private ps1Snap = false;
  private ps1Affine = false;
  private ps1Resolution: readonly [number, number] = [320, 240];
  private outlineMaskMaterial!: MeshBasicMaterial;
  private readonly nodeViews = new Map<string, MeshNodeView>();
  private readonly frontWireBatch: FrontWireBatch;
  private readonly staticSurfaces: StaticSurfaceBatcher;
  private readonly rigViews = new Map<string, RigNodeView>();
  private readonly subdivisionGhosts = new Map<string, SubdivisionGhostView>();
  private readonly scatterBatches = new Map<string, ScatterBatchView>();
  private lastSyncedNodes: readonly MeshNode[] = [];
  private readonly textureMaterials = new Map<
    string,
    { texture: Texture | null; alphaMode: 'opaque' | 'cutout' | 'blend'; materials: ViewportMaterials }
  >();
  private readonly referenceMaterials = new Map<
    string,
    {
      material: MeshBasicMaterial;
      texture: Texture | null;
      opacity: number;
      inFront: boolean;
    }
  >();
  private readonly resolveNodeTexture: (node: MeshNode) => Texture | null;
  private readonly resolveNodeTextureId: (node: MeshNode) => string | null;
  private readonly resolveNodeAlphaMode: (node: MeshNode) => 'opaque' | 'cutout' | 'blend';
  private readonly resolveNodeAlphaMask: (node: MeshNode) => FinalAlphaMask | null;
  private readonly groupViews = new Map<string, ThreeGroup>();
  private readonly objectGizmo: ObjectGizmo;
  private readonly lightGizmos = new LightGizmos();
  private readonly cameraGizmos = new CameraGizmos();
  private readonly cameraOrbitGizmo = new CameraOrbitGizmo();
  private readonly transformPivotMarker: TransformPivotMarker;
  private readonly proportionalRadiusGizmo: ProportionalRadiusGizmo;
  private readonly annotations: AnnotationOverlay;

  private readonly snapMarkerGeometry = new BufferGeometry();
  private readonly snapMarkerMaterial: PointsMaterial;
  private readonly snapMarker: Points;
  private readonly vertexMaterial: PointsMaterial;
  private readonly selectedVertexMaterial: PointsMaterial;
  private readonly pickingMaterial: MeshBasicMaterial;
  private readonly selectedEdgeMaterial: MeshBasicMaterial;
  private readonly selectedOutlineMaterial: LineBasicMaterial;
  private readonly previewLineMaterial: LineBasicMaterial;
  private readonly seamLineMaterial: LineBasicMaterial;
  private readonly seamEdgeMaterial: MeshBasicMaterial;
  private readonly selectedFaceMaterial: MeshBasicMaterial;
  private readonly previewFillMaterial: MeshBasicMaterial;
  private readonly previewFillColor: Color;
  private readonly previewXrayMaterial: MeshBasicMaterial;
  private readonly previewEdgeMaterial: LineBasicMaterial;
  private readonly primitivePreviewGroup = new ThreeGroup();

  private readonly ambientLight: AmbientLight;
  private readonly keyLight: DirectionalLight;
  private readonly fillLight: DirectionalLight;
  private readonly sceneAmbient: AmbientLight;
  private readonly documentLightGroup = new ThreeGroup();
  private readonly documentLights = new Map<
    string,
    {
      readonly id: string;
      readonly kind: 'directional' | 'point';
      readonly light: DirectionalLight | PointLight;
      readonly target: Object3D | null;
      readonly direction: Vector3;
      softness: number;
    }
  >();

  private readonly raycaster = new Raycaster();
  private readonly pointerNdc = new Vector2();
  private readonly scratchDirection = new Vector3();
  private readonly scratchPlaneHit = new Vector3();

  private readonly resizeObserver: ResizeObserver;
  private readonly onViewChanged: ((orientation: readonly AxisProjection[]) => void) | null;
  private readonly handleWindowResize = (): void => {
    this.resize();
  };
  private readonly handleContextLost = (event: Event): void => {
    // Allow WKWebView/WebKit to restore the context after app backgrounding.
    event.preventDefault();
  };
  private readonly handleContextRestored = (): void => {
    this.invalidateShadowMaps();
    this.resize();
    this.schedule();
  };

  private currentMode: ShadingMode = 'texture-wire';
  private shadowMapsDirty = true;
  private lastLightShadowSignature = '';
  private lastDirectionalShadowFitSignature = '';
  private readonly lastRigShadowSignatures = new Map<string, string>();
  private ambientOcclusion: AmbientOcclusionSettings = {
    ...DEFAULT_AMBIENT_OCCLUSION
  };
  private aoDirty = true;
  private aoApplied = false;
  private aoDirtyAt = 0;
  private aoTimer = 0;
  private seamOverlayVisible = false;
  private transformMode: TransformMode = 'select';
  private transformOrientation: TransformOrientation = 'global';
  private actionPreviewLine: Float32Array | null = null;
  private selectionGizmoOrigin: Vector3 | null = null;
  private selectionGizmoQuaternion: Quaternion | null = null;
  private activeNodeId: string | null = null;
  private activeGroupId: string | null = null;
  private pixelRatio = 1;
  private viewportCssWidth = 1;
  private viewportCssHeight = 1;
  private renderCount = 0;
  private rafId = 0;
  private disposed = false;
  private cameraChanged = true;
  private hasFramed = false;

  constructor(
    canvas: HTMLCanvasElement,
    theme: Theme,
    options: ViewportRendererOptions = {}
  ) {
    this.canvas = canvas;
    this.transformPivotMarker = new TransformPivotMarker(theme.accent.color);
    this.proportionalRadiusGizmo = new ProportionalRadiusGizmo(
      theme.accent.color
    );
    this.onViewChanged = options.onViewChanged ?? null;

    const contextAttributes: WebGLContextAttributes = {
      alpha: false,
      antialias: false,
      depth: true,
      stencil: true,
      premultipliedAlpha: false,
      preserveDrawingBuffer: false,
      powerPreference: 'high-performance'
    };
    const context = canvas.getContext('webgl2', contextAttributes);
    if (!context) {
      throw new Error(
        'loupoli needs a WebGL2-capable browser or WebView. Graphics could not start on this device.'
      );
    }

    const rendererParameters: WebGLRendererParameters = {
      canvas,
      context,
      antialias: false,
      alpha: false,
      powerPreference: 'high-performance'
    };
    this.resolveNodeTexture = options.resolveNodeTexture ?? (() => null);
    this.resolveNodeTextureId =
      options.resolveNodeTextureId ?? ((node) => node.textureId);
    this.resolveNodeAlphaMode = options.resolveNodeAlphaMode ?? (() => 'opaque');
    this.resolveNodeAlphaMask = options.resolveNodeAlphaMask ?? (() => null);
    this.renderer = new WebGLRenderer(rendererParameters);
    this.renderer.outputColorSpace = SRGBColorSpace;
    this.renderer.setClearColor(theme.canvas.color, 1);
    this.renderer.autoClear = true;

    this.materials = createViewportMaterials(theme);
    this.frontWireBatch = new FrontWireBatch(
      this.materials.wireOverlay,
      this.materials.wireOverlayTube
    );
    this.scene.add(this.frontWireBatch.group);
    this.staticSurfaces = new StaticSurfaceBatcher();
    this.scene.add(this.staticSurfaces.group);
    this.grid = new ViewportGrid(theme);
    this.scene.add(this.grid.group);
    this.objectGizmo = new ObjectGizmo(theme);
    this.scene.add(this.objectGizmo.group);
    this.annotations = new AnnotationOverlay(theme);
    this.scene.add(this.annotations.group);

    this.vertexMaterial = new PointsMaterial({
      fog: false,
      name: 'loupoli-vertex-handles',
      color: theme.vertexHandle.color,
      size: 7 * this.pixelRatio,
      sizeAttenuation: false,
      transparent: true,
      opacity: Math.max(theme.vertexHandle.alpha, 0.7),
      depthWrite: false,
      toneMapped: false
    });
    this.selectedVertexMaterial = new PointsMaterial({
      fog: false,
      name: 'loupoli-selected-vertex',
      color: theme.accent.color,
      size: 13 * this.pixelRatio,
      sizeAttenuation: false,
      transparent: true,
      opacity: 1,
      depthWrite: false,
      toneMapped: false
    });
    this.pickingMaterial = new MeshBasicMaterial({
      fog: false,
      side: DoubleSide,
      colorWrite: false,
      depthWrite: false
    });
    this.outlineMaskMaterial = new MeshBasicMaterial({
      fog: false,
      name: 'loupoli-outline-mask',
      colorWrite: false,
      depthWrite: false,
      depthTest: false,
      side: DoubleSide,
      stencilWrite: true,
      stencilRef: 1,
      stencilFunc: AlwaysStencilFunc,
      stencilZPass: ReplaceStencilOp,
      stencilFail: KeepStencilOp,
      stencilZFail: KeepStencilOp,
      toneMapped: false
    });
    this.selectedEdgeMaterial = new MeshBasicMaterial({
      fog: false,
      name: 'loupoli-selected-edge',
      color: theme.accent.color,
      transparent: true,
      opacity: 1,
      depthTest: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
      toneMapped: false
    });
    this.selectedOutlineMaterial = new LineBasicMaterial({
      fog: false,
      name: 'loupoli-selected-outline',
      color: theme.accent.color,
      transparent: true,
      opacity: 1,
      depthTest: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
      toneMapped: false
    });
    this.previewLineMaterial = new LineBasicMaterial({
      fog: false,
      name: 'loupoli-action-preview-line',
      color: theme.axisZ.color,
      transparent: true,
      opacity: 1,
      depthTest: false,
      toneMapped: false
    });
    this.seamLineMaterial = new LineBasicMaterial({
      fog: false,
      name: 'loupoli-seam',
      color: theme.seam.color,
      transparent: true,
      opacity: 1,
      depthTest: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
      toneMapped: false
    });
    this.seamEdgeMaterial = new MeshBasicMaterial({
      fog: false,
      name: 'loupoli-seam-tube',
      color: theme.seam.color,
      transparent: true,
      opacity: 1,
      depthTest: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
      toneMapped: false
    });
    this.selectedFaceMaterial = new MeshBasicMaterial({
      fog: false,
      name: 'loupoli-selected-face',
      color: theme.accent.color,
      transparent: true,
      opacity: 0.2,
      side: DoubleSide,
      depthWrite: false,
      depthTest: true,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      toneMapped: false
    });
    this.previewFillColor = theme.solidMaterial.color
      .clone()
      .lerp(theme.accent.color, 0.06);
    this.previewFillMaterial = new MeshBasicMaterial({
      fog: false,
      name: 'loupoli-primitive-preview-fill',
      side: DoubleSide,
      vertexColors: true,
      toneMapped: false
    });
    this.previewXrayMaterial = new MeshBasicMaterial({
      fog: false,
      name: 'loupoli-primitive-preview-xray',
      color: theme.accent.color,
      transparent: true,
      opacity: 0.12,
      depthTest: false,
      depthWrite: false,
      side: DoubleSide,
      toneMapped: false
    });
    this.previewEdgeMaterial = new LineBasicMaterial({
      fog: false,
      name: 'loupoli-primitive-preview-edges',
      color: theme.accent.color,
      transparent: true,
      opacity: 0.96,
      depthTest: false,
      depthWrite: false,
      toneMapped: false
    });
    this.primitivePreviewGroup.name = 'loupoli-primitive-preview';
    this.primitivePreviewGroup.visible = false;
    this.scene.add(this.primitivePreviewGroup);

    this.ambientLight = new AmbientLight(new Color(1, 1, 1), 0.8);
    this.keyLight = new DirectionalLight(theme.keyLight.color, 2);
    this.keyLight.position.set(-4, -6, 8);
    this.fillLight = new DirectionalLight(theme.fillLight.color, 0.4);
    this.fillLight.position.set(5, 4, 3);
    this.sceneAmbient = new AmbientLight(new Color(1, 1, 1), 0.2);
    this.documentLightGroup.name = 'loupoli-document-lights';
    this.scene.add(
      this.ambientLight,
      this.keyLight,
      this.fillLight,
      this.sceneAmbient,
      this.documentLightGroup
    );
    this.scene.add(this.lightGizmos.group);
    this.scene.add(this.cameraGizmos.group);
    this.scene.add(this.cameraOrbitGizmo.group);
    this.scene.add(this.transformPivotMarker.group);
    this.scene.add(this.proportionalRadiusGizmo.group);

    this.snapMarkerGeometry.setAttribute(
      'position',
      new BufferAttribute(new Float32Array(3), 3)
    );
    this.snapMarkerMaterial = new PointsMaterial({
      color: theme.accent.color,
      size: 12,
      sizeAttenuation: false,
      depthTest: false,
      depthWrite: false,
      transparent: true,
      opacity: 0.95,
      toneMapped: false
    });
    this.snapMarker = new Points(this.snapMarkerGeometry, this.snapMarkerMaterial);
    this.snapMarker.name = 'loupoli-snap-marker';
    this.snapMarker.visible = false;
    this.snapMarker.renderOrder = 10;
    this.scene.add(this.snapMarker);

    this.resizeObserver = new ResizeObserver(this.handleWindowResize);
    // Observe the canvas itself, not its parent: the UV split changes the
    // canvas CSS height while the full-viewport parent keeps its size.
    this.resizeObserver.observe(canvas);
    window.addEventListener('resize', this.handleWindowResize);
    canvas.addEventListener('webglcontextlost', this.handleContextLost);
    canvas.addEventListener('webglcontextrestored', this.handleContextRestored);

    this.resize();
    this.applyShadingMode('texture-wire');
    this.schedule();
  }

  private subdivisionLevels(node: MeshNode): number {
    let levels = 1;
    for (const modifier of node.modifiers) {
      if (modifier.type === 'subdivision' && modifier.enabled) {
        levels = Math.max(levels, modifier.levels);
      }
    }
    return levels;
  }

  private hasGeneratedCopies(node: MeshNode): boolean {
    return node.modifiers.some(
      (modifier) =>
        modifier.enabled &&
        (modifier.type === 'mirror' ||
          modifier.type === 'grid-array' ||
          modifier.type === 'radial-array')
    );
  }

  /** Keep the render-only subdivision ghost in sync with the active cage. */
  private syncSubdivisionGhost(
    node: MeshNode,
    evaluated: HalfEdgeMesh,
    cageEditing: boolean,
    parent: Object3D,
    transform: NodeTransform
  ): void {
    let ghost = this.subdivisionGhosts.get(node.id);
    if (!cageEditing) {
      if (ghost) {
        ghost.dispose();
        this.subdivisionGhosts.delete(node.id);
      }
      return;
    }
    if (ghost && ghost.mesh !== evaluated) {
      ghost.dispose();
      this.subdivisionGhosts.delete(node.id);
      ghost = undefined;
    }
    if (!ghost) {
      ghost = new SubdivisionGhostView(
        evaluated,
        this.subdivisionLevels(node),
        this.hasGeneratedCopies(node)
      );
      this.subdivisionGhosts.set(node.id, ghost);
    }
    if (ghost.group.parent !== parent) {
      parent.add(ghost.group);
    }
    ghost.group.position.set(...transform.position);
    ghost.group.rotation.set(...transform.rotation);
    ghost.group.scale.set(...transform.scale);
    ghost.group.visible = node.visible;
    ghost.group.updateMatrixWorld(true);
  }

  /**
   * Reconcile the viewport with the document and session selection.
   *
   * Adding or removing nodes creates/disposes their derived views. Existing
   * views refresh only when their DCEL revision changed or their transform was
   * updated.
   */
  syncScene(
    nodes: readonly MeshNode[],
    groups: readonly SceneGroup[],
    activeNodeId: string | null,
    activeGroupId: string | null,
    selectionMode: SelectionMode,
    selectedElements: readonly number[],
    transformMode: TransformMode,
    transformOrientation: TransformOrientation,
    showEditHandles = true,
    animationPose: ReadonlyMap<string, NodeTransform> = new Map(),
    subdivisionCageNodeId: string | null = null,
    rigAssets: ReadonlyMap<string, RigAsset> = new Map(),
    rigPoses: ReadonlyMap<string, { clipIndex: number | null; time: number }> = new Map()
  ): void {
    const incoming = new Set(nodes.map((node) => node.id));
    let shadowChanged = false;
    let staticMatricesChanged = false;
    const rigShadowSignatures = new Map<string, string>();

    for (const [id, view] of this.nodeViews) {
      if (!incoming.has(id)) {
        view.dispose();
        this.nodeViews.delete(id);
        shadowChanged = true;
      }
    }
    for (const [id, ghost] of this.subdivisionGhosts) {
      if (!incoming.has(id)) {
        ghost.dispose();
        this.subdivisionGhosts.delete(id);
      }
    }
    for (const [id, view] of this.rigViews) {
      if (!incoming.has(id)) {
        view.dispose();
        this.rigViews.delete(id);
        shadowChanged = true;
      }
    }

    const incomingGroups = new Set(groups.map((group) => group.id));
    for (const [id, wrapper] of this.groupViews) {
      if (!incomingGroups.has(id)) {
        wrapper.removeFromParent();
        wrapper.clear();
        this.groupViews.delete(id);
      }
    }
    for (const group of groups) {
      let wrapper = this.groupViews.get(group.id);
      if (!wrapper) {
        wrapper = new ThreeGroup();
        wrapper.name = `loupoli-group-${group.id}`;
        this.groupViews.set(group.id, wrapper);
        this.scene.add(wrapper);
        shadowChanged = true;
        staticMatricesChanged = true;
      }
      const transform = animationPose.get(group.id) ?? group.transform;
      if (this.transformDiffers(wrapper, transform)) {
        shadowChanged = true;
        staticMatricesChanged = true;
      }
      if (wrapper.visible !== group.visible) {
        shadowChanged = true;
      }
      wrapper.position.set(...transform.position);
      wrapper.rotation.set(...transform.rotation);
      wrapper.scale.set(...transform.scale);
      wrapper.visible = group.visible;
      wrapper.updateMatrixWorld(true);
    }

    for (const node of nodes) {
      if (node.rig !== null) {
        const previousRig = this.rigViews.get(node.id);
        const rigPose = rigPoses.get(node.id);
        const pose = animationPose.get(node.id) ?? node.transform;
        rigShadowSignatures.set(
          node.id,
          [
            node.rig.assetId,
            node.rig.materialMode,
            node.textureId ?? '',
            rigPose ? `${rigPose.clipIndex ?? '-'}:${rigPose.time}` : '',
            pose.position.join(','),
            pose.rotation.join(','),
            pose.scale.join(','),
            node.visible ? '1' : '0',
            node.parentId ?? ''
          ].join('|')
        );
        this.syncRigNode(node, rigAssets.get(node.rig.assetId) ?? null, rigPoses.get(node.id), animationPose);
        const nextRig = this.rigViews.get(node.id);
        if (
          !previousRig ||
          !nextRig ||
          previousRig.assetId !== nextRig.assetId
        ) {
          shadowChanged = true;
        }
        continue;
      }
      let view = this.nodeViews.get(node.id);
      const evaluated = node.getEvaluatedMesh();
      const cageEditing = node.id === subdivisionCageNodeId;
      const cage = cageEditing ? node.getSubdivisionCageMesh() : null;
      const displayMesh = cageEditing
        ? (cage?.mesh ?? node.mesh)
        : evaluated.mesh;
      if (view && view.boundMesh !== displayMesh) {
        view.dispose();
        this.nodeViews.delete(node.id);
        view = undefined;
        shadowChanged = true;
      }
      const created = view === undefined;
      if (!view) {
        view = new MeshNodeView(
          node,
          this.materials,
          this.overlayMaterials(),
          displayMesh
        );
        this.nodeViews.set(node.id, view);
        view.setShadingMode(this.currentMode);
        view.setSeamVisible(this.seamOverlayVisible);
        view.setOutlineResolution(this.viewportCssWidth, this.viewportCssHeight);
        shadowChanged = true;
      }
      const pose = animationPose.get(node.id) ?? node.transform;
      const geometryRevision = view.renderedGeometryRevision;
      const previousShading = view.surfaceShadingStyle;
      const previousDoubleSided = view.doubleSidedStyle;
      const previousReference = view.isReference;
      const previousParent = view.group.parent;
      const transformChanged = this.transformDiffers(view.group, pose);
      const parent =
        node.parentId !== null
          ? (this.groupViews.get(node.parentId) ?? this.scene)
          : this.scene;
      if (
        !created &&
        (transformChanged || previousParent !== parent)
      ) {
        staticMatricesChanged = true;
      }
      if (
        !created &&
        (transformChanged ||
          previousParent !== parent ||
          view.group.visible !== node.visible ||
          previousShading !== node.surfaceShading ||
          previousDoubleSided !== node.doubleSided)
      ) {
        shadowChanged = true;
      }
      view.setSurfaceShading(node.surfaceShading);
      let materialChanged = false;
      if (node.reference) {
        view.setSurfaceMaterials(this.materials);
        view.setReferenceMaterial(this.referenceMaterialFor(node));
        view.setOutline(null);
      } else {
        view.setReferenceMaterial(null);
        materialChanged = view.setSurfaceMaterials(this.materialsForNode(node));
        const stale = this.referenceMaterials.get(node.id);
        if (stale) {
          stale.material.dispose();
          this.referenceMaterials.delete(node.id);
        }
        const outline = node.modifiers.find(
          (modifier): modifier is OutlineModifier =>
            modifier.type === 'outline' && modifier.enabled
        );
        // The outline belongs to the final result; a cage view would trace the
        // pre-subdivision stack instead.
        view.setOutline(cageEditing ? null : (outline ?? null));
      }
      if (
        materialChanged ||
        previousReference !== view.isReference
      ) {
        shadowChanged = true;
      }

      if (view.group.parent !== parent) {
        parent.add(view.group);
      }

      view.setTransform(pose);
      view.setDoubleSided(node.doubleSided);
      view.setVisible(node.visible);
      view.refreshMesh();
      if (
        !created &&
        view.renderedGeometryRevision !== geometryRevision
      ) {
        shadowChanged = true;
      }
      const isActive =
        activeGroupId === null && node.id === activeNodeId;
      view.setInteraction(
        isActive,
        selectionMode,
        isActive ? selectedElements : [],
        showEditHandles &&
          (cageEditing || !evaluated.modifiersActive) &&
          !node.reference
      );
      this.syncSubdivisionGhost(
        node,
        evaluated.mesh,
        cageEditing && evaluated.error === null,
        parent,
        animationPose.get(node.id) ?? node.transform
      );
    }
    for (const [id, signature] of rigShadowSignatures) {
      if (this.lastRigShadowSignatures.get(id) !== signature) {
        shadowChanged = true;
        this.lastRigShadowSignatures.set(id, signature);
      }
    }
    for (const id of [...this.lastRigShadowSignatures.keys()]) {
      if (!rigShadowSignatures.has(id)) {
        this.lastRigShadowSignatures.delete(id);
        shadowChanged = true;
      }
    }

    this.syncScatterBatches(nodes, animationPose);

    const referencedTextures = new Set(
      nodes
        .map((node) => this.resolveNodeTextureId(node))
        .filter((id): id is string => id !== null)
    );
    for (const id of [...this.textureMaterials.keys()]) {
      if (!referencedTextures.has(id)) {
        this.clearTextureMaterials(id);
      }
    }
    const incomingIds = new Set(nodes.map((node) => node.id));
    for (const [id, entry] of this.referenceMaterials) {
      if (!incomingIds.has(id)) {
        entry.material.dispose();
        this.referenceMaterials.delete(id);
      }
    }

    this.activeGroupId = groups.some((group) => group.id === activeGroupId)
      ? activeGroupId
      : null;
    this.activeNodeId =
      this.activeGroupId === null &&
      nodes.some((node) => node.id === activeNodeId)
        ? activeNodeId
        : null;
    this.transformMode = transformMode;
    this.transformOrientation = transformOrientation;
    this.objectGizmo.setMode(transformMode);
    this.updateGizmo();

    if (
      !this.hasFramed &&
      (this.activeNodeId !== null || this.activeGroupId !== null)
    ) {
      this.frameActiveNode();
      this.hasFramed = true;
    }

    this.applyActionPreviewLine();
    if (this.fitDirectionalShadowCameras()) {
      shadowChanged = true;
    }
    if (shadowChanged) {
      this.invalidateShadowMaps();
    }
    this.syncStaticSurfaceBatches(staticMatricesChanged);
    this.markAmbientOcclusionDirty();
    this.schedule();
  }

  /**
   * Reconcile selection-only state without rebuilding meshes or batches.
   *
   * The runtime uses this when the document, transforms, materials, lights,
   * camera, and scene membership are unchanged. Static batching only swaps the
   * active node between direct rendering and its batch instance.
   */
  syncSelection(
    activeNodeId: string | null,
    activeGroupId: string | null,
    selectionMode: SelectionMode,
    selectedElements: readonly number[],
    transformMode: TransformMode,
    transformOrientation: TransformOrientation,
    showEditHandles = true
  ): void {
    const previousNodeId = this.activeNodeId;
    this.activeGroupId =
      activeGroupId !== null && this.groupViews.has(activeGroupId)
        ? activeGroupId
        : null;
    this.activeNodeId =
      this.activeGroupId === null &&
      activeNodeId !== null &&
      this.nodeViews.has(activeNodeId)
        ? activeNodeId
        : null;
    this.transformMode = transformMode;
    this.transformOrientation = transformOrientation;
    this.objectGizmo.setMode(transformMode);
    this.staticSurfaces.setActiveNode(this.activeNodeId);

    const ids = new Set<string>();
    if (previousNodeId !== null) {
      ids.add(previousNodeId);
    }
    if (this.activeNodeId !== null) {
      ids.add(this.activeNodeId);
    }
    for (const id of ids) {
      const view = this.nodeViews.get(id);
      if (!view) {
        continue;
      }
      const active =
        this.activeGroupId === null && id === this.activeNodeId;
      view.setInteraction(
        active,
        selectionMode,
        active ? selectedElements : [],
        active ? showEditHandles : false
      );
    }

    this.applyActionPreviewLine();
    this.updateGizmo();
    if (
      !this.hasFramed &&
      (this.activeNodeId !== null || this.activeGroupId !== null)
    ) {
      this.frameActiveNode();
      this.hasFramed = true;
    }
    this.schedule();
  }

  /** Replace editor-only world-space annotation segments. */
  setAnnotationSegments(positions: Float32Array | null): void {
    this.annotations.setSegments(positions);
    this.schedule();
  }

  /** Show document camera markers in modeling/animation views. */
  setCameraGizmos(
    cameras: readonly import('../scene/SceneCamera').CameraSummary[],
    activeCameraId: string | null,
    visible: boolean,
    aspect = 16 / 9
  ): void {
    this.cameraGizmos.sync(cameras, activeCameraId, visible, aspect);
    this.schedule();
  }

  /** Show the active camera orbit path in Render. */
  setCameraOrbitGuide(guide: CameraOrbitGuide | null): void {
    this.cameraOrbitGizmo.sync(guide);
    this.schedule();
  }

  /** Show or hide the modeling grid without touching the document. */
  setGridVisible(visible: boolean): void {
    if (this.grid.group.visible === visible) {
      return;
    }
    this.grid.group.visible = visible;
    this.schedule();
  }

  /** Show the seam overlay only in contexts that explicitly opt in. */
  setSeamOverlayVisible(visible: boolean): void {
    if (this.seamOverlayVisible === visible) {
      return;
    }
    this.seamOverlayVisible = visible;
    for (const view of this.nodeViews.values()) {
      view.setSeamVisible(visible);
    }
    this.schedule();
  }

  /** Show or clear the loop-cut preview line owned by the action system. */
  setActionPreviewLine(positions: Float32Array | null): void {
    this.actionPreviewLine = positions ? positions.slice() : null;
    this.applyActionPreviewLine();
    this.schedule();
  }

  private applyActionPreviewLine(): void {
    for (const view of this.nodeViews.values()) {
      view.setPreviewLine(null);
    }
    if (!this.actionPreviewLine) {
      return;
    }
    this.activeView()?.setPreviewLine(this.actionPreviewLine);
  }

  /** Synchronize one render-only skinned asset without creating a DCEL view. */
  private syncRigNode(
    node: MeshNode,
    asset: RigAsset | null,
    pose: { clipIndex: number | null; time: number } | undefined,
    animationPose: ReadonlyMap<string, NodeTransform>
  ): void {
    const rig = node.rig;
    if (rig === null || asset === null) {
      const stale = this.rigViews.get(node.id);
      if (stale) {
        stale.dispose();
        this.rigViews.delete(node.id);
      }
      return;
    }
    let view = this.rigViews.get(node.id);
    if (view && view.assetId !== asset.id) {
      view.dispose();
      this.rigViews.delete(node.id);
      view = undefined;
    }
    if (!view) {
      view = new RigNodeView(
        node,
        asset,
        () => {
          this.invalidateShadowMaps();
          this.schedule();
          if (this.activeNodeId === node.id) {
            this.frameActiveNode();
          }
        },
        (message) => console.error('Rigged asset failed:', message),
        this.materials.wire.color
      );
      this.rigViews.set(node.id, view);
      view.setShadingMode(this.currentMode);
      view.setMaterialMode(rig.materialMode);
      view.setPs1Options(this.ps1Snap, this.ps1Affine, this.ps1Resolution);
      view.setFog(this.fog);
    }
    const parent =
      node.parentId !== null
        ? (this.groupViews.get(node.parentId) ?? this.scene)
        : this.scene;
    if (view.group.parent !== parent) {
      parent.add(view.group);
    }
    view.setTransform(animationPose.get(node.id) ?? node.transform);
    view.setVisible(node.visible);
    view.setTextureOverride(this.resolveNodeTexture(node));
    view.setMaterialMode(rig.materialMode);
    view.setShadingMode(this.currentMode);
    view.setPs1Options(this.ps1Snap, this.ps1Affine, this.ps1Resolution);
    view.setFog(this.fog);
    if (pose) {
      view.setPose(pose.clipIndex, pose.time);
    }
  }

  /** Refresh one node after a direct runtime edit such as a drag preview. */
  refreshNode(nodeId: string, scheduleRender = true): void {
    const view = this.nodeViews.get(nodeId);
    const geometryRevision = view?.renderedGeometryRevision;
    view?.refreshMesh();
    if (
      view &&
      geometryRevision !== undefined &&
      view.renderedGeometryRevision !== geometryRevision
    ) {
      this.invalidateShadowMaps();
    }
    if (view) {
      this.staticSurfaces.refreshNode(view);
    }
    if (view && this.subdivisionGhosts.has(nodeId)) {
      const ghost = this.subdivisionGhosts.get(nodeId);
      const parent = view.group.parent;
      const evaluated = view.node.getEvaluatedMesh();
      if (evaluated.error) {
        ghost?.dispose();
        this.subdivisionGhosts.delete(nodeId);
      } else if (
        ghost &&
        parent &&
        ghost.mesh !== evaluated.mesh
      ) {
        ghost.dispose();
        this.subdivisionGhosts.delete(nodeId);
        const next = new SubdivisionGhostView(
          evaluated.mesh,
          this.subdivisionLevels(view.node),
          this.hasGeneratedCopies(view.node)
        );
        parent.add(next.group);
        next.group.visible = view.group.visible;
        next.group.position.copy(view.group.position);
        next.group.quaternion.copy(view.group.quaternion);
        next.group.scale.copy(view.group.scale);
        next.group.updateMatrixWorld(true);
        this.subdivisionGhosts.set(nodeId, next);
      }
    }
    if (scheduleRender) {
      this.schedule();
    }
  }

  /** Reset the orbit to the standard above-front three-quarter view. */
  resetCameraOrientation(): void {
    this.cameraRig.resetDefaultOrientation();
    this.markCameraChanged();
  }

  /** Union of the displayed cage and the evaluated modifier result. */
  private viewWorldBounds(view: MeshNodeView): Box3 {
    const bounds = view.getWorldBounds();
    const evaluated = view.node.getEvaluatedMesh();
    if (evaluated.mesh === view.boundMesh) {
      return bounds;
    }
    view.group.updateMatrixWorld(true);
    const point = new Vector3();
    const positions = evaluated.mesh.positions;
    for (let vertex = 0; vertex < evaluated.mesh.vertexCount; vertex += 1) {
      point
        .set(
          positions[vertex * 3],
          positions[vertex * 3 + 1],
          positions[vertex * 3 + 2]
        )
        .applyMatrix4(view.group.matrixWorld);
      bounds.expandByPoint(point);
    }
    return bounds;
  }

  /** Frame the active node, or all nodes if there is no active node. */
  frameActiveNode(): void {
    if (this.activeGroupId !== null) {
      const bounds = new Box3();
      for (const view of this.nodeViews.values()) {
        if (view.node.parentId === this.activeGroupId) {
          bounds.union(this.viewWorldBounds(view));
        }
      }
      if (!bounds.isEmpty()) {
        this.cameraRig.frame(bounds);
        this.markCameraChanged();
        return;
      }
    }

    if (this.activeNodeId !== null) {
      const rig = this.rigViews.get(this.activeNodeId);
      if (rig) {
        this.cameraRig.frame(rig.getWorldBounds());
        this.markCameraChanged();
        return;
      }
      const view = this.nodeViews.get(this.activeNodeId);
      if (view) {
        this.cameraRig.frame(this.viewWorldBounds(view));
        this.markCameraChanged();
        return;
      }
    }

    if (this.nodeViews.size > 0) {
      const bounds = new Box3();
      for (const view of this.nodeViews.values()) {
        bounds.union(this.viewWorldBounds(view));
      }
      if (!bounds.isEmpty()) {
        this.cameraRig.frame(bounds);
        this.markCameraChanged();
      }
    }
  }

  /** Frame the active object together with visible light markers. */
  frameLightWorkspace(): void {
    const bounds = new Box3();
    const view = this.activeView();
    if (view) {
      bounds.union(view.getWorldBounds());
    }
    if (this.lightGizmos.group.visible && this.lightGizmos.group.children.length > 0) {
      bounds.union(new Box3().setFromObject(this.lightGizmos.group));
    }
    if (!bounds.isEmpty()) {
      this.cameraRig.frame(bounds);
      this.markCameraChanged();
    }
  }

  /**
   * Show or remove the transient primitive preview.
   *
   * The preview is renderer state only: it is not part of the scene document,
   * selection, history, or autosave. Its fill is depth-tested in context while
   * its accent edges remain visible through existing geometry.
   */
  setPrimitivePreview(mesh: HalfEdgeMesh | null): void {
    this.clearPrimitivePreviewGeometry();
    if (!mesh) {
      this.primitivePreviewGroup.visible = false;
      this.schedule();
      return;
    }

    const positions = new Float32Array(mesh.triangleVertexCount * 3);
    const normals = new Float32Array(mesh.triangleVertexCount * 3);
    const uvs = new Float32Array(mesh.triangleVertexCount * 2);
    mesh.writeTriangleData(positions, normals, uvs);
    const colors = new Float32Array(normals.length);
    const lightLength = Math.hypot(0.4, -0.55, 0.72);
    const lightX = 0.4 / lightLength;
    const lightY = -0.55 / lightLength;
    const lightZ = 0.72 / lightLength;
    for (let index = 0; index < normals.length; index += 3) {
      const diffuse = Math.max(
        0,
        normals[index] * lightX +
          normals[index + 1] * lightY +
          normals[index + 2] * lightZ
      );
      const shade = 0.55 + 0.45 * diffuse;
      colors[index] = this.previewFillColor.r * shade;
      colors[index + 1] = this.previewFillColor.g * shade;
      colors[index + 2] = this.previewFillColor.b * shade;
    }
    const fillGeometry = new BufferGeometry();
    fillGeometry.setAttribute('position', new BufferAttribute(positions, 3));
    fillGeometry.setAttribute('color', new BufferAttribute(colors, 3));
    const fill = new Mesh(fillGeometry, this.previewFillMaterial);
    fill.name = 'loupoli-primitive-preview-fill';
    fill.frustumCulled = false;
    fill.renderOrder = 10;
    const xray = new Mesh(fillGeometry, this.previewXrayMaterial);
    xray.name = 'loupoli-primitive-preview-xray';
    xray.frustumCulled = false;
    xray.renderOrder = 9;

    const edgePositions = new Float32Array(mesh.edgeCount * 6);
    mesh.writeEdgePositions(edgePositions);
    const edgeGeometry = new BufferGeometry();
    edgeGeometry.setAttribute('position', new BufferAttribute(edgePositions, 3));
    const edges = new LineSegments(edgeGeometry, this.previewEdgeMaterial);
    edges.name = 'loupoli-primitive-preview-edges';
    edges.frustumCulled = false;
    edges.renderOrder = 11;

    this.primitivePreviewGroup.add(xray, fill, edges);
    this.primitivePreviewGroup.visible = true;
    this.schedule();
  }

  /** Frame the transient primitive preview when one is visible. */
  framePrimitivePreview(): void {
    if (
      !this.primitivePreviewGroup.visible ||
      this.primitivePreviewGroup.children.length === 0
    ) {
      return;
    }
    this.primitivePreviewGroup.updateWorldMatrix(true, true);
    const bounds = new Box3().setFromObject(this.primitivePreviewGroup);
    if (!bounds.isEmpty()) {
      this.cameraRig.frame(bounds);
      this.markCameraChanged();
    }
  }

  private clearPrimitivePreviewGeometry(): void {
    const geometries = new Set<BufferGeometry>();
    for (const child of this.primitivePreviewGroup.children) {
      if ('geometry' in child) {
        geometries.add((child as Mesh).geometry);
      }
    }
    for (const geometry of geometries) {
      geometry.dispose();
    }
    this.primitivePreviewGroup.clear();
  }

  /** Orbit the camera by a CSS-pixel pointer delta. */
  orbit(dx: number, dy: number): void {
    this.cameraRig.orbit(dx, dy);
    this.markCameraChanged();
  }

  /** Pan the camera by a CSS-pixel pointer delta. */
  pan(dx: number, dy: number): void {
    this.cameraRig.pan(dx, dy);
    this.markCameraChanged();
  }

  /** Dolly by a multiplicative factor. */
  zoom(factor: number): void {
    this.cameraRig.zoom(factor);
    this.markCameraChanged();
  }

  /** Switch the viewport between perspective and orthographic projection. */
  /** World-space ray through a client-space viewport point. */
  screenRay(
    clientX: number,
    clientY: number
  ): { origin: Vector3; direction: Vector3 } {
    const rect = this.canvas.getBoundingClientRect();
    const width = Math.max(1, rect.width);
    const height = Math.max(1, rect.height);
    this.raycaster.setFromCamera(
      new Vector2(
        ((clientX - rect.left) / width) * 2 - 1,
        -((clientY - rect.top) / height) * 2 + 1
      ),
      this.cameraRig.camera
    );
    return {
      origin: this.raycaster.ray.origin.clone(),
      direction: this.raycaster.ray.direction.clone()
    };
  }

  setProjectionMode(mode: ProjectionMode): void {
    if (this.cameraRig.mode === mode) {
      return;
    }
    this.cameraRig.setProjection(mode);
    this.markCameraChanged();
  }

  /** Animate the camera to an axis-aligned view. */
  viewAxis(axis: AxisName, sign: 1 | -1): void {
    this.cameraRig.viewAxis(axis, sign);
    this.markCameraChanged();
  }

  /** Reset orientation to Blender Front, preserving target and zoom. */
  resetOrientation(): void {
    this.cameraRig.resetOrientation();
    this.markCameraChanged();
  }

  /** Place the transform gizmo at a selected-element median instead of a node. */
  setSelectionGizmoFrame(
    origin: Vector3 | null,
    quaternion: Quaternion | null
  ): void {
    this.selectionGizmoOrigin = origin ? origin.clone() : null;
    this.selectionGizmoQuaternion = quaternion ? quaternion.clone() : null;
    if (this.transformMode !== 'select') {
      this.updateGizmo();
    }
    this.schedule();
  }

  /** Show or hide the session custom transform pivot marker. */
  setCustomTransformPivotMarker(point: Vector3 | null): void {
    this.transformPivotMarker.sync(point);
    this.schedule();
  }

  /** Show or hide the proportional editing radius guide. */
  setProportionalGuide(center: Vector3 | null, radius = 0): void {
    this.proportionalRadiusGizmo.sync(center, radius);
    this.schedule();
  }

  /**
   * Render one clean frame to a virtual-resolution image.
   *
   * Editor chrome, selection overlays, and the grid are hidden only for the
   * duration of this call. The returned pixels are bottom-up flipped into
   * ordinary ImageData order; upscaling and encoding live in the caller.
   */
  renderStill(options: RenderStillOptions): ImageData {
    const width = Math.max(1, Math.min(4096, Math.round(options.width)));
    const height = Math.max(1, Math.min(4096, Math.round(options.height)));
    if (
      this.environmentBackgroundKey !== sceneBackgroundKey(options.background)
    ) {
      this.setEnvironmentBackground(options.background);
    }
    const previousBackground = this.scene.background;
    const previousBackgroundRotation = this.scene.backgroundRotation.clone();
    const rayTraced =
      options.shadowMode === 'raytraced' && options.shading === 'lit';
    const previousMode = this.currentMode;
    const previousGrid = this.grid.group.visible;
    const previousGizmo = this.objectGizmo.group.visible;
    const previousLights = this.lightGizmos.group.visible;
    const previousCameras = this.cameraGizmos.group.visible;
    const previousOrbit = this.cameraOrbitGizmo.group.visible;
    const previousTransformPivot = this.transformPivotMarker.group.visible;
    const previousProportionalGuide = this.proportionalRadiusGizmo.group.visible;
    const previousAnnotations = this.annotations.group.visible;
    const previousSnapMarker = this.snapMarker.visible;
    const previousPrimitivePreview = this.primitivePreviewGroup.visible;
    const previousGhosts = [...this.subdivisionGhosts.values()].map(
      (ghost) => ({ ghost, visible: ghost.group.visible })
    );
    for (const entry of previousGhosts) {
      entry.ghost.group.visible = false;
    }
    const previousClear = this.renderer.getClearColor(new Color());
    const previousClearAlpha = this.renderer.getClearAlpha();
    const views = [...this.nodeViews.values()];
    const hiddenReferences = views
      .filter((view) => view.isReference && view.group.visible)
      .map((view) => view);
    for (const view of hiddenReferences) {
      view.group.visible = false;
    }
    for (const view of views) {
      view.setCleanRender(true);
      view.setOutlineResolution(width, height);
    }
    this.grid.group.visible = false;
    this.objectGizmo.group.visible = false;
    this.lightGizmos.group.visible = false;
    this.cameraGizmos.group.visible = false;
    this.cameraOrbitGizmo.group.visible = false;
    this.transformPivotMarker.group.visible = false;
    this.proportionalRadiusGizmo.group.visible = false;
    this.annotations.group.visible = false;
    this.snapMarker.visible = false;
    this.primitivePreviewGroup.visible = false;
    const target = new WebGLRenderTarget(width, height, {
      depthBuffer: true,
      stencilBuffer: true
    });
    target.texture.colorSpace = SRGBColorSpace;
    try {
      this.staticSurfaces.suspend();
      const baked = options.shadowMode === 'baked';
      const shading = baked ? 'texture' : options.shading;
      this.setShadingMode(shading === 'texture' ? 'unlit' : shading);
      const orthographic = options.camera.projection === 'orthographic';
      const halfHeight = Math.max(
        0.005,
        (options.camera.orthoScale ?? 5) * 0.5
      );
      const camera = orthographic
        ? new OrthographicCamera(
            -halfHeight * (width / height),
            halfHeight * (width / height),
            halfHeight,
            -halfHeight,
            RENDER_ORTHOGRAPHIC_NEAR,
            RENDER_ORTHOGRAPHIC_FAR
          )
        : new PerspectiveCamera(
            options.camera.fov,
            width / height,
            RENDER_PERSPECTIVE_NEAR,
            RENDER_PERSPECTIVE_FAR
          );
      camera.up.set(0, 0, 1);
      camera.position.set(...options.camera.position);
      camera.lookAt(new Vector3(...options.camera.target));
      camera.updateMatrixWorld(true);
      this.updateAmbientOcclusionPreview(true);
      if (options.transparent || rayTraced) {
        this.scene.background = null;
      }
      if (
        options.shadowMode === 'raytraced' &&
        options.shading === 'lit'
      ) {
        return this.renderRayTracedStill(
          target,
          camera,
          width,
          height,
          options
        );
      }
      this.renderer.setRenderTarget(target);
      this.renderer.setViewport(0, 0, width, height);
      this.renderer.setClearColor(
        new Color(
          options.transparent
            ? '#000000'
            : backgroundFallbackColor(options.background)
        ),
        options.transparent ? 0 : 1
      );
      this.renderer.clear(true, true, true);
      this.primeShadowMaps();
      this.renderer.render(this.scene, camera);
      this.completeShadowMaps();
      const raw = new Uint8Array(width * height * 4);
      this.renderer.readRenderTargetPixels(target, 0, 0, width, height, raw);
      const flipped = new Uint8ClampedArray(raw.length);
      const rowBytes = width * 4;
      for (let y = 0; y < height; y += 1) {
        const source = (height - 1 - y) * rowBytes;
        flipped.set(raw.subarray(source, source + rowBytes), y * rowBytes);
      }
      return new ImageData(flipped, width, height);
    } finally {
      this.renderer.setRenderTarget(null);
      this.renderer.setViewport(
        0,
        0,
        this.canvas.clientWidth,
        this.canvas.clientHeight
      );
      this.renderer.setClearColor(previousClear, previousClearAlpha);
      this.scene.background = previousBackground;
      this.scene.backgroundRotation.copy(previousBackgroundRotation);
      this.setShadingMode(previousMode);
      this.grid.group.visible = previousGrid;
      this.objectGizmo.group.visible = previousGizmo;
      this.lightGizmos.group.visible = previousLights;
      this.cameraGizmos.group.visible = previousCameras;
      this.cameraOrbitGizmo.group.visible = previousOrbit;
      this.transformPivotMarker.group.visible = previousTransformPivot;
      this.proportionalRadiusGizmo.group.visible = previousProportionalGuide;
      this.annotations.group.visible = previousAnnotations;
      this.snapMarker.visible = previousSnapMarker;
      this.primitivePreviewGroup.visible = previousPrimitivePreview;
      for (const entry of previousGhosts) {
        entry.ghost.group.visible = entry.visible;
      }
      for (const view of views) {
        view.setCleanRender(false);
        view.setOutlineResolution(this.viewportCssWidth, this.viewportCssHeight);
      }
      for (const view of hiddenReferences) {
        view.group.visible = true;
      }
      this.staticSurfaces.resume(
        [...this.nodeViews.values()],
        this.staticBatchingAllowed(),
        this.activeNodeId
      );
      target.dispose();
      this.schedule();
    }
  }

  /**
   * Compose a clean final frame from per-light unshadowed passes and
   * CPU-traced visibility masks. This path is offline; it never runs in the
   * interactive viewport.
   */
  private renderRayTracedStill(
    target: WebGLRenderTarget,
    camera: PerspectiveCamera | OrthographicCamera,
    width: number,
    height: number,
    options: RenderStillOptions
  ): ImageData {
    const maskWidth = Math.max(
      1,
      Math.min(width, MAX_FINAL_MASK_WIDTH)
    );
    const maskHeight = Math.max(
      1,
      Math.round((maskWidth * height) / width)
    );
    const tracer = new FinalShadowTracer();
    tracer.setGeometry(this.collectFinalCasterGeometry());
    tracer.computeHits(camera, maskWidth, maskHeight);
    const lights = [...this.documentLights.values()].filter(
      (entry) => entry.light.visible && entry.light.intensity > 0
    );
    const savedLightVisibility = lights.map((entry) => entry.light.visible);
    const savedLightShadows = lights.map((entry) => entry.light.castShadow);
    const savedShadowMap = this.renderer.shadowMap.enabled;
    const savedAmbient = this.sceneAmbient.intensity;
    const accumulator = new Float32Array(width * height * 3);
    const alphaAccumulator = new Uint8Array(width * height);
    const raw = new Uint8Array(width * height * 4);
    const savedFog = this.scene.fog;
    const fog = this.fog;
    const fogColor = new Color(fog.color);
    const renderPass = (
      activeLightId: string | null,
      ambientIntensity: number,
      mask: Uint8Array | null
    ): void => {
      for (const entry of lights) {
        entry.light.visible =
          activeLightId !== null && entry.id === activeLightId;
        entry.light.castShadow = false;
      }
      this.sceneAmbient.intensity = ambientIntensity;
      this.renderer.shadowMap.enabled = false;
      this.renderer.setRenderTarget(target);
      this.renderer.setViewport(0, 0, width, height);
      this.renderer.setClearColor(new Color(0, 0, 0), 0);
      this.renderer.clear(true, true, true);
      this.renderer.render(this.scene, camera);
      this.renderer.readRenderTargetPixels(target, 0, 0, width, height, raw);
      for (let pixel = 0; pixel < width * height; pixel += 1) {
        const source = pixel * 4;
        const alpha = raw[source + 3];
        if (alpha === 0) {
          continue;
        }
        let visibility = 1;
        if (mask !== null) {
          const fx = Math.max(
            0,
            Math.min(
              maskWidth - 1,
              ((pixel % width) + 0.5) * maskWidth / width - 0.5
            )
          );
          const fy = Math.max(
            0,
            Math.min(
              maskHeight - 1,
              (Math.floor(pixel / width) + 0.5) * maskHeight / height - 0.5
            )
          );
          const x0 = Math.floor(fx);
          const y0 = Math.floor(fy);
          const x1 = Math.min(maskWidth - 1, x0 + 1);
          const y1 = Math.min(maskHeight - 1, y0 + 1);
          const tx = fx - x0;
          const ty = fy - y0;
          const top =
            mask[y0 * maskWidth + x0] * (1 - tx) +
            mask[y0 * maskWidth + x1] * tx;
          const bottom =
            mask[y1 * maskWidth + x0] * (1 - tx) +
            mask[y1 * maskWidth + x1] * tx;
          visibility = (top * (1 - ty) + bottom * ty) / 255;
        }
        const targetOffset = pixel * 3;
        accumulator[targetOffset] += srgbToLinear(raw[source]) * visibility;
        accumulator[targetOffset + 1] +=
          srgbToLinear(raw[source + 1]) * visibility;
        accumulator[targetOffset + 2] +=
          srgbToLinear(raw[source + 2]) * visibility;
        alphaAccumulator[pixel] = Math.max(alphaAccumulator[pixel], alpha);
      }
    };
    try {
      // Fog is composited once after all light passes; applying it per pass
      // would add the fog color once per light. Custom PS1 materials need
      // their uniforms disabled as well as scene.fog.
      this.scene.fog = null;
      const disabledFog = { ...fog, enabled: false };
      this.applyFogMaterials(disabledFog);
      renderPass(null, savedAmbient, null);
      for (let index = 0; index < lights.length; index += 1) {
        const entry = lights[index];
        let mask: Uint8Array | null = null;
        if (savedLightShadows[index]) {
          const light: FinalShadowLight = {
            id: entry.id,
            kind: entry.kind,
            direction: entry.direction,
            position: entry.light.position,
            softness: entry.softness,
            castShadow: true
          };
          mask = tracer.maskFor(light, 16);
        }
        renderPass(entry.id, 0, mask);
      }
    } finally {
      this.scene.fog = savedFog;
      this.applyFogMaterials(fog);
      this.sceneAmbient.intensity = savedAmbient;
      this.renderer.shadowMap.enabled = savedShadowMap;
      lights.forEach((entry, index) => {
        entry.light.visible = savedLightVisibility[index];
        entry.light.castShadow = savedLightShadows[index];
      });
    }
    const background = options.background;
    const solidBackground =
      background.mode === 'solid'
        ? hexToRgbBytes(background.solid)
        : null;
    const skyBackground =
      background.mode === 'skybox' ? buildSkyboxImage(background) : null;
    const backgroundInverseProjection = new Matrix4();
    const backgroundWorld = new Matrix4();
    const backgroundCameraPosition = new Vector3();
    const backgroundViewDirection = new Vector3();
    const backgroundDirection = new Vector3();
    let backgroundOrthographic = false;
    if (skyBackground) {
      camera.updateMatrixWorld(true);
      backgroundInverseProjection.copy(camera.projectionMatrixInverse);
      backgroundWorld.copy(camera.matrixWorld);
      backgroundCameraPosition.copy(camera.position);
      backgroundOrthographic = camera instanceof OrthographicCamera;
      if (backgroundOrthographic) {
        camera.getWorldDirection(backgroundViewDirection);
      }
    }
    const flipped = new Uint8ClampedArray(width * height * 4);
    for (let y = 0; y < height; y += 1) {
      const sourceY = height - 1 - y;
      const sourceRow = sourceY * width;
      const targetRow = y * width;
      for (let x = 0; x < width; x += 1) {
        const sourcePixel = sourceRow + x;
        const targetPixel = targetRow + x;
        const alpha = alphaAccumulator[sourcePixel] / 255;
        const sourceOffset = sourcePixel * 3;
        let r = accumulator[sourceOffset];
        let g = accumulator[sourceOffset + 1];
        let b = accumulator[sourceOffset + 2];
        let outputAlpha = alphaAccumulator[sourcePixel];
        if (fog.enabled) {
          const maskX = Math.max(
            0,
            Math.min(
              maskWidth - 1,
              Math.floor(((x + 0.5) * maskWidth) / width)
            )
          );
          const maskY = Math.max(
            0,
            Math.min(
              maskHeight - 1,
              Math.floor(((sourceY + 0.5) * maskHeight) / height)
            )
          );
          const distance =
            tracer.cameraDistances[maskY * maskWidth + maskX] ?? 0;
          const amount = fogAmount(distance, fog);
          if (amount > 0) {
            r = r * (1 - amount) + fogColor.r * amount;
            g = g * (1 - amount) + fogColor.g * amount;
            b = b * (1 - amount) + fogColor.b * amount;
          }
        }
        if (!options.transparent) {
          let backgroundR: number;
          let backgroundG: number;
          let backgroundB: number;
          if (solidBackground) {
            backgroundR = srgbToLinear(solidBackground[0]);
            backgroundG = srgbToLinear(solidBackground[1]);
            backgroundB = srgbToLinear(solidBackground[2]);
          } else if (background.mode === 'gradient') {
            const [sampleR, sampleG, sampleB] = sampleGradientScreen(
              background,
              (y + 0.5) / height
            );
            backgroundR = srgbToLinear(sampleR);
            backgroundG = srgbToLinear(sampleG);
            backgroundB = srgbToLinear(sampleB);
          } else {
            if (backgroundOrthographic) {
              backgroundDirection.copy(backgroundViewDirection);
            } else {
              const ndcX = ((x + 0.5) / width) * 2 - 1;
              const ndcY = 1 - ((y + 0.5) / height) * 2;
              backgroundDirection
                .set(ndcX, ndcY, 1)
                .applyMatrix4(backgroundInverseProjection)
                .applyMatrix4(backgroundWorld)
                .sub(backgroundCameraPosition)
                .normalize();
            }
            const [sampleR, sampleG, sampleB] = sampleSkyboxImage(
              skyBackground!,
              // The generated sky uses Y-up source space. Convert the world
              // Z-up direction to source space with (x, y, z) → (x, z, -y);
              // this matches the converted Three background cube.
              backgroundDirection.x,
              backgroundDirection.z,
              -backgroundDirection.y
            );
            backgroundR = srgbToLinear(sampleR);
            backgroundG = srgbToLinear(sampleG);
            backgroundB = srgbToLinear(sampleB);
          }
          r += backgroundR * (1 - alpha);
          g += backgroundG * (1 - alpha);
          b += backgroundB * (1 - alpha);
          outputAlpha = 255;
        }
        const targetOffset = targetPixel * 4;
        flipped[targetOffset] = linearToSrgb(r);
        flipped[targetOffset + 1] = linearToSrgb(g);
        flipped[targetOffset + 2] = linearToSrgb(b);
        flipped[targetOffset + 3] = outputAlpha;
      }
    }
    return new ImageData(flipped, width, height);
  }

  /**
   * World-space triangles plus UV/alpha metadata for final-render rays.
   *
   * Cutout nodes carry a composited alpha plane. The tracer tests the struck
   * texel so transparent leaf pixels do not become solid rectangular shadow
   * casters. Unmasked triangles keep the fast opaque BVH path.
   */
  private collectFinalCasterGeometry(): FinalCasterGeometry {
    const positions: number[] = [];
    const uvs: number[] = [];
    const maskIds: number[] = [];
    const masks: (FinalAlphaMask | null)[] = [];
    const point = new Vector3();
    for (const view of this.rigViews.values()) {
      if (!view.node.visible) {
        continue;
      }
      const start = positions.length;
      view.collectWorldTriangles(positions);
      const added = (positions.length - start) / 9;
      for (let index = 0; index < added; index += 1) {
        uvs.push(0, 0, 0, 0, 0, 0);
        maskIds.push(-1);
      }
    }
    for (const view of this.nodeViews.values()) {
      if (view.isReference || !this.isViewVisible(view)) {
        continue;
      }
      const alphaMask =
        this.resolveNodeAlphaMode(view.node) === 'cutout'
          ? this.resolveNodeAlphaMask(view.node)
          : null;
      let maskId = -1;
      if (alphaMask) {
        maskId = masks.length;
        masks.push(alphaMask);
      }
      const mesh = view.evaluatedMesh;
      const matrix = view.worldMatrix;
      for (let face = 0; face < mesh.faceCount; face += 1) {
        const first = mesh.faceHalfEdge[face];
        const loop: { vertex: number; u: number; v: number }[] = [];
        let halfEdge = first;
        do {
          loop.push({
            vertex: mesh.heOrigin[halfEdge],
            u: mesh.heUv[halfEdge * 2],
            v: mesh.heUv[halfEdge * 2 + 1]
          });
          halfEdge = mesh.heNext[halfEdge];
        } while (halfEdge !== first && loop.length < 64);
        if (loop.length < 3) {
          continue;
        }
        for (let corner = 1; corner < loop.length - 1; corner += 1) {
          for (const index of [0, corner, corner + 1]) {
            const source = loop[index];
            point
              .set(
                mesh.positions[source.vertex * 3],
                mesh.positions[source.vertex * 3 + 1],
                mesh.positions[source.vertex * 3 + 2]
              )
              .applyMatrix4(matrix);
            positions.push(point.x, point.y, point.z);
            uvs.push(source.u, source.v);
          }
          maskIds.push(maskId);
        }
      }
    }
    return {
      triangles: new Float32Array(positions),
      uvs: new Float32Array(uvs),
      maskIds: new Int32Array(maskIds),
      masks
    };
  }

  /** Frame a camera position and its target for inspection. */
  frameCameraView(
    position: readonly [number, number, number],
    target: readonly [number, number, number]
  ): void {
    const bounds = new Box3();
    const a = new Vector3(...position);
    const b = new Vector3(...target);
    bounds.expandByPoint(a);
    bounds.expandByPoint(b);
    const center = bounds.getCenter(new Vector3());
    const radius = Math.max(1, bounds.getSize(new Vector3()).length() * 0.5);
    bounds.expandByPoint(center.clone().add(new Vector3(radius, radius, radius)));
    this.cameraRig.frame(bounds);
    this.markCameraChanged();
  }

  /** Show an explicit document camera in the navigation viewport. */
  setCameraView(
    position: readonly [number, number, number],
    target: readonly [number, number, number],
    fov: number,
    projection: ProjectionMode = 'perspective',
    orthoScale = 5
  ): void {
    this.cameraRig.setView(
      new Vector3(...position),
      new Vector3(...target),
      fov,
      projection,
      orthoScale
    );
    this.markCameraChanged();
  }

  /** Capture the current navigation camera for a render camera preset. */
  captureCameraView(): {
    position: [number, number, number];
    target: [number, number, number];
    fov: number;
    projection: ProjectionMode;
    orthoScale: number;
  } {
    const position = this.cameraRig.getPosition();
    const target = this.cameraRig.getTarget();
    return {
      position: [position.x, position.y, position.z],
      target: [target.x, target.y, target.z],
      fov: this.cameraRig.getFov(),
      projection: this.cameraRig.getProjection(),
      orthoScale: this.cameraRig.getOrthoScale()
    };
  }

  /** Current camera-space axis projections for the orientation gizmo. */
  getOrientation(): readonly AxisProjection[] {
    return this.cameraRig.computeOrientation();
  }

  /** Change the active shading path without recreating geometry. */
  setShadingMode(mode: ShadingMode): void {
    if (this.currentMode === mode) {
      return;
    }
    this.currentMode = mode;
    this.applyShadingMode(mode);
    this.syncScatterBatches(this.lastSyncedNodes, new Map());
    this.schedule();
  }

  /** Toggle PS1 vertex snapping/affine UVs and optionally set their grid. */
  setPs1Options(
    snap: boolean,
    affine: boolean,
    resolution: readonly [number, number] = [320, 240]
  ): void {
    const apply = (material: ShaderMaterial): void => {
      const uniforms = material.uniforms as unknown as Ps1Uniforms;
      uniforms.uSnapEnabled.value = snap ? 1 : 0;
      uniforms.uAffineEnabled.value = affine ? 1 : 0;
      uniforms.uSnapResolution.value.set(
        Math.max(1, resolution[0]),
        Math.max(1, resolution[1])
      );
    };
    this.ps1Snap = snap;
    this.ps1Affine = affine;
    this.ps1Resolution = [resolution[0], resolution[1]];
    apply(this.materials.ps1);
    for (const view of this.rigViews.values()) {
      view.setPs1Options(snap, affine, resolution);
    }
    // Textured nodes use cloned per-asset materials, so the base material
    // alone is not what the viewport draws.
    for (const record of this.textureMaterials.values()) {
      apply(record.materials.ps1);
    }
    if (
      this.currentMode === 'unlit' ||
      this.currentMode === 'texture-wire'
    ) {
      this.schedule();
    }
  }

  /** Apply one document fog configuration to the viewport scene. */
  setFog(fog: FogSettings): void {
    this.fog = { ...fog };
    this.scene.fog = fog.enabled
      ? fog.mode === 'exp2'
        ? new FogExp2(fog.color, Math.max(0.0001, fog.density))
        : new Fog(fog.color, fog.near, fog.far)
      : null;
    this.applyFogMaterials(fog);
    if (
      this.currentMode === 'unlit' ||
      this.currentMode === 'texture-wire' ||
      this.currentMode === 'lit' ||
      this.currentMode === 'solid'
    ) {
      this.schedule();
    }
  }

  /**
   * Apply the document background to the interactive scene.
   *
   * Solid backgrounds use a Color; gradients use a screen-space CanvasTexture;
   * skyboxes use a linear-filtered, mipmapped equirectangular CanvasTexture
   * which Three.js converts to a cube map for world-space projection.
   */
  setEnvironmentBackground(background: SceneBackground): void {
    const key = sceneBackgroundKey(background);
    if (key === this.environmentBackgroundKey) {
      return;
    }
    const previousTexture = this.environmentBackgroundTexture;
    let next: Color | Texture;
    if (background.mode === 'solid') {
      next = new Color(background.solid);
    } else {
      const canvas = document.createElement('canvas');
      if (background.mode === 'gradient') {
        canvas.width = 2;
        canvas.height = 256;
        const context = canvas.getContext('2d');
        if (!context) {
          throw new Error('Unable to create the background canvas.');
        }
        const gradient = context.createLinearGradient(0, 0, 0, canvas.height);
        gradient.addColorStop(0, background.gradientTop);
        gradient.addColorStop(1, background.gradientBottom);
        context.fillStyle = gradient;
        context.fillRect(0, 0, canvas.width, canvas.height);
        const texture = new CanvasTexture(canvas);
        texture.colorSpace = SRGBColorSpace;
        texture.minFilter = LinearFilter;
        texture.magFilter = LinearFilter;
        texture.generateMipmaps = false;
        next = texture;
      } else {
        const image = buildSkyboxImage(background);
        canvas.width = image.width;
        canvas.height = image.height;
        const context = canvas.getContext('2d');
        if (!context) {
          throw new Error('Unable to create the skybox canvas.');
        }
        const pixels = new Uint8ClampedArray(image.data.length);
        pixels.set(image.data);
        context.putImageData(
          new ImageData(pixels, image.width, image.height),
          0,
          0
        );
        const texture = new CanvasTexture(canvas);
        texture.mapping = EquirectangularReflectionMapping;
        texture.wrapS = RepeatWrapping;
        texture.wrapT = ClampToEdgeWrapping;
        texture.minFilter = LinearMipmapLinearFilter;
        texture.magFilter = LinearFilter;
        texture.generateMipmaps = true;
        texture.colorSpace = SRGBColorSpace;
        texture.needsUpdate = true;
        next = texture;
      }
    }
    this.scene.background = next;
    this.scene.backgroundRotation.set(
      // Three transposes the scene rotation for its cube background lookup.
      // +90° around X therefore maps world Z-up directions to the generated
      // Y-up equirect sky while keeping the horizon plane world-aligned.
      background.mode === 'skybox' ? Math.PI / 2 : 0,
      0,
      0
    );
    this.environmentBackgroundKey = key;
    this.environmentBackgroundTexture = next instanceof Texture ? next : null;
    previousTexture?.dispose();
    this.schedule();
  }

  /** Update fog uniforms on shared and per-texture PS1 materials. */
  private applyFogMaterials(fog: FogSettings): void {
    const apply = (material: ShaderMaterial): void => {
      applyPs1Fog(material, fog);
    };
    apply(this.materials.ps1);
    for (const record of this.textureMaterials.values()) {
      apply(record.materials.ps1);
    }
    for (const view of this.nodeViews.values()) {
      view.setFog(fog);
    }
    for (const view of this.rigViews.values()) {
      view.setFog(fog);
    }
  }

  /** Replace document lights used by the Lit shading path. */
  setLighting(
    lights: readonly LightSummary[],
    ambientColor: string,
    ambientIntensity: number,
    activeLightId: string | null = null,
    showLightGizmos = false
  ): void {
    const shadowSignature = this.lightShadowSignature(lights);
    this.lightGizmos.sync(lights, activeLightId, showLightGizmos);
    this.sceneAmbient.color.set(ambientColor);
    this.sceneAmbient.intensity = Math.max(0, ambientIntensity);

    const incoming = new Map(lights.map((light) => [light.id, light]));
    for (const [id, entry] of this.documentLights) {
      const summary = incoming.get(id);
      if (summary && summary.kind === entry.kind) {
        continue;
      }
      this.disposeDocumentLight(entry);
      this.documentLights.delete(id);
    }

    for (const summary of lights) {
      let entry = this.documentLights.get(summary.id);
      if (!entry || entry.kind !== summary.kind) {
        if (entry) {
          this.disposeDocumentLight(entry);
        }
        const created =
          summary.kind === 'directional'
            ? this.createDirectionalLight(summary)
            : this.createPointLight(summary);
        this.documentLights.set(summary.id, created);
        this.documentLightGroup.add(created.light);
        if (created.target) {
          this.documentLightGroup.add(created.target);
        }
        entry = created;
      }
      this.updateDocumentLight(entry, summary);
    }
    if (shadowSignature !== this.lastLightShadowSignature) {
      this.lastLightShadowSignature = shadowSignature;
      this.invalidateShadowMaps();
    }
    this.applyDocumentLightVisibility();
    this.schedule();
  }

  private createDirectionalLight(
    summary: LightSummary
  ): {
    readonly id: string;
    readonly kind: 'directional';
    readonly light: DirectionalLight;
    readonly target: Object3D;
    readonly direction: Vector3;
    softness: number;
  } {
    const light = new DirectionalLight(
      new Color(summary.color),
      Math.max(0, summary.intensity)
    );
    const target = new Object3D();
    light.target = target;
    light.shadow.camera.up.set(0, 0, 1);
    return {
      id: summary.id,
      kind: 'directional',
      light,
      target,
      softness: 0,
      direction: new Vector3(0, 0, -1)
    };
  }

  private createPointLight(summary: LightSummary): {
    readonly id: string;
    readonly kind: 'point';
    readonly light: PointLight;
    readonly target: null;
    readonly direction: Vector3;
    softness: number;
  } {
    return {
      id: summary.id,
      kind: 'point',
      light: new PointLight(
        new Color(summary.color),
        Math.max(0, summary.intensity),
        0,
        2
      ),
      target: null,
      softness: 0,
      direction: new Vector3()
    };
  }

  private updateDocumentLight(
    entry: {
      readonly id: string;
      readonly kind: 'directional' | 'point';
      readonly light: DirectionalLight | PointLight;
      readonly target: Object3D | null;
      readonly direction: Vector3;
      softness: number;
    },
    summary: LightSummary
  ): void {
    const light = entry.light;
    light.color.set(summary.color);
    light.intensity = Math.max(0, summary.intensity);
    light.visible = summary.enabled && summary.intensity > 0;
    light.castShadow = light.visible && summary.castShadows;

    if (entry.kind === 'directional' && entry.target) {
      const directional = light as DirectionalLight;
      const direction = new Vector3(
        summary.direction[0],
        summary.direction[1],
        summary.direction[2]
      ).normalize();
      entry.direction.copy(direction);
      const softness = Math.max(0, Math.min(1, summary.shadowSoftness));
      entry.softness = softness;
      directional.position.set(
        -direction.x * 10,
        -direction.y * 10,
        -direction.z * 10
      );
      entry.target.position.set(0, 0, 0);
      entry.target.updateMatrixWorld();
      const shadowCamera = directional.shadow.camera;
      if (shadowCamera instanceof PerspectiveCamera === false) {
        shadowCamera.left = -12;
        shadowCamera.right = 12;
        shadowCamera.top = 12;
        shadowCamera.bottom = -12;
        shadowCamera.updateProjectionMatrix();
      }
      directional.shadow.mapSize.set(
        DIRECTIONAL_SHADOW_MAP_SIZE,
        DIRECTIONAL_SHADOW_MAP_SIZE
      );
      directional.shadow.camera.near = 0.1;
      directional.shadow.camera.far = 50;
      directional.shadow.bias = -(0.0001 + 0.0002 * softness);
      directional.shadow.normalBias = 0.004 + 0.003 * softness;
      directional.shadow.radius = 1 + softness * 6;
    } else {
      const softness = Math.max(0, Math.min(1, summary.shadowSoftness));
      entry.direction.set(0, 0, 0);
      light.position.set(
        summary.position[0],
        summary.position[1],
        summary.position[2]
      );
      light.shadow.mapSize.set(
        POINT_SHADOW_MAP_SIZE,
        POINT_SHADOW_MAP_SIZE
      );
      light.shadow.camera.near = 0.1;
      light.shadow.camera.far = 30;
      light.shadow.bias = -(0.0004 + 0.0004 * softness);
      light.shadow.normalBias = 0.006 + 0.004 * softness;
      light.shadow.radius = 1 + softness * 6;
      light.shadow.camera.updateProjectionMatrix();
    }
  }

  private disposeDocumentLight(entry: {
    readonly light: DirectionalLight | PointLight;
    readonly target: Object3D | null;
  }): void {
    entry.light.removeFromParent();
    entry.target?.removeFromParent();
    entry.light.dispose();
  }

  /** Fit each shadow-casting directional light to the visible scene bounds. */
  private fitDirectionalShadowCameras(): boolean {
    const bounds = new Box3();
    for (const view of this.nodeViews.values()) {
      if (!view.isReference && this.isViewVisible(view)) {
        bounds.union(view.getWorldBounds());
      }
    }
    for (const view of this.rigViews.values()) {
      if (view.node.visible) {
        bounds.union(view.getWorldBounds());
      }
    }
    const center = bounds.isEmpty()
      ? new Vector3()
      : bounds.getCenter(new Vector3());
    const size = bounds.isEmpty()
      ? new Vector3(12, 12, 12)
      : bounds.getSize(new Vector3());
    const rawRadius = Math.max(2, size.length() * 0.55);
    const radius = Math.max(2, Math.ceil(rawRadius * 2) * 0.5);
    const mapSize = DIRECTIONAL_SHADOW_MAP_SIZE;
    const texel = (radius * 2) / mapSize;
    let fitSignature = '';

    for (const entry of this.documentLights.values()) {
      if (
        entry.kind !== 'directional' ||
        entry.target === null ||
        !entry.light.castShadow
      ) {
        continue;
      }
      const directional = entry.light as DirectionalLight;
      const direction = entry.direction.clone();
      if (direction.lengthSq() < 1e-8) {
        direction.set(0, 0, -1);
      } else {
        direction.normalize();
      }
      const up =
        Math.abs(direction.z) < 0.9
          ? new Vector3(0, 0, 1)
          : new Vector3(1, 0, 0);
      const right = new Vector3()
        .crossVectors(direction, up)
        .normalize();
      const cameraUp = new Vector3()
        .crossVectors(right, direction)
        .normalize();
      const snappedCenter = new Vector3()
        .addScaledVector(
          right,
          Math.round(center.dot(right) / texel) * texel
        )
        .addScaledVector(
          cameraUp,
          Math.round(center.dot(cameraUp) / texel) * texel
        )
        .addScaledVector(direction, center.dot(direction));

      entry.target.position.copy(snappedCenter);
      entry.target.updateMatrixWorld();
      directional.position
        .copy(snappedCenter)
        .addScaledVector(direction, -radius * 2);
      directional.updateMatrixWorld();
      const shadowCamera = directional.shadow.camera;
      if (shadowCamera instanceof PerspectiveCamera === false) {
        shadowCamera.up.copy(cameraUp);
        shadowCamera.left = -radius;
        shadowCamera.right = radius;
        shadowCamera.top = radius;
        shadowCamera.bottom = -radius;
        shadowCamera.near = 0.1;
        shadowCamera.far = radius * 4;
        shadowCamera.updateProjectionMatrix();
      }
      // Bias follows shadow-map texel size. A fixed world bias either causes
      // acne on large scenes or detaches contact shadows on small ones.
      const softness = Math.max(
        0,
        Math.min(1, (directional.shadow.radius - 1) / 6)
      );
      directional.shadow.bias = -Math.max(
        0.0001 + 0.0002 * softness,
        texel * 0.25
      );
      directional.shadow.normalBias = Math.max(
        0.004 + 0.003 * softness,
        texel
      );
      fitSignature += [
        entry.id,
        center.x,
        center.y,
        center.z,
        radius,
        directional.position.x,
        directional.position.y,
        directional.position.z,
        entry.target.position.x,
        entry.target.position.y,
        entry.target.position.z,
        shadowCamera.up.x,
        shadowCamera.up.y,
        shadowCamera.up.z,
        shadowCamera.left,
        shadowCamera.right,
        shadowCamera.top,
        shadowCamera.bottom
      ].join(',') + ';';
    }
    const changed = fitSignature !== this.lastDirectionalShadowFitSignature;
    this.lastDirectionalShadowFitSignature = fitSignature;
    return changed;
  }

  private applyDocumentLightVisibility(): void {
    const lit = this.currentMode === 'lit';
    this.sceneAmbient.visible = lit;
    this.documentLightGroup.visible = lit;
  }

  /** Update the interactive AO preview settings. */
  setAmbientOcclusion(settings: AmbientOcclusionSettings): void {
    if (
      this.ambientOcclusion.enabled === settings.enabled &&
      this.ambientOcclusion.strength === settings.strength &&
      this.ambientOcclusion.distance === settings.distance &&
      this.ambientOcclusion.bias === settings.bias &&
      this.ambientOcclusion.samples === settings.samples
    ) {
      return;
    }
    this.ambientOcclusion = { ...settings };
    if (this.aoApplied && (!settings.enabled || this.currentMode !== 'lit')) {
      this.clearAmbientOcclusionPreview();
    }
    this.syncStaticSurfaceBatches();
    this.markAmbientOcclusionDirty();
    this.schedule();
  }

  /** Pick a transform gizmo handle on the active object. */
  pickGizmo(clientX: number, clientY: number): GizmoHit | null {
    if (
      this.transformMode === 'select' ||
      (this.activeNodeId === null && this.activeGroupId === null)
    ) {
      return null;
    }
    this.updateGizmo();
    if (!this.setRayFromPointer(clientX, clientY)) {
      return null;
    }
    return this.objectGizmo.pick(this.raycaster);
  }

  /** World-space frame of the active gizmo for drag math. */
  getGizmoFrame(): {
    origin: Vector3;
    quaternion: Quaternion;
    size: number;
  } | null {
    if (
      this.activeGroupId === null &&
      this.selectionGizmoOrigin !== null &&
      this.selectionGizmoQuaternion !== null
    ) {
      const origin = this.selectionGizmoOrigin.clone();
      const quaternion = this.selectionGizmoQuaternion.clone();
      const size = Math.max(
        0.05,
        this.cameraRig.camera.position.distanceTo(origin) * 0.16
      );
      return { origin, quaternion, size };
    }
    const view = this.activeView();
    const rigView =
      this.activeNodeId !== null
        ? this.rigViews.get(this.activeNodeId)
        : undefined;
    const group =
      this.activeGroupId !== null
        ? this.groupViews.get(this.activeGroupId)
        : undefined;
    const target = group ?? view?.group ?? rigView?.group;
    if (!target) {
      return null;
    }
    target.updateMatrixWorld(true);
    const origin = target.getWorldPosition(new Vector3());
    const quaternion = target.getWorldQuaternion(new Quaternion());
    if (
      this.transformOrientation === 'global' &&
      this.transformMode !== 'scale'
    ) {
      quaternion.identity();
    }
    const size = Math.max(
      0.05,
      this.cameraRig.camera.position.distanceTo(origin) * 0.16
    );
    return { origin, quaternion, size };
  }

  /** Pick one visible camera marker in the Render workspace. */
  pickCamera(clientX: number, clientY: number): string | null {
    if (!this.setRayFromPointer(clientX, clientY)) {
      return null;
    }
    return this.cameraGizmos.pick(this.raycaster);
  }

  /** Pick one visible camera target/arrow handle. */
  pickCameraTarget(clientX: number, clientY: number): string | null {
    if (!this.setRayFromPointer(clientX, clientY)) {
      return null;
    }
    return this.cameraGizmos.pickTarget(this.raycaster);
  }

  /** Pick one visible light direction handle in the Light workspace. */
  pickLightDirection(clientX: number, clientY: number): string | null {
    if (!this.setRayFromPointer(clientX, clientY)) {
      return null;
    }
    return this.lightGizmos.pickDirection(this.raycaster);
  }

  /** Pick one visible light marker in the Light workspace. */
  pickLight(clientX: number, clientY: number): string | null {
    if (!this.setRayFromPointer(clientX, clientY)) {
      return null;
    }
    return this.lightGizmos.pick(this.raycaster);
  }

  /** Pointer ray in world space for axis-constrained gizmo drags. */
  getPointerRay(clientX: number, clientY: number): Ray | null {
    if (!this.setRayFromPointer(clientX, clientY)) {
      return null;
    }
    return this.raycaster.ray.clone();
  }

  /** Select active-node elements inside a screen-space lasso. */
  lassoSelect(
    mode: SelectionMode,
    clientPolygon: readonly { x: number; y: number }[]
  ): number[] {
    const view = this.activeView();
    if (!view) {
      return [];
    }
    return view.lassoSelect(
      mode,
      clientPolygon,
      this.cameraRig.camera,
      this.canvas,
      this.currentMode !== 'wireframe'
    );
  }

  /** Pick the nearest vertex on the active node. */
  pickVertex(clientX: number, clientY: number): number | null {
    const view = this.activeView();
    if (!view) {
      return null;
    }
    return view.pickVertex(
      clientX,
      clientY,
      this.cameraRig.camera,
      this.canvas
    );
  }

  /** Pick the nearest edge on the active node. */
  pickEdge(clientX: number, clientY: number): number | null {
    const view = this.activeView();
    if (!view) {
      return null;
    }
    return view.pickEdge(
      clientX,
      clientY,
      this.cameraRig.camera,
      this.canvas
    );
  }

  /** CSS bounds of the WebGL canvas, used for projected tool sampling. */
  getCanvasRect(): DOMRect {
    return this.canvas.getBoundingClientRect();
  }

  /** Project a world point into CSS client coordinates, if it is in front. */
  worldToClient(point: Vector3): { x: number; y: number } | null {
    this.cameraRig.camera.updateMatrixWorld();
    const projected = point.clone().project(this.cameraRig.camera);
    if (projected.z < -1 || projected.z > 1) {
      return null;
    }
    const rect = this.getCanvasRect();
    return {
      x: rect.left + ((projected.x + 1) * 0.5) * rect.width,
      y: rect.top + ((1 - projected.y) * 0.5) * rect.height
    };
  }

  /** Build the evaluated active mesh for the projected-paint pass. */
  projectPaintMesh(): ProjectedPaintMesh | null {
    const view = this.activeView();
    if (!view) {
      return null;
    }
    return view.projectPaintMesh(this.cameraRig.camera);
  }

  /** Pick the frontmost surface point and interpolated UV on the active node. */
  pickSurface(clientX: number, clientY: number): SurfaceHit | null {
    const view = this.activeView();
    if (!view) {
      return null;
    }
    return view.pickSurface(
      clientX,
      clientY,
      this.cameraRig.camera,
      this.canvas
    );
  }

  /** Pick the nearest visible imported rig surface for whole-object selection. */
  pickRigNode(
    clientX: number,
    clientY: number
  ): { nodeId: string; distance: number } | null {
    if (!this.setRayFromPointer(clientX, clientY)) {
      return null;
    }
    let best: { nodeId: string; distance: number } | null = null;
    for (const [nodeId, view] of this.rigViews) {
      if (!view.ready || !view.node.visible) {
        continue;
      }
      view.group.updateMatrixWorld(true);
      const hit = this.raycaster.intersectObject(view.group, true)[0];
      if (hit && (best === null || hit.distance < best.distance)) {
        best = { nodeId, distance: hit.distance };
      }
    }
    return best;
  }

  /** Pick the frontmost face across visible scene objects. */
  pickFaceAcrossScene(
    clientX: number,
    clientY: number
  ): { nodeId: string; face: number; distance: number } | null {
    let best: { nodeId: string; face: number; distance: number } | null = null;
    for (const [nodeId, view] of this.nodeViews) {
      if (view.node.reference || !view.group.visible) {
        continue;
      }
      const hit = view.pickFaceWithDistance(
        clientX,
        clientY,
        this.cameraRig.camera,
        this.canvas
      );
      if (hit && (best === null || hit.distance < best.distance)) {
        best = { nodeId, face: hit.face, distance: hit.distance };
      }
    }
    return best;
  }

  /** Project the active view's face centroid into client coordinates. */
  faceCenterClient(face: number): { x: number; y: number } | null {
    const view = this.activeView();
    if (!view) {
      return null;
    }
    return view.faceCenterClient(face, this.cameraRig.camera, this.canvas);
  }

  /** Pick the frontmost face on the active node. */
  pickFace(clientX: number, clientY: number): number | null {
    const view = this.activeView();
    if (!view) {
      return null;
    }
    return view.pickFace(
      clientX,
      clientY,
      this.cameraRig.camera,
      this.canvas
    );
  }

  /**
   * Find the nearest geometry snap target across visible mesh objects.
   * Coordinates are CSS client coordinates; only the owning canvas is tested.
   */
  findSnapCandidate(
    clientX: number,
    clientY: number,
    target: GeometrySnapTarget,
    excludeNodeIds: ReadonlySet<string> = new Set()
  ): GeometrySnapCandidate | null {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      return null;
    }
    const localX = clientX - rect.left;
    const localY = clientY - rect.top;
    let best: GeometrySnapCandidate | null = null;
    for (const [id, view] of this.nodeViews) {
      if (
        excludeNodeIds.has(id) ||
        view.node.reference ||
        !view.group.visible
      ) {
        continue;
      }
      const candidate = view.findSnapCandidate(
        this.cameraRig.camera,
        this.viewportCssWidth,
        this.viewportCssHeight,
        localX,
        localY,
        target
      );
      if (
        candidate &&
        (best === null || candidate.distancePx < best.distancePx)
      ) {
        best = candidate;
      }
    }
    return best;
  }

  /** Show or hide the snap target marker during a transform. */
  setSnapCandidate(point: Vector3 | null): void {
    this.snapMarker.visible = point !== null;
    if (point) {
      this.snapMarker.position.copy(point);
    }
    this.schedule();
  }

  /** World-space position of a vertex on the active node. */
  getVertexWorldPosition(vertex: number): Vector3 {
    const view = this.activeView();
    if (!view) {
      return new Vector3();
    }
    return view.getVertexWorldPosition(vertex);
  }

  /** Convert a world-space point into the active node's local space. */
  worldToActiveNodeLocal(world: Vector3): Vector3 | null {
    return this.activeView()?.worldToLocal(world) ?? null;
  }

  /** Create a plane through a point, facing the current camera. */
  createCameraFacingPlane(point: Vector3): Plane {
    this.cameraRig.camera.getWorldDirection(this.scratchDirection);
    return new Plane().setFromNormalAndCoplanarPoint(
      this.scratchDirection,
      point
    );
  }

  /** Intersect a pointer ray with a world-space plane. */
  intersectPointerPlane(
    clientX: number,
    clientY: number,
    plane: Plane
  ): Vector3 | null {
    if (!this.setRayFromPointer(clientX, clientY)) {
      return null;
    }
    this.raycaster.ray.intersectPlane(plane, this.scratchPlaneHit);
    return this.scratchPlaneHit.clone();
  }

  /** Build or update the unlit transparent material for a reference plane. */
  private referenceMaterialFor(node: MeshNode): MeshBasicMaterial {
    const settings = node.reference;
    const opacity = settings?.opacity ?? 0.4;
    const inFront = settings?.inFront ?? true;
    const texture = this.resolveNodeTexture(node);
    const existing = this.referenceMaterials.get(node.id);
    if (
      existing &&
      existing.texture === texture &&
      existing.opacity === opacity &&
      existing.inFront === inFront
    ) {
      return existing.material;
    }
    existing?.material.dispose();
    const material = new MeshBasicMaterial({
      name: `loupoli-reference-${node.id}`,
      map: texture,
      color: 0xffffff,
      transparent: true,
      opacity,
      fog: false,
      side: DoubleSide,
      depthTest: !inFront,
      depthWrite: false,
      toneMapped: false
    });
    this.referenceMaterials.set(node.id, {
      material,
      texture,
      opacity,
      inFront
    });
    return material;
  }

  /** Materials for a node's effective texture, cached per asset. */
  /**
   * Batch scatter-node surfaces into GPU instances while their own views keep
   * wire, picking, and selection overlays. Batches require identical evaluated
   * geometry, shading, material, and palette so one draw is visually exact.
   */
  private syncScatterBatches(
    nodes: readonly MeshNode[],
    animationPose: ReadonlyMap<string, NodeTransform>
  ): void {
    const groups = new Map<string, MeshNode[]>();
    for (const node of nodes) {
      if (
        node.scatterBatchId === null ||
        node.reference ||
        this.nodeViews.get(node.id) === undefined
      ) {
        continue;
      }
      const list = groups.get(node.scatterBatchId) ?? [];
      list.push(node);
      groups.set(node.scatterBatchId, list);
    }

    const live = new Set<string>();
    for (const [batchId, batchNodes] of groups) {
      live.add(batchId);
      const source = batchNodes[0];
      const sourceView = this.nodeViews.get(source.id);
      if (!sourceView) {
        continue;
      }
      const paletteKey = source.materialPalette.join(',');
      const compatible = batchNodes.every((node) => {
        const view = this.nodeViews.get(node.id);
        return (
          view !== undefined &&
          view.boundMesh === sourceView.boundMesh &&
          node.surfaceShading === source.surfaceShading &&
          node.textureId === source.textureId &&
          node.doubleSided === source.doubleSided &&
          node.materialPalette.join(',') === paletteKey
        );
      });
      if (!compatible || this.currentMode === 'wireframe') {
        for (const node of batchNodes) {
          this.nodeViews.get(node.id)?.setSurfaceBatched(false);
        }
        const stale = this.scatterBatches.get(batchId);
        if (stale) {
          stale.dispose();
          this.scatterBatches.delete(batchId);
        }
        continue;
      }

      let batchView = this.scatterBatches.get(batchId);
      if (!batchView) {
        batchView = new ScatterBatchView();
        this.scatterBatches.set(batchId, batchView);
        this.scene.add(batchView.group);
      }
      const instances: ScatterBatchInstance[] = [];
      for (const node of batchNodes) {
        const view = this.nodeViews.get(node.id);
        if (!view || !node.visible) {
          continue;
        }
        if (
          node.parentId !== null &&
          !(this.groupViews.get(node.parentId)?.visible ?? true)
        ) {
          continue;
        }
        view.group.updateWorldMatrix(true, false);
        instances.push({
          id: node.id,
          matrix: view.group.matrixWorld.clone(),
          color: node.instanceColor ?? '#ffffff'
        });
      }
      const texture = this.resolveNodeTexture(source);
      const materialKey = [
        this.currentMode,
        source.textureId ?? '',
        texture?.uuid ?? '',
        this.resolveNodeAlphaMode(source),
        source.doubleSided ? 'double' : 'single',
        source.surfaceShading,
        paletteKey
      ].join('|');
      const active = batchView.sync(
        sourceView,
        source,
        this.currentMode,
        instances,
        materialKey,
        (node, mode) => this.createBatchMaterial(node, mode),
        (material, node, mode) =>
          this.configureBatchMaterial(material, node, mode)
      );
      for (const node of batchNodes) {
        this.nodeViews.get(node.id)?.setSurfaceBatched(active);
      }
    }

    for (const [batchId, batch] of this.scatterBatches) {
      if (!live.has(batchId)) {
        batch.dispose();
        this.scatterBatches.delete(batchId);
      }
    }
    if (this.currentMode === 'wireframe') {
      for (const node of nodes) {
        if (node.scatterBatchId !== null) {
          this.nodeViews.get(node.id)?.setSurfaceBatched(false);
        }
      }
    }
    void animationPose;
  }

  private createBatchMaterial(
    source: MeshNode,
    mode: ShadingMode
  ): Material {
    const materials = this.materialsForNode(source);
    const base =
      mode === 'solid'
        ? materials.solid
        : mode === 'lit'
          ? materials.lit
          : materials.ps1;
    const clone = base.clone();
    clone.side = source.doubleSided ? DoubleSide : FrontSide;
    return clone;
  }

  private configureBatchMaterial(
    material: Material,
    source: MeshNode,
    _mode: ShadingMode
  ): void {
    if (!(material instanceof ShaderMaterial)) {
      return;
    }
    const base = this.materialsForNode(source).ps1;
    const target = material.uniforms as unknown as Ps1Uniforms;
    const sourceUniforms = base.uniforms as unknown as Ps1Uniforms;
    target.uMap.value = sourceUniforms.uMap.value;
    (target.uTint.value as Color).copy(sourceUniforms.uTint.value as Color);
    (target.uSnapResolution.value as Vector2).copy(
      sourceUniforms.uSnapResolution.value as Vector2
    );
    target.uSnapEnabled.value = sourceUniforms.uSnapEnabled.value;
    target.uAffineEnabled.value = sourceUniforms.uAffineEnabled.value;
    target.uAlphaCutoff.value = sourceUniforms.uAlphaCutoff.value;
    target.uAlphaBlend.value = sourceUniforms.uAlphaBlend.value;
    target.uFogEnabled.value = sourceUniforms.uFogEnabled.value;
    (target.uFogColor.value as Color).copy(
      sourceUniforms.uFogColor.value as Color
    );
    target.uFogNear.value = sourceUniforms.uFogNear.value;
    target.uFogFar.value = sourceUniforms.uFogFar.value;
    target.uFogDensity.value = sourceUniforms.uFogDensity.value;
    target.uFogMode.value = sourceUniforms.uFogMode.value;
  }

  private materialsForNode(node: MeshNode): ViewportMaterials {
    const id = this.resolveNodeTextureId(node);
    if (id === null) {
      return this.materials;
    }
    const texture = this.resolveNodeTexture(node);
    if (!texture) {
      return this.materials;
    }
    const alphaMode = this.resolveNodeAlphaMode(node);
    const existing = this.textureMaterials.get(id);
    if (
      existing &&
      existing.texture === texture &&
      existing.alphaMode === alphaMode
    ) {
      return existing.materials;
    }
    if (existing) {
      existing.materials.lit.dispose();
      existing.materials.ps1.dispose();
    }
    const lit = this.materials.lit.clone();
    lit.map = texture;
    lit.alphaTest = alphaMode === 'cutout' ? 0.5 : 0;
    lit.transparent = alphaMode === 'blend';
    lit.depthWrite = alphaMode !== 'blend';
    lit.needsUpdate = true;
    const ps1 = this.materials.ps1.clone();
    const uniforms = ps1.uniforms as unknown as Ps1Uniforms;
    uniforms.uMap.value = texture;
    uniforms.uAlphaCutoff.value = alphaMode === 'cutout' ? 0.5 : 0;
    uniforms.uAlphaBlend.value = alphaMode === 'blend' ? 1 : 0;
    ps1.transparent = alphaMode === 'blend';
    ps1.depthWrite = alphaMode !== 'blend';
    ps1.needsUpdate = true;
    const materials: ViewportMaterials = {
      ...this.materials,
      lit,
      ps1
    };
    this.textureMaterials.set(id, { texture, alphaMode, materials });
    return materials;
  }

  /**
   * Rebind cached surface materials for matching views.
   *
   * Texture assignment and layer mutation invalidate the asset material cache;
   * this also replaces double-sided clones that were cached against the old
   * texture object. Without it, Paint can update the texture pane while the
   * 3D projection keeps drawing the prior texture until the node is rebound.
   */
  refreshNodeMaterials(nodeIds?: readonly string[]): void {
    this.invalidateShadowMaps();
    const targets = nodeIds
      ? nodeIds
          .map((id) => this.nodeViews.get(id))
          .filter((view): view is MeshNodeView => view !== undefined)
      : [...this.nodeViews.values()];
    for (const view of targets) {
      view.refreshSurfaceMaterial();
    }
    this.syncStaticSurfaceBatches();
    this.schedule();
  }

  /** Release per-asset material variants when an asset is deleted. */
  clearTextureMaterials(assetId: string): void {
    const record = this.textureMaterials.get(assetId);
    if (!record) {
      return;
    }
    record.materials.lit.dispose();
    record.materials.ps1.dispose();
    this.textureMaterials.delete(assetId);
  }

  /** Release every per-asset material variant after a project replacement. */
  clearAllTextureMaterials(): void {
    for (const record of this.textureMaterials.values()) {
      record.materials.lit.dispose();
      record.materials.ps1.dispose();
    }
    this.textureMaterials.clear();
    for (const entry of this.documentLights.values()) {
      this.disposeDocumentLight(entry);
    }
    this.documentLights.clear();
  }

  /** Schedule a frame after a texture composite or layer change. */
  refreshTexture(): void {
    // Repainting a cutout texture changes its alpha silhouette in the shadow
    // map. Opaque content changes are harmless, but the renderer does not know
    // which asset changed here without walking every material again.
    this.invalidateShadowMaps();
    this.schedule();
  }

  getRenderCount(): number {
    return this.renderCount;
  }

  /** True if a frame is currently queued. */
  hasScheduledFrame(): boolean {
    return this.rafId !== 0;
  }

  /** Number of loaded node views, used by development smoke tests. */
  getNodeViewCount(): number {
    return this.nodeViews.size;
  }

  /** Release every owned GPU resource and event listener. */
  dispose(): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;

    if (this.rafId !== 0) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }

    window.removeEventListener('resize', this.handleWindowResize);
    this.canvas.removeEventListener('webglcontextlost', this.handleContextLost);
    this.canvas.removeEventListener('webglcontextrestored', this.handleContextRestored);
    if (this.aoTimer !== 0) {
      window.clearTimeout(this.aoTimer);
      this.aoTimer = 0;
    }
    this.resizeObserver.disconnect();

    for (const view of this.nodeViews.values()) {
      this.scene.remove(view.group);
      view.dispose();
    }
    this.nodeViews.clear();
    for (const ghost of this.subdivisionGhosts.values()) {
      ghost.dispose();
    }
    this.subdivisionGhosts.clear();
    for (const batch of this.scatterBatches.values()) {
      batch.dispose();
      this.scene.remove(batch.group);
    }
    this.scatterBatches.clear();
    this.staticSurfaces.dispose();

    this.scene.remove(this.grid.group);
    this.grid.dispose();
    for (const wrapper of this.groupViews.values()) {
      wrapper.removeFromParent();
      wrapper.clear();
    }
    this.groupViews.clear();
    this.scene.remove(this.objectGizmo.group);
    this.objectGizmo.dispose();
    this.lightGizmos.dispose();
    this.cameraGizmos.dispose();
    this.annotations.dispose();

    this.vertexMaterial.dispose();
    this.selectedVertexMaterial.dispose();
    this.snapMarkerGeometry.dispose();
    this.snapMarkerMaterial.dispose();
    this.scene.remove(this.snapMarker);
    this.pickingMaterial.dispose();
    this.outlineMaskMaterial.dispose();
    this.selectedEdgeMaterial.dispose();
    this.selectedOutlineMaterial.dispose();
    this.previewLineMaterial.dispose();
    this.seamLineMaterial.dispose();
    this.seamEdgeMaterial.dispose();
    this.selectedFaceMaterial.dispose();
    this.clearPrimitivePreviewGeometry();
    this.scene.remove(this.primitivePreviewGroup);
    this.previewFillMaterial.dispose();
    this.previewXrayMaterial.dispose();
    this.previewEdgeMaterial.dispose();
    for (const record of this.textureMaterials.values()) {
      record.materials.lit.dispose();
      record.materials.ps1.dispose();
    }
    this.textureMaterials.clear();
    for (const entry of this.documentLights.values()) {
      this.disposeDocumentLight(entry);
    }
    this.documentLights.clear();
    this.frontWireBatch.dispose();
    disposeViewportMaterials(this.materials);
    this.cameraOrbitGizmo.dispose();
    this.transformPivotMarker.dispose();
    this.proportionalRadiusGizmo.dispose();
    this.environmentBackgroundTexture?.dispose();
    this.environmentBackgroundTexture = null;

    this.scene.clear();
    this.renderer.dispose();
  }

  private activeView(): MeshNodeView | null {
    return this.activeNodeId === null
      ? null
      : (this.nodeViews.get(this.activeNodeId) ?? null);
  }

  private overlayMaterials() {
    return {
      picking: this.pickingMaterial,
      outlineMask: this.outlineMaskMaterial,
      vertex: this.vertexMaterial,
      selectedVertex: this.selectedVertexMaterial,
      selectedEdge: this.selectedEdgeMaterial,
      selectedOutline: this.selectedOutlineMaterial,
      previewLine: this.previewLineMaterial,
      seam: this.seamLineMaterial,
      seamEdge: this.seamEdgeMaterial,
      selectedFace: this.selectedFaceMaterial
    };
  }

  private updateGizmo(): void {
    if (
      this.transformMode === 'select' ||
      (this.activeNodeId === null && this.activeGroupId === null)
    ) {
      this.objectGizmo.group.visible = false;
      return;
    }
    const frame = this.getGizmoFrame();
    if (!frame) {
      this.objectGizmo.group.visible = false;
      return;
    }
    this.objectGizmo.setMode(this.transformMode);
    this.objectGizmo.setCenterHandles(
      this.activeGroupId === null && this.selectionGizmoOrigin !== null,
      true
    );
    this.objectGizmo.update(
      frame.origin,
      frame.quaternion,
      frame.size,
      this.cameraRig.camera.quaternion
    );
  }

  private applyShadingMode(mode: ShadingMode): void {
    if (mode === 'lit') {
      this.invalidateShadowMaps();
    }
    this.markAmbientOcclusionDirty();
    for (const view of this.nodeViews.values()) {
      view.setShadingMode(mode);
    }
    for (const view of this.rigViews.values()) {
      view.setShadingMode(mode);
    }
    this.frontWireBatch.group.visible = mode === 'texture-wire';
    if (mode !== 'lit' || !this.ambientOcclusion.enabled) {
      this.clearAmbientOcclusionPreview();
    }

    const solid = mode === 'solid';
    this.ambientLight.intensity = 0.9;
    this.keyLight.intensity = 1.8;
    this.fillLight.intensity = 0.35;
    this.ambientLight.visible = solid;
    this.keyLight.visible = solid;
    this.fillLight.visible = solid;
    this.applyDocumentLightVisibility();
    this.syncStaticSurfaceBatches();
  }

  private markAmbientOcclusionDirty(): void {
    this.aoDirty = true;
    this.aoDirtyAt = performance.now();
    if (this.aoTimer !== 0 || this.disposed) {
      return;
    }
    this.aoTimer = window.setTimeout(() => {
      this.aoTimer = 0;
      this.schedule();
    }, 90);
  }

  /** Drop preview AO factors before a mode/material change that needs clean colors. */
  private clearAmbientOcclusionPreview(): void {
    if (!this.aoApplied) {
      this.aoDirty = false;
      return;
    }
    for (const view of this.nodeViews.values()) {
      view.setCornerAo(null);
    }
    this.aoApplied = false;
    this.aoDirty = false;
  }

  /** Recompute the per-face AO preview when the Lit scene changes. */
  private updateAmbientOcclusionPreview(force = false): void {
    if (!this.ambientOcclusion.enabled || this.currentMode !== 'lit') {
      if (this.aoApplied) {
        for (const view of this.nodeViews.values()) {
          view.setCornerAo(null);
        }
        this.aoApplied = false;
      }
      this.aoDirty = false;
      return;
    }
    if (!this.aoDirty) {
      return;
    }
    if (!force && performance.now() - this.aoDirtyAt < 80) {
      if (this.aoTimer === 0) {
        this.aoTimer = window.setTimeout(() => {
          this.aoTimer = 0;
          this.schedule();
        }, 80);
      }
      return;
    }
    this.aoDirty = false;
    const views = [...this.nodeViews.values()].filter(
      (view) => !view.isReference && this.isViewVisible(view)
    );
    const faceTotal = views.reduce(
      (total, view) => total + view.evaluatedMesh.faceCount,
      0
    );
    if (faceTotal === 0 || faceTotal > MAX_AO_PREVIEW_FACES) {
      for (const view of this.nodeViews.values()) {
        view.setCornerAo(null);
      }
      this.aoApplied = false;
      return;
    }
    const occluders = views.map((view) =>
      this.occlusionTriangles(view, view.worldMatrix)
    );
    views.forEach((view, viewIndex) => {
      view.setCornerAo(
        this.cornerAmbientOcclusion(
          view,
          view.worldMatrix,
          occluders,
          viewIndex
        )
      );
    });
    this.aoApplied = true;
  }

  private isViewVisible(view: MeshNodeView): boolean {
    let object: Object3D | null = view.group;
    while (object) {
      if (!object.visible) {
        return false;
      }
      object = object.parent;
    }
    return true;
  }

  private occlusionTriangles(
    view: MeshNodeView,
    matrix: Matrix4
  ): Float32Array {
    const mesh = view.evaluatedMesh;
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
      for (let corner = 1; corner < loop.length - 1; corner += 1) {
        for (const vertex of [loop[0], loop[corner], loop[corner + 1]]) {
          const point = new Vector3(
            mesh.positions[vertex * 3],
            mesh.positions[vertex * 3 + 1],
            mesh.positions[vertex * 3 + 2]
          ).applyMatrix4(matrix);
          triangles.push(point.x, point.y, point.z);
        }
      }
    }
    return new Float32Array(triangles);
  }

  private cornerAmbientOcclusion(
    view: MeshNodeView,
    matrix: Matrix4,
    occluders: readonly Float32Array[],
    viewIndex: number
  ): Float32Array {
    const mesh = view.evaluatedMesh;
    const factors = new Float32Array(mesh.halfEdgeCount);
    const sign = bakeNormalSign(mesh, matrix);
    for (let face = 0; face < mesh.faceCount; face += 1) {
      const first = mesh.faceHalfEdge[face];
      const corners: number[] = [];
      const world: Vector3[] = [];
      let halfEdge = first;
      do {
        corners.push(halfEdge);
        const vertex = mesh.heOrigin[halfEdge];
        world.push(
          new Vector3(
            mesh.positions[vertex * 3],
            mesh.positions[vertex * 3 + 1],
            mesh.positions[vertex * 3 + 2]
          ).applyMatrix4(matrix)
        );
        halfEdge = mesh.heNext[halfEdge];
      } while (halfEdge !== first && corners.length < 64);
      if (corners.length < 3) {
        for (const corner of corners) {
          factors[corner] = 1;
        }
        continue;
      }
      const normal = new Vector3()
        .subVectors(world[1], world[0])
        .cross(new Vector3().subVectors(world[2], world[0]))
        .normalize()
        .multiplyScalar(sign);
      if (normal.lengthSq() < 1e-8) {
        for (const corner of corners) {
          factors[corner] = 1;
        }
        continue;
      }
      for (let index = 0; index < corners.length; index += 1) {
        const visibility = ambientVisibility(
          world[index],
          normal,
          this.ambientOcclusion,
          occluders,
          (viewIndex + 1) * 73856093 ^
            (face + 1) * 19349663 ^
            (corners[index] + 1) * 83492791
        );
        factors[corners[index]] =
          1 - (1 - visibility) * this.ambientOcclusion.strength;
      }
    }
    return factors;
  }

  private markCameraChanged(): void {
    this.cameraChanged = true;
    this.schedule();
  }

  /**
   * Mark viewport shadow maps stale. They are rebuilt lazily on the next Lit
   * frame; camera movement alone never invalidates them.
   */
  private invalidateShadowMaps(): void {
    this.shadowMapsDirty = true;
  }

  /** Apply the managed shadow-map update mode before a scene render. */
  private primeShadowMaps(): void {
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate =
      this.currentMode === 'lit' && this.shadowMapsDirty;
  }

  /** Clear the dirty bit once a Lit render has consumed the shadow maps. */
  private completeShadowMaps(): void {
    if (this.currentMode === 'lit' && this.renderer.shadowMap.enabled) {
      this.shadowMapsDirty = false;
    }
  }

  /** Whether a group currently differs from the desired node transform. */
  private transformDiffers(
    group: ThreeGroup,
    transform: NodeTransform
  ): boolean {
    const { position, rotation, scale } = transform;
    return (
      group.position.x !== position[0] ||
      group.position.y !== position[1] ||
      group.position.z !== position[2] ||
      group.rotation.x !== rotation[0] ||
      group.rotation.y !== rotation[1] ||
      group.rotation.z !== rotation[2] ||
      group.scale.x !== scale[0] ||
      group.scale.y !== scale[1] ||
      group.scale.z !== scale[2]
    );
  }

  /** Stable signature of everything a light contributes to its shadow map. */
  private lightShadowSignature(lights: readonly LightSummary[]): string {
    return [...lights]
      .sort((a, b) => a.id.localeCompare(b.id))
      .map((light) => {
        const enabled = light.enabled && light.intensity > 0 ? 1 : 0;
        const shadow = enabled && light.castShadows ? 1 : 0;
        const spatial =
          light.kind === 'directional'
            ? light.direction.join(',')
            : light.position.join(',');
        return [
          light.id,
          light.kind,
          enabled,
          shadow,
          light.shadowSoftness,
          spatial
        ].join(':');
      })
      .join('|');
  }

  /** Rebuild the batched camera-facing wire overlay for the current camera. */
  private updateFrontWireOverlay(): void {
    if (this.currentMode !== 'texture-wire') {
      this.frontWireBatch.group.visible = false;
      return;
    }
    const views: MeshNodeView[] = [];
    let edgeBudget = 0;
    for (const view of this.nodeViews.values()) {
      if (view.isReference || !this.isViewVisible(view)) {
        continue;
      }
      views.push(view);
      edgeBudget += view.boundMesh.edgeCount;
    }
    this.frontWireBatch.begin(edgeBudget);
    for (const view of views) {
      view.collectFrontWire(this.cameraRig.camera, this.frontWireBatch);
    }
    this.frontWireBatch.end();
    this.frontWireBatch.group.visible = this.frontWireBatch.edgeCount > 0;
  }

  /** Static batching is safe for opaque surfaces except AO-driven Lit. */
  private staticBatchingAllowed(): boolean {
    return (
      this.currentMode !== 'wireframe' &&
      !(this.currentMode === 'lit' && this.ambientOcclusion.enabled)
    );
  }

  private syncStaticSurfaceBatches(updateMatrices = false): void {
    this.staticSurfaces.sync(
      [...this.nodeViews.values()],
      this.staticBatchingAllowed(),
      this.activeNodeId,
      updateMatrices
    );
  }

  private schedule(): void {
    if (this.disposed || this.rafId !== 0) {
      return;
    }
    this.rafId = requestAnimationFrame(this.renderFrame);
  }

  private renderFrame = (timestamp: number): void => {
    this.rafId = 0;
    if (this.disposed) {
      return;
    }

    const wasTransitioning = this.cameraRig.isTransitioning;
    const stillTransitioning = this.cameraRig.tick(timestamp);
    if (wasTransitioning) {
      this.cameraChanged = true;
    }

    this.updateGizmo();
    this.updateAmbientOcclusionPreview();
    for (const ghost of this.subdivisionGhosts.values()) {
      ghost.updateSilhouette(this.cameraRig.camera);
    }
    this.updateFrontWireOverlay();
    this.primeShadowMaps();
    this.proportionalRadiusGizmo.faceCamera(
      this.cameraRig.camera.quaternion
    );
    this.renderer.render(this.scene, this.cameraRig.camera);
    this.completeShadowMaps();
    this.renderCount += 1;

    if (this.cameraChanged) {
      this.cameraChanged = false;
      this.onViewChanged?.(this.cameraRig.computeOrientation());
    }

    if (stillTransitioning) {
      this.schedule();
    }
  };

  /** Re-measure after a native scene resumes or the window geometry changes. */
  refreshViewport(): void {
    this.resize();
  }

  /**
   * Recover a WebGL context that WKWebView dropped while the app was suspended.
   *
   * Three.js restores its own GL state, but the app still has to request the
   * restore and render a fresh frame after the WebView becomes visible again.
   */
  recoverContext(): void {
    const context = this.renderer.getContext();
    if (context.isContextLost()) {
      this.renderer.forceContextRestore();
      requestAnimationFrame(() => {
        this.resize();
        this.schedule();
      });
      return;
    }
    this.refreshViewport();
  }

  private resize(): void {
    const host = this.canvas.parentElement;
    const width = Math.max(
      1,
      this.canvas.clientWidth || host?.clientWidth || window.innerWidth
    );
    const height = Math.max(
      1,
      this.canvas.clientHeight || host?.clientHeight || window.innerHeight
    );

    const coarsePointer =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(pointer: coarse)').matches;
    const cap = coarsePointer ? TOUCH_PIXEL_RATIO_CAP : DESKTOP_PIXEL_RATIO_CAP;
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, cap);
    this.viewportCssWidth = width;
    this.viewportCssHeight = height;
    this.proportionalRadiusGizmo.setResolution(width, height);
    for (const view of this.nodeViews.values()) {
      view.setOutlineResolution(width, height);
    }

    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.setSize(width, height, false);

    this.cameraRig.setAspect(width / height);
    this.cameraRig.setViewportHeight(height);

    this.vertexMaterial.size = 7 * this.pixelRatio;
    this.selectedVertexMaterial.size = 13 * this.pixelRatio;
    this.snapMarkerMaterial.size = 12 * this.pixelRatio;

    // setSize clears the drawing buffer. Render synchronously so a pointer-move
    // resize never leaves a blank frame before the next animation-frame paint.
    this.updateGizmo();
    this.updateAmbientOcclusionPreview();
    this.updateFrontWireOverlay();
    this.primeShadowMaps();
    this.proportionalRadiusGizmo.faceCamera(
      this.cameraRig.camera.quaternion
    );
    this.renderer.render(this.scene, this.cameraRig.camera);
    this.completeShadowMaps();
    this.renderCount += 1;
    this.schedule();
  }

  private setRayFromPointer(clientX: number, clientY: number): boolean {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      return false;
    }

    this.pointerNdc.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    this.cameraRig.camera.updateMatrixWorld();
    this.raycaster.setFromCamera(this.pointerNdc, this.cameraRig.camera);
    this.raycaster.near = 0;
    this.raycaster.far = Infinity;
    return true;
  }
}
