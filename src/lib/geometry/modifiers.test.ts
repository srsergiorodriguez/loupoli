import { describe, expect, it } from 'vitest';
import { HalfEdgeMesh } from './HalfEdgeMesh';
import {
  createCubeMesh,
  createGridMesh,
  createQuadSphereMesh
} from './primitives';
import {
  applyLinearTransform,
  MODIFIER_DEFINITIONS,
  MODIFIER_KINDS,
  createModifier,
  evaluateModifiers,
  evaluateModifiersWithProvenance,
  invertLinearTransform,
  type GridArrayModifier,
  type MirrorModifier,
  type OutlineModifier,
  type SolidifyModifier,
  type RadialArrayModifier,
  type DeformModifier,
  type NoiseDisplaceModifier,
  type WaveModifier,
  type WeldModifier,
  validateModifier
} from './modifiers';

describe('modifier evaluation', () => {
  it('mirrors an offset closed mesh into a valid two-component result', () => {
    const sphere = createQuadSphereMesh(1.25, 2);
    for (let vertex = 0; vertex < sphere.vertexCount; vertex += 1) {
      const position = sphere.getVertexPosition(vertex);
      sphere.setVertexPosition(vertex, [position[0] + 3, position[1], position[2]]);
    }
    const mirror: MirrorModifier = {
      ...(createModifier('mirror') as MirrorModifier),
      axis: 'x'
    };
    const result = evaluateModifiers(sphere, [mirror]);
    expect(result.faceCount).toBe(sphere.faceCount * 2);
    expect(result.boundaryEdgeCount).toBe(0);
    expect(() => result.validate()).not.toThrow();
  });

  it('clips a mesh crossing the mirror plane and keeps the result closed', () => {
    const sphere = createQuadSphereMesh(1.25, 2);
    const mirror: MirrorModifier = {
      ...(createModifier('mirror') as MirrorModifier),
      axis: 'x'
    };
    const result = evaluateModifiers(sphere, [mirror]);
    expect(result.faceCount).toBeGreaterThanOrEqual(sphere.faceCount);
    expect(result.boundaryEdgeCount).toBe(0);
    expect(() => result.validate()).not.toThrow();
  });

  it('keeps the positive side by default and can flip to the negative side', () => {
    const sphere = createQuadSphereMesh(1.25, 2);
    const mirror = createModifier('mirror') as MirrorModifier;
    const positive = evaluateModifiers(sphere, [mirror]);
    expect(positive.faceCount).toBeGreaterThan(0);
    let positiveMax = -Infinity;
    for (let vertex = 0; vertex < positive.vertexCount; vertex += 1) {
      positiveMax = Math.max(positiveMax, positive.getVertexPosition(vertex)[0]);
    }
    expect(positiveMax).toBeGreaterThan(0);

    const negative = evaluateModifiers(sphere, [
      { ...mirror, flip: true }
    ]);
    let negativeMin = Infinity;
    for (let vertex = 0; vertex < negative.vertexCount; vertex += 1) {
      negativeMin = Math.min(negativeMin, negative.getVertexPosition(vertex)[0]);
    }
    expect(negativeMin).toBeLessThan(0);
  });

  it('keeps a closed manifold when one mirror-seam vertex moves', () => {
    const probe = createQuadSphereMesh(1.25, 2);
    const seamVertices: number[] = [];
    for (let vertex = 0; vertex < probe.vertexCount; vertex += 1) {
      if (Math.abs(probe.getVertexPosition(vertex)[0]) < 1e-4) {
        seamVertices.push(vertex);
      }
    }
    expect(seamVertices.length).toBeGreaterThan(0);
    const mirror = createModifier('mirror') as MirrorModifier;
    for (const delta of [
      -0.2, -0.01, -0.002, -0.001, -0.0005,
      0.0005, 0.001, 0.002, 0.01, 0.2
    ]) {
      for (const vertex of seamVertices) {
        const mesh = createQuadSphereMesh(1.25, 2);
        const position = mesh.getVertexPosition(vertex);
        mesh.setVertexPosition(vertex, [position[0] + delta, position[1], position[2]]);
        const result = evaluateModifiers(mesh, [mirror]);
        expect(() => result.validate()).not.toThrow();
        expect(result.boundaryEdgeCount, `delta ${delta} vertex ${vertex}`).toBe(0);
      }
    }
  });

  it('can mirror without clipping and closes a merged seam', () => {
    const sphere = createQuadSphereMesh(1.25, 2);
    for (let vertex = 0; vertex < sphere.vertexCount; vertex += 1) {
      const position = sphere.getVertexPosition(vertex);
      sphere.setVertexPosition(vertex, [position[0] + 3, position[1], position[2]]);
    }
    const mirror = createModifier('mirror') as MirrorModifier;
    const unclipped = evaluateModifiers(sphere, [
      { ...mirror, clip: false, merge: false }
    ]);
    expect(unclipped.faceCount).toBe(sphere.faceCount * 2);
    expect(unclipped.boundaryEdgeCount).toBe(0);
    expect(() => unclipped.validate()).not.toThrow();

    const centered = createQuadSphereMesh(1.25, 2);
    const merged = evaluateModifiers(centered, [
      { ...mirror, mergeThreshold: 0.02 }
    ]);
    expect(merged.boundaryEdgeCount).toBe(0);
    expect(() => merged.validate()).not.toThrow();
  });

  it('preserves mirrored UVs only when requested', () => {
    const sphere = createQuadSphereMesh(1.25, 2);
    const mirror = createModifier('mirror') as MirrorModifier;
    const sameU = evaluateModifiers(sphere, [mirror]);
    const mirroredU = evaluateModifiers(sphere, [
      { ...mirror, mirrorUv: true }
    ]);
    expect(sameU.faceCount).toBe(mirroredU.faceCount);
    let differs = false;
    for (let halfEdge = 0; halfEdge < sameU.halfEdgeCount; halfEdge += 1) {
      if (
        Math.abs(sameU.heUv[halfEdge * 2] - mirroredU.heUv[halfEdge * 2]) >
        1e-6
      ) {
        differs = true;
        break;
      }
    }
    expect(differs).toBe(true);
  });

  it('repeats geometry with a grid array', () => {
    const cube = createCubeMesh(1);
    const grid: GridArrayModifier = {
      ...(createModifier('grid-array') as GridArrayModifier),
      countX: 2,
      countY: 2,
      spacingX: 2,
      spacingY: 2
    };
    const result = evaluateModifiers(cube, [grid]);
    expect(result.faceCount).toBe(cube.faceCount * 4);
    expect(() => result.validate()).not.toThrow();
  });


  it('carries base seam flags onto every evaluated array copy', () => {
    const cube = createCubeMesh(1);
    cube.setEdgeSeam(0, true);
    const grid: GridArrayModifier = {
      ...(createModifier('grid-array') as GridArrayModifier),
      countX: 2,
      countY: 1,
      spacingX: 3,
      spacingY: 2
    };
    const result = evaluateModifiersWithProvenance(cube, [grid]);
    const copied: number[] = [];
    for (let edge = 0; edge < result.mesh.edgeCount; edge += 1) {
      if (result.provenance.edgeBase[edge] === 0) {
        copied.push(edge);
      }
    }
    expect(copied.length).toBe(2);
    expect(copied.every((edge) => result.mesh.isEdgeSeam(edge))).toBe(true);
  });

  it('maps evaluated array copies back to the same base elements', () => {
    const cube = createCubeMesh(1);
    const grid: GridArrayModifier = {
      ...(createModifier('grid-array') as GridArrayModifier),
      countX: 2,
      countY: 2,
      spacingX: 2,
      spacingY: 2
    };
    const result = evaluateModifiersWithProvenance(cube, [grid]);
    expect(result.provenance.faceBase).toHaveLength(result.mesh.faceCount);
    expect(result.provenance.vertexBase).toHaveLength(result.mesh.vertexCount);
    expect(result.provenance.edgeBase).toHaveLength(result.mesh.edgeCount);

    const facesPerBase = new Map<number, number>();
    for (const base of result.provenance.faceBase) {
      facesPerBase.set(base, (facesPerBase.get(base) ?? 0) + 1);
    }
    expect(facesPerBase.size).toBe(cube.faceCount);
    expect([...facesPerBase.values()]).toEqual(
      Array.from({ length: cube.faceCount }, () => 4)
    );
    for (const base of result.provenance.vertexBase) {
      expect(base).toBeGreaterThanOrEqual(0);
      expect(base).toBeLessThan(cube.vertexCount);
    }
  });

  it('maps clipped mirror faces back to base faces and leaves cut edges unmapped', () => {
    const sphere = createQuadSphereMesh(1.25, 2);
    const mirror: MirrorModifier = {
      ...(createModifier('mirror') as MirrorModifier),
      axis: 'x'
    };
    const result = evaluateModifiersWithProvenance(sphere, [mirror]);
    expect(result.provenance.faceBase).toHaveLength(result.mesh.faceCount);
    expect([...result.provenance.faceBase].every((face) => face >= 0 && face < sphere.faceCount)).toBe(true);
    expect(result.provenance.edgeBase.some((edge) => edge >= 0)).toBe(true);
    expect(
      [...result.provenance.edgeBase].every(
        (edge) => edge >= -1 && edge < sphere.edgeCount
      )
    ).toBe(true);
  });


  it('tracks invertible per-copy linear maps for mapped editing', () => {
    const grid = createGridMesh(2, 2);
    for (let vertex = 0; vertex < grid.vertexCount; vertex += 1) {
      const position = grid.getVertexPosition(vertex);
      grid.setVertexPosition(vertex, [position[0] + 2, position[1], position[2]]);
    }
    const modifiers: RadialArrayModifier[] = [
      {
        ...(createModifier('radial-array') as RadialArrayModifier),
        axis: 'z',
        count: 4
      }
    ];
    const result = evaluateModifiersWithProvenance(grid, modifiers);
    expect(result.provenance.vertexLinear).toHaveLength(
      result.mesh.vertexCount * 9
    );
    const delta: [number, number, number] = [0.25, -0.1, 0.3];
    let checked = 0;
    for (let vertex = 0; vertex < result.mesh.vertexCount; vertex += 1) {
      if (result.provenance.vertexBase[vertex] < 0) continue;
      const linear = Array.from(
        result.provenance.vertexLinear.subarray(vertex * 9, vertex * 9 + 9)
      );
      const inverse = invertLinearTransform(linear);
      expect(inverse).not.toBeNull();
      const mapped = applyLinearTransform(linear, delta);
      const roundTrip = applyLinearTransform(inverse!, mapped);
      expect(roundTrip[0]).toBeCloseTo(delta[0]);
      expect(roundTrip[1]).toBeCloseTo(delta[1]);
      expect(roundTrip[2]).toBeCloseTo(delta[2]);
      checked += 1;
    }
    expect(checked).toBe(result.mesh.vertexCount);
  });

  it('radially repeats an offset mesh and validates the result', () => {
    const grid = createGridMesh(2, 2);
    // Move the open unit grid away from the radial Z axis.
    for (let vertex = 0; vertex < grid.vertexCount; vertex += 1) {
      const position = grid.getVertexPosition(vertex);
      grid.setVertexPosition(vertex, [position[0] + 2, position[1], position[2]]);
    }
    const radial: RadialArrayModifier = {
      ...(createModifier('radial-array') as RadialArrayModifier),
      axis: 'z',
      count: 4
    };
    const result = evaluateModifiers(grid, [radial]);
    expect(result.faceCount).toBe(grid.faceCount * 4);
    expect(() => result.validate()).not.toThrow();
  });
});

