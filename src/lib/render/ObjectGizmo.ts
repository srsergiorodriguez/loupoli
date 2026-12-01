import {
  BoxGeometry,
  ConeGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  Quaternion,
  RingGeometry,
  SphereGeometry,
  TorusGeometry,
  Vector3,
  type Raycaster
} from 'three';
import type { Theme } from '../../design/theme';
import type { TransformMode } from '../editor/types';
import {
  GIZMO_AXES,
  GIZMO_AXIS_VECTORS,
  type GizmoAxis,
  type GizmoHandle
} from './gizmoMath';

/** Transform tools that display handles (select is handled separately). */
export type GizmoMode = Exclude<TransformMode, 'select'>;

/** A picked gizmo handle. */
export interface GizmoHit {
  readonly mode: GizmoMode;
  readonly axis: GizmoHandle;
}

const Y_AXIS = new Vector3(0, 1, 0);
const Z_AXIS = new Vector3(0, 0, 1);

/**
 * Object-space translate, rotate, and scale handles drawn in screen-constant
 * size. The gizmo never owns document state; it only reports hits and is
 * positioned by the renderer from the active node's world transform.
 */
export class ObjectGizmo {
  readonly group = new Group();

  private readonly modeGroups: Record<GizmoMode, Group> = {
    translate: new Group(),
    rotate: new Group(),
    scale: new Group()
  };
  private readonly materials: Record<GizmoAxis, MeshBasicMaterial>;
  private readonly hitMaterial: MeshBasicMaterial;

  private readonly shaftGeometry = new CylinderGeometry(0.012, 0.012, 0.8, 8);
  private readonly coneGeometry = new ConeGeometry(0.055, 0.16, 10);
  private readonly boxGeometry = new BoxGeometry(0.11, 0.11, 0.11);
  private readonly ringGeometry = new TorusGeometry(0.8, 0.014, 6, 48);
  private readonly hitCylinderGeometry = new CylinderGeometry(0.13, 0.13, 1, 8);
  private readonly hitRingGeometry = new TorusGeometry(0.8, 0.12, 6, 32);
  private readonly centerGeometry = new SphereGeometry(0.1, 14, 10);
  private readonly centerHitGeometry = new SphereGeometry(0.17, 10, 8);
  private readonly scaleCenterOuterGeometry = new TorusGeometry(
    0.17,
    0.014,
    6,
    36
  );
  private readonly scaleCenterInnerGeometry = new TorusGeometry(
    0.105,
    0.01,
    6,
    36
  );
  private readonly scaleCenterHitGeometry = new RingGeometry(0.06, 0.26, 32);
  private readonly centerGroups: Record<'translate' | 'scale', Group> = {
    translate: new Group(),
    scale: new Group()
  };
  private readonly centerMaterial: MeshBasicMaterial;
  private readonly centerHitMaterial: MeshBasicMaterial;
  private readonly centerVisible: Record<'translate' | 'scale', boolean> = {
    translate: false,
    scale: false
  };

  private mode: TransformMode = 'select';

  constructor(theme: Theme) {
    this.group.name = 'loupoli-transform-gizmo';
    this.materials = {
      x: axisMaterial(theme.axisX.color.getHex()),
      y: axisMaterial(theme.axisY.color.getHex()),
      z: axisMaterial(theme.axisZ.color.getHex())
    };
    this.hitMaterial = new MeshBasicMaterial({
      fog: false,
      colorWrite: false,
      depthWrite: false,
      depthTest: false,
      transparent: false
    });
    this.centerMaterial = new MeshBasicMaterial({
      fog: false,
      name: 'loupoli-gizmo-center',
      color: theme.vertexHandle.color,
      depthTest: false,
      depthWrite: false,
      toneMapped: false
    });
    this.centerHitMaterial = new MeshBasicMaterial({
      fog: false,
      colorWrite: false,
      depthWrite: false,
      depthTest: false
    });

    for (const mode of ['translate', 'rotate', 'scale'] as const) {
      const modeGroup = this.modeGroups[mode];
      modeGroup.name = `loupoli-gizmo-${mode}`;
      modeGroup.visible = false;
      this.group.add(modeGroup);
    }

    this.buildTranslateCenter();
    this.buildScaleCenter();
    this.buildTranslate();
    this.buildRotate();
    this.buildScale();
    this.group.visible = false;
  }

