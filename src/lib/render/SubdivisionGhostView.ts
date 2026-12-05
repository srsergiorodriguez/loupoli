import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshLambertMaterial,
  Vector3,
  type Camera
} from 'three';
import type { HalfEdgeMesh } from '../geometry/HalfEdgeMesh';

const WIRE_COLOR = '#6b7468';
const SILHOUETTE_COLOR = '#424942';

/**
 * Render-only preview of a subdivided result.
 *
 * The ghost is deliberately not a `MeshNodeView`: it has no picking, surface,
 * outline, or selection resources. It exists so the editable cage can remain
 * the authoritative viewport representation while the smooth result stays
 * visible as an x-ray wire with a camera-dependent silhouette.
 */
export class SubdivisionGhostView {
  readonly group = new Group();
  private readonly wireSegments: LineSegments;
  private readonly silhouetteSegments: LineSegments;
  private readonly surface: Mesh | null;
  private readonly surfaceGeometry: BufferGeometry | null;
  private readonly surfaceMaterial: MeshLambertMaterial | null;
  private readonly wireGeometry = new BufferGeometry();
  private readonly silhouetteGeometry = new BufferGeometry();
  private readonly wirePositions: Float32Array;
  private readonly silhouettePositions: Float32Array;
  private readonly faceNormals: Float32Array;
  private readonly faceCentroids: Float32Array;
  private readonly edgeFaces: Int32Array;
  readonly mesh: HalfEdgeMesh;
  private readonly cameraLocal = new Vector3();
  private silhouetteCount = 0;

  constructor(mesh: HalfEdgeMesh, levels = 1, showSurface = false) {
    this.mesh = mesh;
    this.group.name = 'loupoli-subdivision-ghost';

    this.wirePositions = new Float32Array(mesh.edgeCount * 6);
    mesh.writeEdgePositions(this.wirePositions);
    this.wireGeometry.setAttribute(
      'position',
      new BufferAttribute(this.wirePositions, 3)
    );
    this.wireGeometry.setDrawRange(0, mesh.edgeCount * 2);

    this.silhouettePositions = new Float32Array(mesh.edgeCount * 6);
    this.silhouetteGeometry.setAttribute(
      'position',
      new BufferAttribute(this.silhouettePositions, 3)
    );
    this.silhouetteGeometry.setDrawRange(0, 0);

    this.faceNormals = new Float32Array(mesh.faceCount * 3);
    this.faceCentroids = new Float32Array(mesh.faceCount * 3);
    for (let face = 0; face < mesh.faceCount; face += 1) {
      const normal = mesh.computeFaceNormal(face);
      const offset = face * 3;
      this.faceNormals[offset] = normal[0];
      this.faceNormals[offset + 1] = normal[1];
      this.faceNormals[offset + 2] = normal[2];
      const vertices = mesh.getFaceVertices(face);
      let x = 0;
      let y = 0;
      let z = 0;
      for (const vertex of vertices) {
        const position = mesh.getVertexPosition(vertex);
        x += position[0];
        y += position[1];
        z += position[2];
      }
      const scale = 1 / Math.max(1, vertices.length);
      this.faceCentroids[offset] = x * scale;
      this.faceCentroids[offset + 1] = y * scale;
      this.faceCentroids[offset + 2] = z * scale;
    }

    this.edgeFaces = new Int32Array(mesh.edgeCount * 2).fill(-1);
    for (let halfEdge = 0; halfEdge < mesh.halfEdgeCount; halfEdge += 1) {
      const face = mesh.heFace[halfEdge];
      if (face < 0) {
        continue;
      }
      const edge = mesh.heEdge[halfEdge];
      const slot = edge * 2;
      if (this.edgeFaces[slot] < 0) {
        this.edgeFaces[slot] = face;
      } else if (this.edgeFaces[slot + 1] < 0 && this.edgeFaces[slot] !== face) {
        this.edgeFaces[slot + 1] = face;
      }
    }

    const wireMaterial = new LineBasicMaterial({
      color: WIRE_COLOR,
      transparent: true,
      opacity: levels >= 2 ? 0.26 : 0.30,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
      fog: false
    });
    const silhouetteMaterial = new LineBasicMaterial({
      color: SILHOUETTE_COLOR,
      transparent: true,
      opacity: levels >= 2 ? 0.65 : 0.68,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
      fog: false
    });
    this.surfaceGeometry = showSurface
      ? SubdivisionGhostView.buildSurfaceGeometry(mesh)
      : null;
    this.surfaceMaterial = showSurface
      ? new MeshLambertMaterial({
          color: '#565e55',
          transparent: true,
          opacity: 0.22,
          depthWrite: false,
          side: DoubleSide,
          toneMapped: false,
          fog: false
        })
      : null;
    this.surface =
      this.surfaceGeometry && this.surfaceMaterial
        ? new Mesh(this.surfaceGeometry, this.surfaceMaterial)
        : null;
    if (this.surface) {
      this.surface.name = 'loupoli-subdivision-ghost-surface';
      this.surface.renderOrder = 0.5;
      this.surface.frustumCulled = false;
      this.group.add(this.surface);
    }
    this.wireSegments = new LineSegments(this.wireGeometry, wireMaterial);
    this.wireSegments.name = 'loupoli-subdivision-ghost-wire';
    this.wireSegments.renderOrder = 1.5;
    this.wireSegments.frustumCulled = false;
    this.silhouetteSegments = new LineSegments(
      this.silhouetteGeometry,
      silhouetteMaterial
    );
    this.silhouetteSegments.name = 'loupoli-subdivision-ghost-silhouette';
    this.silhouetteSegments.renderOrder = 1.8;
    this.silhouetteSegments.frustumCulled = false;
    this.group.add(this.wireSegments, this.silhouetteSegments);
  }

