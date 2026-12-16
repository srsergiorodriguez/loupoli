import type { Vec3 } from '../geometry/HalfEdgeMesh';
import {
  MODIFIER_DEFINITIONS,
  createModifier,
  validateModifier,
  type Modifier,
  type ModifierKind
} from '../geometry/modifiers';
import {
  PRIMITIVE_LABELS,
  estimatePrimitiveFaceCount,
  normalizePrimitiveParameters,
  primitiveDefinition,
  type PrimitiveKind,
  type PrimitiveParameters
} from '../geometry/primitives';
import {
  MeshNode,
  type SurfaceShading
} from '../scene/MeshNode';
import type { SceneDocument } from '../scene/SceneDocument';

/** Version of the JSON scene recipe schema. */
export const SCENE_RECIPE_VERSION = 1;

/** Normalized recipe object ready to become one native mesh node. */
export interface SceneRecipeObject {
  readonly name: string | null;
  readonly primitive: PrimitiveKind;
  readonly parameters: PrimitiveParameters;
  readonly position: Vec3;
  /** Radians internally; recipe JSON authors supply degrees. */
  readonly rotation: Vec3;
  readonly scale: Vec3;
  readonly palette: readonly string[];
  readonly shading: SurfaceShading;
  readonly doubleSided: boolean;
  readonly visible: boolean;
  readonly modifiers: readonly Modifier[];
}

/** Validated scene recipe. Applying it appends native objects to the document. */
export interface SceneRecipe {
  readonly version: typeof SCENE_RECIPE_VERSION;
  readonly name: string;
  readonly objects: readonly SceneRecipeObject[];
}

/** Result of applying one validated scene recipe. */
export interface SceneRecipeApplication {
  readonly recipe: string;
  readonly objects: readonly {
    readonly id: string;
    readonly name: string;
    readonly primitive: PrimitiveKind;
  }[];
}

const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;
const MAX_OBJECTS = 256;
const MAX_TOTAL_FACES = 100_000;
const MAX_NAME_LENGTH = 64;
const MAX_MODIFIERS_PER_OBJECT = 12;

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

/** Validate an optional recipe name field. */
export function readName(
  value: unknown,
  path: string
): string | null {
  if (value === undefined) {
    return null;
  }
  if (typeof value !== 'string') {
    fail(path, 'Name must be a string.');
  }
  const trimmed = value.trim();
  if (trimmed.length === 0 || trimmed.length > MAX_NAME_LENGTH) {
    fail(path, `Name must be 1–${MAX_NAME_LENGTH} characters.`);
  }
  return trimmed;
}

/** Validate an optional three-component numeric vector. */
export function readVector(
  value: unknown,
  path: string,
  fallback: Vec3
): Vec3 {
  if (value === undefined) {
    return [fallback[0], fallback[1], fallback[2]];
  }
  if (
    !Array.isArray(value) ||
    value.length !== 3 ||
    value.some(
      (component) =>
        typeof component !== 'number' || !Number.isFinite(component)
    )
  ) {
    fail(path, 'Expected three finite numbers.');
  }
  return [value[0] as number, value[1] as number, value[2] as number];
}

/** Validate one six-digit hex color. */
export function readColor(value: unknown, path: string): string {
  if (typeof value !== 'string' || !HEX_COLOR.test(value)) {
    fail(path, 'Expected a six-digit hex color such as "#c9f45c".');
  }
  return value.toLowerCase();
}

/** Validate a non-empty list of material palette colors. */
export function readPalette(value: unknown, path: string): readonly string[] {
  if (
    !Array.isArray(value) ||
    value.length === 0 ||
    value.length > 64
  ) {
    fail(path, 'Palette must contain 1–64 colors.');
  }
  return value.map((color, index) =>
    readColor(color, `${path}[${index}]`)
  );
}

