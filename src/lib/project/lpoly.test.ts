import { describe, expect, it } from 'vitest';
import { MeshNode } from '../scene/MeshNode';
import { createModifier, type MirrorModifier } from '../geometry/modifiers';
import { AudioAsset } from '../audio/AudioAsset';
import { createModulator } from '../scene/AnimationModulators';
import { SceneDocument } from '../scene/SceneDocument';
import { SceneGroup } from '../scene/SceneGroup';
import {
  createCylinderMesh,
  createGridMesh,
  createReferencePlaneMesh
} from '../geometry/primitives';
import {
  canReuseLpolyAsCheckpoint,
  decodeLpoly,
  encodeLpoly,
  restoreNode,
  snapshotGroup,
  snapshotNode,
  type ProjectSettings
} from './lpoly';

const SETTINGS: ProjectSettings = {
  shading: 'unlit',
  ps1Snap: false,
  ps1Affine: false
};

describe('canReuseLpolyAsCheckpoint', () => {
  it('accepts current-format files and rejects other versions', () => {
    const bytes = encodeLpoly(makeDocument(), SETTINGS);
    expect(canReuseLpolyAsCheckpoint(bytes)).toBe(true);

    const otherVersion = bytes.slice();
    new DataView(otherVersion.buffer).setUint16(8, 999, true);
    expect(canReuseLpolyAsCheckpoint(otherVersion)).toBe(false);
    expect(canReuseLpolyAsCheckpoint(new Uint8Array(8))).toBe(false);
  });
});

function makeDocument(): SceneDocument {
  const document = SceneDocument.createDefault();
  const sphere = document.nodes[0];
  sphere.mesh.setVertexPosition(0, [0.4, 0.2, 1.1]);

  const cylinder = new MeshNode(createCylinderMesh(0.8, 2.5, 8), 'cylinder', 'Fuel Tank');
  cylinder.setPosition([3.2, 0, 0]);
  cylinder.transform.rotation = [0.15, -0.25, 0.4];
  cylinder.transform.scale = [1.1, 0.9, 1.3];
  cylinder.mesh.edgeFlags[0] = 1;
  cylinder.mesh.edgeFlags[3] = 2;
  cylinder.mesh.faceMaterial[2] = 4;
  cylinder.doubleSided = true;
  document.insertNode(cylinder);

  const grid = new MeshNode(createGridMesh(4, 4), 'grid', 'Ground');
  grid.setPosition([7.5, 0, -0.4]);
  document.insertNode(grid);

  return document;
}

