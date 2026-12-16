import {
  HalfEdgeMesh,
  type HalfEdgeColumns,
  type Vec3
} from '../geometry/HalfEdgeMesh';
import {
  PRIMITIVE_KINDS,
  PRIMITIVE_LABELS,
  estimatePrimitiveFaceCount,
  normalizePrimitiveParameters,
  type PrimitiveKind,
  type PrimitiveParameters
} from '../geometry/primitives';
import type { Modifier } from '../geometry/modifiers';
import {
  MeshNode,
  type SurfaceShading
} from '../scene/MeshNode';
import { SceneDocument } from '../scene/SceneDocument';
import { SceneGroup } from '../scene/SceneGroup';
import {
  SceneCamera,
  type CameraProjection
} from '../scene/SceneCamera';
import {
  SceneLight,
  createLightId,
  normalizeLightDirection,
  type LightKind
} from '../scene/SceneLight';
import {
  DEFAULT_SCENE_BACKGROUND,
  normalizeSceneBackground,
  type SceneBackground
} from '../render/background';
import {
  DEFAULT_FOG,
  normalizeFog,
  type FogSettings
} from '../render/fog';
import {
  DEFAULT_AMBIENT_OCCLUSION,
  normalizeAmbientOcclusion,
  type AmbientOcclusionSettings
} from '../lighting/ao';
import {
  normalizeTextureEffect,
  type TextureEffect
} from '../texture/effects';
import type {
  TextureAlphaMode,
  TextureAssetRole,
  TextureBlendMode,
  TextureFilter,
  TextureLayerKind,
  TextureLayerPattern,
  TextureLayerRole
} from '../texture/TextureAsset';
import type { TextureAssetRecord } from '../texture/TextureLibrary';
import {
  MAX_TEXTURE_DIMENSION,
  MAX_TEXTURE_PIXELS
} from '../texture/size';
import { base64ToBytes, bytesToBase64 } from './base64';
import {
  readColor,
  readModifiers,
  readName,
  readPalette,
  readVector,
  recipeName
} from './sceneRecipe';

/** Version of the full-scene recipe schema. */
export const SCENE_RECIPE_VERSION_V2 = 2;

const MAX_OBJECTS = 256;
const MAX_TOTAL_FACES = 100_000;
const MAX_GROUPS = 512;
const MAX_CAMERAS = 32;
const MAX_LIGHTS = 64;
const MAX_TEXTURES = 32;
const MAX_TEXTURE_LAYERS = 8;
const MAX_ID_LENGTH = 128;
const MAX_RECIPE_NAME_LENGTH = 64;
const MAX_MESH_VERTICES = 1_000_000;
const MAX_MESH_HALF_EDGES = 4_000_000;
const MAX_MESH_EDGES = 2_000_000;
const MAX_TEXTURE_PNG_BYTES = 32 * 1024 * 1024;
const MAX_TOTAL_TEXTURE_PNG_BYTES = 64 * 1024 * 1024;
const DEFAULT_AMBIENT_COLOR = '#ffffff';
const DEFAULT_AMBIENT_INTENSITY = 0.22;

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown
  ? Omit<T, K>
  : never;

/** JSON-safe modifier entry; ids are generated again when the recipe applies. */
export type SceneRecipeV2Modifier = DistributiveOmit<Modifier, 'id'>;

/** Exact DCEL columns for one recipe object, encoded as little-endian base64. */
export interface SceneRecipeV2Mesh {
  readonly encoding: 'dcelsnapshot-v1';
  readonly vertexCount: number;
  readonly halfEdgeCount: number;
  readonly edgeCount: number;
  readonly faceCount: number;
  readonly positions: string;
  readonly vertexOut: string;
  readonly heOrigin: string;
  readonly heTwin: string;
  readonly heNext: string;
  readonly heFace: string;
  readonly heEdge: string;
  readonly heUv: string;
  readonly edgeHalfEdge: string;
  readonly edgeFlags: string;
  readonly faceHalfEdge: string;
  readonly faceMaterial: string;
}

/** One embedded texture layer; PNG data is base64 for JSON transport. */
export interface SceneRecipeV2TextureLayer {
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
  readonly png: string;
}

/** One embedded texture asset and its complete editable layer stack. */
export interface SceneRecipeV2Texture {
  readonly id: string;
  readonly name: string;
  readonly width: number;
  readonly height: number;
  readonly filter: TextureFilter;
  readonly alphaMode: TextureAlphaMode;
  readonly role: TextureAssetRole;
  readonly active: string | null;
  readonly layers: readonly SceneRecipeV2TextureLayer[];
}

/** One recipe scene group; source references another group for instancing. */
export interface SceneRecipeV2Group {
  readonly id: string;
  readonly name: string;
  readonly visible: boolean;
  readonly position: Vec3;
  /** Degrees in JSON; converted to radians by the document builder. */
  readonly rotation: Vec3;
  readonly scale: Vec3;
  readonly source: string | null;
}

/** Reference-image presentation state attached to a recipe object. */
export interface SceneRecipeV2Reference {
  readonly opacity: number;
  readonly inFront: boolean;
}

/** One recipe object, either a primitive description or an exact mesh snapshot. */
export interface SceneRecipeV2Object {
  readonly id: string;
  readonly name: string | null;
  readonly primitive: PrimitiveKind;
  readonly parameters?: PrimitiveParameters;
  readonly mesh?: SceneRecipeV2Mesh;
  readonly meshRef?: string;
  readonly position: Vec3;
  /** Degrees in JSON; converted to radians by the document builder. */
  readonly rotation: Vec3;
  readonly scale: Vec3;
  readonly palette: readonly string[];
  readonly shading: SurfaceShading;
  readonly doubleSided: boolean;
  readonly visible: boolean;
  readonly modifiers: readonly SceneRecipeV2Modifier[];
  readonly texture: string | null;
  readonly textureOwned: boolean;
  readonly parent: string | null;
  readonly reference: SceneRecipeV2Reference | null;
  readonly scatterBatchId: string | null;
  readonly instanceColor: string | null;
}

/** One render camera in a v2 recipe. */
export interface SceneRecipeV2Camera {
  readonly name: string;
  readonly position: Vec3;
  readonly target: Vec3;
  readonly fov: number;
  readonly projection: CameraProjection;
  readonly orthoScale: number;
}

/** One document light in a v2 recipe. */
export interface SceneRecipeV2Light {
  readonly name: string;
  readonly kind: LightKind;
  readonly color: string;
  readonly intensity: number;
  readonly enabled: boolean;
  readonly castShadows: boolean;
  readonly shadowSoftness: number;
  readonly position: Vec3;
  readonly direction: Vec3;
}

/** Complete document environment captured by a v2 recipe. */
export interface SceneRecipeV2Environment {
  readonly background: SceneBackground;
  readonly fog: FogSettings;
  readonly ambient: {
    readonly color: string;
    readonly intensity: number;
  };
  readonly ambientOcclusion: AmbientOcclusionSettings;
}

