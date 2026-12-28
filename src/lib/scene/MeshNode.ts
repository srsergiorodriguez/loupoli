import type { HalfEdgeMesh, Vec3 } from '../geometry/HalfEdgeMesh';
import type { RigNodeSettings } from './RigAsset';
import { PRIMITIVE_LABELS, type PrimitiveKind } from '../geometry/primitives';
import {
  cloneModifiers,
  evaluateModifiersWithProvenance,
  hasEnabledModifier,
  MODIFIER_DEFINITIONS,
  validateModifier,
  type Modifier,
  type ModifierProvenance
} from '../geometry/modifiers';
import {
  applyDeformToMesh,
  deformValuesNeutral,
  normalizeDeformValues,
  type DeformAxis,
  type DeformValues
} from '../animation/AnimationDeform';

/** The three element selection modes exposed by the viewport. */
export type SelectionMode = 'vertex' | 'edge' | 'face';

/** Surface normal interpolation for one mesh object. */
export type SurfaceShading = 'flat' | 'smooth';

/** Local transform stored with a mesh node. Rotations are XYZ Euler radians. */
export interface NodeTransform {
  position: Vec3;
  rotation: Vec3;
  scale: Vec3;
}

/** Evaluated render mesh plus an optional modifier failure. */
export interface EvaluatedMesh {
  readonly mesh: HalfEdgeMesh;
  readonly provenance: ModifierProvenance | null;
  readonly error: string | null;
  readonly modifiersActive: boolean;
}

/** Editor-only presentation settings for a reference image plane. */
export interface ReferenceSettings {
  readonly opacity: number;
  readonly inFront: boolean;
}

/** One morph target with absolute vertex positions and a 0–1 weight. */
export interface ShapeKey {
  id: string;
  name: string;
  weight: number;
  visible: boolean;
  readonly targetPositions: Float32Array;
}

let nextShapeKeyNumber = 1;

function createShapeKeyId(): string {
  const id = `shape-${nextShapeKeyNumber}`;
  nextShapeKeyNumber += 1;
  return id;
}

/** One editable mesh object in the scene document. */
export class MeshNode {
  readonly id: string;
  mesh: HalfEdgeMesh;
  readonly primitive: PrimitiveKind;
  name: string;
  visible = true;
  doubleSided = false;
  surfaceShading: SurfaceShading = 'flat';
  parentId: string | null = null;
  textureId: string | null;
  /** True when textureId was created automatically with this primitive. */
  textureOwned = false;
  materialPalette: string[] = [];
  modifiers: Modifier[] = [];
  shapeKeys: ShapeKey[] = [];
  shapeBasePositions: Float32Array | null = null;
  /** Non-null only for editor-only reference image planes. */
  reference: ReferenceSettings | null = null;
  /** Render-only imported skin, clip bindings, and material policy. */
  rig: RigNodeSettings | null = null;
  /** Set by the editor while any clip animates this node's vertices. */
  motionTracked = false;
  /** Shared editable-mesh group id, or null for an independent mesh. */
  linkGroupId: string | null = null;
  /** Runtime-only source node for a derived prefab child view. */
  prefabSourceNodeId: string | null = null;
  /** Missing for ordinary objects; identifies a scatter render batch. */
  scatterBatchId: string | null = null;
  /** Per-instance tint used by the instanced scatter renderer. */
  instanceColor: string | null = null;
  private renderSource: MeshNode | null = null;
  private linkedPeers = new Set<MeshNode>();
  private shapeWeightOverrides: ReadonlyMap<string, number> | null = null;
  private modifierParameterOverrides: ReadonlyMap<
    string,
    Readonly<Record<string, number>>
  > | null = null;
  private modifierParameterSignature = '';
  private modifierEvaluationSeconds = 0;
  private modifierRevision = 0;
  private shapeKeyRevision = 0;
  private evaluationBase: HalfEdgeMesh | null = null;
  private evaluationBaseRevision = -1;
  private evaluationModifierRevision = -1;
  private evaluationShapeRevision = -1;
  private evaluationMotionRevision = -1;
  private motionDeltas: Float32Array | null = null;
  private motionRevision = 0;
  private animationDeform: { axis: DeformAxis; values: DeformValues } | null = null;
  private deformRevision = 0;
  private evaluationDeformRevision = -1;
  private evaluation: EvaluatedMesh | null = null;
  private cageEvaluation: EvaluatedMesh | null = null;
  private cageEvaluationBase: HalfEdgeMesh | null = null;
  private cageEvaluationBaseRevision = -1;
  private cageEvaluationModifierRevision = -1;
  transform: NodeTransform = {
    position: [0, 0, 0],
    rotation: [0, 0, 0],
    scale: [1, 1, 1]
  };