describe('.lpoli', () => {
  it('round-trips the newer recipe primitive kinds', () => {
    const document = new SceneDocument();
    for (const kind of ['cone', 'torus', 'disc', 'wedge', 'pyramid'] as const) {
      document.insertNode(document.createNode(kind));
    }
    const decoded = decodeLpoly(encodeLpoly(document, SETTINGS));
    expect(decoded.document.nodes.map((node) => node.primitive)).toEqual([
      'cone',
      'torus',
      'disc',
      'wedge',
      'pyramid'
    ]);
    for (const node of decoded.document.nodes) {
      expect(() => node.mesh.validate()).not.toThrow();
    }
  });

  it('round-trips multiple closed and open meshes byte-for-byte', () => {
    const document = makeDocument();
    const bytes = encodeLpoly(document, SETTINGS);
    const decoded = decodeLpoly(bytes);

    expect(decoded.document.nodes).toHaveLength(3);
    expect(decoded.settings).toEqual(SETTINGS);
    expect(decoded.document.nodes.map((node) => node.name)).toEqual([
      'QuadSphere',
      'Fuel Tank',
      'Ground'
    ]);
    expect(decoded.document.nodes[0].mesh.getVertexPosition(0)[0]).toBeCloseTo(0.4);
    expect(decoded.document.nodes[2].mesh.boundaryEdgeCount).toBe(16);
    expect(decoded.document.nodes[2].transform.position[0]).toBe(7.5);
    expect(decoded.document.nodes[1].transform.rotation[2]).toBeCloseTo(0.4);
    expect(decoded.document.nodes[1].transform.scale).toEqual([1.1, 0.9, 1.3]);
    expect(decoded.document.nodes[1].mesh.edgeFlags[0]).toBe(1);
    expect(decoded.document.nodes[1].mesh.edgeFlags[3]).toBe(2);
    expect(decoded.document.nodes[1].mesh.faceMaterial[2]).toBe(4);
    expect(decoded.document.nodes[1].doubleSided).toBe(true);

    const second = encodeLpoly(decoded.document, decoded.settings);
    expect(Array.from(second)).toEqual(Array.from(bytes));
  });


  it('round-trips an optional project display unit', () => {
    const document = makeDocument();
    const decoded = decodeLpoly(
      encodeLpoly(document, { ...SETTINGS, lengthUnit: 'cm' })
    );
    expect(decoded.settings.lengthUnit).toBe('cm');
    const legacy = decodeLpoly(encodeLpoly(document, SETTINGS));
    expect(legacy.settings.lengthUnit).toBeUndefined();
  });

  it('round-trips a render-effects stack', () => {
    const document = makeDocument();
    const settings: ProjectSettings = {
      ...SETTINGS,
      renderEffects: [
        {
          id: 'snap',
          kind: 'vertex-snap',
          enabled: true,
          width: 320,
          height: 240
        },
        {
          id: 'dither',
          kind: 'dither',
          enabled: true,
          depth: 'rgb555',
          pattern: 'bayer4',
          strength: 0.8
        }
      ]
    };
    const decoded = decodeLpoly(encodeLpoly(document, settings));
    expect(decoded.settings.renderEffects).toEqual(settings.renderEffects);
  });

  it('round-trips scene fog settings', () => {
    const document = makeDocument();
    document.fog = {
      enabled: true,
      color: '#334455',
      mode: 'exp2',
      near: 2,
      far: 22,
      density: 0.12
    };
    const decoded = decodeLpoly(encodeLpoly(document, SETTINGS));
    expect(decoded.document.fog).toEqual(document.fog);
  });

  it('round-trips the document environment background', () => {
    const document = makeDocument();
    document.background = {
      mode: 'skybox',
      solid: '#101010',
      gradientTop: '#203040',
      gradientBottom: '#506070',
      skyTop: '#4f8fd0',
      skyHorizon: '#f2ddb8',
      skyGround: '#7fa28a',
      cloudCoverage: 0.55
    };
    const decoded = decodeLpoly(encodeLpoly(document, SETTINGS));
    expect(decoded.document.background).toEqual(document.background);
  });

  it('round-trips reference image planes and their texture role', () => {
    const document = makeDocument();
    const node = new MeshNode(
      createReferencePlaneMesh(),
      'reference',
      'Reference',
      'reference-node',
      'texasset-ref'
    );
    node.setReference({ opacity: 0.35, inFront: true });
    node.transform.position = [1, 2, 3];
    node.transform.scale = [4, 3, 1];
    document.insertNode(node);
    const png = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 9, 9]);
    const bytes = encodeLpoly(document, SETTINGS, [
      {
        id: 'texasset-ref',
        name: 'Reference image',
        width: 64,
        height: 48,
        filter: 'linear',
        alphaMode: 'blend',
        role: 'reference',
        activeId: 'texlayer-ref',
        layers: [
          {
            id: 'texlayer-ref',
            name: 'Image',
            visible: true,
            opacity: 1,
            color: '#ffffff',
            pattern: 'transparent',
            blendMode: 'normal',
            kind: 'raster',
            role: 'color',
            png
          }
        ]
      }
    ]);
    const decoded = decodeLpoly(bytes);
    const restored = decoded.document.getNode('reference-node');
    expect(restored?.primitive).toBe('reference');
    expect(restored?.reference).toEqual({ opacity: 0.35, inFront: true });
    expect(restored?.transform.scale).toEqual([4, 3, 1]);
    expect(decoded.textures?.[0].role).toBe('reference');
  });

  it('round-trips world-space annotation strokes', () => {
    const document = makeDocument();
    document.annotations.add(
      [[0, 0, 0], [1, 0.5, 0], [2, 1, 0]],
      null
    );
    document.annotations.add(
      [[-1, 0, 0], [1, 0, 0]],
      document.nodes[0].id
    );
    const decoded = decodeLpoly(encodeLpoly(document, SETTINGS));
    const strokes = decoded.document.annotations.all;
    expect(strokes).toHaveLength(2);
    expect(strokes[0].points).toEqual([
      [0, 0, 0],
      [1, 0.5, 0],
      [2, 1, 0]
    ]);
    expect(strokes[1].referenceNodeId).toBe(document.nodes[0].id);
  });

  it('round-trips texture assets and node bindings', () => {
    const document = makeDocument();
    const png = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 1, 2, 3, 4]);
    document.nodes[0].textureId = 'texasset-1';
    document.nodes[0].textureOwned = true;
    const bytes = encodeLpoly(document, SETTINGS, [
      {
        id: 'texasset-1',
        name: 'Atlas',
        width: 64,
        height: 32,
        filter: 'nearest',
        alphaMode: 'cutout',
        activeId: 'texlayer-1',
        layers: [
          {
            id: 'texlayer-1',
            name: 'Base',
            visible: true,
            opacity: 1,
            color: '#c8c2ad',
            pattern: 'transparent',
            blendMode: 'normal',
            kind: 'fill',
            role: 'color',
            png
          }
        ]
      }
    ]);
    const decoded = decodeLpoly(bytes);
    expect(decoded.textures).toHaveLength(1);
    expect(decoded.textures?.[0].width).toBe(64);
    expect(decoded.textures?.[0].height).toBe(32);
    expect(decoded.textures?.[0].filter).toBe('nearest');
    expect(decoded.textures?.[0].alphaMode).toBe('cutout');
    expect(decoded.textures?.[0].layers[0].pattern).toBe('transparent');
    expect(decoded.textures?.[0].layers).toHaveLength(1);
    expect(decoded.textures?.[0].layers[0].png).toEqual(png);
    expect(decoded.textures?.[0].layers[0].blendMode).toBe('normal');
    expect(decoded.textures?.[0].activeId).toBe('texlayer-1');
    expect(decoded.document.nodes[0].textureId).toBe('texasset-1');
    expect(decoded.document.nodes[0].name).toBe('QuadSphere');
  });

  it('round-trips non-destructive effect layer metadata', () => {
    const document = makeDocument();
    const png = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 5, 6, 7, 8]);
    const bytes = encodeLpoly(document, SETTINGS, [
      {
        id: 'texasset-effect',
        name: 'Effect atlas',
        width: 64,
        height: 64,
        filter: 'nearest',
        alphaMode: 'opaque',
        activeId: 'texlayer-effect',
        layers: [
          {
            id: 'texlayer-base',
            name: 'Base',
            visible: true,
            opacity: 1,
            color: '#ffffff',
            pattern: 'solid',
            blendMode: 'normal',
            kind: 'fill',
            role: 'color',
            effect: null,
            png
          },
          {
            id: 'texlayer-effect',
            name: 'Posterize',
            visible: true,
            opacity: 1,
            color: '#ffffff',
            pattern: 'transparent',
            blendMode: 'normal',
            kind: 'effect',
            role: 'color',
            effect: { type: 'posterize', levels: 5 },
            png
          }
        ]
      }
    ]);
    const decoded = decodeLpoly(bytes);
    const effect = decoded.textures?.[0].layers[1];
    expect(effect?.kind).toBe('effect');
    expect(effect?.effect).toEqual({ type: 'posterize', levels: 5 });
  });

  it('round-trips a full eight-layer texture asset', () => {
    const document = makeDocument();
    document.nodes[0].textureId = 'texasset-heavy';
    const layers = Array.from({ length: 8 }, (_, index) => ({
      id: `texlayer-${index + 1}`,
      name: `Layer ${index + 1}`,
      visible: index !== 3,
      opacity: 1 - index * 0.05,
      color: '#c8c2ad',
      pattern: index === 0 ? ('transparent' as const) : ('solid' as const),
      blendMode: index === 6 ? ('multiply' as const) : ('normal' as const),
      kind: 'fill' as const,
      role: index === 7 ? ('lighting' as const) : ('color' as const),
      png: new Uint8Array([137, 80, 78, 71, index, index + 1])
    }));
    const bytes = encodeLpoly(document, SETTINGS, [
      {
        id: 'texasset-heavy',
        name: 'Heavy atlas',
        width: 512,
        height: 512,
        filter: 'linear',
        alphaMode: 'blend',
        activeId: 'texlayer-8',
        layers
      }
    ]);
    const decoded = decodeLpoly(bytes);
    const asset = decoded.textures?.[0];
    expect(asset?.alphaMode).toBe('blend');
    expect(asset?.filter).toBe('linear');
    expect(asset?.layers).toHaveLength(8);
    expect(asset?.activeId).toBe('texlayer-8');
    expect(asset?.layers.map((layer) => layer.png)).toEqual(
      layers.map((layer) => layer.png)
    );
    expect(asset?.layers[3].visible).toBe(false);
    expect(asset?.layers[6].blendMode).toBe('multiply');
    expect(asset?.layers[7].role).toBe('lighting');
  });

  it('round-trips render cameras', () => {
    const document = makeDocument();
    const camera = document.cameras[0];
    camera.name = 'Hero';
    camera.position = [3, -5, 6];
    camera.target = [0.5, 0, 1];
    camera.fov = 55;
    camera.projection = 'orthographic';
    camera.orthoScale = 12;
    const decoded = decodeLpoly(encodeLpoly(document, SETTINGS));
    expect(decoded.document.cameras).toHaveLength(1);
    expect(decoded.document.cameras[0].name).toBe('Hero');
    expect(decoded.document.cameras[0].position).toEqual([3, -5, 6]);
    expect(decoded.document.cameras[0].target).toEqual([0.5, 0, 1]);
    expect(decoded.document.cameras[0].fov).toBe(55);
    expect(decoded.document.cameras[0].projection).toBe('orthographic');
    expect(decoded.document.cameras[0].orthoScale).toBe(12);
  });

  it('round-trips animation tracks and keys', () => {
    const document = makeDocument();
    const track = document.animation.ensureTrack(document.nodes[0].id, 'node');
    track.setKey(0, document.nodes[0].transform, 'linear');
    track.setKey(12, {
      position: [3, 0, 1],
      rotation: [0, 0.4, 0],
      scale: [1, 1, 1]
    }, 'step', ['position', 'rotation']);
    const decoded = decodeLpoly(encodeLpoly(document, SETTINGS));
    const restored = decoded.document.animation.getTrack(document.nodes[0].id);
    expect(restored?.keyframes).toHaveLength(2);
    expect(restored?.keyframes[1].frame).toBe(12);
    expect(restored?.keyframes[1].interpolation).toBe('step');
    expect(restored?.keyframes[1].transform.position).toEqual([3, 0, 1]);
    expect(restored?.keyframes[1].channels).toEqual(['position', 'rotation']);
  });

  it('round-trips keyed deformation tracks', () => {
    const document = makeDocument();
    const track = document.animation.ensureDeformTrack(document.nodes[0].id);
    track.setAxis('x');
    track.setKey(0, { twist: 0, stretch: 1, bend: 0, taper: 1 });
    track.setKey(12, { twist: 45, stretch: 1.4, bend: -20, taper: 0.8 }, 'step');
    const decoded = decodeLpoly(encodeLpoly(document, SETTINGS)).document.animation;
    const restored = decoded.getDeformTrack(document.nodes[0].id);
    expect(restored?.axis).toBe('x');
    expect(restored?.keyframes).toHaveLength(2);
    expect(restored?.keyframes[1]).toMatchObject({
      frame: 12,
      twist: 45,
      stretch: 1.4,
      bend: -20,
      taper: 0.8,
      interpolation: 'step'
    });
  });

  it('round-trips multiple animation clips and the active clip', () => {
    const document = makeDocument();
    const first = document.animation.activeClip;
    first.name = 'Idle';
    document.animation
      .ensureTrack(document.nodes[0].id, 'node')
      .setKey(0, document.nodes[0].transform);
    const second = document.animation.createClip('Walk');
    second.startFrame = 10;
    second.endFrame = 30;
    document.animation
      .ensureTrack(document.nodes[0].id, 'node')
      .setKey(10, {
        position: [4, 0, 0],
        rotation: [0, 0, 0],
        scale: [1, 1, 1]
      });
    document.animation.setActiveClip(second.id);

    const bytes = encodeLpoly(document, SETTINGS);
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    expect(view.getUint16(8, true)).toBe(14);
    const decoded = decodeLpoly(bytes).document.animation;
    expect(decoded.clips.map((clip) => clip.name)).toEqual(['Idle', 'Walk']);
    expect(decoded.activeClipId).toBe(second.id);
    expect(decoded.activeClip.startFrame).toBe(10);
    expect(decoded.activeClip.endFrame).toBe(30);
    expect(decoded.getTrack(document.nodes[0].id)?.keyframes[0].transform.position)
      .toEqual([4, 0, 0]);
    expect(decoded.clips[0].tracks[0].keyframes[0].transform.position).toEqual([
      0, 0, 0
    ]);
  });

  it('round-trips procedural animation modulators', () => {
    const document = makeDocument();
    const node = document.nodes[0];
    document.animation.activeClip.modulators.push(
      createModulator('lfo', 'node', node.id, {
        property: 'position',
        axis: 'z',
        waveform: 'square',
        sync: 'bpm',
        bpm: 128,
        amplitude: 0.75
      }),
      createModulator('orbit', 'camera', 'camera-1', {
        pivot: [1, 2, 0],
        radius: 6,
        height: 1.5,
        angularRate: 0.2
      })
    );
    const decoded = decodeLpoly(encodeLpoly(document, SETTINGS)).document.animation;
    const modulators = decoded.activeClip.modulators;
    expect(modulators).toHaveLength(2);
    expect(modulators[0]).toMatchObject({
      kind: 'lfo',
      targetKind: 'node',
      targetId: node.id,
      axis: 'z',
      waveform: 'square',
      sync: 'bpm',
      bpm: 128,
      amplitude: 0.75
    });
    expect(modulators[1]).toMatchObject({
      kind: 'orbit',
      targetKind: 'camera',
      pivot: [1, 2, 0],
      radius: 6,
      height: 1.5
    });
  });

  it('round-trips Step texture animation tracks', () => {
    const document = makeDocument();
    const node = document.nodes[0];
    const track = document.animation.ensureTextureTrack(node.id);
    track.setKey(0, 'texasset-1');
    track.setKey(12, 'texasset-2');
    track.setKey(24, null);

    const decoded = decodeLpoly(encodeLpoly(document, SETTINGS)).document;
    const restored = decoded.animation.getTextureTrack(node.id);
    expect(restored?.keyframes).toHaveLength(3);
    expect(restored?.evaluate(6)).toBe('texasset-1');
    expect(restored?.evaluate(12)).toBe('texasset-2');
    expect(restored?.evaluate(30)).toBeNull();
  });

  it('round-trips Mesh Motion tracks and interpolates their deltas', () => {
    const document = makeDocument();
    const node = document.nodes[0];
    const track = document.animation.ensureMeshTrack(node.id);
    const posed = node.mesh.positions.slice();
    posed[0] += 0.25;
    posed[4] += 0.5;
    track.setPoseKey(0, node.mesh.positions, posed, 'linear');
    const posedLater = node.mesh.positions.slice();
    posedLater[0] += 0.75;
    posedLater[4] += 1;
    track.setPoseKey(12, node.mesh.positions, posedLater, 'linear');

    const decoded = decodeLpoly(encodeLpoly(document, SETTINGS)).document;
    const restored = decoded.animation.getMeshTrack(node.id);
    expect(restored?.keyframes).toHaveLength(2);
    expect(restored?.vertexIndices).toEqual([0, 1]);
    const mid = restored?.evaluate(6);
    expect(mid?.[0]).toBeCloseTo(0.5);
    expect(mid?.[4]).toBeCloseTo(0.75);
    expect(restored?.keyframes[1].interpolation).toBe('linear');
  });

  it('round-trips an explicit default Mesh Motion key', () => {
    const document = makeDocument();
    const node = document.nodes[0];
    const track = document.animation.ensureMeshTrack(node.id);
    expect(
      track.setPoseKey(0, node.mesh.positions, node.mesh.positions, 'linear')
    ).toBe(true);
    const decoded = decodeLpoly(encodeLpoly(document, SETTINGS)).document;
    const restored = decoded.animation.getMeshTrack(node.id);
    expect(restored?.keyframes).toHaveLength(1);
    expect(restored?.vertexIndices).toEqual([]);
    expect([...(restored?.evaluate(0) ?? [])]).toEqual([]);
  });

  it('round-trips camera and light animation tracks', () => {
    const document = makeDocument();
    const camera = document.cameras[0];
    const light = document.lights[0];
    const cameraTrack = document.animation.ensureCameraTrack(camera.id);
    cameraTrack.setKey(0, {
      position: camera.position,
      target: camera.target,
      fov: camera.fov
    });
    cameraTrack.setKey(12, {
      position: [8, -8, 6],
      target: [0, 0, 0],
      fov: 60
    });
    const lightTrack = document.animation.ensureLightTrack(light.id);
    lightTrack.setKey(0, {
      position: light.position,
      direction: light.direction,
      intensity: light.intensity
    });
    lightTrack.setKey(12, {
      position: [4, 4, 8],
      direction: [0, 0, -1],
      intensity: 5
    });

    const decoded = decodeLpoly(encodeLpoly(document, SETTINGS)).document.animation;
    const restoredCamera = decoded.getCameraTrack(camera.id);
    const cameraMid = restoredCamera?.evaluate(6);
    expect(cameraMid?.position).toEqual([
      (camera.position[0] + 8) / 2,
      (camera.position[1] - 8) / 2,
      (camera.position[2] + 6) / 2
    ]);
    expect(cameraMid?.fov).toBeCloseTo((camera.fov + 60) / 2);
    const restoredLight = decoded.getLightTrack(light.id);
    const lightMid = restoredLight?.evaluate(6);
    expect(lightMid?.intensity).toBeCloseTo((light.intensity + 5) / 2);
    expect(lightMid?.position).toEqual([
      (light.position[0] + 4) / 2,
      (light.position[1] + 4) / 2,
      (light.position[2] + 8) / 2
    ]);
  });

  it('round-trips shape-weight animation tracks', () => {
    const document = makeDocument();
    const node = document.nodes[0];
    const key = node.addShapeKey('Smile');
    const track = document.animation.ensureWeightTrack(node.id, key.id);
    track.setKey(0, 0, 'step');
    track.setKey(24, 1, 'step');
    const decoded = decodeLpoly(encodeLpoly(document, SETTINGS));
    const restored = decoded.document.animation.getWeightTrack(node.id, key.id);
    expect(restored?.keyframes).toHaveLength(2);
    expect(restored?.evaluate(12)).toBe(0);
    expect(restored?.evaluate(24)).toBe(1);
    expect(restored?.keyframes[1].interpolation).toBe('step');
  });

  it('round-trips shape keys and evaluates weights', () => {
    const document = makeDocument();
    const node = document.nodes[0];
    const key = node.addShapeKey('Smile');
    key.weight = 0.75;
    key.targetPositions[0] += 2;
    const decoded = decodeLpoly(encodeLpoly(document, SETTINGS));
    const restored = decoded.document.nodes[0];
    expect(restored.shapeKeys).toHaveLength(1);
    expect(restored.shapeKeys[0].name).toBe('Smile');
    expect(restored.shapeKeys[0].weight).toBe(0.75);
    expect(restored.getEvaluatedMesh().mesh.positions[0]).toBeCloseTo(
      node.mesh.positions[0] + 1.5
    );
  });

  it('round-trips shape-key visibility and list order', () => {
    const document = makeDocument();
    const node = document.nodes[0];
    const first = node.addShapeKey('First');
    const second = node.addShapeKey('Second');
    second.targetPositions[0] += 2;
    second.weight = 1;
    first.visible = false;
    node.reorderShapeKeys(second.id, first.id, false);
    const decoded = decodeLpoly(encodeLpoly(document, SETTINGS)).document.nodes[0];
    expect(decoded.shapeKeys.map((key) => key.name)).toEqual(['Second', 'First']);
    expect(decoded.shapeKeys[1].visible).toBe(false);
    expect(decoded.shapeKeys[0].visible).toBe(true);
    expect(decoded.shapeKeys[1].weight).toBe(0);
  });

  it('excludes hidden shape keys from evaluation', () => {
    const document = makeDocument();
    const node = document.nodes[0];
    const key = node.addShapeKey('Hidden');
    key.targetPositions[0] += 2;
    key.weight = 1;
    key.visible = false;
    expect(node.getEvaluatedMesh().mesh.positions[0]).toBeCloseTo(
      node.mesh.positions[0]
    );
    key.visible = true;
    expect(node.getEvaluatedMesh().mesh.positions[0]).toBeCloseTo(
      node.mesh.positions[0] + 2
    );
  });

  it('round-trips simple node material palettes', () => {
    const document = makeDocument();
    const node = document.nodes[0];
    node.setMaterialPalette(['#cc331a', '#1a33cc']);
    node.mesh.faceMaterial[0] = 1;
    const decoded = decodeLpoly(encodeLpoly(document, SETTINGS));
    expect(decoded.document.nodes[0].materialPalette).toEqual([
      '#cc331a',
      '#1a33cc'
    ]);
    expect(decoded.document.nodes[0].mesh.faceMaterial[0]).toBe(1);
  });

  it('round-trips ambient-occlusion bake settings', () => {
    const document = makeDocument();
    document.ambientOcclusion = {
      enabled: true,
      strength: 0.65,
      distance: 2.5,
      bias: 0.02,
      samples: 16
    };
    const decoded = decodeLpoly(encodeLpoly(document, SETTINGS));
    expect(decoded.document.ambientOcclusion).toEqual({
      enabled: true,
      strength: 0.65,
      distance: 2.5,
      bias: 0.02,
      samples: 16
    });
  });

  it('round-trips document lights and ambient settings', () => {
    const document = makeDocument();
    document.ambientColor = '#20242c';
    document.ambientIntensity = 0.4;
    const point = document.createLight('point');
    point.name = 'Warm lamp';
    point.color = '#ff8844';
    point.intensity = 3.2;
    point.position = [2, -1, 3];
    point.castShadows = false;
    point.shadowSoftness = 0.72;
    document.insertLight(point);
    const decoded = decodeLpoly(encodeLpoly(document, SETTINGS));
    expect(decoded.document.ambientColor).toBe('#20242c');
    expect(decoded.document.ambientIntensity).toBe(0.4);
    expect(decoded.document.lights).toHaveLength(2);
    expect(decoded.document.lights[1].name).toBe('Warm lamp');
    expect(decoded.document.lights[1].position).toEqual([2, -1, 3]);
    expect(decoded.document.lights[1].kind).toBe('point');
    expect(decoded.document.lights[1].castShadows).toBe(false);
    expect(decoded.document.lights[1].shadowSoftness).toBeCloseTo(0.72);
  });

  it('round-trips a modifier stack', () => {
    const document = makeDocument();
    const node = document.nodes[0];
    node.setModifiers([
      {
        ...(createModifier('mirror') as MirrorModifier),
        id: 'm1',
        axis: 'y'
      },
      {
        id: 'm2',
        type: 'grid-array',
        enabled: false,
        countX: 3,
        countY: 1,
        spacingX: 2.5,
        spacingY: 1.5
      },
      { id: 'm3', type: 'radial-array', enabled: true, axis: 'z', count: 8 },
      {
        id: 'm4',
        type: 'outline',
        enabled: true,
        thickness: 4,
        units: 'screen',
        color: '#e07a5f'
      },
      {
        id: 'm5',
        type: 'solidify',
        enabled: true,
        thickness: 0.1,
        offset: -1
      },
      {
        id: 'm6',
        type: 'deform',
        enabled: true,
        mode: 'bend',
        axis: 'z',
        amount: 45
      },
      {
        id: 'm7',
        type: 'noise-displace',
        enabled: true,
        strength: 0.2,
        frequency: 3,
        seed: 7
      },
      {
        id: 'm8',
        type: 'weld',
        enabled: false,
        threshold: 0.02
      },
      {
        id: 'm9',
        type: 'subdivision',
        enabled: true,
        levels: 2
      }
    ]);
    const bytes = encodeLpoly(document, SETTINGS);
    const decoded = decodeLpoly(bytes);
    expect(decoded.document.nodes[0].modifiers).toEqual(node.modifiers);
    const second = encodeLpoly(decoded.document, decoded.settings);
    expect(Array.from(second)).toEqual(Array.from(bytes));
  });

  it('round-trips audio assets and clip placement', () => {
    const document = makeDocument();
    const asset = new AudioAsset(
      'Ambience',
      'audio/wav',
      3.5,
      new Uint8Array([1, 2, 3, 4, 5]),
      new Float32Array(512).fill(0.5)
    );
    document.insertAudioAsset(asset);
    const clip = document.animation.activeClip;
    clip.audio = {
      assetId: asset.id,
      startFrame: 2,
      trimStart: 0.25,
      trimEnd: 2.75,
      gain: 0.8,
      muted: false
    };
    const bytes = encodeLpoly(document, SETTINGS);
    const decoded = decodeLpoly(bytes);
    expect(decoded.document.audioAssets).toHaveLength(1);
    const restored = decoded.document.audioAssets[0];
    expect(restored.id).toBe(asset.id);
    expect(restored.name).toBe('Ambience');
    expect(restored.duration).toBe(3.5);
    expect(Array.from(restored.bytes)).toEqual([1, 2, 3, 4, 5]);
    expect(decoded.document.animation.activeClip.audio).toEqual({
      assetId: asset.id,
      startFrame: 2,
      trimStart: 0.25,
      trimEnd: 2.75,
      gain: 0.8,
      muted: false
    });
    const second = encodeLpoly(decoded.document, decoded.settings);
    expect(Array.from(second)).toEqual(Array.from(bytes));
  });

  it('round-trips scatter batch and instance tint metadata', () => {
    const document = SceneDocument.createDefault();
    const node = document.nodes[0];
    node.scatterBatchId = 'scatter-batch';
    node.instanceColor = '#ff8844';
    const decoded = decodeLpoly(encodeLpoly(document, SETTINGS)).document;
    expect(decoded.nodes[0].scatterBatchId).toBe('scatter-batch');
    expect(decoded.nodes[0].instanceColor).toBe('#ff8844');
  });

  it('round-trips per-object smooth shading', () => {
    const document = SceneDocument.createDefault();
    document.nodes[0].surfaceShading = 'smooth';
    const decoded = decodeLpoly(encodeLpoly(document, SETTINGS)).document;
    expect(decoded.nodes[0].surfaceShading).toBe('smooth');
    expect(decoded.summaries()[0].surfaceShading).toBe('smooth');
  });

  it('round-trips linked mesh groups', () => {
    const document = SceneDocument.createDefault();
    const source = document.nodes[0];
    const linked = new MeshNode(
      source.mesh,
      source.primitive,
      'Linked copy'
    );
    source.linkGroupId = 'link-test';
    linked.linkGroupId = 'link-test';
    document.insertNode(linked);
    expect(source.linked).toBe(true);
    expect(linked.mesh).toBe(source.mesh);

    const decoded = decodeLpoly(
      encodeLpoly(document, SETTINGS)
    ).document;
    const restoredSource = decoded.nodes[0];
    const restoredLinked = decoded.nodes[1];
    expect(restoredSource.linked).toBe(true);
    expect(restoredLinked.linked).toBe(true);
    expect(restoredLinked.mesh).toBe(restoredSource.mesh);
    expect(restoredLinked.linkGroupId).toBe('link-test');
  });

  it('stores one mesh payload for a linked group', () => {
    const linkedDocument = SceneDocument.createDefault();
    const source = linkedDocument.nodes[0];
    const linked = new MeshNode(source.mesh, source.primitive, 'Linked copy');
    source.linkGroupId = 'link-size';
    linked.linkGroupId = 'link-size';
    linkedDocument.insertNode(linked);

    const independentDocument = SceneDocument.createDefault();
    const independentSource = independentDocument.nodes[0];
    const independent = new MeshNode(
      independentSource.mesh.withPositions(independentSource.mesh.positions),
      independentSource.primitive,
      'Independent copy'
    );
    independentDocument.insertNode(independent);

    const linkedBytes = encodeLpoly(linkedDocument, SETTINGS);
    const independentBytes = encodeLpoly(independentDocument, SETTINGS);
    expect(linkedBytes.length).toBeLessThan(independentBytes.length - 1000);
  });

  it('round-trips a source-linked group instance', () => {
    const document = SceneDocument.createDefault();
    const source = document.createGroup();
    source.name = 'House';
    document.insertGroup(source);
    const instance = new SceneGroup('House instance');
    instance.sourceGroupId = source.id;
    instance.transform.position = [4, 0, 0];
    document.insertGroup(instance);
    const decoded = decodeLpoly(encodeLpoly(document, SETTINGS)).document;
    const restored = decoded.groups[1];
    expect(restored.sourceGroupId).toBe(decoded.groups[0].id);
    expect(decoded.groupSummaries()[1].sourceGroupName).toBe('House');
  });

  it('round-trips groups and node parentage', () => {
    const document = makeDocument();
    const group = document.createGroup();
    group.setTransform({
      position: [2.5, 0.5, 0],
      rotation: [0, 0, 0.25],
      scale: [1, 1, 1]
    });
    document.insertGroup(group);
    document.nodes[0].parentId = group.id;
    document.nodes[2].parentId = group.id;

    const bytes = encodeLpoly(document, SETTINGS);
    const decoded = decodeLpoly(bytes);
    expect(decoded.document.groups).toHaveLength(1);
    expect(decoded.document.groups[0].name).toBe(group.name);
    expect(decoded.document.groups[0].transform.position).toEqual([
      2.5, 0.5, 0
    ]);
    expect(decoded.document.nodes[0].parentId).toBe(group.id);
    expect(decoded.document.nodes[1].parentId).toBeNull();
    expect(decoded.document.nodes[2].parentId).toBe(group.id);
    expect(snapshotGroup(decoded.document.groups[0])).toEqual(
      snapshotGroup(group)
    );

    const second = encodeLpoly(decoded.document, decoded.settings);
    expect(Array.from(second)).toEqual(Array.from(bytes));
  });


  it('round-trips the Texture + Wire shading setting', () => {
    const document = makeDocument();
    const bytes = encodeLpoly(document, {
      ...SETTINGS,
      shading: 'texture-wire'
    });
    const decoded = decodeLpoly(bytes);
    expect(decoded.settings.shading).toBe('texture-wire');
  });

  it('rejects corrupt checksums and foreign files', () => {
    const bytes = encodeLpoly(makeDocument(), SETTINGS);
    const corrupt = bytes.slice();
    corrupt[corrupt.length - 1] ^= 0xff;
    expect(() => decodeLpoly(corrupt)).toThrow(/checksum|manifest|payload/i);

    const foreign = bytes.slice();
    foreign[0] = 0;
    expect(() => decodeLpoly(foreign)).toThrow(/not a loupoli/i);
  });

  it('preserves a node snapshot across storage boundaries', () => {
    const node = new MeshNode(createGridMesh(2, 3), 'grid', 'Ground Patch');
    node.setPosition([1, 2, 3]);
    node.visible = false;
    const snapshot = snapshotNode(node);
    const restored = restoreNode(snapshot);
    expect(restored.name).toBe('Ground Patch');
    expect(restored.visible).toBe(false);
    expect(restored.transform.position).toEqual([1, 2, 3]);
    expect(restored.mesh.vertexCount).toBe(node.mesh.vertexCount);
    expect(Array.from(restored.mesh.positions)).toEqual(
      Array.from(node.mesh.positions)
    );
    expect(restored.mesh.boundaryEdgeCount).toBe(node.mesh.boundaryEdgeCount);
  });

  it('round-trips two texture assets with node bindings', () => {
    const document = makeDocument();
    document.nodes[0].textureId = 'texasset-1';
    document.nodes[1].textureId = 'texasset-2';
    const pngA = new Uint8Array([1, 2, 3, 4, 5]);
    const pngB = new Uint8Array([6, 7, 8, 9, 10, 11, 12]);
    const makeLayer = (id: string, png: Uint8Array) => ({
      id,
      name: 'Base',
      visible: true,
      opacity: 1,
      color: '#ffffff',
      pattern: 'solid' as const,
      blendMode: 'normal' as const,
      kind: 'fill' as const,
      role: 'color' as const,
      png
    });
    const bytes = encodeLpoly(document, SETTINGS, [
      {
        id: 'texasset-1',
        name: 'A',
        width: 64,
        height: 64,
        filter: 'nearest',
        alphaMode: 'opaque',
        activeId: 'texlayer-a',
        layers: [makeLayer('texlayer-a', pngA)]
      },
      {
        id: 'texasset-2',
        name: 'B',
        width: 128,
        height: 128,
        filter: 'linear',
        alphaMode: 'opaque',
        activeId: 'texlayer-b',
        layers: [makeLayer('texlayer-b', pngB)]
      }
    ]);
    const decoded = decodeLpoly(bytes);
    expect(decoded.textures).toHaveLength(2);
    expect(decoded.textures?.[0].layers[0].png).toEqual(pngA);
    expect(decoded.textures?.[1].layers[0].png).toEqual(pngB);
    expect(decoded.document.nodes[0].textureId).toBe('texasset-1');
    expect(decoded.document.nodes[1].textureId).toBe('texasset-2');
  });

  it('saves different assets that reuse a layer id', () => {
    const document = makeDocument();
    const png = new Uint8Array([1, 2, 3, 4]);
    const makeLayer = () => ({
      id: 'texlayer-shared',
      name: 'Base',
      visible: true,
      opacity: 1,
      color: '#ffffff',
      pattern: 'solid' as const,
      blendMode: 'normal' as const,
      kind: 'fill' as const,
      role: 'color' as const,
      png
    });
    const bytes = encodeLpoly(document, SETTINGS, [
      {
        id: 'texasset-a',
        name: 'A',
        width: 16,
        height: 16,
        filter: 'nearest',
        alphaMode: 'opaque',
        activeId: 'texlayer-shared',
        layers: [makeLayer()]
      },
      {
        id: 'texasset-b',
        name: 'B',
        width: 16,
        height: 16,
        filter: 'nearest',
        alphaMode: 'opaque',
        activeId: 'texlayer-shared',
        layers: [makeLayer()]
      }
    ]);
    const decoded = decodeLpoly(bytes);
    expect(decoded.textures).toHaveLength(2);
    expect(decoded.textures?.[0].activeId).toBe('texlayer-shared');
    expect(decoded.textures?.[1].activeId).toBe('texlayer-shared');
  });

  it('round-trips an empty scene', () => {
    const empty = new SceneDocument();
    const bytes = encodeLpoly(empty, SETTINGS);
    const decoded = decodeLpoly(bytes);
    expect(decoded.document.nodes).toHaveLength(0);
  });

  it('reads a v3 project with a default sun and v4-persisted lights', () => {
    const document = makeDocument();
    const v4 = encodeLpoly(document, SETTINGS);
    const view = new DataView(v4.buffer, v4.byteOffset, v4.byteLength);
    const manifestLength = view.getUint32(12, true);
    const payloadLength = view.getUint32(16, true);
    const manifest = JSON.parse(
      new TextDecoder().decode(v4.subarray(28, 28 + manifestLength))
    ) as Record<string, unknown>;
    delete manifest.lighting;
    manifest.version = 3;
    const nextManifest = new TextEncoder().encode(JSON.stringify(manifest));
    const payloadStart = (28 + manifestLength + 3) & ~3;
    const nextPayloadStart = (28 + nextManifest.byteLength + 3) & ~3;
    const next = new Uint8Array(nextPayloadStart + payloadLength);
    next.set(v4.subarray(0, 8));
    next.set(
      v4.subarray(payloadStart, payloadStart + payloadLength),
      nextPayloadStart
    );
    next.set(nextManifest, 28);
    const nextView = new DataView(next.buffer);
    nextView.setUint16(8, 3, true);
    nextView.setUint32(12, nextManifest.byteLength, true);
    nextView.setUint32(16, payloadLength, true);
    // Recompute the CRC for the v3-shaped file.
    const crcTable = new Uint32Array(256);
    for (let i = 0; i < 256; i += 1) {
      let value = i;
      for (let bit = 0; bit < 8; bit += 1) {
        value = (value & 1) !== 0 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
      }
      crcTable[i] = value >>> 0;
    }
    let crc = 0xffffffff;
    for (let i = 28; i < next.length; i += 1) {
      crc = crcTable[(crc ^ next[i]) & 0xff] ^ (crc >>> 8);
    }
    nextView.setUint32(20, (crc ^ 0xffffffff) >>> 0, true);
    const decoded = decodeLpoly(next);
    expect(decoded.document.lights).toHaveLength(1);
    expect(decoded.document.lights[0].name).toBe('Sun');
    expect(decoded.document.ambientIntensity).toBeCloseTo(0.22);
  });
});