/** Validated v2 recipe. Applying one replaces the complete document scene. */
export interface SceneRecipeV2 {
  readonly version: typeof SCENE_RECIPE_VERSION_V2;
  readonly name: string;
  readonly environment: SceneRecipeV2Environment;
  readonly objects: readonly SceneRecipeV2Object[];
  readonly textures: readonly SceneRecipeV2Texture[];
  readonly groups: readonly SceneRecipeV2Group[];
  readonly cameras: readonly SceneRecipeV2Camera[];
  readonly lights: readonly SceneRecipeV2Light[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function fail(path: string, message: string): never {
  throw new Error(path ? `${path}: ${message}` : message);
}

function rejectUnknownKeys(
  value: Record<string, unknown>,
  allowed: readonly string[],
  path: string
): void {
  const allowedSet = new Set(allowed);
  for (const key of Object.keys(value)) {
    if (!allowedSet.has(key)) {
      fail(path, `Unknown field "${key}".`);
    }
  }
}

function readId(value: unknown, path: string): string {
  if (
    typeof value !== 'string' ||
    value.length === 0 ||
    value.length > MAX_ID_LENGTH
  ) {
    fail(path, `Expected a non-empty id of at most ${MAX_ID_LENGTH} characters.`);
  }
  return value;
}

function readOptionalId(value: unknown, path: string): string | null {
  if (value === undefined || value === null) {
    return null;
  }
  return readId(value, path);
}

function readOptionalName(
  value: unknown,
  path: string,
  fallback: string
): string {
  return readName(value, path) ?? fallback;
}

function readOptionalColor(
  value: unknown,
  path: string,
  fallback: string
): string {
  return value === undefined ? fallback : readColor(value, path);
}

function readScale(value: unknown, path: string): Vec3 {
  const scale = readVector(value, path, [1, 1, 1]);
  if (scale.some((component) => component <= 0)) {
    fail(path, 'Scale values must be greater than zero.');
  }
  return scale;
}

function readPrimitiveKind(value: unknown, path: string): PrimitiveKind {
  if (
    typeof value !== 'string' ||
    !Object.prototype.hasOwnProperty.call(PRIMITIVE_LABELS, value)
  ) {
    fail(path, 'Expected a primitive kind.');
  }
  return value as PrimitiveKind;
}

function isBuildablePrimitive(kind: PrimitiveKind): boolean {
  return (PRIMITIVE_KINDS as readonly string[]).includes(kind);
}

function readPaletteV2(
  value: Record<string, unknown>,
  path: string
): readonly string[] {
  if (value.color !== undefined && value.palette !== undefined) {
    fail(path, 'Use either color or palette, not both.');
  }
  if (value.palette !== undefined) {
    if (!Array.isArray(value.palette)) {
      fail(`${path}.palette`, 'Palette must be an array.');
    }
    if (value.palette.length === 0) {
      return [];
    }
    return readPalette(value.palette, `${path}.palette`);
  }
  if (value.color !== undefined) {
    return [readColor(value.color, `${path}.color`)];
  }
  return [];
}

function readModifierStack(
  value: unknown,
  path: string
): readonly SceneRecipeV2Modifier[] {
  const modifiers = readModifiers(value, path);
  return modifiers.map((modifier) => {
    // readModifiers has already validated the full entry and assigned an id.
    return Object.fromEntries(
      Object.entries(modifier).filter(([key]) => key !== 'id')
    ) as SceneRecipeV2Modifier;
  });
}

function readReference(
  value: unknown,
  path: string
): SceneRecipeV2Reference | null {
  if (value === undefined || value === null) {
    return null;
  }
  if (!isRecord(value)) {
    fail(path, 'Expected a reference settings object.');
  }
  rejectUnknownKeys(value, ['opacity', 'inFront'], path);
  const opacity = value.opacity ?? 1;
  if (
    typeof opacity !== 'number' ||
    !Number.isFinite(opacity) ||
    opacity < 0 ||
    opacity > 1
  ) {
    fail(`${path}.opacity`, 'Expected a number between 0 and 1.');
  }
  const inFront = value.inFront ?? false;
  if (typeof inFront !== 'boolean') {
    fail(`${path}.inFront`, 'Expected a boolean.');
  }
  return { opacity, inFront };
}

function readEncodedBytes(
  value: unknown,
  path: string,
  expectedBytes: number
): Uint8Array {
  if (typeof value !== 'string') {
    fail(path, 'Expected base64-encoded binary data.');
  }
  let bytes: Uint8Array;
  try {
    bytes = base64ToBytes(value);
  } catch (error) {
    fail(path, error instanceof Error ? error.message : 'Invalid base64 data.');
  }
  if (bytes.byteLength !== expectedBytes) {
    fail(path, `Expected ${expectedBytes} decoded bytes.`);
  }
  return bytes;
}

function freshBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength
  ) as ArrayBuffer;
}

function readFloat32(
  value: unknown,
  path: string,
  count: number
): Float32Array {
  return new Float32Array(
    freshBuffer(readEncodedBytes(value, path, count * 4))
  );
}

function readInt32(
  value: unknown,
  path: string,
  count: number
): Int32Array {
  return new Int32Array(
    freshBuffer(readEncodedBytes(value, path, count * 4))
  );
}

function readUint32(
  value: unknown,
  path: string,
  count: number
): Uint32Array {
  return new Uint32Array(
    freshBuffer(readEncodedBytes(value, path, count * 4))
  );
}

function meshColumnsFromSnapshot(
  snapshot: SceneRecipeV2Mesh,
  path: string
): HalfEdgeColumns {
  const {
    vertexCount: vertexCount,
    halfEdgeCount: halfEdgeCount,
    edgeCount: edgeCount,
    faceCount: faceCount
  } = snapshot;
  if (
    !Number.isInteger(vertexCount) ||
    !Number.isInteger(halfEdgeCount) ||
    !Number.isInteger(edgeCount) ||
    !Number.isInteger(faceCount) ||
    vertexCount < 1 ||
    vertexCount > MAX_MESH_VERTICES ||
    halfEdgeCount < 3 ||
    halfEdgeCount > MAX_MESH_HALF_EDGES ||
    edgeCount < 3 ||
    edgeCount > MAX_MESH_EDGES ||
    faceCount < 1 ||
    faceCount > MAX_TOTAL_FACES
  ) {
    fail(path, 'Mesh counts are outside the supported limits.');
  }
  const positions = readFloat32(
    snapshot.positions,
    `${path}.positions`,
    vertexCount * 3
  );
  const vertexOut = readInt32(
    snapshot.vertexOut,
    `${path}.vertexOut`,
    vertexCount
  );
  const heOrigin = readUint32(
    snapshot.heOrigin,
    `${path}.heOrigin`,
    halfEdgeCount
  );
  const heTwin = readUint32(
    snapshot.heTwin,
    `${path}.heTwin`,
    halfEdgeCount
  );
  const heNext = readUint32(
    snapshot.heNext,
    `${path}.heNext`,
    halfEdgeCount
  );
  const heFace = readInt32(
    snapshot.heFace,
    `${path}.heFace`,
    halfEdgeCount
  );
  const heEdge = readUint32(
    snapshot.heEdge,
    `${path}.heEdge`,
    halfEdgeCount
  );
  const heUv = readFloat32(
    snapshot.heUv,
    `${path}.heUv`,
    halfEdgeCount * 2
  );
  const edgeHalfEdge = readUint32(
    snapshot.edgeHalfEdge,
    `${path}.edgeHalfEdge`,
    edgeCount
  );
  const edgeFlags = readEncodedBytes(
    snapshot.edgeFlags,
    `${path}.edgeFlags`,
    edgeCount
  );
  const faceHalfEdge = readUint32(
    snapshot.faceHalfEdge,
    `${path}.faceHalfEdge`,
    faceCount
  );
  const faceMaterial = readInt32(
    snapshot.faceMaterial,
    `${path}.faceMaterial`,
    faceCount
  );
  return {
    positions,
    vertexOut,
    heOrigin,
    heTwin,
    heNext,
    heFace,
    heEdge,
    heUv,
    edgeHalfEdge,
    edgeFlags,
    faceHalfEdge,
    faceMaterial,
    vertexCount,
    halfEdgeCount,
    edgeCount,
    faceCount
  };
}

