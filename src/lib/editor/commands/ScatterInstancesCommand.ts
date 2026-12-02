import {
  Color,
  Euler,
  Matrix3,
  Matrix4,
  Quaternion,
  Vector3
} from 'three';
import type { HalfEdgeMesh } from '../../geometry/HalfEdgeMesh';
import { cloneModifiers } from '../../geometry/modifiers';
import {
  createNodeId,
  MeshNode,
  type NodeTransform
} from '../../scene/MeshNode';
import type { SceneDocument } from '../../scene/SceneDocument';
import type { JournalPatch } from '../../project/journal';
import type { EditorCommand } from './EditorCommand';

/** Maximum number of linked nodes one scatter command may create. */
export const MAX_SCATTER_INSTANCES = 64;

/** User-facing placement controls for one scatter operation. */
export interface ScatterOptions {
  readonly count: number;
  readonly seed: number;
  readonly minScale: number;
  readonly maxScale: number;
  readonly jitter: number;
  readonly randomRotation: boolean;
  readonly alignNormals: boolean;
  /** Target tint mixed from white; ignored when variation is zero. */
  readonly tintColor: string;
  /** 0–1 strength of the per-instance tint variation. */
  readonly colorVariation: number;
}

interface ScatterGroupPlan {
  readonly prototype: MeshNode;
  readonly groupId: string;
  readonly createdGroup: boolean;
}

interface ScatterPlacement {
  readonly prototype: MeshNode;
  readonly transform: NodeTransform;
}

const UP = new Vector3(0, 0, 1);

function cloneTransform(transform: NodeTransform): NodeTransform {
  return {
    position: [...transform.position],
    rotation: [...transform.rotation],
    scale: [...transform.scale]
  };
}

