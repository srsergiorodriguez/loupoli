import {
  HalfEdgeMesh,
  type MeshCornerSpec,
  type MeshFaceSpec,
  type Vec2,
  type Vec3
} from './HalfEdgeMesh';

const QUAD_UVS: readonly Vec2[] = [
  [0, 0],
  [1, 0],
  [1, 1],
  [0, 1]
];

/** Primitive types exposed by the editor. */
export type PrimitiveKind =
  | 'quadsphere'
  | 'cube'
  | 'cylinder'
  | 'grid'
  | 'cone'
  | 'torus'
  | 'disc'
  | 'wedge'
  | 'pyramid'
  | 'imported'
  | 'reference';

/** Primitive kinds that can be constructed as editable mesh objects. */
export type BuildPrimitiveKind = Exclude<
  PrimitiveKind,
  'imported' | 'reference'
>;

/** Human-readable labels for the primitive palette. */
export const PRIMITIVE_KINDS: readonly BuildPrimitiveKind[] = [
  'quadsphere',
  'cube',
  'cylinder',
  'grid',
  'cone',
  'torus',
  'disc',
  'wedge',
  'pyramid'
];

/** Human-readable labels for the primitive palette. */
export const PRIMITIVE_LABELS: Readonly<Record<PrimitiveKind, string>> = {
  quadsphere: 'QuadSphere',
  cube: 'Cube',
  cylinder: 'Cylinder',
  grid: 'Grid',
  cone: 'Cone',
  torus: 'Torus',
  disc: 'Disc',
  wedge: 'Wedge',
  pyramid: 'Pyramid',
  imported: 'Imported',
  reference: 'Reference'
};

/** One numeric initialization parameter exposed by a primitive. */
export interface PrimitiveParameterDefinition {
  readonly key: string;
  readonly label: string;
  /** Lengths are metres; counts are integral topology parameters. */
  readonly kind: 'length' | 'count';
  readonly default: number;
  readonly min: number;
  readonly max: number;
}

/** A resolved value for every parameter in a primitive definition. */
export type PrimitiveParameters = Record<string, number>;

/** One editable primitive kind, its defaults, and its mesh builder. */
export interface PrimitiveDefinition {
  readonly kind: BuildPrimitiveKind;
  readonly label: string;
  readonly description: string;
  readonly parameters: readonly PrimitiveParameterDefinition[];
  readonly create: (parameters: PrimitiveParameters) => HalfEdgeMesh;
}

function lengthParameter(
  key: string,
  label: string,
  defaultValue: number,
  min = 0.001,
  max = 1000
): PrimitiveParameterDefinition {
  return { key, label, kind: 'length', default: defaultValue, min, max };
}

function countParameter(
  key: string,
  label: string,
  defaultValue: number,
  min: number,
  max: number
): PrimitiveParameterDefinition {
  return { key, label, kind: 'count', default: defaultValue, min, max };
}

function validatePositive(value: number, label: string): void {
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error(`${label} must be a positive finite number.`);
  }
}

function validateSegments(value: number, label: string): void {
  if (!Number.isInteger(value) || value < 1) {
    throw new Error(`${label} must be a positive integer.`);
  }
}

/**
 * Build a centered rectangular box as a closed six-face half-edge mesh.
 *
 * The six faces share the eight corner vertices and all twelve edges. Keeping
 * width, depth, and height independent makes the box useful as a recipe
 * building block without turning into a subdivided blockout tool.
 */