function readMeshSnapshot(
  value: unknown,
  path: string
): SceneRecipeV2Mesh {
  if (!isRecord(value)) {
    fail(path, 'Mesh must be an object.');
  }
  rejectUnknownKeys(
    value,
    [
      'encoding',
      'vertexCount',
      'halfEdgeCount',
      'edgeCount',
      'faceCount',
      'positions',
      'vertexOut',
      'heOrigin',
      'heTwin',
      'heNext',
      'heFace',
      'heEdge',
      'heUv',
      'edgeHalfEdge',
      'edgeFlags',
      'faceHalfEdge',
      'faceMaterial'
    ],
    path
  );
  if (value.encoding !== 'dcelsnapshot-v1') {
    fail(`${path}.encoding`, 'Expected "dcelsnapshot-v1".');
  }
  const snapshot = {
    encoding: 'dcelsnapshot-v1' as const,
    vertexCount: value.vertexCount,
    halfEdgeCount: value.halfEdgeCount,
    edgeCount: value.edgeCount,
    faceCount: value.faceCount,
    positions: value.positions,
    vertexOut: value.vertexOut,
    heOrigin: value.heOrigin,
    heTwin: value.heTwin,
    heNext: value.heNext,
    heFace: value.heFace,
    heEdge: value.heEdge,
    heUv: value.heUv,
    edgeHalfEdge: value.edgeHalfEdge,
    edgeFlags: value.edgeFlags,
    faceHalfEdge: value.faceHalfEdge,
    faceMaterial: value.faceMaterial
  };
  // Build the columns once so malformed topology is rejected by the same
  // structural validator used by project loading.
  try {
    HalfEdgeMesh.fromColumns(meshColumnsFromSnapshot(snapshot as SceneRecipeV2Mesh, path));
  } catch (error) {
    if (error instanceof Error && error.message.startsWith(path)) {
      throw error;
    }
    fail(path, error instanceof Error ? error.message : 'Invalid mesh.');
  }
  return snapshot as SceneRecipeV2Mesh;
}

/** Encode one editable DCEL as a v2 recipe mesh snapshot. */
export function encodeSceneRecipeMesh(
  mesh: HalfEdgeMesh
): SceneRecipeV2Mesh {
  const encode = (
    value: ArrayBufferView
  ): string =>
    bytesToBase64(
      new Uint8Array(value.buffer, value.byteOffset, value.byteLength)
    );
  return {
    encoding: 'dcelsnapshot-v1',
    vertexCount: mesh.vertexCount,
    halfEdgeCount: mesh.halfEdgeCount,
    edgeCount: mesh.edgeCount,
    faceCount: mesh.faceCount,
    positions: encode(mesh.positions),
    vertexOut: encode(mesh.vertexOut),
    heOrigin: encode(mesh.heOrigin),
    heTwin: encode(mesh.heTwin),
    heNext: encode(mesh.heNext),
    heFace: encode(mesh.heFace),
    heEdge: encode(mesh.heEdge),
    heUv: encode(mesh.heUv),
    edgeHalfEdge: encode(mesh.edgeHalfEdge),
    edgeFlags: encode(mesh.edgeFlags),
    faceHalfEdge: encode(mesh.faceHalfEdge),
    faceMaterial: encode(mesh.faceMaterial)
  };
}

/**
 * Decode and validate one mesh snapshot.
 *
 * Parsed recipes call this once for validation and the document builder calls
 * it again when it materializes the native `HalfEdgeMesh`.
 */
export function decodeSceneRecipeMesh(value: SceneRecipeV2Mesh): HalfEdgeMesh {
  const snapshot = readMeshSnapshot(value, 'mesh');
  return HalfEdgeMesh.fromColumns(meshColumnsFromSnapshot(snapshot, 'mesh'));
}

function readTextureLayer(
  value: unknown,
  path: string
): SceneRecipeV2TextureLayer {
  if (!isRecord(value)) {
    fail(path, 'Texture layer must be an object.');
  }
  rejectUnknownKeys(
    value,
    [
      'id',
      'name',
      'visible',
      'opacity',
      'color',
      'pattern',
      'blendMode',
      'kind',
      'role',
      'effect',
      'png'
    ],
    path
  );
  const id = readId(value.id, `${path}.id`);
  const name = readOptionalName(value.name, `${path}.name`, 'Layer');
  const visible = value.visible ?? true;
  const opacity = value.opacity ?? 1;
  if (typeof visible !== 'boolean') {
    fail(`${path}.visible`, 'Expected a boolean.');
  }
  if (
    typeof opacity !== 'number' ||
    !Number.isFinite(opacity) ||
    opacity < 0 ||
    opacity > 1
  ) {
    fail(`${path}.opacity`, 'Expected a number between 0 and 1.');
  }
  const color = readOptionalColor(value.color, `${path}.color`, '#ffffff');
  const pattern = value.pattern ?? 'solid';
  if (
    pattern !== 'checker' &&
    pattern !== 'solid' &&
    pattern !== 'transparent'
  ) {
    fail(`${path}.pattern`, 'Expected "checker", "solid", or "transparent".');
  }
  const blendMode = value.blendMode ?? 'normal';
  if (
    blendMode !== 'normal' &&
    blendMode !== 'multiply' &&
    blendMode !== 'screen'
  ) {
    fail(`${path}.blendMode`, 'Expected "normal", "multiply", or "screen".');
  }
  const kind = value.kind ?? 'fill';
  if (kind !== 'fill' && kind !== 'raster' && kind !== 'effect') {
    fail(`${path}.kind`, 'Expected "fill", "raster", or "effect".');
  }
  const role = value.role ?? 'color';
  if (role !== 'color' && role !== 'detail' && role !== 'lighting') {
    fail(`${path}.role`, 'Expected "color", "detail", or "lighting".');
  }
  if (
    value.png === undefined ||
    typeof value.png !== 'string'
  ) {
    fail(`${path}.png`, 'Expected embedded base64 PNG data.');
  }
  const pngBytes = base64ToBytes(value.png);
  if (
    pngBytes.byteLength < 8 ||
    pngBytes[0] !== 137 ||
    pngBytes[1] !== 80 ||
    pngBytes[2] !== 78 ||
    pngBytes[3] !== 71 ||
    pngBytes[4] !== 13 ||
    pngBytes[5] !== 10 ||
    pngBytes[6] !== 26 ||
    pngBytes[7] !== 10
  ) {
    fail(`${path}.png`, 'Expected a valid PNG payload.');
  }
  if (pngBytes.byteLength > MAX_TEXTURE_PNG_BYTES) {
    fail(`${path}.png`, 'Texture PNG exceeds the supported size limit.');
  }
  let effect: TextureEffect | null = null;
  if (kind === 'effect') {
    effect = normalizeTextureEffect(value.effect);
    if (effect === null) {
      fail(`${path}.effect`, 'Effect layers need a valid color effect.');
    }
  } else if (value.effect !== undefined && value.effect !== null) {
    fail(`${path}.effect`, 'Only effect layers carry an effect.');
  }
  return {
    id,
    name,
    visible,
    opacity,
    color,
    pattern,
    blendMode,
    kind,
    role,
    ...(effect ? { effect } : {}),
    png: value.png
  };
}