function makeRandom(seed: number): () => number {
  let state = (seed >>> 0) || 1;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

/** Area-weighted-ish vertex normals from the evaluated face normals. */
function vertexNormals(mesh: HalfEdgeMesh): Float32Array {
  const normals = new Float32Array(mesh.vertexCount * 3);
  for (let face = 0; face < mesh.faceCount; face += 1) {
    const start = mesh.faceHalfEdge[face];
    let half = start;
    let nx = 0;
    let ny = 0;
    let nz = 0;
    do {
      const next = mesh.heNext[half];
      const a = mesh.heOrigin[half];
      const b = mesh.heOrigin[next];
      const ax = mesh.positions[a * 3];
      const ay = mesh.positions[a * 3 + 1];
      const az = mesh.positions[a * 3 + 2];
      const bx = mesh.positions[b * 3];
      const by = mesh.positions[b * 3 + 1];
      const bz = mesh.positions[b * 3 + 2];
      nx += (ay - by) * (az + bz);
      ny += (az - bz) * (ax + bx);
      nz += (ax - bx) * (ay + by);
      half = next;
    } while (half !== start);
    const length = Math.hypot(nx, ny, nz);
    if (length < 1e-12) {
      continue;
    }
    nx /= length;
    ny /= length;
    nz /= length;
    half = start;
    do {
      const vertex = mesh.heOrigin[half];
      normals[vertex * 3] += nx;
      normals[vertex * 3 + 1] += ny;
      normals[vertex * 3 + 2] += nz;
      half = mesh.heNext[half];
    } while (half !== start);
  }
  for (let vertex = 0; vertex < mesh.vertexCount; vertex += 1) {
    const x = normals[vertex * 3];
    const y = normals[vertex * 3 + 1];
    const z = normals[vertex * 3 + 2];
    const length = Math.hypot(x, y, z);
    if (length < 1e-12) {
      normals[vertex * 3] = 0;
      normals[vertex * 3 + 1] = 0;
      normals[vertex * 3 + 2] = 1;
    } else {
      normals[vertex * 3] = x / length;
      normals[vertex * 3 + 1] = y / length;
      normals[vertex * 3 + 2] = z / length;
    }
  }
  return normals;
}

function tangentBasis(normal: Vector3): [Vector3, Vector3] {
  const axis =
    Math.abs(normal.z) < 0.9 ? new Vector3(0, 0, 1) : new Vector3(1, 0, 0);
  const tangent = new Vector3().crossVectors(axis, normal).normalize();
  const bitangent = new Vector3().crossVectors(normal, tangent).normalize();
  return [tangent, bitangent];
}

function uniqueName(
  base: string,
  used: Set<string>,
  document: SceneDocument
): string {
  let name = document.uniqueNodeName(base);
  let suffix = 2;
  while (used.has(name)) {
    name = document.uniqueNodeName(`${base} ${suffix}`);
    suffix += 1;
  }
  used.add(name);
  return name;
}

/** Scatter linked copies of one or more prototypes over evaluated emitter vertices. */
export class ScatterInstancesCommand implements EditorCommand {
  readonly label: string;
  readonly estimatedBytes: number;
  readonly nodes: readonly MeshNode[];
  private readonly groupPlans: readonly ScatterGroupPlan[];
  private readonly sourceById = new Map<string, string>();

  constructor(
    private readonly document: SceneDocument,
    emitter: MeshNode,
    prototypes: readonly MeshNode[],
    options: ScatterOptions
  ) {
    if (emitter.reference) {
      throw new Error('Reference images cannot be scatter emitters.');
    }
    const uniquePrototypes = [...new Set(prototypes)].filter(
      (node) => node !== emitter && !node.reference
    );
    if (uniquePrototypes.length === 0) {
      throw new Error('Choose at least one prototype object.');
    }
    for (const prototype of uniquePrototypes) {
      if (prototype.shapeKeys.length > 0 || prototype.motionTracked) {
        throw new Error(
          `Remove shape keys and Mesh Motion from “${prototype.name}” before scattering it.`
        );
      }
    }

    const count = Math.min(
      MAX_SCATTER_INSTANCES,
      Math.max(1, Math.round(options.count))
    );
    const seed = Math.max(
      0,
      Math.min(0x7fffffff, Math.round(options.seed))
    );
    const minScale = Math.max(0.01, Math.min(100, options.minScale));
    const maxScale = Math.max(minScale, Math.min(100, options.maxScale));
    const jitter = Math.max(0, Math.min(10, options.jitter));
    const colorVariation = Math.max(0, Math.min(1, options.colorVariation));
    const tintColor = /^#[0-9a-fA-F]{6}$/.test(options.tintColor)
      ? options.tintColor
      : '#ffffff';
    const white = new Color('#ffffff');
    const tint = new Color(tintColor);
    const tintPalette = Array.from({ length: 5 }, (_, index) =>
      '#' +
      white
        .clone()
        .lerp(tint, colorVariation * (index / 4))
        .getHexString()
    );
    const batchPrefix = `scatter-${createNodeId()}`;
    const random = makeRandom(seed);
    const evaluated = emitter.getEvaluatedMesh().mesh;
    const countAvailable = evaluated.vertexCount;
    if (countAvailable < 1) {
      throw new Error('The emitter has no vertices.');
    }

    const indices = Array.from(
      { length: countAvailable },
      (_, vertex) => vertex
    );
    if (count < countAvailable) {
      for (let index = indices.length - 1; index > 0; index -= 1) {
        const swap = Math.floor(random() * (index + 1));
        [indices[index], indices[swap]] = [indices[swap], indices[index]];
      }
      indices.length = count;
    }

    const emitterRotation = new Quaternion().setFromEuler(
      new Euler(
        emitter.transform.rotation[0],
        emitter.transform.rotation[1],
        emitter.transform.rotation[2],
        'XYZ'
      )
    );
    const emitterMatrix = new Matrix4().compose(
      new Vector3(...emitter.transform.position),
      emitterRotation,
      new Vector3(...emitter.transform.scale)
    );
    const normalMatrix = new Matrix3().getNormalMatrix(emitterMatrix);
    const normals = vertexNormals(evaluated);
    const groupPlans: ScatterGroupPlan[] = uniquePrototypes.map((prototype) => ({
      prototype,
      groupId: prototype.linkGroupId ?? `linked-${createNodeId()}`,
      createdGroup: prototype.linkGroupId === null
    }));
    const groupFor = new Map(
      groupPlans.map((plan) => [plan.prototype.id, plan])
    );
    const used = new Set(document.nodes.map((node) => node.name));
    const nodes: MeshNode[] = [];
    const placements: ScatterPlacement[] = [];

    for (const index of indices) {
      const prototype =
        uniquePrototypes[Math.floor(random() * uniquePrototypes.length)];
      const plan = groupFor.get(prototype.id);
      if (!plan) {
        continue;
      }
      const vertex = new Vector3(
        evaluated.positions[index * 3],
        evaluated.positions[index * 3 + 1],
        evaluated.positions[index * 3 + 2]
      ).applyMatrix4(emitterMatrix);
      const normal = new Vector3(
        normals[index * 3],
        normals[index * 3 + 1],
        normals[index * 3 + 2]
      ).applyMatrix3(normalMatrix);
      if (normal.lengthSq() < 1e-12) {
        normal.set(0, 0, 1);
      } else {
        normal.normalize();
      }
      const [tangent, bitangent] = tangentBasis(normal);
      if (jitter > 0) {
        const angle = random() * Math.PI * 2;
        const radius = Math.sqrt(random()) * jitter;
        vertex.addScaledVector(tangent, Math.cos(angle) * radius);
        vertex.addScaledVector(bitangent, Math.sin(angle) * radius);
      }
      const yaw = options.randomRotation ? random() * Math.PI * 2 : 0;
      const rotation = new Quaternion();
      if (options.alignNormals) {
        rotation.setFromUnitVectors(UP, normal);
        rotation.premultiply(
          new Quaternion().setFromAxisAngle(normal, yaw)
        );
      } else {
        rotation.setFromAxisAngle(UP, yaw);
      }
      const euler = new Euler().setFromQuaternion(rotation, 'XYZ');
      const scale = minScale + random() * (maxScale - minScale);
      placements.push({
        prototype,
        transform: {
          position: [vertex.x, vertex.y, vertex.z],
          rotation: [euler.x, euler.y, euler.z],
          scale: [scale, scale, scale]
        }
      });
    }

    for (const placement of placements) {
      const plan = groupFor.get(placement.prototype.id);
      if (!plan) {
        continue;
      }
      const node = new MeshNode(
        placement.prototype.mesh,
        placement.prototype.primitive,
        uniqueName(`${placement.prototype.name} scatter`, used, document),
        createNodeId(),
        placement.prototype.textureId,
        placement.prototype.materialPalette
      );
      // Scatter output stays visible even when its prototype is hidden.
      node.visible = true;
      node.doubleSided = placement.prototype.doubleSided;
      node.parentId = emitter.parentId;
      node.transform = cloneTransform(placement.transform);
      node.setModifiers(cloneModifiers(placement.prototype.modifiers));
      node.linkGroupId = plan.groupId;
      node.scatterBatchId = `${batchPrefix}-${plan.groupId}`;
      node.instanceColor =
        colorVariation > 0
          ? tintPalette[Math.floor(random() * tintPalette.length)]
          : '#ffffff';
      this.sourceById.set(node.id, placement.prototype.id);
      nodes.push(node);
    }

    this.nodes = nodes;
    this.groupPlans = groupPlans;
    this.label = `Scatter ${nodes.length} linked copies`;
    this.estimatedBytes = nodes.length * 640;
  }

  execute(): void {
    for (const plan of this.groupPlans) {
      if (plan.createdGroup) {
        plan.prototype.linkGroupId = plan.groupId;
      }
    }
    for (const node of this.nodes) {
      this.document.insertNode(node);
    }
  }

  undo(): void {
    for (let index = this.nodes.length - 1; index >= 0; index -= 1) {
      this.document.removeNode(this.nodes[index].id);
    }
    for (const plan of this.groupPlans) {
      if (plan.createdGroup) {
        plan.prototype.linkGroupId = null;
      }
    }
  }

  journalPatch(
    direction: 'forward' | 'backward'
  ): readonly JournalPatch[] {
    if (direction === 'forward') {
      const patches: JournalPatch[] = [];
      for (const plan of this.groupPlans) {
        if (plan.createdGroup) {
          patches.push({
            type: 'set-node-link-group',
            nodeId: plan.prototype.id,
            linkGroupId: plan.groupId
          });
        }
      }
      for (const node of this.nodes) {
        const sourceId = this.sourceById.get(node.id);
        if (sourceId === undefined) {
          continue;
        }
        patches.push({
          type: 'insert-linked-node',
          index: this.document.nodes.indexOf(node),
          nodeId: node.id,
          sourceId,
          name: node.name,
          linkGroupId: node.linkGroupId ?? '',
          visible: node.visible,
          doubleSided: node.doubleSided,
          parentId: node.parentId,
          textureId: node.textureId,
          textureOwned: node.textureOwned,
          materialPalette: [...node.materialPalette],
          scatterBatchId: node.scatterBatchId,
          instanceColor: node.instanceColor,
          modifiers: cloneModifiers(node.modifiers),
          transform: cloneTransform(node.transform)
        });
      }
      return patches;
    }
    const patches: JournalPatch[] = [];
    for (let index = this.nodes.length - 1; index >= 0; index -= 1) {
      patches.push({ type: 'remove-node', nodeId: this.nodes[index].id });
    }
    for (const plan of this.groupPlans) {
      if (plan.createdGroup) {
        patches.push({
          type: 'set-node-link-group',
          nodeId: plan.prototype.id,
          linkGroupId: null
        });
      }
    }
    return patches;
  }
}