/** Validate a recipe modifier stack and give each entry a fresh id. */
export function readModifiers(
  value: unknown,
  path: string
): readonly Modifier[] {
  if (value === undefined) {
    return [];
  }
  if (!Array.isArray(value)) {
    fail(path, 'Modifiers must be an array.');
  }
  if (value.length > MAX_MODIFIERS_PER_OBJECT) {
    fail(
      path,
      `A recipe object supports at most ${MAX_MODIFIERS_PER_OBJECT} modifiers.`
    );
  }
  return value.map((entry, index) => {
    const entryPath = `${path}[${index}]`;
    if (!isRecord(entry)) {
      fail(entryPath, 'Modifier must be an object.');
    }
    const kind = entry.type;
    if (
      typeof kind !== 'string' ||
      !Object.prototype.hasOwnProperty.call(MODIFIER_DEFINITIONS, kind)
    ) {
      fail(entryPath, 'Unknown modifier type.');
    }
    const base = createModifier(kind as ModifierKind);
    const allowed = new Set(
      Object.keys(base).filter((key) => key !== 'id')
    );
    for (const key of Object.keys(entry)) {
      if (!allowed.has(key)) {
        fail(entryPath, `Unknown field "${key}".`);
      }
    }
    try {
      return validateModifier({
        ...base,
        ...entry,
        id: base.id,
        type: base.type,
        enabled:
          typeof entry.enabled === 'boolean' ? entry.enabled : true
      });
    } catch (error) {
      fail(
        entryPath,
        error instanceof Error ? error.message : 'Invalid modifier.'
      );
    }
  });
}

function readObject(
  value: unknown,
  index: number
): SceneRecipeObject {
  const path = `objects[${index}]`;
  if (!isRecord(value)) {
    fail(path, 'Object must be an object.');
  }
  rejectUnknownKeys(
    value,
    [
      'name',
      'primitive',
      'parameters',
      'position',
      'rotation',
      'scale',
      'color',
      'palette',
      'shading',
      'doubleSided',
      'visible',
      'modifiers'
    ],
    path
  );
  if (typeof value.primitive !== 'string') {
    fail(`${path}.primitive`, 'Expected a primitive kind.');
  }
  const primitive = value.primitive as PrimitiveKind;
  try {
    primitiveDefinition(primitive);
  } catch {
    fail(
      `${path}.primitive`,
      'Expected a creatable mesh primitive.'
    );
  }

  let parameters: PrimitiveParameters;
  try {
    parameters = normalizePrimitiveParameters(primitive, value.parameters);
  } catch (error) {
    fail(
      `${path}.parameters`,
      error instanceof Error ? error.message : 'Invalid parameters.'
    );
  }

  const position = readVector(
    value.position,
    `${path}.position`,
    [0, 0, 0]
  );
  const rotationDegrees = readVector(
    value.rotation,
    `${path}.rotation`,
    [0, 0, 0]
  );
  const rotation: Vec3 = [
    (rotationDegrees[0] * Math.PI) / 180,
    (rotationDegrees[1] * Math.PI) / 180,
    (rotationDegrees[2] * Math.PI) / 180
  ];
  const scale = readVector(value.scale, `${path}.scale`, [1, 1, 1]);
  if (scale.some((component) => component <= 0)) {
    fail(`${path}.scale`, 'Scale values must be greater than zero.');
  }

  if (value.color !== undefined && value.palette !== undefined) {
    fail(path, 'Use either color or palette, not both.');
  }
  const palette =
    value.palette !== undefined
      ? readPalette(value.palette, `${path}.palette`)
      : value.color !== undefined
        ? [readColor(value.color, `${path}.color`)]
        : [];

  if (
    value.shading !== undefined &&
    value.shading !== 'flat' &&
    value.shading !== 'smooth'
  ) {
    fail(`${path}.shading`, 'Expected "flat" or "smooth".');
  }
  const shading: SurfaceShading =
    value.shading === 'smooth' ? 'smooth' : 'flat';
  if (
    value.doubleSided !== undefined &&
    typeof value.doubleSided !== 'boolean'
  ) {
    fail(`${path}.doubleSided`, 'Expected a boolean.');
  }
  if (
    value.visible !== undefined &&
    typeof value.visible !== 'boolean'
  ) {
    fail(`${path}.visible`, 'Expected a boolean.');
  }

  return {
    name: readName(value.name, `${path}.name`),
    primitive,
    parameters,
    position,
    rotation,
    scale,
    palette,
    shading,
    doubleSided: value.doubleSided === true,
    visible: value.visible !== false,
    modifiers: readModifiers(
      value.modifiers,
      `${path}.modifiers`
    )
  };
}

