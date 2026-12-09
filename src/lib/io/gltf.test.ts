import { describe, expect, it } from 'vitest';
import { exportGlb, importGlb } from './gltf';
import { createCubeMesh, createGridMesh } from '../geometry/primitives';
import { MeshNode } from '../scene/MeshNode';
import { AnimationClip } from '../scene/SceneAnimation';
import { createModulator } from '../scene/AnimationModulators';
import { SceneGroup } from '../scene/SceneGroup';
import { SceneCamera } from '../scene/SceneCamera';
import { SceneLight } from '../scene/SceneLight';

class TestFileReader {
  result: ArrayBuffer | null = null;
  onloadend: (() => void) | null = null;

  readAsArrayBuffer(blob: Blob): void {
    void blob.arrayBuffer().then((result) => {
      this.result = result;
      this.onloadend?.();
    });
  }
}

if (typeof globalThis.FileReader === 'undefined') {
  (globalThis as unknown as { FileReader: typeof TestFileReader }).FileReader =
    TestFileReader;
}

describe('GLB animation', () => {
  it('round-trips transform animation clips', async () => {
    const node = new MeshNode(createCubeMesh(1), 'cube', 'Animated', 'node-1');
    const clip = new AnimationClip('Move', 'clip-1', 0, 12);
    const track = clip.ensureTrack(node.id, 'node');
    track.setKey(0, {
      position: [0, 0, 0],
      rotation: [0, 0, 0],
      scale: [1, 1, 1]
    });
    track.setKey(12, {
      position: [2, 0, 0],
      rotation: [0, 0, 0],
      scale: [1, 1, 1]
    });
    const second = new AnimationClip('Return', 'clip-2', 0, 12);
    second.ensureTrack(node.id, 'node').setKey(0, {
      position: [2, 0, 0],
      rotation: [0, 0, 0],
      scale: [1, 1, 1]
    });
    second.ensureTrack(node.id, 'node').setKey(12, {
      position: [0, 0, 0],
      rotation: [0, 0, 0],
      scale: [1, 1, 1]
    });
    const bytes = await exportGlb([node], [], new Map(), {
      clips: [clip, second],
      fps: 24
    });
    const buffer = bytes.buffer.slice(
      bytes.byteOffset,
      bytes.byteOffset + bytes.byteLength
    ) as ArrayBuffer;
    const imported = await importGlb(buffer, 24);
    expect(imported.nodes).toHaveLength(1);
    expect(imported.clips).toHaveLength(2);
    expect(imported.clips.map((item) => item.name)).toEqual(['Move', 'Return']);
    expect(imported.clips[0].name).toBe('Move');
    expect(imported.clips[0].tracks).toHaveLength(1);
    const keys = imported.clips[0].tracks[0].keyframes;
    expect(keys[0].transform.position).toEqual([0, 0, 0]);
    expect(keys[keys.length - 1].transform.position[0]).toBeCloseTo(2);
  });

  it('bakes group animation into exported node motion', async () => {
    const group = new SceneGroup('Rig', 'group-1');
    const node = new MeshNode(createCubeMesh(1), 'cube', 'Child', 'node-4');
    node.parentId = group.id;
    const clip = new AnimationClip('Group', 'clip-4', 0, 8);
    const track = clip.ensureTrack(group.id, 'group');
    track.setKey(0, {
      position: [0, 0, 0],
      rotation: [0, 0, 0],
      scale: [1, 1, 1]
    });
    track.setKey(8, {
      position: [3, 0, 0],
      rotation: [0, 0, 0],
      scale: [1, 1, 1]
    });
    const bytes = await exportGlb([node], [group], new Map(), {
      clips: [clip],
      fps: 24
    });
    const buffer = bytes.buffer.slice(
      bytes.byteOffset,
      bytes.byteOffset + bytes.byteLength
    ) as ArrayBuffer;
    const imported = await importGlb(buffer, 24);
    const keys = imported.clips[0].tracks[0].keyframes;
    expect(keys[0].transform.position).toEqual([0, 0, 0]);
    expect(keys[keys.length - 1].transform.position[0]).toBeCloseTo(3);
  });

  it('exports Mesh Motion as morph animation', async () => {
    const node = new MeshNode(createCubeMesh(1), 'cube', 'Motion', 'node-3');
    const clip = new AnimationClip('Motion', 'clip-3', 0, 8);
    const track = clip.ensureMeshTrack(node.id);
    const base = node.mesh.positions.slice();
    const posed = base.slice();
    posed[0] += 0.25;
    track.setPoseKey(0, base, posed);
    const posedLater = base.slice();
    posedLater[0] += 0.5;
    track.setPoseKey(8, base, posedLater);
    const bytes = await exportGlb([node], [], new Map(), {
      clips: [clip],
      fps: 24
    });
    const buffer = bytes.buffer.slice(
      bytes.byteOffset,
      bytes.byteOffset + bytes.byteLength
    ) as ArrayBuffer;
    const imported = await importGlb(buffer, 24);
    expect(imported.nodes[0].shapeKeys.length).toBeGreaterThanOrEqual(2);
    expect(imported.clips[0].weightTracks?.length).toBeGreaterThanOrEqual(2);
    const weights = imported.clips[0].weightTracks?.[0].keyframes ?? [];
    expect(weights[0].weight).toBe(1);
  });

  it('round-trips shape-key weight animation', async () => {
    const node = new MeshNode(createCubeMesh(1), 'cube', 'Morph', 'node-2');
    const shape = node.addShapeKey('Lift');
    shape.targetPositions[1] += 1;
    const clip = new AnimationClip('Morph', 'clip-2', 0, 8);
    const track = clip.ensureWeightTrack(node.id, shape.id);
    track.setKey(0, 0);
    track.setKey(8, 1);
    const bytes = await exportGlb([node], [], new Map(), {
      clips: [clip],
      fps: 24
    });
    const buffer = bytes.buffer.slice(
      bytes.byteOffset,
      bytes.byteOffset + bytes.byteLength
    ) as ArrayBuffer;
    const imported = await importGlb(buffer, 24);
    expect(imported.nodes[0].shapeKeys).toHaveLength(1);
    expect(imported.clips).toHaveLength(1);
    expect(imported.clips[0].weightTracks).toHaveLength(1);
    const keys = imported.clips[0].weightTracks?.[0].keyframes ?? [];
    expect(keys[0].weight).toBe(0);
    expect(keys[keys.length - 1].weight).toBe(1);
  });
});