function readTexture(
  value: unknown,
  path: string,
  totalPngBytes: { value: number }
): SceneRecipeV2Texture {
  if (!isRecord(value)) {
    fail(path, 'Texture must be an object.');
  }
  rejectUnknownKeys(
    value,
    [
      'id',
      'name',
      'width',
      'height',
      'filter',
      'alphaMode',
      'role',
      'active',
      'layers'
    ],
    path
  );
  const id = readId(value.id, `${path}.id`);
  const name = readOptionalName(value.name, `${path}.name`, 'Texture');
  const width = value.width;
  const height = value.height;
  if (
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    (width as number) < 1 ||
    (height as number) < 1 ||
    (width as number) > MAX_TEXTURE_DIMENSION ||
    (height as number) > MAX_TEXTURE_DIMENSION ||
    (width as number) * (height as number) > MAX_TEXTURE_PIXELS
  ) {
    fail(`${path}.size`, 'Texture dimensions are outside the supported limits.');
  }
  const filter = value.filter ?? 'nearest';
  if (filter !== 'nearest' && filter !== 'linear') {
    fail(`${path}.filter`, 'Expected "nearest" or "linear".');
  }
  const alphaMode = value.alphaMode ?? 'opaque';
  if (
    alphaMode !== 'opaque' &&
    alphaMode !== 'cutout' &&
    alphaMode !== 'blend'
  ) {
    fail(`${path}.alphaMode`, 'Expected "opaque", "cutout", or "blend".');
  }
  const role = value.role ?? 'model';
  if (role !== 'model' && role !== 'reference') {
    fail(`${path}.role`, 'Expected "model" or "reference".');
  }
  if (
    !Array.isArray(value.layers) ||
    value.layers.length < 1 ||
    value.layers.length > MAX_TEXTURE_LAYERS
  ) {
    fail(
      `${path}.layers`,
      `Expected 1–${MAX_TEXTURE_LAYERS} embedded texture layers.`
    );
  }
  const layerIds = new Set<string>();
  const layers = value.layers.map((layer, index) => {
    const parsed = readTextureLayer(layer, `${path}.layers[${index}]`);
    if (layerIds.has(parsed.id)) {
      fail(`${path}.layers[${index}].id`, 'Duplicate texture layer id.');
    }
    layerIds.add(parsed.id);
    totalPngBytes.value += base64ToBytes(parsed.png).byteLength;
    if (totalPngBytes.value > MAX_TOTAL_TEXTURE_PNG_BYTES) {
      fail(path, 'Embedded texture payload exceeds the supported limit.');
    }
    return parsed;
  });
  let active = readOptionalId(value.active, `${path}.active`);
  if (active !== null && !layerIds.has(active)) {
    fail(`${path}.active`, 'Active texture layer does not exist.');
  }
  if (active === null) {
    active = layers[layers.length - 1]?.id ?? null;
  }
  return {
    id,
    name,
    width: width as number,
    height: height as number,
    filter,
    alphaMode,
    role,
    active,
    layers
  };
}

function readGroup(
  value: unknown,
  path: string
): SceneRecipeV2Group {
  if (!isRecord(value)) {
    fail(path, 'Group must be an object.');
  }
  rejectUnknownKeys(
    value,
    ['id', 'name', 'visible', 'position', 'rotation', 'scale', 'source'],
    path
  );
  const id = readId(value.id, `${path}.id`);
  const name = readOptionalName(value.name, `${path}.name`, 'Group');
  const visible = value.visible ?? true;
  if (typeof visible !== 'boolean') {
    fail(`${path}.visible`, 'Expected a boolean.');
  }
  const position = readVector(value.position, `${path}.position`, [0, 0, 0]);
  const rotation = readVector(value.rotation, `${path}.rotation`, [0, 0, 0]);
  const scale = readScale(value.scale, `${path}.scale`);
  const source = readOptionalId(value.source, `${path}.source`);
  return { id, name, visible, position, rotation, scale, source };
}

function readCamera(
  value: unknown,
  path: string
): SceneRecipeV2Camera {
  if (!isRecord(value)) {
    fail(path, 'Camera must be an object.');
  }
  rejectUnknownKeys(
    value,
    ['name', 'position', 'target', 'fov', 'projection', 'orthoScale'],
    path
  );
  const name = readOptionalName(value.name, `${path}.name`, 'Camera');
  const position = readVector(
    value.position,
    `${path}.position`,
    [4, -6, 4]
  );
  const target = readVector(value.target, `${path}.target`, [0, 0, 0]);
  const fov = value.fov ?? 42;
  if (
    typeof fov !== 'number' ||
    !Number.isFinite(fov) ||
    fov < 5 ||
    fov > 160
  ) {
    fail(`${path}.fov`, 'Expected a field of view between 5 and 160.');
  }
  const projection = value.projection ?? 'perspective';
  if (projection !== 'perspective' && projection !== 'orthographic') {
    fail(`${path}.projection`, 'Expected "perspective" or "orthographic".');
  }
  const orthoScale = value.orthoScale ?? 5;
  if (
    typeof orthoScale !== 'number' ||
    !Number.isFinite(orthoScale) ||
    orthoScale < 0.01 ||
    orthoScale > 1000
  ) {
    fail(`${path}.orthoScale`, 'Expected orthographic height between 0.01 and 1000.');
  }
  return {
    name,
    position,
    target,
    fov,
    projection,
    orthoScale
  };
}