export function createBoxMesh(
  width = 2,
  depth = 2,
  height = 2
): HalfEdgeMesh {
  validatePositive(width, 'Cube width');
  validatePositive(depth, 'Cube depth');
  validatePositive(height, 'Cube height');

  const hx = width / 2;
  const hy = depth / 2;
  const hz = height / 2;
  const positions: Vec3[] = [
    [-hx, -hy, -hz],
    [hx, -hy, -hz],
    [hx, hy, -hz],
    [-hx, hy, -hz],
    [-hx, -hy, hz],
    [hx, -hy, hz],
    [hx, hy, hz],
    [-hx, hy, hz]
  ];

  // Counter-clockwise from outside, producing outward Newell normals.
  const faceIndices: readonly (readonly number[])[] = [
    [0, 3, 2, 1], // bottom, -Z
    [4, 5, 6, 7], // top, +Z
    [0, 1, 5, 4], // front, -Y
    [1, 2, 6, 5], // right, +X
    [2, 3, 7, 6], // back, +Y
    [3, 0, 4, 7] // left, -X
  ];

  const faces: MeshFaceSpec[] = faceIndices.map((indices) => ({
    corners: indices.map((vertexIndex, cornerIndex) => ({
      position: positions[vertexIndex],
      uv: QUAD_UVS[cornerIndex]
    })),
    material: 0
  }));

  return HalfEdgeMesh.fromPolygons(faces);
}

/**
 * Build a centered quad cube as a closed half-edge mesh.
 *
 * The cube remains the canonical topology fixture used for shading, picking,
 * and undo tests; the box builder extends it to independent dimensions.
 */
export function createCubeMesh(size = 2): HalfEdgeMesh {
  validatePositive(size, 'Cube size');
  return createBoxMesh(size, size, size);
}

/**
 * Build a closed cube-sphere with all-quad topology.
 *
 * Each cube face is subdivided into a grid and normalized onto a sphere. Grid
 * vertices are generated from integer cube coordinates before normalization,
 * so the six patches share exactly the same edge vertices.
 */
export function createQuadSphereMesh(radius = 1.25, subdivisions = 2): HalfEdgeMesh {
  validatePositive(radius, 'QuadSphere radius');
  validateSegments(subdivisions, 'QuadSphere subdivisions');

  const n = subdivisions;
  const faces: MeshFaceSpec[] = [];
  const faceFrames: ReadonlyArray<{
    readonly normal: Vec3;
    readonly u: Vec3;
    readonly v: Vec3;
  }> = [
    { normal: [1, 0, 0], u: [0, 1, 0], v: [0, 0, 1] },
    { normal: [-1, 0, 0], u: [0, 0, 1], v: [0, 1, 0] },
    { normal: [0, 1, 0], u: [0, 0, 1], v: [1, 0, 0] },
    { normal: [0, -1, 0], u: [1, 0, 0], v: [0, 0, 1] },
    { normal: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0] },
    { normal: [0, 0, -1], u: [0, 1, 0], v: [1, 0, 0] }
  ];

  const point = (
    frame: (typeof faceFrames)[number],
    u: number,
    v: number
  ): Vec3 => {
    const cube: Vec3 = [
      frame.normal[0] * n + frame.u[0] * u + frame.v[0] * v,
      frame.normal[1] * n + frame.u[1] * u + frame.v[1] * v,
      frame.normal[2] * n + frame.u[2] * u + frame.v[2] * v
    ];
    const length = Math.hypot(cube[0], cube[1], cube[2]);
    return [
      (cube[0] / length) * radius,
      (cube[1] / length) * radius,
      (cube[2] / length) * radius
    ];
  };

  for (const frame of faceFrames) {
    for (let row = 0; row < n; row += 1) {
      for (let column = 0; column < n; column += 1) {
        const u0 = -n + column * 2;
        const v0 = -n + row * 2;
        const u1 = u0 + 2;
        const v1 = v0 + 2;
        const corners: MeshCornerSpec[] = [
          {
            position: point(frame, u0, v0),
            uv: [column / n, row / n]
          },
          {
            position: point(frame, u1, v0),
            uv: [(column + 1) / n, row / n]
          },
          {
            position: point(frame, u1, v1),
            uv: [(column + 1) / n, (row + 1) / n]
          },
          {
            position: point(frame, u0, v1),
            uv: [column / n, (row + 1) / n]
          }
        ];
        faces.push({ corners, material: 0 });
      }
    }
  }

  return HalfEdgeMesh.fromPolygons(faces);
}