  /** Bind a derived render node to the original node in a source group. */
  setRenderSource(source: MeshNode | null): void {
    this.renderSource = source;
    this.evaluation = null;
  }

  /** Whether this node delegates evaluation to a prefab source node. */
  get isPrefabProxy(): boolean {
    return this.renderSource !== null;
  }

  /** Whether this node shares editable topology with another node. */
  get linked(): boolean {
    return this.linkedPeers.size > 0;
  }

  /** Number of nodes in this linked group, including this node. */
  get linkedGroupSize(): number {
    return this.linkedPeers.size + 1;
  }

  /** Nodes that share this base mesh, excluding this node. */
  get linkedNodes(): readonly MeshNode[] {
    return [...this.linkedPeers];
  }

  /**
   * Link a set of nodes into one shared editable-mesh group.
   *
   * The first node's mesh becomes authoritative; every other node adopts that
   * object. Node-local modifiers, textures, transforms, and names stay
   * independent. Shape keys and Mesh Motion are node-local, so topology edits
   * remain blocked while any linked member has either.
   */
  static linkNodes(nodes: readonly MeshNode[], groupId: string): void {
    const unique = [...new Set(nodes)].filter((node) => !node.reference);
    if (unique.length < 2) {
      return;
    }
    const mesh = unique[0].mesh;
    for (const node of unique) {
      node.linkedPeers.clear();
      node.linkGroupId = groupId;
      node.adoptMesh(mesh);
    }
    for (const node of unique) {
      for (const peer of unique) {
        if (peer !== node) {
          node.linkedPeers.add(peer);
        }
      }
    }
  }

  /** Clone the shared base mesh and leave the linked group. */
  makeUnique(): void {
    const clone = this.mesh.withPositions(this.mesh.positions);
    this.detachLinkedGroup();
    this.adoptMesh(clone);
  }

  /** Remove this node's peer links, preserving its group id for reinsertion. */
  unlinkFromPeers(): void {
    for (const peer of this.linkedPeers) {
      peer.linkedPeers.delete(this);
    }
    this.linkedPeers.clear();
  }

  /** Break this node out of its linked group without changing its mesh data. */
  detachLinkedGroup(): void {
    const peers = [...this.linkedPeers];
    for (const peer of peers) {
      peer.linkedPeers.delete(this);
    }
    this.linkedPeers.clear();
    this.linkGroupId = null;
  }

  private adoptMesh(mesh: HalfEdgeMesh): void {
    this.mesh = mesh;
    this.motionDeltas = null;
    this.motionRevision += 1;
    this.evaluation = null;
  }

  constructor(
    mesh: HalfEdgeMesh,
    primitive: PrimitiveKind,
    name: string,
    id = createNodeId(),
    textureId: string | null = null,
    materialPalette: readonly string[] = []
  ) {
    this.mesh = mesh;
    this.primitive = primitive;
    this.name = name;
    this.id = id;
    this.textureId = textureId;
    this.setMaterialPalette(materialPalette);
  }

  /** Set or clear the render-only imported rig attached to this node. */
  setRig(rig: RigNodeSettings | null): void {
    this.rig = rig
      ? {
          assetId: rig.assetId,
          clipBindings: { ...rig.clipBindings },
          materialMode: rig.materialMode === 'source' ? 'source' : 'loupoli'
        }
      : null;
  }