function readLight(
  value: unknown,
  path: string
): SceneRecipeV2Light {
  if (!isRecord(value)) {
    fail(path, 'Light must be an object.');
  }
  rejectUnknownKeys(
    value,
    [
      'name',
      'kind',
      'color',
      'intensity',
      'enabled',
      'castShadows',
      'shadowSoftness',
      'position',
      'direction'
    ],
    path
  );
  const name = readOptionalName(value.name, `${path}.name`, 'Light');
  const kind = value.kind ?? 'directional';
  if (kind !== 'directional' && kind !== 'point') {
    fail(`${path}.kind`, 'Expected "directional" or "point".');
  }
  const color = readOptionalColor(value.color, `${path}.color`, '#ffffff');
  const intensity = value.intensity ?? 1;
  if (
    typeof intensity !== 'number' ||
    !Number.isFinite(intensity) ||
    intensity < 0
  ) {
    fail(`${path}.intensity`, 'Expected a non-negative intensity.');
  }
  const enabled = value.enabled ?? true;
  const castShadows = value.castShadows ?? true;
  if (typeof enabled !== 'boolean') {
    fail(`${path}.enabled`, 'Expected a boolean.');
  }
  if (typeof castShadows !== 'boolean') {
    fail(`${path}.castShadows`, 'Expected a boolean.');
  }
  const shadowSoftness = value.shadowSoftness ?? 0.35;
  if (
    typeof shadowSoftness !== 'number' ||
    !Number.isFinite(shadowSoftness) ||
    shadowSoftness < 0 ||
    shadowSoftness > 1
  ) {
    fail(`${path}.shadowSoftness`, 'Expected a number between 0 and 1.');
  }
  const position = readVector(value.position, `${path}.position`, [0, 0, 4]);
  const directionValue = readVector(
    value.direction,
    `${path}.direction`,
    [0, 0, -1]
  );
  return {
    name,
    kind,
    color,
    intensity,
    enabled,
    castShadows,
    shadowSoftness,
    position,
    direction: normalizeLightDirection(directionValue)
  };
}

function readFog(value: unknown, path: string): FogSettings {
  if (value === undefined) {
    return { ...DEFAULT_FOG };
  }
  if (!isRecord(value)) {
    fail(path, 'Fog must be an object.');
  }
  rejectUnknownKeys(
    value,
    ['enabled', 'color', 'mode', 'near', 'far', 'density'],
    path
  );
  if (value.enabled !== undefined && typeof value.enabled !== 'boolean') {
    fail(`${path}.enabled`, 'Expected a boolean.');
  }
  if (value.color !== undefined) {
    readColor(value.color, `${path}.color`);
  }
  if (
    value.mode !== undefined &&
    value.mode !== 'linear' &&
    value.mode !== 'exp2'
  ) {
    fail(`${path}.mode`, 'Expected "linear" or "exp2".');
  }
  for (const key of ['near', 'far', 'density'] as const) {
    const field = value[key];
    if (
      field !== undefined &&
      (typeof field !== 'number' || !Number.isFinite(field))
    ) {
      fail(`${path}.${key}`, 'Expected a finite number.');
    }
  }
  return normalizeFog(value);
}

function readAmbient(value: unknown, path: string): {
  readonly color: string;
  readonly intensity: number;
} {
  if (value === undefined) {
    return {
      color: DEFAULT_AMBIENT_COLOR,
      intensity: DEFAULT_AMBIENT_INTENSITY
    };
  }
  if (!isRecord(value)) {
    fail(path, 'Ambient light must be an object.');
  }
  rejectUnknownKeys(value, ['color', 'intensity'], path);
  const color = readOptionalColor(
    value.color,
    `${path}.color`,
    DEFAULT_AMBIENT_COLOR
  );
  const intensity = value.intensity ?? DEFAULT_AMBIENT_INTENSITY;
  if (
    typeof intensity !== 'number' ||
    !Number.isFinite(intensity) ||
    intensity < 0
  ) {
    fail(`${path}.intensity`, 'Expected a non-negative intensity.');
  }
  return { color, intensity: Math.min(10, intensity) };
}

function readEnvironment(value: unknown): SceneRecipeV2Environment {
  if (value === undefined) {
    return {
      background: { ...DEFAULT_SCENE_BACKGROUND },
      fog: { ...DEFAULT_FOG },
      ambient: {
        color: DEFAULT_AMBIENT_COLOR,
        intensity: DEFAULT_AMBIENT_INTENSITY
      },
      ambientOcclusion: { ...DEFAULT_AMBIENT_OCCLUSION }
    };
  }
  if (!isRecord(value)) {
    fail('environment', 'Environment must be an object.');
  }
  rejectUnknownKeys(
    value,
    ['background', 'fog', 'ambient', 'ambientOcclusion'],
    'environment'
  );
  let ambientOcclusion: AmbientOcclusionSettings = {
    ...DEFAULT_AMBIENT_OCCLUSION
  };
  if (value.ambientOcclusion !== undefined) {
    if (!isRecord(value.ambientOcclusion)) {
      fail('environment.ambientOcclusion', 'Expected an object.');
    }
    rejectUnknownKeys(
      value.ambientOcclusion,
      ['enabled', 'strength', 'distance', 'bias', 'samples'],
      'environment.ambientOcclusion'
    );
    ambientOcclusion = normalizeAmbientOcclusion(
      value.ambientOcclusion as Partial<AmbientOcclusionSettings>
    );
  }
  return {
    background:
      value.background === undefined
        ? { ...DEFAULT_SCENE_BACKGROUND }
        : normalizeSceneBackground(value.background),
    fog: readFog(value.fog, 'environment.fog'),
    ambient: readAmbient(value.ambient, 'environment.ambient'),
    ambientOcclusion
  };
}