function readGlbJson(bytes: Uint8Array): {
  cameras?: unknown[];
  extensions?: { KHR_lights_punctual?: { lights?: unknown[] } };
  extensionsUsed?: string[];
  nodes?: { camera?: number; extensions?: unknown }[];
  materials?: { doubleSided?: boolean }[];
  animations?: { channels?: { target?: { node?: number } }[] }[];
} {
  const view = new DataView(
    bytes.buffer,
    bytes.byteOffset,
    bytes.byteLength
  );
  const length = view.getUint32(12, true);
  return JSON.parse(
    new TextDecoder().decode(bytes.subarray(20, 20 + length))
  ) as ReturnType<typeof readGlbJson>;
}

describe('GLB export fidelity', () => {
  it('preserves the two-sided material flag', async () => {
    const node = new MeshNode(createCubeMesh(1), 'cube', 'Card', 'node-20');
    node.doubleSided = true;
    const bytes = await exportGlb([node], [], new Map());
    const json = readGlbJson(bytes);
    expect(json.materials?.[0]?.doubleSided).toBe(true);
  });

  it('bakes a camera modulator into GLB camera motion', async () => {
    const node = new MeshNode(createCubeMesh(1), 'cube', 'Body', 'node-23');
    const camera = new SceneCamera({
      id: 'camera-23',
      name: 'Modulated Camera',
      position: [4, -6, 4],
      target: [0, 0, 0],
      fov: 35
    });
    const clip = new AnimationClip('Camera LFO', 'clip-23', 0, 8);
    clip.modulators.push(
      createModulator('lfo', 'camera', camera.id, {
        property: 'position',
        axis: 'z',
        amplitude: 2,
        rate: 1,
        waveform: 'sine'
      })
    );
    const bytes = await exportGlb([node], [], new Map(), {
      clips: [clip],
      fps: 24,
      cameras: [camera.snapshot()],
      bakeModulators: true
    });
    const buffer = bytes.buffer.slice(
      bytes.byteOffset,
      bytes.byteOffset + bytes.byteLength
    ) as ArrayBuffer;
    const imported = await importGlb(buffer, 24);
    const cameraTrack = imported.clips[0]?.cameraTracks?.[0];
    expect(cameraTrack).toBeDefined();
    const zValues = cameraTrack?.keyframes.map((key) => key.position[2]) ?? [];
    expect(Math.max(...zValues) - Math.min(...zValues)).toBeGreaterThan(1);
  });

  it('round-trips an orthographic camera through GLB', async () => {
    const node = new MeshNode(createCubeMesh(1), 'cube', 'Ortho Body', 'node-25');
    const camera = new SceneCamera({
      id: 'camera-25',
      name: 'Ortho Camera',
      position: [4, -6, 4],
      target: [0, 0, 0],
      fov: 42,
      projection: 'orthographic',
      orthoScale: 9
    });
    const bytes = await exportGlb([node], [], new Map(), {
      clips: [],
      fps: 24,
      cameras: [camera.snapshot()]
    });
    const json = readGlbJson(bytes);
    expect((json.cameras?.[0] as { type?: string })?.type).toBe('orthographic');
    const imported = await importGlb(
      bytes.buffer.slice(
        bytes.byteOffset,
        bytes.byteOffset + bytes.byteLength
      ) as ArrayBuffer,
      24
    );
    expect(imported.cameras[0]?.projection).toBe('orthographic');
    expect(imported.cameras[0]?.orthoScale).toBeCloseTo(9);
  });

  it('samples a custom clip range at the requested FPS', async () => {
    const node = new MeshNode(createCubeMesh(1), 'cube', 'Range', 'node-22');
    const clip = new AnimationClip('Range', 'clip-22', 0, 24);
    const track = clip.ensureTrack(node.id, 'node');
    track.setKey(0, {
      position: [0, 0, 0],
      rotation: [0, 0, 0],
      scale: [1, 1, 1]
    });
    track.setKey(24, {
      position: [24, 0, 0],
      rotation: [0, 0, 0],
      scale: [1, 1, 1]
    });
    const bytes = await exportGlb([node], [], new Map(), {
      clips: [clip],
      fps: 24,
      rangeMode: 'custom',
      startFrame: 0,
      endFrame: 12,
      sampleFps: 12
    });
    const buffer = bytes.buffer.slice(
      bytes.byteOffset,
      bytes.byteOffset + bytes.byteLength
    ) as ArrayBuffer;
    const imported = await importGlb(buffer, 24);
    const keys = imported.clips[0].tracks[0]?.keyframes ?? [];
    expect(imported.clips[0].endFrame).toBe(12);
    expect(keys.at(-1)?.transform.position[0]).toBeCloseTo(12);
  });

  it('bakes procedural node modulators into animation', async () => {
    const node = new MeshNode(createCubeMesh(1), 'cube', 'Oscillator', 'node-21');
    const clip = new AnimationClip('LFO', 'clip-21', 0, 8);
    clip.modulators.push(
      createModulator('lfo', 'node', node.id, {
        property: 'position',
        axis: 'z',
        amplitude: 1,
        rate: 1,
        waveform: 'sine'
      })
    );
    const bytes = await exportGlb([node], [], new Map(), {
      clips: [clip],
      fps: 24,
      bakeModulators: true
    });
    const buffer = bytes.buffer.slice(
      bytes.byteOffset,
      bytes.byteOffset + bytes.byteLength
    ) as ArrayBuffer;
    const imported = await importGlb(buffer, 24);
    expect(imported.clips).toHaveLength(1);
    const keys = imported.clips[0].tracks[0]?.keyframes ?? [];
    expect(keys.length).toBeGreaterThan(1);
    expect(Math.max(...keys.map((key) => key.transform.position[2]))).toBeGreaterThan(0.5);
  });
});