  /** Show the handles for one transform tool. */
  setMode(mode: TransformMode): void {
    this.mode = mode;
    this.group.visible = mode !== 'select';
    for (const key of ['translate', 'rotate', 'scale'] as const) {
      this.modeGroups[key].visible = key === mode;
    }
    this.syncCenterVisibility();
  }

  /**
   * Toggle the screen-facing center handles.
   *
   * Translation keeps its center handle for element selections only; uniform
   * scale is useful for objects/groups too, so its circle is always available
   * while the Scale tool is active.
   */
  setCenterHandles(translate: boolean, scale: boolean): void {
    this.centerVisible.translate = translate;
    this.centerVisible.scale = scale;
    this.syncCenterVisibility();
  }

  /** Position the gizmo at the active object's world frame. */
  update(
    origin: Vector3,
    quaternion: Quaternion,
    size: number,
    cameraQuaternion?: Quaternion
  ): void {
    this.group.position.copy(origin);
    this.group.quaternion.copy(quaternion);
    this.group.scale.setScalar(size);
    if (cameraQuaternion) {
      // The uniform-scale rings are billboarded so they read as circles from
      // any camera angle instead of collapsing into ellipses edge-on.
      this.centerGroups.scale.quaternion
        .copy(quaternion)
        .invert()
        .multiply(cameraQuaternion);
    }
    this.group.updateMatrixWorld(true);
  }

  /** Pick a visible handle under the current ray. */
  pick(raycaster: Raycaster): GizmoHit | null {
    if (this.mode === 'select') {
      return null;
    }
    this.group.updateMatrixWorld(true);
    const intersections = raycaster.intersectObject(this.group, true);
    // The center handle overlaps the axis hit volumes near the pivot. Give it
    // priority when its ring actually intersects, so dragging the uniform-scale
    // circle cannot accidentally grab an axis shaft.
    for (const intersection of intersections) {
      const data = intersection.object.userData as {
        gizmoMode?: GizmoMode;
        gizmoAxis?: GizmoHandle;
      };
      if (
        data.gizmoMode === this.mode &&
        data.gizmoAxis === 'view' &&
        this.centerVisible[data.gizmoMode as 'translate' | 'scale']
      ) {
        return { mode: data.gizmoMode, axis: 'view' };
      }
    }
    for (const intersection of intersections) {
      const data = intersection.object.userData as {
        gizmoMode?: GizmoMode;
        gizmoAxis?: GizmoHandle;
      };
      if (
        data.gizmoMode === this.mode &&
        data.gizmoAxis &&
        data.gizmoAxis !== 'view' &&
        GIZMO_AXES.includes(data.gizmoAxis as GizmoAxis)
      ) {
        return { mode: data.gizmoMode, axis: data.gizmoAxis };
      }
    }
    return null;
  }

  /** Release all gizmo-owned GPU resources. */
  dispose(): void {
    this.group.removeFromParent();
    this.group.clear();
    this.shaftGeometry.dispose();
    this.coneGeometry.dispose();
    this.boxGeometry.dispose();
    this.ringGeometry.dispose();
    this.hitCylinderGeometry.dispose();
    this.hitRingGeometry.dispose();
    this.centerGeometry.dispose();
    this.centerHitGeometry.dispose();
    this.scaleCenterOuterGeometry.dispose();
    this.scaleCenterInnerGeometry.dispose();
    this.scaleCenterHitGeometry.dispose();
    this.hitMaterial.dispose();
    this.centerMaterial.dispose();
    this.centerHitMaterial.dispose();
    for (const material of Object.values(this.materials)) {
      material.dispose();
    }
  }

  private syncCenterVisibility(): void {
    for (const key of ['translate', 'scale'] as const) {
      this.centerGroups[key].visible =
        this.centerVisible[key] && this.mode === key;
    }
  }

  private buildTranslateCenter(): void {
    const group = this.centerGroups.translate;
    group.name = 'loupoli-gizmo-center-translate';
    const visible = new Mesh(this.centerGeometry, this.centerMaterial);
    this.markVisible(visible, 'translate', 'view');
    group.add(visible);
    const hit = new Mesh(this.centerHitGeometry, this.centerHitMaterial);
    hit.userData = { gizmoMode: 'translate', gizmoAxis: 'view' };
    hit.renderOrder = 1001;
    hit.frustumCulled = false;
    group.add(hit);
    this.modeGroups.translate.add(group);
  }

