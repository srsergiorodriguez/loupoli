import {
  BufferGeometry,
  Group,
  LineBasicMaterial,
  LineSegments,
  type ColorRepresentation,
  Vector3
} from 'three';

/**
 * Viewport-only crosshair for the session custom transform pivot.
 *
 * The marker is always drawn in front of opaque geometry so the shoulder point
 * remains visible on the model. It is excluded from clean renders by the
 * viewport renderer.
 */
export class TransformPivotMarker {
  readonly group = new Group();
  private readonly geometry = new BufferGeometry();
  private readonly material: LineBasicMaterial;

  constructor(color: ColorRepresentation) {
    this.group.name = 'loupoli-custom-transform-pivot';
    this.group.visible = false;
    this.material = new LineBasicMaterial({
      fog: false,
      color,
      transparent: true,
      opacity: 0.95,
      depthTest: false,
      depthWrite: false,
      toneMapped: false
    });
    const arm = 0.16;
    const points: Vector3[] = [
      new Vector3(-arm, 0, 0),
      new Vector3(arm, 0, 0),
      new Vector3(0, -arm, 0),
      new Vector3(0, arm, 0),
      new Vector3(0, 0, -arm),
      new Vector3(0, 0, arm)
    ];
    const ringRadius = arm * 0.62;
    const ringSegments = 24;
    for (let index = 0; index < ringSegments; index += 1) {
      const start = (index / ringSegments) * Math.PI * 2;
      const end = ((index + 1) / ringSegments) * Math.PI * 2;
      points.push(
        new Vector3(
          Math.cos(start) * ringRadius,
          Math.sin(start) * ringRadius,
          0
        ),
        new Vector3(
          Math.cos(end) * ringRadius,
          Math.sin(end) * ringRadius,
          0
        )
      );
    }
    this.geometry.setFromPoints(points);
    const lines = new LineSegments(this.geometry, this.material);
    lines.renderOrder = 21;
    this.group.add(lines);
  }

  /** Show the marker at a world point, or hide it. */
  sync(point: Vector3 | null): void {
    this.group.visible = point !== null;
    if (point) {
      this.group.position.copy(point);
    }
  }

  /** Release all geometry and material resources. */
  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
    this.group.removeFromParent();
    this.group.clear();
  }
}