function readObject(
  value: unknown,
  index: number,
  textureIds: ReadonlySet<string>,
  groupIds: ReadonlySet<string>
): SceneRecipeV2Object {
  const path = `objects[${index}]`;
  if (!isRecord(value)) {
    fail(path, 'Object must be an object.');
  }
  rejectUnknownKeys(
    value,
    [
      'id',
      'name',
      'primitive',
      'parameters',
      'mesh',
      'meshRef',
      'position',
      'rotation',
      'scale',
      'color',
      'palette',
      'shading',
      'doubleSided',
      'visible',
      'modifiers',
      'texture',
      'textureOwned',
      'parent',
      'reference',
      'scatterBatchId',
      'instanceColor'
    ],
    path
  );
  const id =
    readOptionalId(value.id, `${path}.id`) ?? `object-${index + 1}`;
  const mesh =
    value.mesh === undefined
      ? undefined
      : readMeshSnapshot(value.mesh, `${path}.mesh`);
  const meshRef = readOptionalId(value.meshRef, `${path}.meshRef`);
  if (meshRef !== null && mesh !== undefined) {
    fail(path, 'Use either mesh or meshRef, not both.');
  }
  const hasMesh = mesh !== undefined || meshRef !== null;
  if (hasMesh && value.parameters !== undefined) {
    fail(`${path}.parameters`, 'Mesh objects do not take primitive parameters.');
  }
  let primitive: PrimitiveKind;
  if (value.primitive === undefined) {
    if (!hasMesh) {
      fail(`${path}.primitive`, 'Expected a primitive kind.');
    }
    primitive = 'imported';
  } else {
    primitive = readPrimitiveKind(value.primitive, `${path}.primitive`);
  }
  let parameters: PrimitiveParameters | undefined;
  if (!hasMesh) {
    if (!isBuildablePrimitive(primitive)) {
      fail(
        `${path}.primitive`,
        'Imported and reference objects require a mesh snapshot.'
      );
    }
    try {
      parameters = normalizePrimitiveParameters(primitive, value.parameters);
    } catch (error) {
      fail(
        `${path}.parameters`,
        error instanceof Error ? error.message : 'Invalid parameters.'
      );
    }
  }
  const position = readVector(value.position, `${path}.position`, [0, 0, 0]);
  const rotation = readVector(value.rotation, `${path}.rotation`, [0, 0, 0]);
  const scale = readScale(value.scale, `${path}.scale`);
  const palette = readPaletteV2(value, path);
  if (
    value.shading !== undefined &&
    value.shading !== 'flat' &&
    value.shading !== 'smooth'
  ) {
    fail(`${path}.shading`, 'Expected "flat" or "smooth".');
  }
  const shading: SurfaceShading = value.shading === 'smooth' ? 'smooth' : 'flat';
  if (
    value.doubleSided !== undefined &&
    typeof value.doubleSided !== 'boolean'
  ) {
    fail(`${path}.doubleSided`, 'Expected a boolean.');
  }
  if (value.visible !== undefined && typeof value.visible !== 'boolean') {
    fail(`${path}.visible`, 'Expected a boolean.');
  }
  const texture = readOptionalId(value.texture, `${path}.texture`);
  if (texture !== null && !textureIds.has(texture)) {
    fail(`${path}.texture`, 'Texture reference does not exist.');
  }
  const textureOwned = value.textureOwned ?? false;
  if (typeof textureOwned !== 'boolean') {
    fail(`${path}.textureOwned`, 'Expected a boolean.');
  }
  if (textureOwned && texture === null) {
    fail(`${path}.textureOwned`, 'Texture ownership requires a texture.');
  }
  const parent = readOptionalId(value.parent, `${path}.parent`);
  if (parent !== null && !groupIds.has(parent)) {
    fail(`${path}.parent`, 'Parent group does not exist.');
  }
  const modifiers = readModifierStack(value.modifiers, `${path}.modifiers`);
  const reference = readReference(value.reference, `${path}.reference`);
  let scatterBatchId: string | null = null;
  if (value.scatterBatchId !== undefined && value.scatterBatchId !== null) {
    scatterBatchId = readId(
      value.scatterBatchId,
      `${path}.scatterBatchId`
    );
  }
  const instanceColor =
    value.instanceColor === undefined || value.instanceColor === null
      ? null
      : readColor(value.instanceColor, `${path}.instanceColor`);
  return {
    id,
    name: readName(value.name, `${path}.name`),
    primitive,
    ...(parameters ? { parameters } : {}),
    ...(mesh ? { mesh } : {}),
    ...(meshRef ? { meshRef } : {}),
    position,
    rotation,
    scale,
    palette,
    shading,
    doubleSided: value.doubleSided === true,
    visible: value.visible !== false,
    modifiers,
    texture,
    textureOwned,
    parent,
    reference,
    scatterBatchId,
    instanceColor
  };
}

/**
 * Validate raw JSON or generated scene data as a complete v2 scene recipe.
 */
export function parseSceneRecipeV2(value: unknown): SceneRecipeV2 {
  if (!isRecord(value)) {
    fail('', 'Scene recipe must be an object.');
  }
  rejectUnknownKeys(
    value,
    [
      'version',
      'name',
      'environment',
      'objects',
      'textures',
      'groups',
      'cameras',
      'lights'
    ],
    ''
  );
  if (value.version !== SCENE_RECIPE_VERSION_V2) {
    fail('version', `Expected scene recipe version ${SCENE_RECIPE_VERSION_V2}.`);
  }
  if (!Array.isArray(value.objects) || value.objects.length > MAX_OBJECTS) {
    fail('objects', `Expected at most ${MAX_OBJECTS} recipe objects.`);
  }
  if (!Array.isArray(value.textures) && value.textures !== undefined) {
    fail('textures', 'Textures must be an array.');
  }
  if (!Array.isArray(value.groups) && value.groups !== undefined) {
    fail('groups', 'Groups must be an array.');
  }
  if (!Array.isArray(value.cameras) && value.cameras !== undefined) {
    fail('cameras', 'Cameras must be an array.');
  }
  if (!Array.isArray(value.lights) && value.lights !== undefined) {
    fail('lights', 'Lights must be an array.');
  }
  const textureInputs = value.textures ?? [];
  if (textureInputs.length > MAX_TEXTURES) {
    fail('textures', `A recipe supports at most ${MAX_TEXTURES} textures.`);
  }
  const groupInputs = value.groups ?? [];
  if (groupInputs.length > MAX_GROUPS) {
    fail('groups', `A recipe supports at most ${MAX_GROUPS} groups.`);
  }
  const cameraInputs = value.cameras ?? [];
  if (cameraInputs.length > MAX_CAMERAS) {
    fail('cameras', `A recipe supports at most ${MAX_CAMERAS} cameras.`);
  }
  const lightInputs = value.lights ?? [];
  if (lightInputs.length > MAX_LIGHTS) {
    fail('lights', `A recipe supports at most ${MAX_LIGHTS} lights.`);
  }
  const textureIds = new Set<string>();
  const totalPngBytes = { value: 0 };
  const textures = textureInputs.map((texture, index) => {
    const parsed = readTexture(texture, `textures[${index}]`, totalPngBytes);
    if (textureIds.has(parsed.id)) {
      fail(`textures[${index}].id`, 'Duplicate texture id.');
    }
    textureIds.add(parsed.id);
    return parsed;
  });
  const groupIds = new Set<string>();
  const groups = groupInputs.map((group, index) => {
    const parsed = readGroup(group, `groups[${index}]`);
    if (groupIds.has(parsed.id)) {
      fail(`groups[${index}].id`, 'Duplicate group id.');
    }
    groupIds.add(parsed.id);
    return parsed;
  });
  for (let index = 0; index < groups.length; index += 1) {
    const group = groups[index];
    if (group.source === null) {
      continue;
    }
    if (group.source === group.id) {
      fail(`groups[${index}].source`, 'A group cannot instance itself.');
    }
    const source = groups.find((candidate) => candidate.id === group.source);
    if (!source) {
      fail(`groups[${index}].source`, 'Source group does not exist.');
    }
    if (source.source !== null) {
      fail(
        `groups[${index}].source`,
        'A group instance cannot use another instance as its source.'
      );
    }
  }
  const objectIds = new Set<string>();
  const objects = (value.objects as unknown[]).map((object, index) => {
    const parsed = readObject(object, index, textureIds, groupIds);
    if (objectIds.has(parsed.id)) {
      fail(`objects[${index}].id`, 'Duplicate object id.');
    }
    objectIds.add(parsed.id);
    return parsed;
  });
  const objectById = new Map(objects.map((object) => [object.id, object]));
  let totalFaces = 0;
  for (let index = 0; index < objects.length; index += 1) {
    const object = objects[index];
    if (object.parent !== null) {
      const parent = groups.find((group) => group.id === object.parent);
      if (!parent) {
        fail(`objects[${index}].parent`, 'Parent group does not exist.');
      }
      if (parent.source !== null) {
        fail(
          `objects[${index}].parent`,
          'Objects cannot be parented to a group instance.'
        );
      }
    }
    if (object.meshRef !== undefined) {
      const source = objectById.get(object.meshRef);
      if (!source || source.mesh === undefined) {
        fail(
          `objects[${index}].meshRef`,
          'meshRef must reference an object with an embedded mesh.'
        );
      }
      if (source.id === object.id) {
        fail(`objects[${index}].meshRef`, 'An object cannot reference itself.');
      }
      totalFaces += source.mesh?.faceCount ?? 0;
    } else if (object.mesh !== undefined) {
      totalFaces += object.mesh.faceCount;
    } else {
      totalFaces += estimatePrimitiveFaceCount(
        object.primitive,
        object.parameters
      );
    }
    if (totalFaces > MAX_TOTAL_FACES) {
      fail(
        'objects',
        `The recipe exceeds the ${MAX_TOTAL_FACES.toLocaleString()} face limit.`
      );
    }
  }
  const cameras = cameraInputs.map((camera, index) =>
    readCamera(camera, `cameras[${index}]`)
  );
  const lights = lightInputs.map((light, index) =>
    readLight(light, `lights[${index}]`)
  );
  return {
    version: SCENE_RECIPE_VERSION_V2,
    name: readName(value.name, 'name') ?? 'Scene recipe',
    environment: readEnvironment(value.environment),
    objects,
    textures,
    groups,
    cameras,
    lights
  };
}

