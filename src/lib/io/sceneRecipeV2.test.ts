import { describe, expect, it } from 'vitest';
import { MeshNode } from '../scene/MeshNode';
import { createReferencePlaneMesh } from '../geometry/primitives';
import { SceneCamera } from '../scene/SceneCamera';
import { SceneDocument } from '../scene/SceneDocument';
import { SceneGroup } from '../scene/SceneGroup';
import { SceneLight, createLightId } from '../scene/SceneLight';
import { DEFAULT_AMBIENT_OCCLUSION } from '../lighting/ao';
import { bytesToBase64, base64ToBytes } from './base64';
import {
  buildSceneRecipeV2Document,
  exportSceneRecipeV2,
  parseSceneRecipeV2,
  SCENE_RECIPE_VERSION_V2
} from './sceneRecipeV2';
import type { TextureAssetRecord } from '../texture/TextureLibrary';

const FAKE_PNG = new Uint8Array([
  137, 80, 78, 71, 13, 10, 26, 10, 1, 2, 3, 4
]);

function textureRecord(): TextureAssetRecord {
  return {
    id: 'tex-test',
    name: 'Mascot',
    width: 1,
    height: 1,
    filter: 'nearest',
    alphaMode: 'cutout',
    role: 'model',
    activeId: 'layer-fill',
    layers: [
      {
        id: 'layer-fill',
        name: 'Base',
        visible: true,
        opacity: 1,
        color: '#ffffff',
        pattern: 'solid',
        blendMode: 'normal',
        kind: 'fill',
        role: 'color',
        effect: null,
        png: FAKE_PNG
      },
      {
        id: 'layer-detail',
        name: 'Paint',
        visible: true,
        opacity: 0.8,
        color: '#c9f45c',
        pattern: 'solid',
        blendMode: 'multiply',
        kind: 'raster',
        role: 'detail',
        effect: null,
        png: FAKE_PNG
      }
    ]
  };
}