/**
 * Build a closed capped cylinder with quad sides and n-gon caps.
 *
 * The side wall is quad-first; the two caps exercise n-gon fan triangulation
 * and arbitrary face sizes in the shared DCEL.
 */
export function createCylinderMesh(
  radius = 1,
  height = 2,
  segments = 12
): HalfEdgeMesh {
  validatePositive(radius, 'Cylinder radius');
  validatePositive(height, 'Cylinder height');
  if (!Number.isInteger(segments) || segments < 3) {
    throw new Error('Cylinder segments must be an integer of at least 3.');
  }

  const halfHeight = height / 2;
  const bottom: Vec3[] = [];
  const top: Vec3[] = [];
  const faces: MeshFaceSpec[] = [];

  for (let i = 0; i < segments; i += 1) {
    const angle = (i / segments) * Math.PI * 2;
    const x = Math.cos(angle) * radius;
    const y = Math.sin(angle) * radius;
    bottom.push([x, y, -halfHeight]);
    top.push([x, y, halfHeight]);
  }

  for (let i = 0; i < segments; i += 1) {
    const next = (i + 1) % segments;
    faces.push({
      corners: [
        { position: bottom[i], uv: [i / segments, 0] },
        { position: bottom[next], uv: [next / segments, 0] },
        { position: top[next], uv: [next / segments, 1] },
        { position: top[i], uv: [i / segments, 1] }
      ],
      material: 0
    });
  }

  const topCap = top.map((position, i): MeshCornerSpec => {
    const angle = (i / segments) * Math.PI * 2;
    return {
      position,
      uv: [0.5 + Math.cos(angle) * 0.5, 0.5 + Math.sin(angle) * 0.5]
    };
  });
  faces.push({ corners: topCap, material: 0 });

  const bottomCap: MeshCornerSpec[] = [];
  for (let i = 0; i < segments; i += 1) {
    const index = (segments - i) % segments;
    const position = bottom[index];
    const angle = (index / segments) * Math.PI * 2;
    bottomCap.push({
      position,
      uv: [0.5 + Math.cos(angle) * 0.5, 0.5 - Math.sin(angle) * 0.5]
    });
  }
  faces.push({ corners: bottomCap, material: 0 });

  return HalfEdgeMesh.fromPolygons(faces);
}

/**
 * Build a closed cone or supported frustum with an n-gon base.
 *
 * A zero top radius produces a triangle fan with one apex. A positive top
 * radius keeps quad sides and adds a second n-gon cap, which makes the same
 * primitive useful for tapered posts and truncated cones.
 */