  private buildScaleCenter(): void {
    const group = this.centerGroups.scale;
    group.name = 'loupoli-gizmo-center-scale';
    for (const geometry of [
      this.scaleCenterOuterGeometry,
      this.scaleCenterInnerGeometry
    ]) {
      const ring = new Mesh(geometry, this.centerMaterial);
      this.markVisible(ring, 'scale', 'view');
      group.add(ring);
    }
    const hit = new Mesh(this.scaleCenterHitGeometry, this.centerHitMaterial);
    hit.userData = { gizmoMode: 'scale', gizmoAxis: 'view' };
    hit.renderOrder = 1001;
    hit.frustumCulled = false;
    group.add(hit);
    this.modeGroups.scale.add(group);
  }

  private markVisible(mesh: Mesh, mode: GizmoMode, axis: GizmoHandle): void {
    mesh.userData = { gizmoMode: mode, gizmoAxis: axis };
    mesh.renderOrder = 1000;
    mesh.frustumCulled = false;
  }

  private buildTranslate(): void {
    const group = this.modeGroups.translate;
    for (const axis of GIZMO_AXES) {
      const axisGroup = this.axisGroup(axis, GIZMO_AXIS_VECTORS[axis]);
      const material = this.materials[axis];

      const shaft = new Mesh(this.shaftGeometry, material);
      shaft.position.y = 0.4;
      this.markVisible(shaft, 'translate', axis);
      axisGroup.add(shaft);

      const cone = new Mesh(this.coneGeometry, material);
      cone.position.y = 0.88;
      this.markVisible(cone, 'translate', axis);
      axisGroup.add(cone);

      this.addHitCylinder(axisGroup, axis, 'translate');
      group.add(axisGroup);
    }
  }

  private buildScale(): void {
    const group = this.modeGroups.scale;
    for (const axis of GIZMO_AXES) {
      const axisGroup = this.axisGroup(axis, GIZMO_AXIS_VECTORS[axis]);
      const material = this.materials[axis];

      const shaft = new Mesh(this.shaftGeometry, material);
      shaft.position.y = 0.45;
      this.markVisible(shaft, 'scale', axis);
      axisGroup.add(shaft);

      const box = new Mesh(this.boxGeometry, material);
      box.position.y = 0.92;
      this.markVisible(box, 'scale', axis);
      axisGroup.add(box);

      this.addHitCylinder(axisGroup, axis, 'scale');
      group.add(axisGroup);
    }
  }

  private buildRotate(): void {
    const group = this.modeGroups.rotate;
    for (const axis of GIZMO_AXES) {
      const quaternion = new Quaternion().setFromUnitVectors(
        Z_AXIS,
        GIZMO_AXIS_VECTORS[axis]
      );
      const ring = new Mesh(this.ringGeometry, this.materials[axis]);
      ring.quaternion.copy(quaternion);
      this.markVisible(ring, 'rotate', axis);
      group.add(ring);

      const hit = new Mesh(this.hitRingGeometry, this.hitMaterial);
      hit.quaternion.copy(quaternion);
      hit.userData = { gizmoMode: 'rotate', gizmoAxis: axis };
      group.add(hit);
    }
  }

  private axisGroup(axis: GizmoAxis, direction: Vector3): Group {
    const axisGroup = new Group();
    axisGroup.name = `loupoli-gizmo-${axis}`;
    axisGroup.quaternion.setFromUnitVectors(Y_AXIS, direction);
    return axisGroup;
  }

  private addHitCylinder(
    axisGroup: Group,
    axis: GizmoAxis,
    mode: GizmoMode
  ): void {
    const hit = new Mesh(this.hitCylinderGeometry, this.hitMaterial);
    hit.position.y = 0.5;
    hit.userData = { gizmoMode: mode, gizmoAxis: axis };
    axisGroup.add(hit);
  }
}

function axisMaterial(color: number): MeshBasicMaterial {
  return new MeshBasicMaterial({
    fog: false,
    color,
    depthTest: false,
    depthWrite: false,
    transparent: false,
    toneMapped: false
  });
}