/**
 * Validate raw JSON or script input into the stable scene recipe shape.
 *
 * Rotation is authored in degrees because recipes are intended for people and
 * language models; the normalized result stores radians for the runtime.
 */
export function parseSceneRecipe(value: unknown): SceneRecipe {
  if (!isRecord(value)) {
    fail('', 'Scene recipe must be an object.');
  }
  rejectUnknownKeys(value, ['version', 'name', 'objects'], '');
  if (value.version !== SCENE_RECIPE_VERSION) {
    fail(
      'version',
      `Expected scene recipe version ${SCENE_RECIPE_VERSION}.`
    );
  }
  const name = readName(value.name, 'name') ?? 'Scene recipe';
  if (
    !Array.isArray(value.objects) ||
    value.objects.length === 0 ||
    value.objects.length > MAX_OBJECTS
  ) {
    fail(
      'objects',
      `Expected 1–${MAX_OBJECTS} recipe objects.`
    );
  }
  const objects = value.objects.map((object, index) =>
    readObject(object, index)
  );
  const faceCount = objects.reduce(
    (total, object) =>
      total +
      estimatePrimitiveFaceCount(object.primitive, object.parameters),
    0
  );
  if (faceCount > MAX_TOTAL_FACES) {
    fail(
      'objects',
      `The recipe exceeds the ${MAX_TOTAL_FACES.toLocaleString()} face limit.`
    );
  }
  return {
    version: SCENE_RECIPE_VERSION,
    name,
    objects
  };
}

/** Choose an unused object name from a preferred name or primitive label. */
export function recipeName(
  preferred: string | null,
  primitive: PrimitiveKind,
  used: Set<string>
): string {
  const base = (preferred ?? PRIMITIVE_LABELS[primitive]).slice(
    0,
    MAX_NAME_LENGTH
  );
  if (!used.has(base)) {
    used.add(base);
    return base;
  }
  let index = 2;
  while (true) {
    const suffix = ` ${index}`;
    const candidate = `${base.slice(0, MAX_NAME_LENGTH - suffix.length)}${suffix}`;
    if (!used.has(candidate)) {
      used.add(candidate);
      return candidate;
    }
    index += 1;
  }
}

/**
 * Build native mesh nodes for a recipe without inserting them into the scene.
 *
 * The caller wraps the returned nodes in one undoable transaction. Nodes keep
 * their generated parameters, palette, modifiers, and transform and remain
 * ordinary editable loupoli objects.
 */
export function buildSceneRecipeNodes(
  document: SceneDocument,
  recipe: SceneRecipe
): MeshNode[] {
  const usedNames = new Set(document.nodes.map((node) => node.name));
  return recipe.objects.map((object) => {
    const node = document.createNode(
      object.primitive,
      null,
      object.parameters
    );
    node.name = recipeName(object.name, object.primitive, usedNames);
    node.setTransform({
      position: object.position,
      rotation: object.rotation,
      scale: object.scale
    });
    node.setMaterialPalette(object.palette);
    node.surfaceShading = object.shading;
    node.doubleSided = object.doubleSided;
    node.visible = object.visible;
    node.setModifiers(object.modifiers);
    return node;
  });
}