export function createConeMesh(
  radius = 1,
  height = 2,
  segments = 12,
  topRadius = 0
): HalfEdgeMesh {
  validatePositive(radius, 'Cone radius');
  validatePositive(height, 'Cone height');
  if (!Number.isFinite(topRadius) || topRadius < 0) {
    throw new Error('Cone top radius must be a non-negative finite number.');
  }
  if (!Number.isInteger(segments) || segments < 3) {
    throw new Error('Cone segments must be an integer of at least 3.');
  }

  const halfHeight = height / 2;
  const bottom: Vec3[] = [];
  const top: Vec3[] = [];
  const topCount = topRadius > 1e-9 ? segments : 0;
  const apex: Vec3 = [0, 0, halfHeight];
  const faces: MeshFaceSpec[] = [];

  for (let i = 0; i < segments; i += 1) {
    const angle = (i / segments) * Math.PI * 2;
    const x = Math.cos(angle) * radius;
    const y = Math.sin(angle) * radius;
    bottom.push([x, y, -halfHeight]);
    if (topCount > 0) {
      top.push([Math.cos(angle) * topRadius, Math.sin(angle) * topRadius, halfHeight]);
    }
  }

  for (let i = 0; i < segments; i += 1) {
    const next = (i + 1) % segments;
    if (topCount > 0) {
      faces.push({
        corners: [
          { position: bottom[i], uv: [i / segments, 0] },
          { position: bottom[next], uv: [next / segments, 0] },
          { position: top[next], uv: [next / segments, 1] },
          { position: top[i], uv: [i / segments, 1] }
        ],
        material: 0
      });
    } else {
      faces.push({
        corners: [
          { position: bottom[i], uv: [i / segments, 0] },
          { position: bottom[next], uv: [next / segments, 0] },
          { position: apex, uv: [(i + 0.5) / segments, 1] }
        ],
        material: 0
      });
    }
  }

  if (topCount > 0) {
    faces.push({
      corners: top.map((position, i): MeshCornerSpec => {
        const angle = (i / segments) * Math.PI * 2;
        return {
          position,
          uv: [0.5 + Math.cos(angle) * 0.5, 0.5 + Math.sin(angle) * 0.5]
        };
      }),
      material: 0
    });
  }

  const bottomCap: MeshCornerSpec[] = [];
  for (let i = 0; i < segments; i += 1) {
    const index = (segments - i) % segments;
    const position = bottom[index];
    const angle = (index / segments) * Math.PI * 2;
    bottomCap.push({
      position,
      uv: [0.5 + Math.cos(angle) * 0.5, 0.5 - Math.sin(angle) * 0.5]
    });
  }
  faces.push({ corners: bottomCap, material: 0 });

  return HalfEdgeMesh.fromPolygons(faces);
}

/**
 * Build a closed all-quad torus around the Z axis.
 *
 * Faces are ordered by major ring first and minor tube segment second. This
 * ordering lets the default seam profile cut one major and one minor loop and
 * unwrap the surface as a rectangle grid.
 */
export function createTorusMesh(
  majorRadius = 1,
  minorRadius = 0.35,
  majorSegments = 16,
  minorSegments = 8
): HalfEdgeMesh {
  validatePositive(majorRadius, 'Torus major radius');
  validatePositive(minorRadius, 'Torus minor radius');
  if (!Number.isInteger(majorSegments) || majorSegments < 3) {
    throw new Error('Torus major segments must be an integer of at least 3.');
  }
  if (!Number.isInteger(minorSegments) || minorSegments < 3) {
    throw new Error('Torus minor segments must be an integer of at least 3.');
  }

  const points: Vec3[][] = [];
  for (let i = 0; i < majorSegments; i += 1) {
    const majorAngle = (i / majorSegments) * Math.PI * 2;
    const ring: Vec3[] = [];
    for (let j = 0; j < minorSegments; j += 1) {
      const minorAngle = (j / minorSegments) * Math.PI * 2;
      const distance = majorRadius + Math.cos(minorAngle) * minorRadius;
      ring.push([
        Math.cos(majorAngle) * distance,
        Math.sin(majorAngle) * distance,
        Math.sin(minorAngle) * minorRadius
      ]);
    }
    points.push(ring);
  }

  const faces: MeshFaceSpec[] = [];
  for (let i = 0; i < majorSegments; i += 1) {
    const nextI = (i + 1) % majorSegments;
    for (let j = 0; j < minorSegments; j += 1) {
      const nextJ = (j + 1) % minorSegments;
      faces.push({
        corners: [
          {
            position: points[i][j],
            uv: [i / majorSegments, j / minorSegments]
          },
          {
            position: points[nextI][j],
            uv: [(i + 1) / majorSegments, j / minorSegments]
          },
          {
            position: points[nextI][nextJ],
            uv: [(i + 1) / majorSegments, (j + 1) / minorSegments]
          },
          {
            position: points[i][nextJ],
            uv: [i / majorSegments, (j + 1) / minorSegments]
          }
        ],
        material: 0
      });
    }
  }
  return HalfEdgeMesh.fromPolygons(faces);
}