  /** Set the editor-only reference presentation, or clear it. */
  setReference(reference: ReferenceSettings | null): void {
    this.reference = reference
      ? {
          opacity: Math.max(0, Math.min(1, reference.opacity)),
          inFront: reference.inFront
        }
      : null;
  }

  /** Replace the simple per-face color palette. */
  setMaterialPalette(colors: readonly string[]): void {
    if (colors.length > 64) {
      throw new Error('A node supports at most 64 material colors.');
    }
    for (const color of colors) {
      if (!/^#[0-9a-fA-F]{6}$/.test(color)) {
        throw new Error('Material colors must be six-digit hex values.');
      }
    }
    this.materialPalette = colors.map((color) => color.toLowerCase());
  }

  /** Replace the document-space transform in one operation. */
  setPosition(position: Vec3): void {
    this.transform.position = [position[0], position[1], position[2]];
  }

  /** Attach or detach this node from a scene group. */
  setParentId(parentId: string | null): void {
    this.parentId = parentId;
  }

  /** Replace this node's mesh after a destructive topology command. */
  setMesh(mesh: HalfEdgeMesh): void {
    const group = [this, ...this.linkedPeers];
    for (const peer of group) {
      if (peer.shapeKeys.length > 0) {
        throw new Error(
          peer === this
            ? 'Remove shape keys before changing topology.'
            : `Remove shape keys from linked copy “${peer.name}” before changing topology.`
        );
      }
      if (peer.motionTracked) {
        throw new Error(
          peer === this
            ? 'Remove Mesh Motion tracks before changing topology.'
            : `Remove Mesh Motion from linked copy “${peer.name}” before changing topology.`
        );
      }
    }
    for (const peer of group) {
      peer.adoptMesh(mesh);
    }
  }

  /**
   * Install an animation pose offset in rest-vertex order.
   *
   * This is presentation/evaluation state only; it never mutates the editable
   * base mesh. Returning true means the evaluated geometry needs a refresh.
   */
  setMotionDeltas(deltas: Float32Array | null): boolean {
    if (deltas !== null && deltas.length !== this.mesh.positions.length) {
      throw new Error('Mesh-motion deltas do not match the base mesh.');
    }
    let next: Float32Array | null = null;
    if (deltas !== null) {
      for (let index = 0; index < deltas.length; index += 1) {
        if (Math.abs(deltas[index]) > 1e-9) {
          next = deltas.slice();
          break;
        }
      }
    }
    const current = this.motionDeltas;
    if (next === null && current === null) {
      return false;
    }
    if (
      next !== null &&
      current !== null &&
      next.length === current.length &&
      next.every((value, index) => Math.abs(value - current[index]) < 1e-9)
    ) {
      return false;
    }
    this.motionDeltas = next;
    this.motionRevision += 1;
    this.evaluation = null;
    return true;
  }

  /**
   * Install the current keyed deformation without mutating the base mesh.
   *
   * Returning true means the evaluated geometry needs a refresh.
   */
  setAnimationDeform(
    deform: { axis: DeformAxis; values: DeformValues } | null
  ): boolean {
    const next = deform
      ? {
          axis: deform.axis,
          values: normalizeDeformValues(deform.values)
        }
      : null;
    if (next && deformValuesNeutral(next.values)) {
      return this.setAnimationDeform(null);
    }
    const current = this.animationDeform;
    if (next === null && current === null) {
      return false;
    }
    if (
      next !== null &&
      current !== null &&
      next.axis === current.axis &&
      Math.abs(next.values.twist - current.values.twist) < 1e-9 &&
      Math.abs(next.values.stretch - current.values.stretch) < 1e-9 &&
      Math.abs(next.values.bend - current.values.bend) < 1e-9 &&
      Math.abs(next.values.taper - current.values.taper) < 1e-9
    ) {
      return false;
    }
    this.animationDeform = next;
    this.deformRevision += 1;
    this.evaluation = null;
    return true;
  }

  /** Whether a non-zero mesh animation pose is active. */
  get motionActive(): boolean {
    return this.motionDeltas !== null;
  }