function glbJson(bytes: Uint8Array): {
  meshes: { primitives: { attributes: Record<string, number>; indices: number }[] }[];
  accessors: { count: number }[];
} {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const length = view.getUint32(12, true);
  return JSON.parse(
    new TextDecoder().decode(bytes.subarray(20, 20 + length))
  );
}


interface GlbAccessorData {
  readonly positions: Float32Array;
  readonly indices: Uint32Array;
}

function readGlbMeshData(bytes: Uint8Array): GlbAccessorData {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const jsonLength = view.getUint32(12, true);
  const json = JSON.parse(
    new TextDecoder().decode(bytes.subarray(20, 20 + jsonLength))
  ) as {
    meshes: { primitives: { attributes: Record<string, number>; indices: number }[] }[];
    accessors: { bufferView: number; byteOffset?: number; count: number; componentType: number }[];
    bufferViews: { byteOffset?: number; byteLength: number }[];
  };
  const binStart = 20 + jsonLength + 8;
  const primitive = json.meshes[0].primitives[0];
  const readAccessor = (index: number): Float32Array | Uint32Array => {
    const accessor = json.accessors[index];
    const bufferView = json.bufferViews[accessor.bufferView];
    const offset =
      binStart + (bufferView.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
    if (accessor.componentType === 5126) {
      return new Float32Array(
        bytes.buffer.slice(
          bytes.byteOffset + offset,
          bytes.byteOffset + offset + accessor.count * 12
        )
      );
    }
    return new Uint32Array(
      bytes.buffer.slice(
        bytes.byteOffset + offset,
        bytes.byteOffset + offset + accessor.count * 4
      )
    );
  };
  return {
    positions: readAccessor(primitive.attributes.POSITION) as Float32Array,
    indices: readAccessor(primitive.indices) as Uint32Array
  };
}

describe('GLB mesh export', () => {

  it('exports a watertight topology triangulation', async () => {
    const mesh = createCubeMesh(1);
    mesh.setVertexPosition(0, [-0.7, -0.5, -0.5]);
    const node = new MeshNode(mesh, 'cube', 'Watertight', 'node-watertight');
    const bytes = await exportGlb([node], [], new Map(), undefined, {
      watertight: true
    });
    const { positions, indices } = readGlbMeshData(bytes);
    expect(indices.length).toBe(36);
    const unique = new Map<string, number>();
    const edgeCounts = new Map<string, number>();
    for (let triangle = 0; triangle < indices.length; triangle += 3) {
      const vertices: number[] = [];
      for (let corner = 0; corner < 3; corner += 1) {
        const base = indices[triangle + corner] * 3;
        const key = `${positions[base]},${positions[base + 1]},${positions[base + 2]}`;
        let index = unique.get(key);
        if (index === undefined) {
          index = unique.size;
          unique.set(key, index);
        }
        vertices.push(index);
      }
      for (const [a, b] of [
        [vertices[0], vertices[1]],
        [vertices[1], vertices[2]],
        [vertices[2], vertices[0]]
      ]) {
        const key = `${Math.min(a, b)}:${Math.max(a, b)}`;
        edgeCounts.set(key, (edgeCounts.get(key) ?? 0) + 1);
      }
    }
    expect([...edgeCounts.values()].every((count) => count === 2)).toBe(true);
  });

  it('shares identical exported triangle vertices', async () => {
    const node = new MeshNode(
      createGridMesh(2, 2),
      'grid',
      'Dedup Grid',
      'node-dedup'
    );
    const bytes = await exportGlb([node], [], new Map());
    const json = glbJson(bytes);
    const primitive = json.meshes[0].primitives[0];
    const positions = json.accessors[primitive.attributes.POSITION].count;
    const indices = json.accessors[primitive.indices].count;
    expect(indices).toBe(24);
    expect(positions).toBe(9);
    expect(positions).toBeLessThan(indices);
  });
});

describe('GLB UV export', () => {
  it('applies an export-atlas UV transform', async () => {
    const node = new MeshNode(createGridMesh(2, 2), 'grid', 'UV Grid', 'node-30');
    const original = node.mesh.getCornerUv(0);
    const bytes = await exportGlb([node], [], new Map(), undefined, {
      uvTransforms: new Map([
        [node.id, { offsetU: 0.4, offsetV: 0.2, scale: 0.25 }]
      ])
    });
    const buffer = bytes.buffer.slice(
      bytes.byteOffset,
      bytes.byteOffset + bytes.byteLength
    ) as ArrayBuffer;
    const imported = await importGlb(buffer, 24);
    const uv = imported.nodes[0].mesh.getCornerUv(0);
    expect(uv[0]).toBeCloseTo(0.4 + original[0] * 0.25);
    expect(uv[1]).toBeCloseTo(0.2 + original[1] * 0.25);
  });
});

describe('GLB cameras and lights', () => {
  it('exports cameras, punctual lights, and their animation', async () => {
    const node = new MeshNode(createCubeMesh(1), 'cube', 'Body', 'node-10');
    const camera = new SceneCamera({
      id: 'camera-10',
      name: 'Shot Cam',
      position: [4, -6, 4],
      target: [0, 0, 0],
      fov: 35
    });
    const light = SceneLight.fromSnapshot({
      id: 'light-10',
      name: 'Key Sun',
      kind: 'directional',
      color: '#ffffff',
      intensity: 2,
      enabled: true,
      castShadows: true,
      shadowSoftness: 0.35,
      position: [2, 2, 4],
      direction: [-0.35, 0.25, -1]
    });
    const pointLight = SceneLight.fromSnapshot({
      id: 'light-11',
      name: 'Fill Point',
      kind: 'point',
      color: '#ffffff',
      intensity: 1,
      enabled: true,
      castShadows: false,
      shadowSoftness: 0,
      position: [0, 0, 2],
      direction: [0, 0, -1]
    });
    const clip = new AnimationClip('Camera and Light', 'clip-10', 0, 8);
    const cameraTrack = clip.ensureCameraTrack(camera.id);
    cameraTrack.setKey(0, {
      position: [4, -6, 4],
      target: [0, 0, 0],
      fov: 35
    });
    cameraTrack.setKey(8, {
      position: [0, -8, 3],
      target: [0, 0, 0],
      fov: 45
    });
    const lightTrack = clip.ensureLightTrack(light.id);
    lightTrack.setKey(0, {
      position: [2, 2, 4],
      direction: [-0.35, 0.25, -1],
      intensity: 2
    });
    lightTrack.setKey(8, {
      position: [3, 3, 5],
      direction: [-0.5, 0.5, -1],
      intensity: 4
    });
    const pointTrack = clip.ensureLightTrack(pointLight.id);
    pointTrack.setKey(0, {
      position: [0, 0, 2],
      direction: [0, 0, -1],
      intensity: 1
    });
    pointTrack.setKey(8, {
      position: [1, 1, 3],
      direction: [0, 0, -1],
      intensity: 2
    });
    const bytes = await exportGlb([node], [], new Map(), {
      clips: [clip],
      fps: 24,
      cameras: [camera.snapshot()],
      lights: [light.snapshot(), pointLight.snapshot()]
    });
    const json = readGlbJson(bytes);
    expect(json.cameras).toHaveLength(1);
    expect(json.extensionsUsed).toContain('KHR_lights_punctual');
    expect(
      json.extensions?.KHR_lights_punctual?.lights
    ).toHaveLength(2);
    expect(json.nodes?.some((item) => item.camera !== undefined)).toBe(true);
    expect(
      json.nodes?.some((item) => Boolean(item.extensions))
    ).toBe(true);
    const cameraNode = json.nodes?.findIndex(
      (item) => item.camera !== undefined
    );
    const lightNodes = new Set(
      json.nodes
        ?.map((item, index) => (item.extensions ? index : -1))
        .filter((index) => index >= 0)
    );
    const animatedNodes = new Set(
      json.animations?.[0]?.channels?.map((channel) => channel.target?.node)
    );
    expect(animatedNodes.has(cameraNode)).toBe(true);
    for (const lightNode of lightNodes) {
      expect(animatedNodes.has(lightNode)).toBe(true);
    }
    expect(json.animations?.[0]?.channels?.length).toBeGreaterThanOrEqual(5);

    const buffer = bytes.buffer.slice(
      bytes.byteOffset,
      bytes.byteOffset + bytes.byteLength
    ) as ArrayBuffer;
    const imported = await importGlb(buffer, 24);
    expect(imported.cameras).toHaveLength(1);
    expect(imported.cameras[0].name).toBe('Shot_Cam');
    expect(imported.cameras[0].fov).toBeCloseTo(35);
    const importedCameraDirection = [
      imported.cameras[0].target[0] - imported.cameras[0].position[0],
      imported.cameras[0].target[1] - imported.cameras[0].position[1],
      imported.cameras[0].target[2] - imported.cameras[0].position[2]
    ];
    expect(importedCameraDirection[0]).toBeLessThan(0);
    expect(importedCameraDirection[1]).toBeGreaterThan(0);
    expect(importedCameraDirection[2]).toBeLessThan(0);
    expect(imported.lights).toHaveLength(2);
    expect(imported.lights.map((item) => item.kind).sort()).toEqual([
      'directional',
      'point'
    ]);
    const importedSun = imported.lights.find(
      (item) => item.kind === 'directional'
    );
    const sunDirection = importedSun?.direction ?? [0, 0, 0];
    expect(sunDirection[2]).toBeLessThan(-0.8);
    expect(imported.clips[0].cameraTracks).toHaveLength(1);
    expect(imported.clips[0].lightTracks).toHaveLength(2);
    const importedCameraTrack = imported.clips[0].cameraTracks?.[0];
    expect(importedCameraTrack?.targetId).toBe(imported.cameras[0].id);
    expect(importedCameraTrack?.keyframes[0].position[0]).toBeCloseTo(4, 1);
    expect(importedCameraTrack?.keyframes.at(-1)?.position[1]).toBeCloseTo(-8, 1);
    for (const track of imported.clips[0].lightTracks ?? []) {
      const target = imported.lights.find(
        (item) => item.id === track.targetId
      );
      expect(target).toBeDefined();
      expect(track.keyframes.length).toBeGreaterThan(1);
    }
  });

  it('imports a camera-only GLB without requiring triangle meshes', async () => {
    const camera = new SceneCamera({
      id: 'camera-11',
      name: 'Camera Only',
      position: [1, -2, 3],
      target: [0, 0, 0],
      fov: 40
    });
    const bytes = await exportGlb([], [], new Map(), {
      clips: [],
      fps: 24,
      cameras: [camera.snapshot()],
      lights: []
    });
    const buffer = bytes.buffer.slice(
      bytes.byteOffset,
      bytes.byteOffset + bytes.byteLength
    ) as ArrayBuffer;
    const imported = await importGlb(buffer, 24);
    expect(imported.nodes).toHaveLength(0);
    expect(imported.cameras).toHaveLength(1);
    expect(imported.cameras[0].fov).toBeCloseTo(40);
    expect(imported.lights).toHaveLength(0);
  });
});