/** Build a flat n-gon disc in the XY plane facing +Z. */
export function createDiscMesh(radius = 1, segments = 12): HalfEdgeMesh {
  validatePositive(radius, 'Disc radius');
  if (!Number.isInteger(segments) || segments < 3) {
    throw new Error('Disc segments must be an integer of at least 3.');
  }
  const corners: MeshCornerSpec[] = [];
  for (let i = 0; i < segments; i += 1) {
    const angle = (i / segments) * Math.PI * 2;
    corners.push({
      position: [Math.cos(angle) * radius, Math.sin(angle) * radius, 0],
      uv: [0.5 + Math.cos(angle) * 0.5, 0.5 + Math.sin(angle) * 0.5]
    });
  }
  return HalfEdgeMesh.fromPolygons([{ corners, material: 0 }]);
}

/**
 * Build a closed triangular prism with a ridge along Y.
 *
 * The cross-section is a triangle in XZ: a full-width base and a centered
 * ridge. The three side faces form one band and the two triangular ends are
 * the last faces, matching the cylinder's cap ordering for seam creation.
 */
export function createWedgeMesh(
  width = 2,
  depth = 2,
  height = 2
): HalfEdgeMesh {
  validatePositive(width, 'Wedge width');
  validatePositive(depth, 'Wedge depth');
  validatePositive(height, 'Wedge height');

  const x = width / 2;
  const y = depth / 2;
  const z = height / 2;
  const a: Vec3 = [-x, -y, -z];
  const b: Vec3 = [x, -y, -z];
  const c: Vec3 = [x, y, -z];
  const d: Vec3 = [-x, y, -z];
  const e: Vec3 = [0, -y, z];
  const f: Vec3 = [0, y, z];

  return HalfEdgeMesh.fromPolygons([
    {
      corners: [
        { position: a, uv: [0, 0] },
        { position: d, uv: [0, 1] },
        { position: c, uv: [1, 1] },
        { position: b, uv: [1, 0] }
      ],
      material: 0
    },
    {
      corners: [
        { position: a, uv: [0, 0] },
        { position: e, uv: [0.5, 1] },
        { position: f, uv: [0.5, 1] },
        { position: d, uv: [1, 0] }
      ],
      material: 0
    },
    {
      corners: [
        { position: b, uv: [0, 0] },
        { position: c, uv: [0, 1] },
        { position: f, uv: [0.5, 1] },
        { position: e, uv: [0.5, 1] }
      ],
      material: 0
    },
    {
      corners: [
        { position: a, uv: [0, 0] },
        { position: b, uv: [1, 0] },
        { position: e, uv: [0.5, 1] }
      ],
      material: 0
    },
    {
      corners: [
        { position: d, uv: [0, 0] },
        { position: f, uv: [0.5, 1] },
        { position: c, uv: [1, 0] }
      ],
      material: 0
    }
  ]);
}

/** Build a closed square pyramid with a centered apex. */
export function createPyramidMesh(
  width = 2,
  depth = 2,
  height = 2
): HalfEdgeMesh {
  validatePositive(width, 'Pyramid width');
  validatePositive(depth, 'Pyramid depth');
  validatePositive(height, 'Pyramid height');

  const x = width / 2;
  const y = depth / 2;
  const z = height / 2;
  const a: Vec3 = [-x, -y, -z];
  const b: Vec3 = [x, -y, -z];
  const c: Vec3 = [x, y, -z];
  const d: Vec3 = [-x, y, -z];
  const apex: Vec3 = [0, 0, z];

  return HalfEdgeMesh.fromPolygons([
    {
      corners: [
        { position: a, uv: [0, 0] },
        { position: b, uv: [1, 0] },
        { position: apex, uv: [0.5, 1] }
      ],
      material: 0
    },
    {
      corners: [
        { position: b, uv: [0, 0] },
        { position: c, uv: [1, 0] },
        { position: apex, uv: [0.5, 1] }
      ],
      material: 0
    },
    {
      corners: [
        { position: c, uv: [0, 0] },
        { position: d, uv: [1, 0] },
        { position: apex, uv: [0.5, 1] }
      ],
      material: 0
    },
    {
      corners: [
        { position: d, uv: [0, 0] },
        { position: a, uv: [1, 0] },
        { position: apex, uv: [0.5, 1] }
      ],
      material: 0
    },
    {
      corners: [
        { position: a, uv: [0, 0] },
        { position: d, uv: [0, 1] },
        { position: c, uv: [1, 1] },
        { position: b, uv: [1, 0] }
      ],
      material: 0
    }
  ]);
}