  /** Replace the ordered modifier stack with copied definitions. */
  setModifiers(modifiers: readonly Modifier[]): void {
    this.modifiers = cloneModifiers(modifiers);
    this.modifierRevision += 1;
    this.evaluation = null;
  }

  /**
   * Install ephemeral per-frame modifier parameter values without editing the
   * document's modifier objects.
   */
  setModifierParameterOverrides(
    overrides: ReadonlyMap<
      string,
      Readonly<Record<string, number>>
    > | null
  ): boolean {
    const normalized = overrides && overrides.size > 0 ? overrides : null;
    const signature = normalized
      ? JSON.stringify(
          [...normalized.entries()]
            .sort(([left], [right]) => left.localeCompare(right))
            .map(([id, fields]) => [
              id,
              Object.entries(fields).sort(([left], [right]) =>
                left.localeCompare(right)
              )
            ])
        )
      : '';
    if (signature === this.modifierParameterSignature) {
      return false;
    }
    this.modifierParameterSignature = signature;
    this.modifierParameterOverrides = normalized;
    this.modifierRevision += 1;
    this.evaluation = null;
    this.cageEvaluation = null;
    return true;
  }

  /** Set the animation time used by time-based geometry modifiers. */
  setModifierEvaluationSeconds(seconds: number): boolean {
    const next = Number.isFinite(seconds) ? Math.max(0, seconds) : 0;
    if (Math.abs(next - this.modifierEvaluationSeconds) < 1e-9) {
      return false;
    }
    this.modifierEvaluationSeconds = next;
    this.modifierRevision += 1;
    this.evaluation = null;
    this.cageEvaluation = null;
    return true;
  }

  /** Base modifiers with current ephemeral modulator values applied. */
  private effectiveModifiers(): readonly Modifier[] {
    const overrides = this.modifierParameterOverrides;
    if (!overrides || overrides.size === 0) {
      return this.modifiers;
    }
    return this.modifiers.map((modifier) => {
      const values = overrides.get(modifier.id);
      return values ? validateModifier({ ...modifier, ...values }) : modifier;
    });
  }

  /** Add an identity shape key captured from the current base mesh. */
  addShapeKey(name = `Shape ${this.shapeKeys.length + 1}`): ShapeKey {
    if (this.shapeKeys.length >= 16) {
      throw new Error('A node supports at most 16 shape keys.');
    }
    if (this.shapeBasePositions === null) {
      this.shapeBasePositions = this.mesh.positions.slice();
    }
    const key: ShapeKey = {
      id: createShapeKeyId(),
      name,
      weight: 0,
      visible: true,
      targetPositions: this.mesh.positions.slice()
    };
    this.shapeKeys.push(key);
    this.invalidateShapeKeys();
    return key;
  }

  /** Replace the full shape-key collection. */
  setShapeKeys(keys: readonly ShapeKey[]): void {
    this.shapeKeys = keys.map((key) => ({
      id: key.id,
      name: key.name,
      weight: Math.max(0, Math.min(1, key.weight)),
      visible: key.visible !== false,
      targetPositions: key.targetPositions.slice()
    }));
    if (this.shapeKeys.length === 0) {
      this.shapeBasePositions = null;
    } else if (this.shapeBasePositions === null) {
      this.shapeBasePositions = this.mesh.positions.slice();
    }
    this.invalidateShapeKeys();
  }

  /** Remove one shape key. */
  removeShapeKey(id: string): void {
    const index = this.shapeKeys.findIndex((key) => key.id === id);
    if (index >= 0) {
      this.shapeKeys.splice(index, 1);
      this.invalidateShapeKeys();
    }
  }

  /** Set one shape key weight. */
  setShapeKeyWeight(id: string, weight: number): void {
    const key = this.shapeKeys.find((item) => item.id === id);
    if (!key) {
      return;
    }
    key.weight = Math.max(0, Math.min(1, weight));
    this.invalidateShapeKeys();
  }

  /** Rename one shape key. */
  renameShapeKey(id: string, name: string): void {
    const key = this.shapeKeys.find((item) => item.id === id);
    if (!key) {
      return;
    }
    key.name = name.trim().slice(0, 64) || key.name;
    this.invalidateShapeKeys();
  }

