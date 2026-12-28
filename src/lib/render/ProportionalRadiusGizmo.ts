import {
  Group,
  Quaternion,
  type ColorRepresentation,
  Vector3
} from 'three';
import { Line2 } from 'three/examples/jsm/lines/Line2.js';
import { LineGeometry } from 'three/examples/jsm/lines/LineGeometry.js';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';

/**
 * Camera-facing influence ring shown while proportional editing is active.
 *
 * The geometry is a unit circle in local XY; the group is positioned and
 * scaled to the world-space radius and faces the viewport camera. A Line2
 * material supplies the screen-space stroke width that native WebGL lines
 * cannot guarantee.
 */
export class ProportionalRadiusGizmo {
  readonly group = new Group();
  private readonly geometry = new LineGeometry();
  private readonly material: LineMaterial;

  constructor(color: ColorRepresentation) {
    this.group.name = 'loupoli-proportional-radius';
    this.group.visible = false;
    this.material = new LineMaterial({
      fog: false,
      color,
      linewidth: 3.5,
      worldUnits: false,
      transparent: true,
      opacity: 0.95,
      depthTest: false,
      depthWrite: false,
      toneMapped: false
    });
    const segments = 128;
    const points: number[] = [];
    for (let index = 0; index <= segments; index += 1) {
      const angle = (index / segments) * Math.PI * 2;
      points.push(Math.cos(angle), Math.sin(angle), 0);
    }
    this.geometry.setPositions(points);
    const ring = new Line2(this.geometry, this.material);
    ring.renderOrder = 17;
    this.group.add(ring);
  }

  /** Match the screen-space line width calculation to the CSS viewport. */
  setResolution(width: number, height: number): void {
    this.material.resolution.set(Math.max(1, width), Math.max(1, height));
  }

  /** Show the ring at a world-space center and radius, or hide it. */
  sync(center: Vector3 | null, radius: number): void {
    const visible =
      center !== null && Number.isFinite(radius) && radius > 0;
    this.group.visible = visible;
    if (!visible || !center) {
      return;
    }
    this.group.position.copy(center);
    this.group.scale.setScalar(radius);
  }

  /** Orient the local XY plane toward the viewport camera. */
  faceCamera(quaternion: Quaternion): void {
    this.group.quaternion.copy(quaternion);
  }

  /** Release all owned geometry and material resources. */
  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
    this.group.removeFromParent();
    this.group.clear();
  }
}