/**
 * Build an open XY grid with independent width, depth, and subdivisions.
 *
 * The grid is the boundary-case primitive: every edge at the perimeter has a
 * real boundary half-edge and no face.
 */
export function createGridRectMesh(
  width = 4,
  depth = 4,
  columns = 4,
  rows = 4
): HalfEdgeMesh {
  validatePositive(width, 'Grid width');
  validatePositive(depth, 'Grid depth');
  validateSegments(columns, 'Grid columns');
  validateSegments(rows, 'Grid rows');

  const point = (column: number, row: number): Vec3 => [
    -width / 2 + (column / columns) * width,
    -depth / 2 + (row / rows) * depth,
    0
  ];
  const faces: MeshFaceSpec[] = [];

  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      faces.push({
        corners: [
          {
            position: point(column, row),
            uv: [column / columns, row / rows]
          },
          {
            position: point(column + 1, row),
            uv: [(column + 1) / columns, row / rows]
          },
          {
            position: point(column + 1, row + 1),
            uv: [(column + 1) / columns, (row + 1) / rows]
          },
          {
            position: point(column, row + 1),
            uv: [column / columns, (row + 1) / rows]
          }
        ],
        material: 0
      });
    }
  }

  return HalfEdgeMesh.fromPolygons(faces);
}

/** Build a square open grid with shared vertices and explicit boundary loops. */
export function createGridMesh(size = 4, subdivisions = 4): HalfEdgeMesh {
  validatePositive(size, 'Grid size');
  validateSegments(subdivisions, 'Grid subdivisions');
  return createGridRectMesh(size, size, subdivisions, subdivisions);
}

/** Complete initialization catalog for editable primitive creation. */
export const PRIMITIVE_DEFINITIONS: Readonly<
  Record<BuildPrimitiveKind, PrimitiveDefinition>