  /** Toggle whether a shape key contributes to the evaluated mesh. */
  setShapeKeyVisible(id: string, visible: boolean): void {
    const key = this.shapeKeys.find((item) => item.id === id);
    if (!key) {
      return;
    }
    key.visible = visible;
    this.invalidateShapeKeys();
  }

  /** Move a shape key within the list without changing its target. */
  reorderShapeKeys(sourceId: string, targetId: string, after: boolean): void {
    const source = this.shapeKeys.findIndex((key) => key.id === sourceId);
    const target = this.shapeKeys.findIndex((key) => key.id === targetId);
    if (source < 0 || target < 0 || source === target) {
      return;
    }
    const [key] = this.shapeKeys.splice(source, 1);
    const targetIndex = this.shapeKeys.findIndex((item) => item.id === targetId);
    this.shapeKeys.splice(targetIndex + (after ? 1 : 0), 0, key);
    this.invalidateShapeKeys();
  }

  /** Capture the current base positions into one shape key. */
  updateShapeKeyFromMesh(id: string): void {
    const index = this.shapeKeys.findIndex((key) => key.id === id);
    if (index < 0) {
      return;
    }
    this.shapeKeys[index] = {
      ...this.shapeKeys[index],
      targetPositions: this.mesh.positions.slice()
    };
    this.invalidateShapeKeys();
  }

  /** Capture the current base mesh into a key and restore the original base. */
  captureShapeKeyFromMesh(id: string): void {
    const index = this.shapeKeys.findIndex((item) => item.id === id);
    if (index < 0) {
      return;
    }
    if (this.shapeBasePositions === null) {
      this.shapeBasePositions = this.mesh.positions.slice();
    }
    const captured = this.mesh.positions.slice();
    this.replaceBaseMesh(this.mesh.withPositions(this.shapeBasePositions));
    this.shapeKeys[index] = {
      ...this.shapeKeys[index],
      targetPositions: captured,
      weight: 0
    };
    this.invalidateShapeKeys();
  }

  /** Restore a base mesh while shape keys remain active (internal capture path). */
  replaceBaseMesh(mesh: HalfEdgeMesh): void {
    const group = [this, ...this.linkedPeers];
    for (const peer of group) {
      peer.adoptMesh(mesh);
    }
  }

  /** Apply session-only animated weight overrides without changing key values. */
  setShapeWeightOverrides(overrides: ReadonlyMap<string, number> | null): void {
    this.shapeWeightOverrides = overrides;
    this.invalidateShapeKeys();
  }

  /** Effective weight for one shape key (animated override wins). */
  shapeKeyWeight(key: ShapeKey): number {
    return this.shapeWeightOverrides?.get(key.id) ?? key.weight;
  }

  /** Whether any shape key currently contributes to the evaluated mesh. */
  get shapeKeysActive(): boolean {
    return this.shapeKeys.some(
      (key) => key.visible && this.shapeKeyWeight(key) > 0
    );
  }

  private applyAnimationDeform(mesh: HalfEdgeMesh): HalfEdgeMesh {
    return this.animationDeform
      ? applyDeformToMesh(
          mesh,
          this.animationDeform.axis,
          this.animationDeform.values
        )
      : mesh;
  }

  private invalidateShapeKeys(): void {
    this.shapeKeyRevision += 1;
    this.evaluation = null;
  }

  private shapeKeyMesh(): HalfEdgeMesh {
    if (!this.shapeKeysActive) {
      return this.mesh;
    }
    const positions = this.mesh.positions.slice();
    for (const key of this.shapeKeys) {
      if (!key.visible) {
        continue;
      }
      const weight = this.shapeKeyWeight(key);
      if (weight <= 0) {
        continue;
      }
      if (key.targetPositions.length !== positions.length) {
        continue;
      }
      for (let i = 0; i < positions.length; i += 1) {
        positions[i] += (key.targetPositions[i] - this.mesh.positions[i]) * weight;
      }
    }
    return this.mesh.withPositions(positions);
  }

