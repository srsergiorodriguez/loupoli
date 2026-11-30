import {
  BufferGeometry,
  Group,
  Line,
  LineBasicMaterial,
  LineLoop,
  Mesh,
  MeshBasicMaterial,
  SphereGeometry,
  Vector3
} from 'three';
import type { Vec3 } from '../geometry/HalfEdgeMesh';

/** Orbit path shown while a camera-orbit modulator is active in Render. */
export interface CameraOrbitGuide {
  readonly pivot: Vec3;
  readonly radius: number;
  readonly height: number;
}

/**
 * Viewport-only camera orbit path and pivot marker.
 *
 * The ring is drawn in the XY plane at the orbit height. It is deliberately
 * editor-only, unlit, depth-independent, and never part of a render capture.
 */
export class CameraOrbitGizmo {
  readonly group = new Group();
  private readonly ring: LineLoop;
  private readonly ringGeometry = new BufferGeometry();
  private readonly ringMaterial = new LineBasicMaterial({
    fog: false,
    color: '#5c9bd6',
    transparent: true,
    opacity: 0.8,
    depthTest: false,
    depthWrite: false,
    toneMapped: false
  });
  private readonly stem: Line;
  private readonly stemGeometry = new BufferGeometry();
  private readonly stemMaterial = new LineBasicMaterial({
    fog: false,
    color: '#8f938e',
    transparent: true,
    opacity: 0.65,
    depthTest: false,
    depthWrite: false,
    toneMapped: false
  });
  private readonly pivot: Mesh;
  private readonly pivotGeometry = new SphereGeometry(0.16, 12, 8);
  private readonly pivotMaterial = new MeshBasicMaterial({
    fog: false,
    color: '#c8f078',
    transparent: true,
    opacity: 0.95,
    depthTest: false,
    depthWrite: false,
    toneMapped: false
  });

  constructor() {
    this.group.name = 'loupoli-camera-orbit';
    this.group.visible = false;
    this.ring = new LineLoop(this.ringGeometry, this.ringMaterial);
    this.ring.renderOrder = 18;
    this.pivot = new Mesh(this.pivotGeometry, this.pivotMaterial);
    this.pivot.renderOrder = 20;
    this.stem = new Line(this.stemGeometry, this.stemMaterial);
    this.stem.renderOrder = 18;
    this.group.add(this.ring, this.stem, this.pivot);
  }

  /** Show or hide the orbit ring for the active camera. */
  sync(guide: CameraOrbitGuide | null): void {
    this.group.visible = guide !== null;
    if (!guide) {
      return;
    }
    const radius = Math.max(0.01, guide.radius);
    const center = new Vector3(
      guide.pivot[0],
      guide.pivot[1],
      guide.pivot[2] + guide.height
    );
    const points: Vector3[] = [];
    for (let index = 0; index < 64; index += 1) {
      const angle = (index / 64) * Math.PI * 2;
      points.push(
        center.clone().add(
          new Vector3(Math.cos(angle) * radius, Math.sin(angle) * radius, 0)
        )
      );
    }
    const start = points[0].clone();
    this.ringGeometry.setFromPoints(points);
    this.stemGeometry.setFromPoints([
      new Vector3(guide.pivot[0], guide.pivot[1], guide.pivot[2]),
      start
    ]);
    this.pivot.position.set(guide.pivot[0], guide.pivot[1], guide.pivot[2]);
  }

  /** Release all geometry and materials. */
  dispose(): void {
    this.group.removeFromParent();
    this.ringGeometry.dispose();
    this.ringMaterial.dispose();
    this.stemGeometry.dispose();
    this.stemMaterial.dispose();
    this.pivotGeometry.dispose();
    this.pivotMaterial.dispose();
    this.group.clear();
  }
}