describe('modifier registry', () => {
  it('has one complete definition for every exposed kind', () => {
    expect(Object.keys(MODIFIER_DEFINITIONS).sort()).toEqual(
      [...MODIFIER_KINDS].sort()
    );
    for (const kind of MODIFIER_KINDS) {
      const definition = MODIFIER_DEFINITIONS[kind];
      expect(definition.kind).toBe(kind);
      expect(definition.category).toBe(
        kind === 'outline' ? 'render' : 'geometry'
      );
      const created = definition.create();
      expect(created.type).toBe(kind);
      expect(validateModifier(created)).toEqual(created);
    }
  });

  it('validates and evaluates the render-only outline effect', () => {
    const cube = createCubeMesh(2);
    const outline = createModifier('outline') as OutlineModifier;
    expect(outline.units).toBe('world');
    expect(outline.thickness).toBeGreaterThan(0);
    const normalized = validateModifier({
      ...outline,
      units: 'world',
      thickness: 4,
      color: 'not-a-color'
    }) as OutlineModifier;
    expect(normalized.units).toBe('world');
    expect(normalized.thickness).toBe(1);
    expect(normalized.color).toBe('#e07a5f');
    const legacy = validateModifier({
      ...outline,
      units: undefined,
      thickness: 0.08
    }) as OutlineModifier;
    expect(legacy.units).toBe('world');
    expect(legacy.thickness).toBe(0.08);
    const screen = validateModifier({
      ...outline,
      units: 'screen',
      thickness: 99
    }) as OutlineModifier;
    expect(screen.units).toBe('screen');
    expect(screen.thickness).toBe(24);
    const result = evaluateModifiers(cube, [outline]);
    expect(result.faceCount).toBe(cube.faceCount);
    expect(result.boundaryEdgeCount).toBe(0);
  });

  it('closes an open grid into a solid shell', () => {
    const grid = createGridMesh(3, 3);
    const solidify = createModifier('solidify') as SolidifyModifier;
    const result = evaluateModifiers(grid, [solidify]);
    result.validate();
    expect(result.boundaryEdgeCount).toBe(0);
    expect(result.faceCount).toBe(grid.faceCount * 2 + grid.boundaryEdgeCount);
    const normalized = validateModifier({
      ...solidify,
      thickness: 100,
      offset: 8
    }) as SolidifyModifier;
    expect(normalized.thickness).toBe(10);
    expect(normalized.offset).toBe(1);
  });

  it('rejects unknown modifier kinds and malformed metadata', () => {
    expect(() =>
      validateModifier({ id: 'm1', type: 'unknown', enabled: true })
    ).toThrow(/metadata/);
    expect(() =>
      validateModifier({ id: '', type: 'mirror', enabled: true })
    ).toThrow(/metadata/);
    expect(() =>
      validateModifier({ id: 'm1', type: 'mirror', enabled: true, axis: 'w' })
    ).toThrow(/axis/);
  });
});

