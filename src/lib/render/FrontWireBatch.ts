import {
  BufferAttribute,
  BufferGeometry,
  CylinderGeometry,
  DynamicDrawUsage,
  Group,
  InstancedMesh,
  LineSegments,
  Matrix4,
  Quaternion,
  Vector3,
  type LineBasicMaterial,
  type MeshBasicMaterial
} from 'three';

const Y_AXIS = new Vector3(0, 1, 0);
const MIN_EDGE_CAPACITY = 16;

/** Destination for camera-facing wire edges expressed in node-local space. */
export interface FrontWireTarget {
  /**
   * Add one front-facing edge. `matrixWorld` carries the node's transform, so
   * line endpoints and the derived tube instance stay in world space.
   */
  addEdge(
    start: Vector3,
    end: Vector3,
    radius: number,
    matrixWorld: Matrix4
  ): void;
}

/** Build an empty line geometry with capacity for `edgeCapacity` segments. */
function createLineGeometry(positions: Float32Array): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute(
    'position',
    new BufferAttribute(positions, 3).setUsage(DynamicDrawUsage)
  );
  geometry.setDrawRange(0, 0);
  return geometry;
}

/**
 * One-draw-call front-wire overlay for every visible scene object.
 *
 * Texture + Wire used to own a line and an instanced tube mesh per node. This
 * batch merges those camera-facing subsets into one line set and one instanced
 * tube mesh. Node views still compute the front-facing subset because that
 * decision depends on the DCEL topology and the camera.
 */
export class FrontWireBatch implements FrontWireTarget {
  readonly group = new Group();
  private readonly tubeMaterial: MeshBasicMaterial;
  private readonly tubeGeometry = new CylinderGeometry(1, 1, 1, 6, 1, false);
  private linePositions: Float32Array;
  private lineGeometry: BufferGeometry;
  private readonly lineSegments: LineSegments;
  private tubeMesh: InstancedMesh;
  private capacity = MIN_EDGE_CAPACITY;
  private edgeTotal = 0;
  private readonly edgeDirection = new Vector3();
  private readonly edgePosition = new Vector3();
  private readonly edgeQuaternion = new Quaternion();
  private readonly edgeScale = new Vector3();
  private readonly edgeMatrix = new Matrix4();
  private readonly worldStart = new Vector3();
  private readonly worldEnd = new Vector3();

  constructor(
    lineMaterial: LineBasicMaterial,
    tubeMaterial: MeshBasicMaterial
  ) {
    this.tubeMaterial = tubeMaterial;
    this.group.name = 'loupoli-front-wire-batch';
    this.group.visible = false;

    this.linePositions = new Float32Array(this.capacity * 6);
    this.lineGeometry = createLineGeometry(this.linePositions);
    this.lineSegments = new LineSegments(this.lineGeometry, lineMaterial);
    this.lineSegments.name = 'loupoli-front-wire';
    this.lineSegments.frustumCulled = false;
    this.lineSegments.renderOrder = 1;

    this.tubeMesh = this.createTubeMesh(this.capacity);
    this.group.add(this.lineSegments, this.tubeMesh);
  }

  /** Number of edges appended during the last completed batch. */
  get edgeCount(): number {
    return this.edgeTotal;
  }

  /** Start receiving a new camera frame, reserving room for `edgeBudget`. */
  begin(edgeBudget: number): void {
    this.edgeTotal = 0;
    this.ensureCapacity(edgeBudget);
    this.lineGeometry.setDrawRange(0, 0);
    this.tubeMesh.count = 0;
  }

  /** Add one line/tube pair to the current batch. */
  addEdge(
    start: Vector3,
    end: Vector3,
    radius: number,
    matrixWorld: Matrix4
  ): void {
    if (this.edgeTotal >= this.capacity) {
      this.ensureCapacity(this.edgeTotal + 1);
    }

    this.worldStart.copy(start).applyMatrix4(matrixWorld);
    this.worldEnd.copy(end).applyMatrix4(matrixWorld);
    const offset = this.edgeTotal * 6;
    this.linePositions[offset] = this.worldStart.x;
    this.linePositions[offset + 1] = this.worldStart.y;
    this.linePositions[offset + 2] = this.worldStart.z;
    this.linePositions[offset + 3] = this.worldEnd.x;
    this.linePositions[offset + 4] = this.worldEnd.y;
    this.linePositions[offset + 5] = this.worldEnd.z;

    this.edgeDirection.copy(end).sub(start);
    const length = this.edgeDirection.length();
    if (length <= Number.EPSILON) {
      this.edgeMatrix.makeScale(0, 0, 0);
    } else {
      this.edgeDirection.normalize();
      this.edgePosition.copy(start).add(end).multiplyScalar(0.5);
      this.edgeQuaternion.setFromUnitVectors(Y_AXIS, this.edgeDirection);
      this.edgeScale.set(radius, length, radius);
      this.edgeMatrix.compose(
        this.edgePosition,
        this.edgeQuaternion,
        this.edgeScale
      );
    }
    this.edgeMatrix.premultiply(matrixWorld);
    this.edgeMatrix.toArray(
      this.tubeMesh.instanceMatrix.array as Float32Array,
      this.edgeTotal * 16
    );
    this.edgeTotal += 1;
  }

  /** Upload the assembled frame and expose the used ranges. */
  end(): void {
    this.lineGeometry.setDrawRange(0, this.edgeTotal * 2);
    const position = this.lineGeometry.getAttribute(
      'position'
    ) as BufferAttribute;
    if (position) {
      position.needsUpdate = true;
    }
    this.tubeMesh.count = this.edgeTotal;
    this.tubeMesh.instanceMatrix.needsUpdate = true;
  }

  /** Release every GPU resource owned by the batch. */
  dispose(): void {
    this.group.removeFromParent();
    this.lineGeometry.dispose();
    this.tubeMesh.dispose();
    this.tubeGeometry.dispose();
  }

  private createTubeMesh(capacity: number): InstancedMesh {
    const mesh = new InstancedMesh(
      this.tubeGeometry,
      this.tubeMaterial,
      capacity
    );
    mesh.name = 'loupoli-front-wire-tubes';
    mesh.frustumCulled = false;
    mesh.renderOrder = 2;
    mesh.count = 0;
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    return mesh;
  }

  private ensureCapacity(required: number): void {
    if (required <= this.capacity) {
      return;
    }
    let next = this.capacity;
    while (next < required) {
      next *= 2;
    }
    const nextPositions = new Float32Array(next * 6);
    if (this.edgeTotal > 0) {
      nextPositions.set(this.linePositions.subarray(0, this.edgeTotal * 6));
    }
    const nextGeometry = createLineGeometry(nextPositions);
    this.lineGeometry.dispose();
    this.lineGeometry = nextGeometry;
    this.lineSegments.geometry = nextGeometry;
    this.linePositions = nextPositions;

    const previousTubeMesh = this.tubeMesh;
    const nextTubeMesh = this.createTubeMesh(next);
    if (this.edgeTotal > 0) {
      const previousMatrices = previousTubeMesh.instanceMatrix
        .array as Float32Array;
      (nextTubeMesh.instanceMatrix.array as Float32Array).set(
        previousMatrices.subarray(0, this.edgeTotal * 16),
        0
      );
    }
    this.group.remove(previousTubeMesh);
    previousTubeMesh.dispose();
    this.tubeMesh = nextTubeMesh;
    this.group.add(nextTubeMesh);
    this.capacity = next;
  }
}
