import { describe, expect, it } from 'vitest';
import { OrthographicCamera, PerspectiveCamera, Vector3 } from 'three';
import {
  FinalShadowTracer,
  type FinalCasterGeometry,
  type FinalShadowLight
} from './FinalShadowTracer';

function floorAndOccluder(): Float32Array {
  return new Float32Array([
    // Floor, two triangles around the origin at z = 0.
    -10, -10, 0, 10, -10, 0, 10, 10, 0,
    -10, -10, 0, 10, 10, 0, -10, 10, 0,
    // Floating occluder above the floor.
    -2, -2, 2, 2, -2, 2, 2, 2, 2,
    -2, -2, 2, 2, 2, 2, -2, 2, 2
  ]);
}

function casterGeometry(): FinalCasterGeometry {
  const positions = [
    // Receiver at z = 0.
    -2, -2, 0, 2, -2, 0, 2, 2, 0,
    -2, -2, 0, 2, 2, 0, -2, 2, 0,
    // Cutout leaf at z = 1, spanning the receiver.
    -3, -3, 1, 3, -3, 1, 3, 3, 1,
    -3, -3, 1, 3, 3, 1, -3, 3, 1
  ];
  const uvs = [
    0, 0, 1, 0, 1, 1,
    0, 0, 1, 1, 0, 1,
    0, 0, 1, 0, 1, 1,
    0, 0, 1, 1, 0, 1
  ];
  return {
    triangles: new Float32Array(positions),
    uvs: new Float32Array(uvs),
    maskIds: new Int32Array([-1, -1, 0, 0]),
    masks: [
      {
        width: 2,
        height: 1,
        data: new Uint8Array([0, 255])
      }
    ]
  };
}

describe('final shadow tracer', () => {
  it('finds a shadowed floor hit and lit floor hits', () => {
    const tracer = new FinalShadowTracer();
    tracer.setTriangles(floorAndOccluder());
    const camera = new PerspectiveCamera(45, 1, 0.1, 100);
    camera.up.set(0, 0, 1);
    camera.position.set(5, -5, 5);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld(true);
    tracer.computeHits(camera, 32, 32);
    const light: FinalShadowLight = {
      id: 'sun',
      kind: 'directional',
      direction: new Vector3(0.4, 0, -1).normalize(),
      position: new Vector3(0, 0, 5),
      softness: 0,
      castShadow: true
    };
    const mask = tracer.maskFor(light, 1);
    expect(mask.some((value) => value === 0)).toBe(true);
    expect(mask.some((value) => value === 255)).toBe(true);
  });

  it('traces rays from an orthographic camera', () => {
    const tracer = new FinalShadowTracer();
    tracer.setTriangles(floorAndOccluder());
    const camera = new OrthographicCamera(-4, 4, 4, -4, 0.1, 100);
    camera.up.set(0, 0, 1);
    camera.position.set(0, 0, 8);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld(true);
    tracer.computeHits(camera, 16, 16);
    expect(tracer.cameraDistances.some((value) => value > 0)).toBe(true);
  });

  it('returns full visibility when the light does not cast shadows', () => {
    const tracer = new FinalShadowTracer();
    tracer.setTriangles(floorAndOccluder());
    const camera = new PerspectiveCamera(45, 1, 0.1, 100);
    camera.up.set(0, 0, 1);
    camera.position.set(5, -5, 5);
    camera.lookAt(0, 0, 0);
    tracer.computeHits(camera, 16, 16);
    const light: FinalShadowLight = {
      id: 'fill',
      kind: 'directional',
      direction: new Vector3(0, 0, -1),
      position: new Vector3(0, 0, 5),
      softness: 1,
      castShadow: false
    };
    const mask = tracer.maskFor(light, 1);
    expect(mask.every((value) => value === 255)).toBe(true);
  });
});

describe('final shadow tracer cutout alpha', () => {
  it('lets light through transparent cutout texels and blocks opaque ones', () => {
    const tracer = new FinalShadowTracer();
    tracer.setGeometry(casterGeometry());
    const camera = new PerspectiveCamera(50, 2, 0.1, 20);
    camera.position.set(0, 0, -5);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
    tracer.computeHits(camera, 2, 1);
    const light: FinalShadowLight = {
      id: 'sun',
      kind: 'directional',
      direction: new Vector3(0, 0, -1),
      position: new Vector3(0, 0, 5),
      softness: 0,
      castShadow: true
    };
    const mask = tracer.maskFor(light, 1);
    // The camera's horizontal orientation depends on its look-at basis; the
    // cutout itself must produce one lit and one shadowed pixel.
    expect(mask[0] + mask[1]).toBe(255);
    expect(mask[0]).not.toBe(mask[1]);
  });
});
