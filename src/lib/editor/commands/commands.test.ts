import { describe, expect, it } from 'vitest';
import { decodeLpoly, encodeLpoly, type ProjectSettings } from '../../project/lpoly';
import { applyJournalPatch, type JournalPatch } from '../../project/journal';
import { SceneDocument } from '../../scene/SceneDocument';
import { History } from '../History';
import { deleteSelectedElements } from '../../geometry/topology';
import { CreateMeshNodeCommand } from './CreateMeshNodeCommand';
import {
  CreateLinkedNodeCommand,
  MakeNodeUniqueCommand
} from './LinkedNodeCommands';
import { ScatterInstancesCommand } from './ScatterInstancesCommand';
import { CreateGroupInstanceCommand } from './GroupInstanceCommand';
import { SetNodeSurfaceShadingCommand } from './SurfaceShadingCommand';
import { SetAnimationCommand } from './AnimationCommands';
import { SetShapeKeysCommand } from './ShapeKeyCommands';
import { CaptureShapeKeyCommand } from './CaptureShapeKeyCommand';
import {
  CreateCameraCommand,
  DeleteCameraCommand,
  UpdateCameraCommand
} from './CameraCommands';
import { ReplaceMeshCommand } from './ReplaceMeshCommand';
import { JoinNodesCommand } from './JoinNodesCommand';
import { joinMeshNodes } from '../joinMeshes';
import { DeleteMeshNodeCommand } from './DeleteMeshNodeCommand';
import { MoveVertexCommand } from './MoveVertexCommand';
import { TransformNodeCommand } from './TransformNodeCommand';
import { SetModifiersCommand } from './SetModifiersCommand';
import { RenameGroupCommand, RenameNodeCommand } from './RenameCommands';
import {
  CreateLightCommand,
  DeleteLightCommand,
  SetAmbientLightCommand,
  SetBackgroundCommand,
  SetFogCommand,
  UpdateLightCommand
} from './LightCommands';
import {
  ReorderGroupCommand,
  ReorderNodeCommand,
  SetNodeVisibilityCommand
} from './SceneOrderCommands';
import { SceneGroup } from '../../scene/SceneGroup';
import {
  CreateGroupCommand,
  TransformGroupCommand,
  UngroupGroupCommand
} from './GroupCommands';
import { bakeGroupTransform } from '../groupTransforms';

const SETTINGS: ProjectSettings = {
  shading: 'unlit',
  ps1Snap: false,
  ps1Affine: false
};

function applyPatches(
  document: SceneDocument,
  patch: JournalPatch | readonly JournalPatch[] | null
): void {
  if (!patch) {
    return;
  }
  for (const item of (Array.isArray(patch) ? patch : [patch]) as readonly JournalPatch[]) {
    applyJournalPatch(document, item);
  }
}

function validateAll(document: SceneDocument): void {
  for (const node of document.nodes) {
    expect(() => node.mesh.validate()).not.toThrow();
  }
}