  /** Evaluate the current stack, caching by base revision and modifier edits. */
  getEvaluatedMesh(): EvaluatedMesh {
    if (this.renderSource !== null) {
      return this.renderSource.getEvaluatedMesh();
    }
    const modifiers = this.effectiveModifiers();
    const modifierContext = { seconds: this.modifierEvaluationSeconds };
    const modifiersActive = hasEnabledModifier(modifiers);
    const shapeActive = this.shapeKeysActive;
    let shapeMesh = shapeActive ? this.shapeKeyMesh() : this.mesh;
    if (this.motionDeltas !== null) {
      const positions = shapeMesh.positions.slice();
      for (let index = 0; index < positions.length; index += 1) {
        positions[index] += this.motionDeltas[index];
      }
      shapeMesh = shapeMesh.withPositions(positions);
    }
    if (!modifiersActive) {
      // Shape-key objects expose mutable key targets and weights through the
      // editor API. They were historically evaluated fresh on every read, so
      // keep that behavior rather than risk stale geometry from a direct edit.
      if (this.shapeKeys.length > 0) {
        return {
          mesh: this.applyAnimationDeform(shapeMesh),
          provenance: null,
          error: null,
          modifiersActive: false
        };
      }
      if (
        this.evaluation !== null &&
        !this.evaluation.modifiersActive &&
        this.evaluationBase === this.mesh &&
        this.evaluationBaseRevision === this.mesh.meshRevision &&
        this.evaluationShapeRevision === this.shapeKeyRevision &&
        this.evaluationMotionRevision === this.motionRevision &&
        this.evaluationDeformRevision === this.deformRevision
      ) {
        return this.evaluation;
      }
      const evaluated: EvaluatedMesh = {
        mesh: this.applyAnimationDeform(shapeMesh),
        provenance: null,
        error: null,
        modifiersActive: false
      };
      this.evaluationBase = this.mesh;
      this.evaluationBaseRevision = this.mesh.meshRevision;
      this.evaluationModifierRevision = this.modifierRevision;
      this.evaluationShapeRevision = this.shapeKeyRevision;
      this.evaluationMotionRevision = this.motionRevision;
      this.evaluationDeformRevision = this.deformRevision;
      this.evaluation = evaluated;
      return evaluated;
    }
    if (
      this.evaluation !== null &&
      this.evaluation.modifiersActive &&
      this.evaluationBase === this.mesh &&
      this.evaluationBaseRevision === this.mesh.meshRevision &&
      this.evaluationModifierRevision === this.modifierRevision &&
      this.evaluationShapeRevision === this.shapeKeyRevision &&
      this.evaluationMotionRevision === this.motionRevision &&
      this.evaluationDeformRevision === this.deformRevision
    ) {
      return this.evaluation;
    }

    let evaluated: EvaluatedMesh;
    try {
      const result = evaluateModifiersWithProvenance(
        shapeMesh,
        modifiers,
        modifierContext
      );
      evaluated = {
        mesh: this.applyAnimationDeform(result.mesh),
        provenance: result.provenance,
        error: null,
        modifiersActive: true
      };
    } catch (error) {
      evaluated = {
        mesh: this.applyAnimationDeform(shapeMesh),
        provenance: null,
        error: error instanceof Error ? error.message : String(error),
        modifiersActive: true
      };
    }
    this.evaluationBase = this.mesh;
    this.evaluationBaseRevision = this.mesh.meshRevision;
    this.evaluationModifierRevision = this.modifierRevision;
    this.evaluationShapeRevision = this.shapeKeyRevision;
    this.evaluationMotionRevision = this.motionRevision;
    this.evaluationDeformRevision = this.deformRevision;
    this.evaluation = evaluated;
    return evaluated;
  }