function degreesToRadians(value: Vec3): Vec3 {
  return [
    (value[0] * Math.PI) / 180,
    (value[1] * Math.PI) / 180,
    (value[2] * Math.PI) / 180
  ];
}

function radiansToDegrees(value: Vec3): Vec3 {
  return [
    (value[0] * 180) / Math.PI,
    (value[1] * 180) / Math.PI,
    (value[2] * 180) / Math.PI
  ];
}

/**
 * Materialize a complete v2 recipe into a fresh native scene document.
 *
 * The caller owns texture-library import and session state (history, selection,
 * autosave). Nodes created from the same `meshRef` share one `HalfEdgeMesh` and
 * are linked together, preserving linked-copy editing.
 */
export function buildSceneRecipeV2Document(
  recipe: SceneRecipeV2
): SceneDocument {
  const document = new SceneDocument();
  document.background = { ...recipe.environment.background };
  document.fog = { ...recipe.environment.fog };
  document.ambientColor = recipe.environment.ambient.color;
  document.ambientIntensity = recipe.environment.ambient.intensity;
  document.ambientOcclusion = { ...recipe.environment.ambientOcclusion };

  const groupIdMap = new Map<string, string>();
  const groups = recipe.groups.map((group) => {
    const created = new SceneGroup(group.name);
    created.visible = group.visible;
    created.setTransform({
      position: [...group.position],
      rotation: degreesToRadians(group.rotation),
      scale: [...group.scale]
    });
    groupIdMap.set(group.id, created.id);
    return created;
  });
  recipe.groups.forEach((group, index) => {
    if (group.source !== null) {
      const sourceId = groupIdMap.get(group.source);
      if (!sourceId) {
        throw new Error('Recipe group source was not found.');
      }
      groups[index].sourceGroupId = sourceId;
    }
    document.insertGroup(groups[index]);
  });

  const meshById = new Map<string, HalfEdgeMesh>();
  for (const object of recipe.objects) {
    if (object.mesh !== undefined) {
      meshById.set(object.id, decodeSceneRecipeMesh(object.mesh));
    }
  }
  const usedNames = new Set<string>();
  const linkedNodes = new Map<string, MeshNode[]>();
  recipe.objects.forEach((object, index) => {
    const name = recipeName(
      object.name,
      object.primitive,
      usedNames
    );
    let node: MeshNode;
    if (object.mesh !== undefined || object.meshRef !== undefined) {
      const ownerId =
        object.mesh !== undefined ? object.id : object.meshRef ?? '';
      const mesh = meshById.get(ownerId);
      if (!mesh) {
        throw new Error('Recipe mesh was not found.');
      }
      node = new MeshNode(
        mesh,
        object.primitive,
        name,
        undefined,
        object.texture,
        object.palette
      );
      const peers = linkedNodes.get(ownerId) ?? [];
      peers.push(node);
      linkedNodes.set(ownerId, peers);
    } else {
      node = document.createNode(
        object.primitive,
        object.texture,
        object.parameters
      );
      node.name = name;
    }
    node.setTransform({
      position: [...object.position],
      rotation: degreesToRadians(object.rotation),
      scale: [...object.scale]
    });
    node.setMaterialPalette(object.palette);
    node.surfaceShading = object.shading;
    node.doubleSided = object.doubleSided;
    node.visible = object.visible;
    node.textureOwned = object.textureOwned;
    node.parentId = object.parent ? (groupIdMap.get(object.parent) ?? null) : null;
    node.scatterBatchId = object.scatterBatchId;
    node.instanceColor = object.instanceColor;
    node.setReference(object.reference);
    node.setModifiers(
      readModifiers(object.modifiers, `objects[${index}].modifiers`)
    );
    document.insertNode(node);
  });
  for (const peers of linkedNodes.values()) {
    if (peers.length > 1) {
      MeshNode.linkNodes(peers, `linked-${peers[0].id}`);
    }
  }
  for (const camera of recipe.cameras) {
    document.insertCamera(
      new SceneCamera({
        name: camera.name,
        position: [...camera.position],
        target: [...camera.target],
        fov: camera.fov,
        projection: camera.projection,
        orthoScale: camera.orthoScale
      })
    );
  }
  for (const light of recipe.lights) {
    document.insertLight(
      new SceneLight({
        id: createLightId(),
        name: light.name,
        kind: light.kind,
        color: light.color,
        intensity: light.intensity,
        enabled: light.enabled,
        castShadows: light.castShadows,
        shadowSoftness: light.shadowSoftness,
        position: [...light.position],
        direction: [...light.direction]
      })
    );
  }
  return document;
}

function recipeObjectModifier(modifier: Modifier): SceneRecipeV2Modifier {
  return Object.fromEntries(
    Object.entries(modifier).filter(([key]) => key !== 'id')
  ) as SceneRecipeV2Modifier;
}