describe('deform, noise displace, and weld modifiers', () => {
  it('twists geometry without changing topology', () => {
    const cube = createCubeMesh(1);
    const deform: DeformModifier = {
      ...(createModifier('deform') as DeformModifier),
      mode: 'twist',
      axis: 'z',
      amount: 90
    };
    const before = cube.getVertexPosition(0);
    const result = evaluateModifiers(cube, [deform]);
    expect(result.vertexCount).toBe(cube.vertexCount);
    expect(result.faceCount).toBe(cube.faceCount);
    expect(result.getVertexPosition(0)).not.toEqual(before);
    expect(() => result.validate()).not.toThrow();
  });

  it('tapers geometry toward one end', () => {
    const cube = createCubeMesh(1);
    const deform: DeformModifier = {
      ...(createModifier('deform') as DeformModifier),
      mode: 'taper',
      axis: 'z',
      amount: 0.25
    };
    const result = evaluateModifiers(cube, [deform]);
    const low = Math.min(...Array.from({ length: result.vertexCount }, (_, v) => result.getVertexPosition(v)[0]));
    const high = Math.max(...Array.from({ length: result.vertexCount }, (_, v) => result.getVertexPosition(v)[0]));
    expect(high - low).toBeLessThan(2);
    expect(result.vertexCount).toBe(cube.vertexCount);
  });

  it('is deterministic for the same noise seed and changes with another seed', () => {
    const grid = createGridMesh(4, 4);
    const first = createModifier('noise-displace') as NoiseDisplaceModifier;
    const second: NoiseDisplaceModifier = { ...first, seed: 9 };
    const a = evaluateModifiers(grid, [first]);
    const b = evaluateModifiers(grid, [first]);
    const c = evaluateModifiers(grid, [second]);
    expect(a.getVertexPosition(1)).toEqual(b.getVertexPosition(1));
    expect(a.getVertexPosition(1)).not.toEqual(c.getVertexPosition(1));
    expect(a.vertexCount).toBe(grid.vertexCount);
  });

  it('evolves noise displacement continuously from its evolution coordinate', () => {
    const grid = createGridMesh(2, 2);
    const noise = createModifier('noise-displace') as NoiseDisplaceModifier;
    const evolved = { ...noise, evolution: 1.5 };
    const a = evaluateModifiers(grid, [noise]);
    const b = evaluateModifiers(grid, [evolved]);
    expect(a.getVertexPosition(1)).not.toEqual(b.getVertexPosition(1));
    expect(
      (validateModifier({ ...noise, evolution: 4 }) as NoiseDisplaceModifier)
        .evolution
    ).toBe(4);
    expect(
      (validateModifier({
        id: noise.id,
        type: 'noise-displace',
        enabled: true,
        strength: 0.15,
        frequency: 2,
        seed: 1
      }) as NoiseDisplaceModifier).evolution
    ).toBe(0);
  });

  it('advances Wave displacement with time and changes only its displacement axis', () => {
    const grid = createGridMesh(2, 2);
    const wave: WaveModifier = {
      ...(createModifier('wave') as WaveModifier),
      axis: 'x',
      direction: 'y',
      amplitude: 0.5,
      wavelength: 2,
      speed: 1,
      phase: 0.25,
      falloff: 0
    };
    const first = evaluateModifiers(grid, [wave], { seconds: 0 });
    const later = evaluateModifiers(grid, [wave], { seconds: 0.125 });
    let changed = false;
    for (let vertex = 0; vertex < grid.vertexCount; vertex += 1) {
      const before = grid.getVertexPosition(vertex);
      const atStart = first.getVertexPosition(vertex);
      const after = later.getVertexPosition(vertex);
      expect(atStart[0]).toBeCloseTo(before[0]);
      expect(atStart[2]).toBeCloseTo(before[2]);
      if (Math.abs(atStart[1] - after[1]) > 1e-6) changed = true;
    }
    expect(changed).toBe(true);
    expect(first.vertexCount).toBe(grid.vertexCount);
  });

  it('weights Wave displacement from a still negative end toward its positive end', () => {
    const grid = createGridMesh(2, 2);
    const bounds = grid.getBounds();
    const wave: WaveModifier = {
      ...(createModifier('wave') as WaveModifier),
      axis: 'x',
      direction: 'y',
      amplitude: 0.5,
      wavelength: 2,
      speed: 0,
      phase: 0.25,
      falloff: 1
    };
    const weighted = evaluateModifiers(grid, [wave]);
    let rootMax = 0;
    let tipMax = 0;
    for (let vertex = 0; vertex < grid.vertexCount; vertex += 1) {
      const before = grid.getVertexPosition(vertex);
      const after = weighted.getVertexPosition(vertex);
      const moved = Math.abs(after[1] - before[1]);
      if (Math.abs(before[0] - bounds.min[0]) < 1e-6) {
        rootMax = Math.max(rootMax, moved);
      }
      if (Math.abs(before[0] - bounds.max[0]) < 1e-6) {
        tipMax = Math.max(tipMax, moved);
      }
    }
    expect(rootMax).toBeLessThan(1e-6);
    expect(tipMax).toBeGreaterThan(0.1);
  });

  it('welds nearby vertices into shared topology', () => {
    const quad = (x: number) => ({
      corners: [
        { position: [x, 0, 0] as [number, number, number], uv: [0, 0] as [number, number] },
        { position: [x + 1, 0, 0] as [number, number, number], uv: [1, 0] as [number, number] },
        { position: [x + 1, 1, 0] as [number, number, number], uv: [1, 1] as [number, number] },
        { position: [x, 1, 0] as [number, number, number], uv: [0, 1] as [number, number] }
      ]
    });
    const mesh = HalfEdgeMesh.fromPolygons([quad(0), quad(1.005)]);
    const weld: WeldModifier = {
      ...(createModifier('weld') as WeldModifier),
      threshold: 0.02
    };
    const result = evaluateModifiers(mesh, [weld]);
    expect(result.vertexCount).toBe(6);
    expect(result.faceCount).toBe(2);
    expect(() => result.validate()).not.toThrow();
  });
});
