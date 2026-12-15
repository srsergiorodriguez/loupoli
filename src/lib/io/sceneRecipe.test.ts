import { describe, expect, it } from 'vitest';
import { SceneDocument } from '../scene/SceneDocument';
import { History } from '../editor/History';
import { CompositeCommand } from '../editor/commands/CompositeCommand';
import { CreateMeshNodeCommand } from '../editor/commands/CreateMeshNodeCommand';
import {
  buildSceneRecipeNodes,
  parseSceneRecipe,
  SCENE_RECIPE_VERSION
} from './sceneRecipe';

describe('scene recipes', () => {
  it('normalizes a minimal recipe with primitive defaults', () => {
    const recipe = parseSceneRecipe({
      version: SCENE_RECIPE_VERSION,
      objects: [{ primitive: 'cube', parameters: { width: 3 } }]
    });

    expect(recipe.name).toBe('Scene recipe');
    expect(recipe.objects).toHaveLength(1);
    expect(recipe.objects[0].parameters).toEqual({
      width: 3,
      depth: 2,
      height: 2
    });
    expect(recipe.objects[0].position).toEqual([0, 0, 0]);
    expect(recipe.objects[0].rotation).toEqual([0, 0, 0]);
    expect(recipe.objects[0].scale).toEqual([1, 1, 1]);
    expect(recipe.objects[0].palette).toEqual([]);
    expect(recipe.objects[0].shading).toBe('flat');
    expect(recipe.objects[0].doubleSided).toBe(false);
    expect(recipe.objects[0].visible).toBe(true);
  });

  it('converts rotation degrees and validates modifiers', () => {
    const recipe = parseSceneRecipe({
      version: 1,
      name: 'Frame',
      objects: [
        {
          name: 'Beam',
          primitive: 'cube',
          rotation: [0, 0, 90],
          color: '#C9F45C',
          shading: 'smooth',
          doubleSided: true,
          modifiers: [{ type: 'mirror', axis: 'x', clip: false }]
        }
      ]
    });

    expect(recipe.name).toBe('Frame');
    expect(recipe.objects[0].rotation[2]).toBeCloseTo(Math.PI / 2);
    expect(recipe.objects[0].palette).toEqual(['#c9f45c']);
    expect(recipe.objects[0].shading).toBe('smooth');
    expect(recipe.objects[0].doubleSided).toBe(true);
    expect(recipe.objects[0].modifiers).toHaveLength(1);
    expect(recipe.objects[0].modifiers[0]).toMatchObject({
      type: 'mirror',
      axis: 'x',
      clip: false,
      enabled: true
    });
  });

  it('rejects malformed recipes and invalid parameters', () => {
    expect(() => parseSceneRecipe({ objects: [] })).toThrow(/version/);
    expect(() =>
      parseSceneRecipe({ version: 1, objects: [], extra: true })
    ).toThrow(/Unknown field/);
    expect(() =>
      parseSceneRecipe({
        version: 1,
        objects: [{ primitive: 'reference' }]
      })
    ).toThrow(/creatable/);
    expect(() =>
      parseSceneRecipe({
        version: 1,
        objects: [{ primitive: 'cone', parameters: { topRadius: -1 } }]
      })
    ).toThrow(/top radius/i);
    expect(() =>
      parseSceneRecipe({
        version: 1,
        objects: [{ primitive: 'cube', color: '#ffffff', palette: ['#000000'] }]
      })
    ).toThrow(/either color or palette/);
    expect(() =>
      parseSceneRecipe({
        version: 1,
        objects: [{ primitive: 'cube', modifiers: [{ type: 'unknown' }] }]
      })
    ).toThrow(/modifier type/i);
    expect(() =>
      parseSceneRecipe({
        version: 1,
        objects: [{ primitive: 'cube', modifiers: [{ type: 'mirror', bogus: true }] }]
      })
    ).toThrow(/Unknown field/);
    expect(() =>
      parseSceneRecipe({
        version: 1,
        objects: Array.from({ length: 7 }, () => ({
          primitive: 'grid',
          parameters: { columns: 128, rows: 128 }
        }))
      })
    ).toThrow(/face limit/);
  });

  it('builds editable native nodes with unique names and applies atomically', () => {
    const document = new SceneDocument();
    document.insertNode(document.createNode('cube'));
    const recipe = parseSceneRecipe({
      version: 1,
      name: 'Crate',
      objects: [
        {
          primitive: 'cube',
          parameters: { width: 1, depth: 1, height: 0.4 },
          position: [0, 0, 0.2],
          color: '#8b5a2b',
          shading: 'smooth',
          modifiers: [{ type: 'mirror', axis: 'x' }]
        },
        {
          name: 'Lid',
          primitive: 'pyramid',
          parameters: { width: 1.2, depth: 1.2, height: 0.3 },
          palette: ['#c9f45c', '#4b3a25'],
          rotation: [0, 0, 45],
          visible: false
        }
      ]
    });
    const nodes = buildSceneRecipeNodes(document, recipe);

    expect(nodes).toHaveLength(2);
    expect(nodes[0].name).toBe('Cube 2');
    const bounds = nodes[0].mesh.getBounds().max;
    expect(bounds[0]).toBeCloseTo(0.5);
    expect(bounds[1]).toBeCloseTo(0.5);
    expect(bounds[2]).toBeCloseTo(0.2);
    expect(nodes[0].transform.position).toEqual([0, 0, 0.2]);
    expect(nodes[0].surfaceShading).toBe('smooth');
    expect(nodes[0].materialPalette).toEqual(['#8b5a2b']);
    expect(nodes[0].modifiers).toHaveLength(1);
    expect(nodes[0].textureId).toBeNull();

    expect(nodes[1].name).toBe('Lid');
    expect(nodes[1].visible).toBe(false);
    expect(nodes[1].materialPalette).toEqual(['#c9f45c', '#4b3a25']);
    expect(nodes[1].transform.rotation[2]).toBeCloseTo(Math.PI / 4);
    expect(nodes[1].primitive).toBe('pyramid');
    expect(() => nodes[0].mesh.validate()).not.toThrow();
    expect(() => nodes[1].mesh.validate()).not.toThrow();

    const history = new History();
    const start = document.nodes.length;
    const commands = nodes.map(
      (node, index) =>
        new CreateMeshNodeCommand(document, node, start + index)
    );
    history.execute(new CompositeCommand('Add recipe Crate', commands));
    expect(document.nodes).toHaveLength(3);
    expect(history.undo()).toBe(true);
    expect(document.nodes).toHaveLength(1);
    expect(history.redo()).toBe(true);
    expect(document.nodes).toHaveLength(3);
  });
});