function validateExportName(
  value: string,
  path: string
): string {
  const name = value.trim();
  if (
    name.length === 0 ||
    name.length > MAX_RECIPE_NAME_LENGTH ||
    name !== value
  ) {
    throw new Error(`${path} cannot be encoded as a recipe name.`);
  }
  return name;
}

function assertExportable(document: SceneDocument): void {
  if (
    document.rigAssets.length > 0 ||
    document.nodes.some((node) => node.rig !== null)
  ) {
    throw new Error(
      'Scene recipes cannot encode rigged GLB assets. Save the project as .lpoli instead.'
    );
  }
  if (
    document.audioAssets.length > 0 ||
    document.animation.clips.some((clip) => clip.hasContent())
  ) {
    throw new Error(
      'Scene recipes cannot encode animation or audio. Save the project as .lpoli instead.'
    );
  }
  if (document.annotations.all.length > 0) {
    throw new Error(
      'Scene recipes cannot encode annotations. Save the project as .lpoli instead.'
    );
  }
  if (
    document.nodes.some(
      (node) =>
        node.shapeKeys.length > 0 ||
        node.motionTracked
    )
  ) {
    throw new Error(
      'Scene recipes cannot encode shape keys or Mesh Motion. Save the project as .lpoli instead.'
    );
  }
}

/**
 * Encode the complete supported document scene as a JSON-serializable v2 recipe.
 *
 * Linked mesh copies share one embedded snapshot via `meshRef`. Unsupported
 * project-only data (animation, rigs, audio, annotations, shape keys, Mesh
 * Motion) fails explicitly instead of being silently dropped.
 */
export function exportSceneRecipeV2(
  document: SceneDocument,
  textures: readonly TextureAssetRecord[],
  name: string
): SceneRecipeV2 {
  assertExportable(document);
  if (document.nodes.length > MAX_OBJECTS) {
    throw new Error(`Scene recipes support at most ${MAX_OBJECTS} objects.`);
  }
  if (document.groups.length > MAX_GROUPS) {
    throw new Error(`Scene recipes support at most ${MAX_GROUPS} groups.`);
  }
  if (document.cameras.length > MAX_CAMERAS) {
    throw new Error(`Scene recipes support at most ${MAX_CAMERAS} cameras.`);
  }
  if (document.lights.length > MAX_LIGHTS) {
    throw new Error(`Scene recipes support at most ${MAX_LIGHTS} lights.`);
  }
  if (textures.length > MAX_TEXTURES) {
    throw new Error(`Scene recipes support at most ${MAX_TEXTURES} textures.`);
  }
  const textureIds = new Set(textures.map((texture) => texture.id));
  const meshOwners = new Map<HalfEdgeMesh, string>();
  let totalFaces = 0;
  const objects: SceneRecipeV2Object[] = document.nodes.map((node, index) => {
    const path = `objects[${index}]`;
    validateExportName(node.name, `${path}.name`);
    if (node.textureId !== null && !textureIds.has(node.textureId)) {
      throw new Error(
        `${path} references a texture that is not in the project library.`
      );
    }
    totalFaces += node.mesh.faceCount;
    if (totalFaces > MAX_TOTAL_FACES) {
      throw new Error(
        `Scene recipes support at most ${MAX_TOTAL_FACES.toLocaleString()} faces.`
      );
    }
    const ownerId = meshOwners.get(node.mesh);
    let mesh: SceneRecipeV2Mesh | undefined;
    let meshRef: string | undefined;
    if (ownerId === undefined) {
      meshOwners.set(node.mesh, node.id);
      mesh = encodeSceneRecipeMesh(node.mesh);
    } else {
      meshRef = ownerId;
    }
    return {
      id: node.id,
      name: node.name,
      primitive: node.primitive,
      ...(mesh ? { mesh } : {}),
      ...(meshRef ? { meshRef } : {}),
      position: [...node.transform.position],
      rotation: radiansToDegrees(node.transform.rotation),
      scale: [...node.transform.scale],
      palette: [...node.materialPalette],
      shading: node.surfaceShading,
      doubleSided: node.doubleSided,
      visible: node.visible,
      modifiers: node.modifiers.map(recipeObjectModifier),
      texture: node.textureId,
      textureOwned: node.textureOwned,
      parent: node.parentId,
      reference: node.reference
        ? {
            opacity: node.reference.opacity,
            inFront: node.reference.inFront
          }
        : null,
      scatterBatchId: node.scatterBatchId,
      instanceColor: node.instanceColor
    };
  });
  const texturePayload: SceneRecipeV2Texture[] = textures.map(
    (texture, textureIndex) => ({
      id: texture.id,
      name: validateExportName(
        texture.name,
        `textures[${textureIndex}].name`
      ),
      width: texture.width,
      height: texture.height,
      filter: texture.filter,
      alphaMode: texture.alphaMode,
      role: texture.role ?? 'model',
      active: texture.activeId,
      layers: texture.layers.map((layer, layerIndex) => ({
        id: layer.id,
        name: validateExportName(
          layer.name,
          `textures[${textureIndex}].layers[${layerIndex}].name`
        ),
        visible: layer.visible,
        opacity: layer.opacity,
        color: layer.color,
        pattern: layer.pattern,
        blendMode: layer.blendMode,
        kind: layer.kind,
        role: layer.role,
        ...(layer.effect ? { effect: layer.effect } : {}),
        png: bytesToBase64(layer.png)
      }))
    })
  );
  return {
    version: SCENE_RECIPE_VERSION_V2,
    name:
      name.trim().slice(0, MAX_RECIPE_NAME_LENGTH) || 'Scene recipe',
    environment: {
      background: { ...document.background },
      fog: { ...document.fog },
      ambient: {
        color: document.ambientColor,
        intensity: document.ambientIntensity
      },
      ambientOcclusion: { ...document.ambientOcclusion }
    },
    objects,
    textures: texturePayload,
    groups: document.groups.map((group, index) => ({
      id: group.id,
      name: validateExportName(group.name, `groups[${index}].name`),
      visible: group.visible,
      position: [...group.transform.position],
      rotation: radiansToDegrees(group.transform.rotation),
      scale: [...group.transform.scale],
      source: group.sourceGroupId
    })),
    cameras: document.cameras.map((camera, index) => {
      const snapshot = camera.snapshot();
      return {
        name: validateExportName(snapshot.name, `cameras[${index}].name`),
        position: [...snapshot.position],
        target: [...snapshot.target],
        fov: snapshot.fov,
        projection: snapshot.projection ?? 'perspective',
        orthoScale: snapshot.orthoScale ?? 5
      };
    }),
    lights: document.lights.map((light, index) => {
      const snapshot = light.snapshot();
      return {
        name: validateExportName(snapshot.name, `lights[${index}].name`),
        kind: snapshot.kind,
        color: snapshot.color,
        intensity: snapshot.intensity,
        enabled: snapshot.enabled,
        castShadows: snapshot.castShadows,
        shadowSoftness: snapshot.shadowSoftness,
        position: [...snapshot.position],
        direction: [...snapshot.direction]
      };
    })
  };
}