> = {
  quadsphere: {
    kind: 'quadsphere',
    label: PRIMITIVE_LABELS.quadsphere,
    description: 'All-quad sphere built from six subdivided cube patches.',
    parameters: [
      lengthParameter('radius', 'Radius', 1.25),
      countParameter('subdivisions', 'Subdivisions', 2, 1, 8)
    ],
    create: ({ radius, subdivisions }) =>
      createQuadSphereMesh(radius, subdivisions)
  },
  cube: {
    kind: 'cube',
    label: PRIMITIVE_LABELS.cube,
    description: 'Closed six-face box with independent dimensions.',
    parameters: [
      lengthParameter('width', 'Width', 2),
      lengthParameter('depth', 'Depth', 2),
      lengthParameter('height', 'Height', 2)
    ],
    create: ({ width, depth, height }) =>
      createBoxMesh(width, depth, height)
  },
  cylinder: {
    kind: 'cylinder',
    label: PRIMITIVE_LABELS.cylinder,
    description: 'Capped cylinder with quad sides and n-gon caps.',
    parameters: [
      lengthParameter('radius', 'Radius', 1),
      lengthParameter('height', 'Height', 2),
      countParameter('segments', 'Segments', 12, 3, 128)
    ],
    create: ({ radius, height, segments }) =>
      createCylinderMesh(radius, height, segments)
  },
  grid: {
    kind: 'grid',
    label: PRIMITIVE_LABELS.grid,
    description: 'Open XY plane divided into columns and rows.',
    parameters: [
      lengthParameter('width', 'Width', 4),
      lengthParameter('depth', 'Depth', 4),
      countParameter('columns', 'Columns', 4, 1, 128),
      countParameter('rows', 'Rows', 4, 1, 128)
    ],
    create: ({ width, depth, columns, rows }) =>
      createGridRectMesh(width, depth, columns, rows)
  },
  cone: {
    kind: 'cone',
    label: PRIMITIVE_LABELS.cone,
    description: 'Cone or frustum with a circular base and optional top radius.',
    parameters: [
      lengthParameter('radius', 'Radius', 1),
      lengthParameter('topRadius', 'Top radius', 0, 0),
      lengthParameter('height', 'Height', 2),
      countParameter('segments', 'Segments', 12, 3, 128)
    ],
    create: ({ radius, height, segments, topRadius }) =>
      createConeMesh(radius, height, segments, topRadius)
  },
  torus: {
    kind: 'torus',
    label: PRIMITIVE_LABELS.torus,
    description: 'Closed all-quad torus around the Z axis.',
    parameters: [
      lengthParameter('majorRadius', 'Major radius', 1),
      lengthParameter('minorRadius', 'Minor radius', 0.35),
      countParameter('majorSegments', 'Major segments', 16, 3, 128),
      countParameter('minorSegments', 'Minor segments', 8, 3, 64)
    ],
    create: ({ majorRadius, minorRadius, majorSegments, minorSegments }) =>
      createTorusMesh(majorRadius, minorRadius, majorSegments, minorSegments)
  },
  disc: {
    kind: 'disc',
    label: PRIMITIVE_LABELS.disc,
    description: 'Flat single-face n-gon disc in the XY plane.',
    parameters: [
      lengthParameter('radius', 'Radius', 1),
      countParameter('segments', 'Segments', 12, 3, 128)
    ],
    create: ({ radius, segments }) => createDiscMesh(radius, segments)
  },
  wedge: {
    kind: 'wedge',
    label: PRIMITIVE_LABELS.wedge,
    description: 'Triangular prism with a full-width base and centered ridge.',
    parameters: [
      lengthParameter('width', 'Width', 2),
      lengthParameter('depth', 'Depth', 2),
      lengthParameter('height', 'Height', 2)
    ],
    create: ({ width, depth, height }) =>
      createWedgeMesh(width, depth, height)
  },
  pyramid: {
    kind: 'pyramid',
    label: PRIMITIVE_LABELS.pyramid,
    description: 'Square pyramid with a centered apex.',
    parameters: [
      lengthParameter('width', 'Width', 2),
      lengthParameter('depth', 'Depth', 2),
      lengthParameter('height', 'Height', 2)
    ],
    create: ({ width, depth, height }) =>
      createPyramidMesh(width, depth, height)
  }
};

/** Resolve a primitive definition or reject non-creatable kinds. */
export function primitiveDefinition(
  kind: PrimitiveKind
): PrimitiveDefinition {
  if (kind === 'imported' || kind === 'reference') {
    throw new Error(`${PRIMITIVE_LABELS[kind]} meshes cannot be created as primitives.`);
  }
  if (!Object.prototype.hasOwnProperty.call(PRIMITIVE_DEFINITIONS, kind)) {
    throw new Error(`Unknown primitive kind "${String(kind)}".`);
  }
  const definition = PRIMITIVE_DEFINITIONS[kind];
  if (!definition) {
    throw new Error(`Unknown primitive kind "${String(kind)}".`);
  }
  return definition;
}

/** Resolve every initialization parameter to its default value. */
export function defaultPrimitiveParameters(
  kind: PrimitiveKind
): PrimitiveParameters {
  const definition = primitiveDefinition(kind);
  return Object.fromEntries(
    definition.parameters.map((parameter) => [parameter.key, parameter.default])
  );
}

/**
 * Validate a partial parameter map and fill omitted values from the catalog.
 *
 * Recipe authors and UI dialogs both go through this function so defaults and
 * topology limits have one owner.
 */