describe('scene recipe v2', () => {
  it('builds a minimal scene from primitive objects and accepts defaults', () => {
    const recipe = parseSceneRecipeV2({
      version: SCENE_RECIPE_VERSION_V2,
      name: 'Minimal',
      objects: [
        {
          primitive: 'cube',
          parameters: { width: 2 },
          color: '#ff0000'
        }
      ]
    });

    expect(recipe.environment.background.mode).toBe('solid');
    expect(recipe.textures).toEqual([]);
    expect(recipe.objects[0]).toMatchObject({
      id: 'object-1',
      name: null,
      primitive: 'cube',
      palette: ['#ff0000'],
      visible: true,
      doubleSided: false,
      shading: 'flat'
    });
    const built = buildSceneRecipeV2Document(recipe);
    expect(built.nodes).toHaveLength(1);
    expect(built.nodes[0].name).toBe('Cube');
    expect(built.nodes[0].materialPalette).toEqual(['#ff0000']);
    expect(built.cameras).toEqual([]);
    expect(built.lights).toEqual([]);
  });

  it('round-trips edited topology, groups, textures, cameras, lights, and environment', () => {
    const document = new SceneDocument();
    const source = new SceneGroup('Source');
    source.visible = false;
    source.setTransform({
      position: [1, 2, 3],
      rotation: [0, 0, 0.5],
      scale: [1, 1, 1]
    });
    document.insertGroup(source);
    const instance = new SceneGroup('Instance');
    instance.sourceGroupId = source.id;
    instance.setTransform({
      position: [4, 0, 0],
      rotation: [0, 0, -0.25],
      scale: [1, 1, 1]
    });
    document.insertGroup(instance);

    const cube = document.createNode('cube', 'tex-test');
    cube.name = 'Bear body';
    cube.parentId = source.id;
    cube.setTransform({
      position: [0.25, 0.5, 0.75],
      rotation: [0.1, 0.2, 0.3],
      scale: [1, 2, 3]
    });
    cube.setMaterialPalette(['#aaaaaa', '#bbbbbb']);
    cube.surfaceShading = 'smooth';
    cube.doubleSided = true;
    cube.visible = false;
    cube.textureOwned = true;
    cube.scatterBatchId = 'batch-1';
    cube.instanceColor = '#cccccc';
    cube.mesh.setVertexPosition(0, [2, 0, 0]);
    cube.mesh.setCornerUv(0, [0.25, 0.75]);
    cube.mesh.setEdgeSeam(0, true);
    cube.mesh.faceMaterial[0] = 1;
    document.insertNode(cube);

    const linked = new MeshNode(
      cube.mesh,
      cube.primitive,
      'Bear body linked',
      undefined,
      cube.textureId,
      cube.materialPalette
    );
    linked.parentId = source.id;
    linked.setTransform({
      position: [3, 0, 0],
      rotation: [0, 0, 0],
      scale: [1, 1, 1]
    });
    document.insertNode(linked);
    MeshNode.linkNodes([cube, linked], 'link-test');

    document.insertCamera(
      new SceneCamera({
        name: 'Portrait',
        position: [2, -3, 4],
        target: [0, 0, 1],
        fov: 50,
        projection: 'orthographic',
        orthoScale: 7
      })
    );
    document.insertLight(
      new SceneLight({
        id: createLightId(),
        name: 'Key',
        kind: 'point',
        color: '#ffeecc',
        intensity: 3,
        enabled: true,
        castShadows: false,
        shadowSoftness: 0.2,
        position: [1, 2, 3],
        direction: [0, -1, 0]
      })
    );
    document.background = {
      mode: 'skybox',
      solid: '#111111',
      gradientTop: '#223344',
      gradientBottom: '#556677',
      skyTop: '#6ba8df',
      skyHorizon: '#e8f0ee',
      skyGround: '#9fc2a5',
      cloudCoverage: 0.6
    };
    document.fog = {
      enabled: true,
      color: '#223344',
      mode: 'exp2',
      near: 2,
      far: 20,
      density: 0.12
    };
    document.ambientColor = '#8899aa';
    document.ambientIntensity = 0.5;
    document.ambientOcclusion = {
      ...DEFAULT_AMBIENT_OCCLUSION,
      enabled: true,
      samples: 16
    };

    const textures = [textureRecord()];
    const exported = exportSceneRecipeV2(document, textures, 'Mascot');
    const parsed = parseSceneRecipeV2(JSON.parse(JSON.stringify(exported)));
    const built = buildSceneRecipeV2Document(parsed);

    expect(parsed.textures).toHaveLength(1);
    expect(parsed.textures[0].layers).toHaveLength(2);
    expect(parsed.textures[0].layers[0].png).toBe(bytesToBase64(FAKE_PNG));
    expect(base64ToBytes(parsed.textures[0].layers[0].png)).toEqual(FAKE_PNG);

    expect(built.nodes).toHaveLength(2);
    const rebuilt = built.nodes[0];
    expect(rebuilt.name).toBe('Bear body');
    expect(rebuilt.textureId).toBe('tex-test');
    expect(rebuilt.textureOwned).toBe(true);
    expect(rebuilt.parentId).not.toBeNull();
    expect(rebuilt.materialPalette).toEqual(['#aaaaaa', '#bbbbbb']);
    expect(rebuilt.surfaceShading).toBe('smooth');
    expect(rebuilt.doubleSided).toBe(true);
    expect(rebuilt.visible).toBe(false);
    expect(rebuilt.scatterBatchId).toBe('batch-1');
    expect(rebuilt.instanceColor).toBe('#cccccc');
    expect(rebuilt.transform.position).toEqual([0.25, 0.5, 0.75]);
    expect(rebuilt.transform.rotation[2]).toBeCloseTo(0.3);
    expect(rebuilt.transform.scale).toEqual([1, 2, 3]);
    expect(rebuilt.mesh.vertexCount).toBe(cube.mesh.vertexCount);
    expect(Array.from(rebuilt.mesh.positions)).toEqual(
      Array.from(cube.mesh.positions)
    );
    expect(Array.from(rebuilt.mesh.heUv)).toEqual(Array.from(cube.mesh.heUv));
    expect(Array.from(rebuilt.mesh.edgeFlags)).toEqual(
      Array.from(cube.mesh.edgeFlags)
    );
    expect(Array.from(rebuilt.mesh.faceMaterial)).toEqual(
      Array.from(cube.mesh.faceMaterial)
    );

    expect(rebuilt.linkedGroupSize).toBe(2);
    expect(built.nodes[1].mesh).toBe(rebuilt.mesh);
    expect(built.nodes[1].name).toBe('Bear body linked');

    const rebuiltSource = built.groups.find((group) => group.name === 'Source');
    const rebuiltInstance = built.groups.find(
      (group) => group.name === 'Instance'
    );
    expect(rebuiltSource).toBeDefined();
    expect(rebuiltInstance).toBeDefined();
    expect(rebuiltSource?.visible).toBe(false);
    expect(rebuiltInstance?.sourceGroupId).toBe(rebuiltSource?.id);
    expect(rebuiltSource?.sourceGroupId).toBeNull();
    expect(rebuilt.parentId).toBe(rebuiltSource?.id);

    expect(built.cameras).toHaveLength(1);
    expect(built.cameras[0].name).toBe('Portrait');
    expect(built.cameras[0].projection).toBe('orthographic');
    expect(built.cameras[0].orthoScale).toBe(7);
    expect(built.lights).toHaveLength(1);
    expect(built.lights[0].name).toBe('Key');
    expect(built.lights[0].kind).toBe('point');
    expect(built.lights[0].direction[1]).toBeCloseTo(-1);
    expect(built.background).toEqual(document.background);
    expect(built.fog).toEqual(document.fog);
    expect(built.ambientColor).toBe('#8899aa');
    expect(built.ambientIntensity).toBe(0.5);
    expect(built.ambientOcclusion).toEqual(document.ambientOcclusion);
  });

  it('round-trips reference image roles and presentation settings', () => {
    const document = new SceneDocument();
    const record = textureRecord();
    const referenceTexture: TextureAssetRecord = {
      ...record,
      id: 'tex-reference',
      name: 'Reference',
      role: 'reference'
    };
    const reference = new MeshNode(
      createReferencePlaneMesh(),
      'reference',
      'Reference image',
      undefined,
      referenceTexture.id,
      []
    );
    reference.setReference({ opacity: 0.45, inFront: true });
    document.insertNode(reference);

    const exported = exportSceneRecipeV2(document, [referenceTexture], 'Ref board');
    const parsed = parseSceneRecipeV2(JSON.parse(JSON.stringify(exported)));
    expect(parsed.textures[0].role).toBe('reference');
    expect(parsed.objects[0].reference).toEqual({
      opacity: 0.45,
      inFront: true
    });
    const built = buildSceneRecipeV2Document(parsed);
    expect(built.nodes[0].reference).toEqual({
      opacity: 0.45,
      inFront: true
    });
    expect(built.nodes[0].textureId).toBe('tex-reference');
  });

  it('refuses to silently drop project-only shape key data on export', () => {
    const document = new SceneDocument();
    const cube = document.createNode('cube');
    cube.addShapeKey('Smile');
    document.insertNode(cube);
    expect(() => exportSceneRecipeV2(document, [], 'Shape test')).toThrow(
      /shape keys|Mesh Motion/
    );
  });

  it('rejects malformed mesh refs, textures, and unknown fields', () => {
    expect(() =>
      parseSceneRecipeV2({
        version: 2,
        objects: [{ id: 'a', primitive: 'cube', meshRef: 'missing' }]
      })
    ).toThrow(/meshRef/);
    expect(() =>
      parseSceneRecipeV2({
        version: 2,
        objects: [],
        textures: [{ id: 'missing' }]
      })
    ).toThrow();
    expect(() =>
      parseSceneRecipeV2({
        version: 2,
        objects: [{ primitive: 'cube', texture: 'missing' }]
      })
    ).toThrow(/Texture reference/);
    expect(() =>
      parseSceneRecipeV2({
        version: 2,
        objects: [{ primitive: 'cube', extra: true }]
      })
    ).toThrow(/Unknown field/);
    expect(() =>
      parseSceneRecipeV2({
        version: 2,
        objects: [{ primitive: 'cube', mesh: { encoding: 'bad' } }]
      })
    ).toThrow();
  });
});