  /** Build a muted triangle surface so Mirror/Array output stays readable. */
  private static buildSurfaceGeometry(mesh: HalfEdgeMesh): BufferGeometry {
    const positions: number[] = [];
    for (let face = 0; face < mesh.faceCount; face += 1) {
      const vertices = mesh.getFaceVertices(face);
      for (let index = 1; index + 1 < vertices.length; index += 1) {
        for (const vertex of [vertices[0], vertices[index], vertices[index + 1]]) {
          const offset = vertex * 3;
          positions.push(
            mesh.positions[offset],
            mesh.positions[offset + 1],
            mesh.positions[offset + 2]
          );
        }
      }
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
    geometry.computeVertexNormals();
    return geometry;
  }

  /** Update the camera-facing silhouette edges for the current view. */
  updateSilhouette(camera: Camera): void {
    this.group.updateWorldMatrix(true, false);
    this.cameraLocal.setFromMatrixPosition(camera.matrixWorld);
    this.group.worldToLocal(this.cameraLocal);
    const positions = this.mesh.positions;
    const faceNormals = this.faceNormals;
    const faceCentroids = this.faceCentroids;
    let cursor = 0;
    const cameraLocal = this.cameraLocal;
    const faceFront = (face: number): boolean => {
      const offset = face * 3;
      return (
        faceNormals[offset] *
          (cameraLocal.x - faceCentroids[offset]) +
          faceNormals[offset + 1] *
            (cameraLocal.y - faceCentroids[offset + 1]) +
          faceNormals[offset + 2] *
            (cameraLocal.z - faceCentroids[offset + 2]) >
        0
      );
    };
    for (let edge = 0; edge < this.mesh.edgeCount; edge += 1) {
      const faceA = this.edgeFaces[edge * 2];
      const faceB = this.edgeFaces[edge * 2 + 1];
      let visible = faceA < 0 || faceB < 0;
      if (!visible && faceA >= 0 && faceB >= 0) {
        visible = faceFront(faceA) !== faceFront(faceB);
      }
      if (!visible) {
        continue;
      }
      const halfEdge = this.mesh.edgeHalfEdge[edge];
      const from = this.mesh.heOrigin[halfEdge] * 3;
      const to =
        this.mesh.heOrigin[this.mesh.heNext[halfEdge]] * 3;
      this.silhouettePositions[cursor] = positions[from];
      this.silhouettePositions[cursor + 1] = positions[from + 1];
      this.silhouettePositions[cursor + 2] = positions[from + 2];
      this.silhouettePositions[cursor + 3] = positions[to];
      this.silhouettePositions[cursor + 4] = positions[to + 1];
      this.silhouettePositions[cursor + 5] = positions[to + 2];
      cursor += 6;
    }
    if (this.silhouetteCount === 0 && cursor === 0) {
      return;
    }
    this.silhouetteCount = cursor / 6;
    this.silhouetteGeometry.setDrawRange(0, this.silhouetteCount * 2);
    this.silhouetteGeometry.getAttribute('position').needsUpdate = true;
  }

  /** Release all GPU resources owned by the ghost. */
  dispose(): void {
    this.group.removeFromParent();
    this.wireGeometry.dispose();
    this.silhouetteGeometry.dispose();
    this.surfaceGeometry?.dispose();
    this.surfaceMaterial?.dispose();
    (this.wireSegments.material as LineBasicMaterial).dispose();
    (this.silhouetteSegments.material as LineBasicMaterial).dispose();
  }

}