describe('scene commands and journal', () => {
  it('reorders and hides scene nodes with localized undo', () => {
    const document = SceneDocument.createDefault();
    const history = new History();
    const cube = document.createNode('cube');
    document.insertNode(cube, 1);
    const reorder = new ReorderNodeCommand(document, cube, 1, 0);
    history.execute(reorder);
    expect(document.nodes.map((node) => node.name)).toEqual(['Cube', 'QuadSphere']);
    expect(reorder.journalPatch('forward')).toEqual({
      type: 'reorder-node',
      nodeId: cube.id,
      index: 0
    });
    history.undo();
    expect(document.nodes.map((node) => node.name)).toEqual(['QuadSphere', 'Cube']);

    const hide = new SetNodeVisibilityCommand(cube, false);
    history.execute(hide);
    expect(cube.visible).toBe(false);
    history.undo();
    expect(cube.visible).toBe(true);
  });

  it('reorders scene groups with undo and localized journal updates', () => {
    const document = SceneDocument.createDefault();
    const history = new History();
    const first = document.createGroup();
    document.insertGroup(first);
    const second = document.createGroup();
    document.insertGroup(second);
    const reorder = new ReorderGroupCommand(document, first, 0, 1);

    history.execute(reorder);
    expect(document.groups.map((group) => group.name)).toEqual([
      'Group 2',
      'Group 1'
    ]);
    expect(reorder.journalPatch('forward')).toEqual({
      type: 'reorder-group',
      groupId: first.id,
      index: 1
    });

    history.undo();
    expect(document.groups.map((group) => group.name)).toEqual([
      'Group 1',
      'Group 2'
    ]);
    history.redo();
    expect(document.groups.map((group) => group.name)).toEqual([
      'Group 2',
      'Group 1'
    ]);

    const replay = SceneDocument.createDefault();
    replay.insertGroup(new SceneGroup('Group 1', first.id));
    replay.insertGroup(new SceneGroup('Group 2', second.id));
    applyJournalPatch(replay, reorder.journalPatch('forward'));
    expect(replay.groups.map((group) => group.name)).toEqual([
      'Group 2',
      'Group 1'
    ]);
  });

  it('undoes and redoes localized primitive creation and deletion', () => {
    const document = SceneDocument.createDefault();
    const history = new History();
    const cylinder = document.createNode('cylinder');
    const create = new CreateMeshNodeCommand(document, cylinder, 1);

    history.execute(create);
    expect(document.nodes.map((node) => node.name)).toEqual([
      'QuadSphere',
      'Cylinder'
    ]);
    validateAll(document);

    history.undo();
    expect(document.nodes.map((node) => node.name)).toEqual(['QuadSphere']);
    history.redo();
    expect(document.nodes.map((node) => node.name)).toEqual([
      'QuadSphere',
      'Cylinder'
    ]);

    const sphere = document.nodes[0];
    const remove = new DeleteMeshNodeCommand(document, sphere, 0);
    history.execute(remove);
    expect(document.nodes.map((node) => node.name)).toEqual(['Cylinder']);
    validateAll(document);

    history.undo();
    expect(document.nodes.map((node) => node.name)).toEqual([
      'QuadSphere',
      'Cylinder'
    ]);
    validateAll(document);
  });

  it('reconstructs a scene from a checkpoint and recorded deltas', () => {
    const document = SceneDocument.createDefault();
    const checkpoint = encodeLpoly(document, SETTINGS);
    const replay = decodeLpoly(checkpoint).document;
    const history = new History();
    const patches: JournalPatch[] = [];

    const addCylinder = new CreateMeshNodeCommand(
      document,
      document.createNode('cylinder'),
      1
    );
    history.execute(addCylinder);
    patches.push(addCylinder.journalPatch!('forward')!);

    const sphere = document.nodes[0];
    const before = sphere.mesh.getVertexPosition(0);
    const after: [number, number, number] = [
      before[0] + 0.2,
      before[1] + 0.1,
      before[2]
    ];
    const move = new MoveVertexCommand(
      sphere.mesh,
      0,
      before,
      after,
      sphere.id
    );
    history.execute(move);
    const movePatch = move.journalPatch!('forward')!;
    patches.push(
      ...((Array.isArray(movePatch) ? movePatch : [movePatch]) as JournalPatch[])
    );

    const remove = new DeleteMeshNodeCommand(document, sphere, 0);
    history.execute(remove);
    patches.push(remove.journalPatch!('forward')!);

    for (const patch of patches) {
      applyJournalPatch(replay, patch);
    }

    expect(replay.nodes.map((node) => node.name)).toEqual(['Cylinder']);
    validateAll(replay);

    const checkpointWithDeletedSphere = encodeLpoly(replay, SETTINGS);
    const decoded = decodeLpoly(checkpointWithDeletedSphere);
    expect(decoded.document.nodes).toHaveLength(1);
    expect(decoded.document.nodes[0].primitive).toBe('cylinder');
  });

  it('restores a 100-edit vertex session exactly within the history budget', () => {
    const document = SceneDocument.createDefault();
    const mesh = document.nodes[0].mesh;
    const nodeId = document.nodes[0].id;
    const initialState = encodeLpoly(document, SETTINGS);
    const history = new History();
    const original = mesh.getVertexPosition(0);

    for (let edit = 0; edit < 100; edit += 1) {
      const before = mesh.getVertexPosition(0);
      const amplitude = (edit % 5) * 0.03;
      const after: [number, number, number] = [
        original[0] + amplitude,
        original[1] + amplitude * 0.5,
        original[2] + amplitude * 0.25
      ];
      history.execute(
        new MoveVertexCommand(mesh, 0, before, after, nodeId)
      );
    }

    expect(history.getState().undoCount).toBe(100);
    expect(history.getState().retainedBytes).toBeLessThan(32 * 1024 * 1024);

    for (let edit = 0; edit < 100; edit += 1) {
      expect(history.undo()).toBe(true);
    }

    expect(mesh.getVertexPosition(0)).toEqual(original);
    expect(Array.from(encodeLpoly(document, SETTINGS))).toEqual(
      Array.from(initialState)
    );
    validateAll(document);
  });


  it('commits and journals a localized object transform', () => {
    const document = SceneDocument.createDefault();
    const node = document.nodes[0];
    const before = {
      position: [...node.transform.position] as [number, number, number],
      rotation: [...node.transform.rotation] as [number, number, number],
      scale: [...node.transform.scale] as [number, number, number]
    };
    const after = {
      position: [1.5, -0.5, 0.25] as [number, number, number],
      rotation: [0.1, 0.2, 0.3] as [number, number, number],
      scale: [1.2, 0.8, 2] as [number, number, number]
    };
    const history = new History();
    const command = new TransformNodeCommand(node, before, after);

    history.execute(command);
    expect(node.transform).toEqual(after);
    validateAll(document);

    const checkpoint = encodeLpoly(document, SETTINGS);
    const replay = decodeLpoly(checkpoint).document;
    applyPatches(replay, command.journalPatch('forward'));
    expect(replay.nodes[0].transform).toEqual(after);
    applyPatches(replay, command.journalPatch('backward'));
    expect(replay.nodes[0].transform).toEqual(before);

    history.undo();
    expect(node.transform).toEqual(before);
    history.redo();
    expect(node.transform).toEqual(after);
  });




  it('sets a modifier stack with undo and journal replay', () => {
    const document = SceneDocument.createDefault();
    const node = document.nodes[0];
    const before = node.modifiers;
    const after = [
      {
        id: 'mirror-a',
        type: 'mirror' as const,
        enabled: true,
        axis: 'x' as const,
        flip: false,
        clip: true,
        merge: true,
        mergeThreshold: 0.001,
        mirrorUv: false
      }
    ];
    const checkpoint = encodeLpoly(document, SETTINGS);
    const replay = decodeLpoly(checkpoint).document;
    const command = new SetModifiersCommand(node, before, after, 'Add Mirror');
    const history = new History();
    history.execute(command);
    expect(node.modifiers).toHaveLength(1);
    applyPatches(replay, command.journalPatch('forward'));
    expect(replay.nodes[0].modifiers).toHaveLength(1);
    history.undo();
    expect(node.modifiers).toHaveLength(0);
    applyPatches(replay, command.journalPatch('backward'));
    expect(replay.nodes[0].modifiers).toHaveLength(0);
    history.redo();
    expect(node.modifiers[0].type).toBe('mirror');
  });

  it('renames an untouched primitive when a vertex edit commits', () => {
    const document = SceneDocument.createDefault();
    const node = document.nodes[0];
    const beforeName = node.name;
    const before = node.mesh.getVertexPosition(0);
    const after: [number, number, number] = [before[0] + 1, before[1], before[2]];
    const command = new MoveVertexCommand(
      node.mesh,
      0,
      before,
      after,
      node.id,
      node
    );
    const history = new History();
    history.execute(command);
    expect(node.name).toBe('Custom');
    const checkpoint = encodeLpoly(document, SETTINGS);
    const replay = decodeLpoly(checkpoint).document;
    applyPatches(replay, command.journalPatch('forward'));
    expect(replay.nodes[0].name).toBe('Custom');
    applyPatches(replay, command.journalPatch('backward'));
    expect(replay.nodes[0].name).toBe(beforeName);
    history.undo();
    expect(node.name).toBe(beforeName);
    history.redo();
    expect(node.name).toBe('Custom');
  });

  it('creates, transforms, and dissolves a group with journal replay', () => {
    const document = SceneDocument.createDefault();
    const history = new History();
    const node = document.nodes[0];
    const cylinder = document.createNode('cylinder');
    cylinder.setPosition([2, 0, 0]);
    document.insertNode(cylinder, 1);
    const group = document.createGroup();
    const pivot: [number, number, number] = [1, 0, 0];
    group.setTransform({ position: pivot, rotation: [0, 0, 0], scale: [1, 1, 1] });
    const checkpoint = encodeLpoly(document, SETTINGS);
    const replay = decodeLpoly(checkpoint).document;
    const children = [node, cylinder].map((child) => {
      const beforeTransform = {
        position: [...child.transform.position] as [number, number, number],
        rotation: [...child.transform.rotation] as [number, number, number],
        scale: [...child.transform.scale] as [number, number, number]
      };
      return {
        node: child,
        beforeParentId: null,
        beforeTransform,
        afterParentId: group.id,
        afterTransform: {
          position: [
            beforeTransform.position[0] - pivot[0],
            beforeTransform.position[1] - pivot[1],
            beforeTransform.position[2] - pivot[2]
          ] as [number, number, number],
          rotation: [...beforeTransform.rotation] as [number, number, number],
          scale: [...beforeTransform.scale] as [number, number, number]
        }
      };
    });
    const create = new CreateGroupCommand(document, group, 0, children);
    history.execute(create);
    expect(document.groups).toHaveLength(1);
    expect(document.nodes.every((item) => item.parentId === group.id)).toBe(true);
    expect(document.nodes[0].transform.position[0]).toBe(-1);
    for (const patch of create.journalPatch('forward')) {
      applyJournalPatch(replay, patch);
    }
    expect(replay.groups).toHaveLength(1);
    expect(replay.nodes.every((item) => item.parentId === group.id)).toBe(true);

    const before = {
      position: [1, 0, 0] as [number, number, number],
      rotation: [0, 0, 0] as [number, number, number],
      scale: [1, 1, 1] as [number, number, number]
    };
    const after = {
      position: [2, 2, 0] as [number, number, number],
      rotation: [0, 0, 0.4] as [number, number, number],
      scale: [1, 1, 1] as [number, number, number]
    };
    const transform = new TransformGroupCommand(group, before, after);
    history.execute(transform);
    expect(group.transform.position).toEqual([2, 2, 0]);
    applyPatches(replay, transform.journalPatch('forward'));
    expect(replay.groups[0].transform.position).toEqual([2, 2, 0]);

    const ungroupChildren = document.nodes.map((child) => {
      const beforeTransform = {
        position: [...child.transform.position] as [number, number, number],
        rotation: [...child.transform.rotation] as [number, number, number],
        scale: [...child.transform.scale] as [number, number, number]
      };
      return {
        node: child,
        beforeParentId: group.id,
        beforeTransform,
        afterParentId: null,
        afterTransform: bakeGroupTransform(group.transform, beforeTransform)
      };
    });
    const ungroup = new UngroupGroupCommand(
      document,
      group,
      0,
      ungroupChildren
    );
    history.execute(ungroup);
    expect(document.groups).toHaveLength(0);
    expect(document.nodes.every((item) => item.parentId === null)).toBe(true);
    for (const patch of ungroup.journalPatch('forward')) {
      applyJournalPatch(replay, patch);
    }
    expect(replay.groups).toHaveLength(0);
    expect(replay.nodes.every((item) => item.parentId === null)).toBe(true);

    history.undo();
    history.undo();
    expect(document.groups).toHaveLength(1);
    expect(document.nodes.every((item) => item.parentId === group.id)).toBe(true);
    expect(group.transform.position).toEqual([1, 0, 0]);
    history.undo();
    expect(document.groups).toHaveLength(0);
    expect(document.nodes.every((item) => item.parentId === null)).toBe(true);
  });

  it('deletes selected faces through a localized mesh snapshot and journal', () => {
    const document = SceneDocument.createDefault();
    const node = document.nodes[0];
    const checkpoint = encodeLpoly(document, SETTINGS);
    const replay = decodeLpoly(checkpoint).document;
    const before = node.mesh;
    const after = deleteSelectedElements(before, 'face', [0, 2]);
    const command = new ReplaceMeshCommand(
      node,
      before,
      after,
      'Delete 2 faces'
    );
    const history = new History();
    history.execute(command);

    expect(node.mesh.faceCount).toBe(before.faceCount - 2);
    expect(node.mesh.boundaryEdgeCount).toBeGreaterThan(0);
    validateAll(document);

    applyPatches(replay, command.journalPatch('forward'));
    expect(replay.nodes[0].mesh.faceCount).toBe(after.faceCount);
    expect(replay.nodes[0].mesh.boundaryEdgeCount).toBe(
      after.boundaryEdgeCount
    );
    applyPatches(replay, command.journalPatch('backward'));
    expect(replay.nodes[0].mesh.faceCount).toBe(before.faceCount);

    history.undo();
    expect(node.mesh).toBe(before);
    history.redo();
    expect(node.mesh).toBe(after);
  });


  it('joins objects in target space with scene undo and journal replay', () => {
    const document = SceneDocument.createDefault();
    const target = document.nodes[0];
    const source = document.createNode('cylinder');
    source.setPosition([2.5, 0.75, 0.25]);
    source.setTransform({
      position: [2.5, 0.75, 0.25],
      rotation: [0.2, 0.1, 0.3],
      scale: [0.75, 1.25, 0.5]
    });
    document.insertNode(source, 1);
    const sourceFaceCount = source.mesh.faceCount;
    const targetFaceCount = target.mesh.faceCount;
    const before = target.mesh;
    const after = joinMeshNodes([target, source], target);
    expect(after.faceCount).toBe(targetFaceCount + sourceFaceCount);
    expect(() => after.validate()).not.toThrow();

    const checkpoint = encodeLpoly(document, SETTINGS);
    const replay = decodeLpoly(checkpoint).document;
    const command = new JoinNodesCommand(document, target, before, after, [
      { node: source, index: 1 }
    ]);
    const history = new History();
    history.execute(command);
    expect(document.nodes).toHaveLength(1);
    expect(target.mesh).toBe(after);
    validateAll(document);

    const forward = command.journalPatch('forward');
    for (const patch of forward) {
      applyJournalPatch(replay, patch);
    }
    expect(replay.nodes).toHaveLength(1);
    expect(replay.nodes[0].mesh.faceCount).toBe(after.faceCount);

    history.undo();
    expect(document.nodes).toHaveLength(2);
    expect(document.nodes[1]).toBe(source);
    expect(target.mesh).toBe(before);

    const backward = command.journalPatch('backward');
    for (const patch of backward) {
      applyJournalPatch(replay, patch);
    }
    expect(replay.nodes).toHaveLength(2);
    expect(replay.nodes[1].id).toBe(source.id);
    expect(replay.nodes[0].mesh.faceCount).toBe(targetFaceCount);
    validateAll(replay);
  });

  it('keeps every mesh valid through a randomized structural command sequence', () => {
    const document = SceneDocument.createDefault();
    const history = new History();
    let seed = 0x51a7c0de;
    const random = (): number => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 0x100000000;
    };
    const kinds = ['quadsphere', 'cylinder', 'grid', 'cube'] as const;

    for (let step = 0; step < 80; step += 1) {
      const action = Math.floor(random() * 5);
      if (action === 0 && document.nodes.length < 8) {
        const node = document.createNode(kinds[Math.floor(random() * kinds.length)]);
        node.setPosition([document.nodes.length * 2, 0, 0]);
        history.execute(
          new CreateMeshNodeCommand(document, node, document.nodes.length)
        );
      } else if (action === 1 && document.nodes.length > 0) {
        const index = Math.floor(random() * document.nodes.length);
        const node = document.nodes[index];
        history.execute(new DeleteMeshNodeCommand(document, node, index));
      } else if (action === 2 && document.nodes.length > 0) {
        const node = document.nodes[Math.floor(random() * document.nodes.length)];
        const vertex = Math.floor(random() * node.mesh.vertexCount);
        const before = node.mesh.getVertexPosition(vertex);
        const after: [number, number, number] = [
          before[0] + random() * 0.2 - 0.1,
          before[1] + random() * 0.2 - 0.1,
          before[2] + random() * 0.2 - 0.1
        ];
        history.execute(
          new MoveVertexCommand(node.mesh, vertex, before, after, node.id)
        );
      } else if (action === 3) {
        history.undo();
      } else {
        history.redo();
      }

      const ids = new Set<string>();
      for (const node of document.nodes) {
        expect(ids.has(node.id)).toBe(false);
        ids.add(node.id);
        expect(() => node.mesh.validate()).not.toThrow();
      }
    }

    expect(history.getState().retainedBytes).toBeLessThan(32 * 1024 * 1024);
  });

  it('renames objects and groups with undo and journal replay', () => {
    const document = SceneDocument.createDefault();
    const history = new History();
    const node = document.nodes[0];
    const replay = decodeLpoly(encodeLpoly(document, SETTINGS)).document;
    const renameNode = new RenameNodeCommand(node, node.name, 'Body');
    history.execute(renameNode);
    expect(document.nodes[0].name).toBe('Body');
    applyJournalPatch(replay, renameNode.journalPatch('forward'));
    expect(replay.nodes[0].name).toBe('Body');
    history.undo();
    expect(document.nodes[0].name).toBe('QuadSphere');

    const group = document.createGroup();
    document.insertGroup(group, 0);
    const groupReplay = decodeLpoly(encodeLpoly(document, SETTINGS)).document;
    const renameGroup = new RenameGroupCommand(group, group.name, 'Props');
    history.execute(renameGroup);
    expect(document.groups[0].name).toBe('Props');
    applyJournalPatch(groupReplay, renameGroup.journalPatch('forward'));
    expect(groupReplay.groups[0].name).toBe('Props');
    history.undo();
    expect(document.groups[0].name).toBe(group.name);
  });

  it('creates, edits, deletes, and replays lights', () => {
    const document = SceneDocument.createDefault();
    const history = new History();
    const light = document.createLight('point');
    const create = new CreateLightCommand(document, light, document.lights.length);
    history.execute(create);
    expect(document.lights.at(-1)?.id).toBe(light.id);
    const before = light.snapshot();
    const after = {
      ...before,
      name: 'Key lamp',
      intensity: 4,
      color: '#ff8844',
      castShadows: false,
      shadowSoftness: 0.6
    };
    const update = new UpdateLightCommand(light, before, after);
    history.execute(update);
    expect(light.name).toBe('Key lamp');
    const replay = decodeLpoly(encodeLpoly(document, SETTINGS)).document;
    applyJournalPatch(replay, update.journalPatch('forward'));
    expect(replay.lights.at(-1)?.name).toBe('Key lamp');
    expect(replay.lights.at(-1)?.castShadows).toBe(false);
    expect(replay.lights.at(-1)?.shadowSoftness).toBeCloseTo(0.6);
    const remove = new DeleteLightCommand(document, light, document.lights.length - 1);
    history.execute(remove);
    expect(document.lights.some((item) => item.id === light.id)).toBe(false);
    history.undo();
    expect(document.lights.some((item) => item.id === light.id)).toBe(true);
    const ambient = new SetAmbientLightCommand(
      document,
      { color: '#ffffff', intensity: 0.22 },
      { color: '#ffeedd', intensity: 0.4 }
    );
    history.execute(ambient);
    expect(document.ambientColor).toBe('#ffeedd');
    applyJournalPatch(replay, ambient.journalPatch('forward'));
    expect(replay.ambientIntensity).toBe(0.4);
    const fogBefore = { ...document.fog };
    const fogAfter = {
      ...fogBefore,
      enabled: true,
      color: '#334455',
      mode: 'exp2' as const,
      density: 0.1
    };
    const fog = new SetFogCommand(document, fogBefore, fogAfter);
    history.execute(fog);
    expect(document.fog).toEqual(fogAfter);
    applyJournalPatch(replay, fog.journalPatch('forward'));
    expect(replay.fog).toEqual(fogAfter);
    history.undo();
    expect(document.fog).toEqual(fogBefore);
    const backgroundBefore = { ...document.background };
    const backgroundAfter = {
      ...backgroundBefore,
      mode: 'gradient' as const,
      gradientTop: '#203040',
      gradientBottom: '#a0b0c0'
    };
    const background = new SetBackgroundCommand(
      document,
      backgroundBefore,
      backgroundAfter
    );
    history.execute(background);
    expect(document.background).toEqual(backgroundAfter);
    applyJournalPatch(replay, background.journalPatch('forward'));
    expect(replay.background).toEqual(backgroundAfter);
    history.undo();
    expect(document.background).toEqual(backgroundBefore);
  });

  it('creates, edits, deletes, and replays cameras', () => {
    const document = SceneDocument.createDefault();
    const history = new History();
    const camera = document.createCamera();
    camera.name = 'Hero';
    const create = new CreateCameraCommand(
      document,
      camera,
      document.cameras.length
    );
    history.execute(create);
    expect(document.cameras.at(-1)?.id).toBe(camera.id);
    const before = camera.snapshot();
    const after = { ...before, fov: 62, name: 'Hero cam' };
    history.execute(new UpdateCameraCommand(camera, before, after));
    expect(camera.fov).toBe(62);
    const replay = decodeLpoly(encodeLpoly(document, SETTINGS)).document;
    applyJournalPatch(
      replay,
      new UpdateCameraCommand(camera, before, after).journalPatch('forward')
    );
    expect(replay.cameras.at(-1)?.name).toBe('Hero cam');
    history.execute(
      new DeleteCameraCommand(document, camera, document.cameras.length - 1)
    );
    expect(document.cameras.some((item) => item.id === camera.id)).toBe(false);
    history.undo();
    expect(document.cameras.some((item) => item.id === camera.id)).toBe(true);
  });

  it('edits and replays animation tracks', () => {
    const document = SceneDocument.createDefault();
    const history = new History();
    const before = document.animation.snapshot();
    const track = document.animation.ensureTrack(document.nodes[0].id, 'node');
    track.setKey(0, document.nodes[0].transform, 'linear');
    track.setKey(12, {
      position: [2, 0, 0],
      rotation: [0, 0, 0],
      scale: [1, 1, 1]
    }, 'step');
    const after = document.animation.snapshot();
    const command = new SetAnimationCommand(
      document.animation,
      before,
      after,
      'Key transform'
    );
    history.execute(command);
    expect(document.animation.getTrack(document.nodes[0].id)?.keyframes).toHaveLength(2);
    expect(document.animation.getTrack(document.nodes[0].id)?.evaluate(12)?.position).toEqual([2, 0, 0]);
    history.undo();
    expect(document.animation.tracks).toHaveLength(0);
    history.redo();
    const replay = decodeLpoly(encodeLpoly(document, SETTINGS)).document;
    applyPatches(replay, command.journalPatch('forward'));
    expect(replay.animation.getTrack(document.nodes[0].id)?.keyframes).toHaveLength(2);
  });

  it('edits and replays shape keys', () => {
    const document = SceneDocument.createDefault();
    const node = document.nodes[0];
    const history = new History();
    const before = node.shapeKeys.map((key) => ({
      ...key,
      targetPositions: key.targetPositions.slice()
    }));
    const key = node.addShapeKey('Wide');
    key.targetPositions[0] += 1;
    key.weight = 0.4;
    const after = node.shapeKeys.map((item) => ({
      ...item,
      targetPositions: item.targetPositions.slice()
    }));
    history.execute(new SetShapeKeysCommand(node, before, after, 'Add shape key'));
    expect(node.shapeKeys).toHaveLength(1);
    expect(node.getEvaluatedMesh().mesh.positions[0]).toBeCloseTo(
      node.mesh.positions[0] + 0.4
    );
    history.undo();
    expect(node.shapeKeys).toHaveLength(0);
    history.redo();
    const replay = decodeLpoly(encodeLpoly(document, SETTINGS)).document;
    applyJournalPatch(
      replay,
      new SetShapeKeysCommand(node, before, after, 'Add shape key').journalPatch(
        'forward'
      )
    );
    expect(replay.nodes[0].shapeKeys).toHaveLength(1);
    expect(replay.nodes[0].shapeKeys[0].name).toBe('Wide');
  });

  it('changes smooth shading with undo and journal replay', () => {
    const document = SceneDocument.createDefault();
    const node = document.nodes[0];
    const checkpoint = decodeLpoly(encodeLpoly(document, SETTINGS)).document;
    const history = new History();
    const command = new SetNodeSurfaceShadingCommand(node, 'flat', 'smooth');
    history.execute(command);
    expect(node.surfaceShading).toBe('smooth');
    applyJournalPatch(checkpoint, command.journalPatch('forward'));
    expect(checkpoint.nodes[0].surfaceShading).toBe('smooth');
    history.undo();
    expect(node.surfaceShading).toBe('flat');
  });

  it('scatters linked variants over evaluated grid vertices', () => {
    const document = SceneDocument.createDefault();
    const emitter = document.createNode('grid');
    const cube = document.createNode('cube');
    const cylinder = document.createNode('cylinder');
    document.insertNode(emitter);
    document.insertNode(cube);
    document.insertNode(cylinder);
    const checkpoint = decodeLpoly(encodeLpoly(document, SETTINGS)).document;
    const history = new History();
    const baseNodeCount = document.nodes.length;
    const command = new ScatterInstancesCommand(
      document,
      emitter,
      [cube, cylinder],
      {
        count: emitter.mesh.vertexCount,
        seed: 7,
        minScale: 0.8,
        maxScale: 1.2,
        jitter: 0.1,
        randomRotation: true,
        alignNormals: true,
        tintColor: '#ff4400',
        colorVariation: 1
      }
    );
    history.execute(command);
    expect(command.nodes).toHaveLength(emitter.mesh.vertexCount);
    expect(cube.linked).toBe(true);
    expect(cylinder.linked).toBe(true);
    for (const node of command.nodes) {
      expect(node.linked).toBe(true);
      expect([cube.mesh, cylinder.mesh]).toContain(node.mesh);
      expect(node.scatterBatchId).not.toBeNull();
      expect(node.instanceColor).toMatch(/^#[0-9a-f]{6}$/);
    }
    expect(new Set(command.nodes.map((node) => node.scatterBatchId)).size).toBe(2);
    expect(
      command.nodes.some((node) => node.instanceColor !== '#ffffff')
    ).toBe(true);
    const positions = new Set(
      command.nodes.map((node) => node.transform.position.join(','))
    );
    expect(positions.size).toBe(command.nodes.length);
    expect(new Set(command.nodes.map((node) => node.mesh)).size).toBe(2);

    applyPatches(checkpoint, command.journalPatch('forward'));
    expect(checkpoint.nodes).toHaveLength(document.nodes.length);
    expect(checkpoint.nodes.filter((node) => node.linked)).toHaveLength(
      command.nodes.length + 2
    );
    applyPatches(checkpoint, command.journalPatch('backward'));
    expect(checkpoint.nodes).toHaveLength(baseNodeCount);
    expect(checkpoint.nodes[1].linked).toBe(false);
    expect(checkpoint.nodes[2].linked).toBe(false);

    history.undo();
    expect(document.nodes).toHaveLength(baseNodeCount);
    expect(cube.linked).toBe(false);
    expect(cylinder.linked).toBe(false);
    history.redo();
    expect(document.nodes).toHaveLength(baseNodeCount + command.nodes.length);
  });

  it('creates a source-linked group instance and journals it', () => {
    const document = SceneDocument.createDefault();
    const source = document.createGroup();
    source.name = 'House';
    source.transform.position = [2, 0, 0];
    document.insertGroup(source);
    const child = document.createNode('cube');
    child.parentId = source.id;
    document.insertNode(child);
    const checkpoint = decodeLpoly(encodeLpoly(document, SETTINGS)).document;
    const command = new CreateGroupInstanceCommand(
      document,
      source,
      document.groups.length
    );
    const history = new History();
    history.execute(command);
    expect(command.group.sourceGroupId).toBe(source.id);
    expect(command.group.transform.position).toEqual([2, 0, 0]);
    expect(source.visible).toBe(false);
    expect(document.groupSummaries()[1].sourceGroupName).toBe('House');
    applyPatches(checkpoint, command.journalPatch('forward'));
    expect(checkpoint.groups[1].sourceGroupId).toBe(checkpoint.groups[0].id);
    history.undo();
    expect(document.groups).toHaveLength(1);
    expect(source.visible).toBe(true);
  });

  it('creates, edits, and undoes shared linked-copy topology', () => {
    const document = SceneDocument.createDefault();
    const history = new History();
    const source = document.nodes[0];
    const checkpoint = decodeLpoly(encodeLpoly(document, SETTINGS)).document;
    const command = new CreateLinkedNodeCommand(
      document,
      source,
      document.nodes.length
    );
    history.execute(command);
    const linked = command.node;
    expect(document.nodes).toHaveLength(2);
    expect(source.linked).toBe(true);
    expect(linked.mesh).toBe(source.mesh);
    applyPatches(checkpoint, command.journalPatch('forward'));
    expect(checkpoint.nodes).toHaveLength(2);
    expect(checkpoint.nodes[0].linked).toBe(true);
    expect(checkpoint.nodes[1].mesh).toBe(checkpoint.nodes[0].mesh);

    const after = source.mesh.withPositions(
      source.mesh.positions.map((value, index) =>
        index === 0 ? value + 0.25 : value
      ) as Float32Array
    );
    source.setMesh(after);
    expect(linked.mesh).toBe(after);
    history.undo();
    expect(document.nodes).toHaveLength(1);
    expect(source.linked).toBe(false);
    history.redo();
    expect(document.nodes).toHaveLength(2);
    expect(source.linked).toBe(true);
  });

  it('relinks a linked copy when its deletion is undone', () => {
    const document = SceneDocument.createDefault();
    const source = document.nodes[0];
    const history = new History();
    const create = new CreateLinkedNodeCommand(
      document,
      source,
      document.nodes.length
    );
    history.execute(create);
    const linked = create.node;
    const index = document.nodes.indexOf(linked);
    const remove = new DeleteMeshNodeCommand(document, linked, index);
    history.execute(remove);
    expect(document.nodes).toHaveLength(1);
    expect(source.linked).toBe(false);
    history.undo();
    expect(document.nodes).toHaveLength(2);
    expect(source.linked).toBe(true);
    expect(document.nodes[1].mesh).toBe(source.mesh);
  });

  it('restores a shared base mesh after capturing a linked shape key', () => {
    const document = SceneDocument.createDefault();
    const source = document.nodes[0];
    const history = new History();
    const create = new CreateLinkedNodeCommand(
      document,
      source,
      document.nodes.length
    );
    history.execute(create);
    const linked = create.node;
    const base = source.mesh.positions.slice();
    const key = source.addShapeKey('Wide');
    source.mesh.setVertexPosition(0, [
      source.mesh.positions[0] + 1,
      source.mesh.positions[1],
      source.mesh.positions[2]
    ]);
    const moved = source.mesh.positions[0];
    expect(moved).not.toBe(base[0]);
    expect(linked.mesh.positions[0]).toBe(moved);
    source.captureShapeKeyFromMesh(key.id);
    expect(linked.mesh).toBe(source.mesh);
    expect(linked.mesh.positions[0]).toBeCloseTo(base[0]);
    expect(source.shapeKeys[0].targetPositions[0]).toBe(moved);
  });

  it('makes a linked copy unique and relinks it on undo and replay', () => {
    const document = SceneDocument.createDefault();
    const history = new History();
    const source = document.nodes[0];
    const create = new CreateLinkedNodeCommand(
      document,
      source,
      document.nodes.length
    );
    history.execute(create);
    const linked = create.node;
    const checkpoint = decodeLpoly(encodeLpoly(document, SETTINGS)).document;
    const command = new MakeNodeUniqueCommand(linked);
    history.execute(command);
    expect(linked.linked).toBe(false);
    expect(source.linked).toBe(false);
    expect(linked.mesh).not.toBe(source.mesh);
    expect([...linked.mesh.positions]).toEqual([...source.mesh.positions]);
    applyPatches(checkpoint, command.journalPatch('forward'));
    expect(checkpoint.nodes[1].linked).toBe(false);
    expect(checkpoint.nodes[1].mesh).not.toBe(checkpoint.nodes[0].mesh);
    applyPatches(checkpoint, command.journalPatch('backward'));
    expect(checkpoint.nodes[1].linked).toBe(true);
    expect(checkpoint.nodes[1].mesh).toBe(checkpoint.nodes[0].mesh);

    history.undo();
    expect(linked.linked).toBe(true);
    expect(linked.mesh).toBe(source.mesh);
    expect(() => linked.mesh.validate()).not.toThrow();
  });

  it('captures an edited base into a shape key and restores the base', () => {
    const document = SceneDocument.createDefault();
    const node = document.nodes[0];
    node.addShapeKey('Edited');
    const beforeMesh = node.mesh;
    const beforeKeys = node.shapeKeys.map((key) => ({
      ...key,
      targetPositions: key.targetPositions.slice()
    }));
    const vertex = node.mesh.getVertexPosition(0);
    node.mesh.setVertexPosition(0, [vertex[0] + 1, vertex[1], vertex[2]]);
    node.captureShapeKeyFromMesh(node.shapeKeys[0].id);
    const afterMesh = node.mesh;
    const afterKeys = node.shapeKeys.map((key) => ({
      ...key,
      targetPositions: key.targetPositions.slice()
    }));
    const history = new History();
    history.execute(
      new CaptureShapeKeyCommand(node, beforeMesh, afterMesh, beforeKeys, afterKeys)
    );
    expect(node.mesh.positions[0]).toBe(vertex[0]);
    expect(node.shapeKeys[0].weight).toBe(0);
    expect(node.shapeKeys[0].targetPositions[0]).toBeCloseTo(vertex[0] + 1);
    expect(node.getEvaluatedMesh().mesh.positions[0]).toBeCloseTo(vertex[0]);
    node.setShapeKeyWeight(node.shapeKeys[0].id, 1);
    expect(node.getEvaluatedMesh().mesh.positions[0]).toBeCloseTo(vertex[0] + 1);
    node.setShapeKeyWeight(node.shapeKeys[0].id, 0);
    history.undo();
    expect(node.mesh.positions[0]).toBeCloseTo(vertex[0] + 1);
    expect(node.shapeKeys[0].targetPositions[0]).toBeCloseTo(vertex[0]);
    expect(node.getEvaluatedMesh().mesh.positions[0]).toBeCloseTo(vertex[0] + 1);
    history.redo();
    expect(node.mesh.positions[0]).toBe(vertex[0]);
    expect(node.getEvaluatedMesh().mesh.positions[0]).toBeCloseTo(vertex[0]);
  });
});
