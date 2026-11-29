import { describe, expect, it } from 'vitest';
import { createCubeMesh } from '../../geometry/primitives';
import { MeshNode } from '../../scene/MeshNode';
import { AssignTextureCommand } from './AssignTextureCommand';

describe('AssignTextureCommand', () => {
  it('clears auto-texture ownership on assignment and restores it on undo', () => {
    const node = new MeshNode(createCubeMesh(1), 'cube', 'Auto');
    node.textureId = 'tex-auto';
    node.textureOwned = true;
    const command = new AssignTextureCommand([node], 'tex-manual');
    command.execute();
    expect(node.textureId).toBe('tex-manual');
    expect(node.textureOwned).toBe(false);
    const patches = command.journalPatch('forward');
    expect(patches[0]).toMatchObject({
      type: 'set-node-texture',
      textureId: 'tex-manual',
      textureOwned: false
    });
    command.undo();
    expect(node.textureId).toBe('tex-auto');
    expect(node.textureOwned).toBe(true);
  });

  it('assigns and restores a shared texture binding', () => {
    const first = new MeshNode(createCubeMesh(1), 'cube', 'Cube');
    const second = new MeshNode(createCubeMesh(1), 'cube', 'Cube 2');
    const command = new AssignTextureCommand([first, second], 'atlas-a');
    command.execute();
    expect(first.textureId).toBe('atlas-a');
    expect(second.textureId).toBe('atlas-a');
    expect(command.journalPatch('forward')).toEqual([
      {
        type: 'set-node-texture',
        nodeId: first.id,
        textureId: 'atlas-a',
        textureOwned: false
      },
      {
        type: 'set-node-texture',
        nodeId: second.id,
        textureId: 'atlas-a',
        textureOwned: false
      }
    ]);
    command.undo();
    expect(first.textureId).toBeNull();
    expect(second.textureId).toBeNull();
  });
});