  /**
   * Evaluate the modifier stack up to the first enabled Subdivision.
   *
   * While Model edits the subdivision cage (Show shaded result off), this is
   * the visible editable cage: geometry modifiers above Subdivision, such as
   * Mirror and arrays, remain visible with their generated copies. The raw
   * base DCEL is still the editable source, and this stage's provenance maps
   * cage elements back to base elements. Shape keys, Mesh Motion, and the
   * animation deform remain final-result stages.
   */
  getSubdivisionCageMesh(): EvaluatedMesh | null {
    if (this.renderSource !== null) {
      return this.renderSource.getSubdivisionCageMesh();
    }
    const modifiers = this.effectiveModifiers();
    const modifierContext = { seconds: this.modifierEvaluationSeconds };
    const subdivisionIndex = modifiers.findIndex(
      (modifier) => modifier.enabled && modifier.type === 'subdivision'
    );
    if (subdivisionIndex < 0) {
      return null;
    }
    if (
      this.cageEvaluation !== null &&
      this.cageEvaluationBase === this.mesh &&
      this.cageEvaluationBaseRevision === this.mesh.meshRevision &&
      this.cageEvaluationModifierRevision === this.modifierRevision
    ) {
      return this.cageEvaluation;
    }
    const prefix = modifiers.slice(0, subdivisionIndex);
    const prefixActive = prefix.some(
      (modifier) =>
        modifier.enabled &&
        MODIFIER_DEFINITIONS[modifier.type].category === 'geometry'
    );
    let cage: EvaluatedMesh;
    if (!prefixActive) {
      cage = {
        mesh: this.mesh,
        provenance: null,
        error: null,
        modifiersActive: false
      };
    } else {
      try {
        const result = evaluateModifiersWithProvenance(
          this.mesh,
          prefix,
          modifierContext
        );
        cage = {
          mesh: result.mesh,
          provenance: result.provenance,
          error: null,
          modifiersActive: true
        };
      } catch (error) {
        cage = {
          mesh: this.mesh,
          provenance: null,
          error: error instanceof Error ? error.message : String(error),
          modifiersActive: false
        };
      }
    }
    this.cageEvaluationBase = this.mesh;
    this.cageEvaluationBaseRevision = this.mesh.meshRevision;
    this.cageEvaluationModifierRevision = this.modifierRevision;
    this.cageEvaluation = cage;
    return cage;
  }

  /** Whether the name is still an untouched primitive label. */
  hasPrimitiveName(): boolean {
    if (this.primitive === 'imported' || this.primitive === 'reference') {
      return false;
    }
    const base = PRIMITIVE_LABELS[this.primitive];
    if (this.name === base) {
      return true;
    }
    const suffix = this.name.startsWith(`${base} `)
      ? this.name.slice(base.length + 1)
      : '';
    return /^[1-9][0-9]*$/.test(suffix);
  }

  /** First custom name derived from a primitive label and its numeric suffix. */
  customName(): string {
    const base = this.primitive === 'imported' || this.primitive === 'reference'
      ? ''
      : PRIMITIVE_LABELS[this.primitive];
    const suffix = base && this.name.startsWith(`${base} `)
      ? this.name.slice(base.length + 1)
      : '';
    return suffix ? `Custom ${suffix}` : 'Custom';
  }

  /** Commit a complete node transform, copying every vector. */
  setTransform(transform: NodeTransform): void {
    this.transform = {
      position: [
        transform.position[0],
        transform.position[1],
        transform.position[2]
      ],
      rotation: [
        transform.rotation[0],
        transform.rotation[1],
        transform.rotation[2]
      ],
      scale: [transform.scale[0], transform.scale[1], transform.scale[2]]
    };
  }
}

let idCounter = 0;

/** Generate a stable node id without adding a runtime dependency. */
export function createNodeId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  idCounter += 1;
  return `node-${idCounter}`;
}

/** Small immutable view of a node for the reactive UI snapshot. */
export interface NodeSummary {
  readonly id: string;
  readonly name: string;
  readonly primitive: PrimitiveKind;
  readonly visible: boolean;
  readonly parentId: string | null;
  readonly textureId: string | null;
  readonly doubleSided: boolean;
  readonly surfaceShading: SurfaceShading;
  readonly reference: ReferenceSettings | null;
  readonly rig: RigNodeSettings | null;
  readonly linked: boolean;
  readonly linkGroupSize: number;
}