export function normalizePrimitiveParameters(
  kind: PrimitiveKind,
  input: unknown = undefined
): PrimitiveParameters {
  const definition = primitiveDefinition(kind);
  if (
    input !== undefined &&
    input !== null &&
    (typeof input !== 'object' || Array.isArray(input))
  ) {
    throw new Error('Primitive parameters must be an object.');
  }
  const raw =
    input === undefined || input === null
      ? ({} as Record<string, unknown>)
      : (input as Record<string, unknown>);
  const known = new Set(definition.parameters.map((parameter) => parameter.key));
  for (const key of Object.keys(raw)) {
    if (!known.has(key)) {
      throw new Error(
        `${definition.label} has no parameter "${key}".`
      );
    }
  }

  const result: PrimitiveParameters = {};
  for (const parameter of definition.parameters) {
    const value = raw[parameter.key] ?? parameter.default;
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      throw new Error(`${definition.label} ${parameter.label.toLowerCase()} must be a finite number.`);
    }
    if (parameter.kind === 'count' && !Number.isInteger(value)) {
      throw new Error(`${definition.label} ${parameter.label.toLowerCase()} must be an integer.`);
    }
    if (value < parameter.min || value > parameter.max) {
      throw new Error(
        `${definition.label} ${parameter.label.toLowerCase()} must be between ${parameter.min} and ${parameter.max}.`
      );
    }
    result[parameter.key] = value;
  }
  return result;
}

/** Create a mesh by primitive kind with defaults or validated parameters. */
export function createPrimitiveMesh(
  kind: PrimitiveKind,
  parameters?: unknown
): HalfEdgeMesh {
  if (kind === 'imported') {
    throw new Error('Imported meshes come from exchange parsers.');
  }
  if (kind === 'reference') {
    return createReferencePlaneMesh();
  }
  const definition = primitiveDefinition(kind);
  return definition.create(normalizePrimitiveParameters(kind, parameters));
}

/** Estimate generated face count without allocating the mesh. */
export function estimatePrimitiveFaceCount(
  kind: PrimitiveKind,
  parameters?: unknown
): number {
  if (kind === 'imported' || kind === 'reference') {
    return 0;
  }
  const values = normalizePrimitiveParameters(kind, parameters);
  switch (kind) {
    case 'quadsphere':
      return 6 * values.subdivisions * values.subdivisions;
    case 'cube':
      return 6;
    case 'cylinder':
      return values.segments + 2;
    case 'grid':
      return values.columns * values.rows;
    case 'cone':
      return values.segments + (values.topRadius > 1e-9 ? 2 : 1);
    case 'torus':
      return values.majorSegments * values.minorSegments;
    case 'disc':
      return 1;
    case 'wedge':
    case 'pyramid':
      return 5;
  }
}

/** Serializable catalog used by the primitive builder and scripting API. */
export function primitiveCatalog(): readonly {
  readonly kind: BuildPrimitiveKind;
  readonly label: string;
  readonly description: string;
  readonly parameters: readonly PrimitiveParameterDefinition[];
}[] {
  return PRIMITIVE_KINDS.map((kind) => {
    const definition = primitiveDefinition(kind);
    return {
      kind: definition.kind,
      label: definition.label,
      description: definition.description,
      parameters: definition.parameters
    };
  });
}


/** Unit image plane for a reference object. Node scale carries its aspect. */
export function createReferencePlaneMesh(): HalfEdgeMesh {
  return HalfEdgeMesh.fromPolygons([
    {
      corners: [
        { position: [-0.5, -0.5, 0], uv: [0, 0] },
        { position: [0.5, -0.5, 0], uv: [1, 0] },
        { position: [0.5, 0.5, 0], uv: [1, 1] },
        { position: [-0.5, 0.5, 0], uv: [0, 1] }
      ],
      material: 0
    }
  ]);
}
