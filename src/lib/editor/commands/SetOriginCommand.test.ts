import { describe, expect, it } from 'vitest';
import { SceneDocument } from '../../scene/SceneDocument';
import { MeshNode } from '../../scene/MeshNode';
import { History } from '../History';
import { SetOriginCommand } from './SetOriginCommand';
import { decodeLpoly, encodeLpoly, type ProjectSettings } from '../../project/lpoly';
import { applyJournalPatch } from '../../project/journal';

const SETTINGS: ProjectSettings = {
  shading: 'unlit',
  ps1Snap: false,
  ps1Affine: false
};

function linkedPair(): { document: SceneDocument; source: MeshNode; peer: MeshNode } {
  const document = SceneDocument.createDefault();
  const source = document.nodes[0];
  const peer = new MeshNode(source.mesh, source.primitive, 'Linked');
  peer.setPosition([5, 0, 0]);
  source.linkGroupId = 'origin-test';
  peer.linkGroupId = 'origin-test';
  document.insertNode(peer);
  return { document, source, peer };
}

describe('SetOriginCommand', () => {
  it('moves the origin to the bounds bottom without moving geometry', () => {
    const document = SceneDocument.createDefault();
    const node = document.nodes[0];
    const before = node.transform.position.slice();
    const beforeVertex = node.mesh.getVertexPosition(0);
    const bounds = node.getEvaluatedMesh().mesh.getBounds();
    const pivot: [number, number, number] = [
      (bounds.min[0] + bounds.max[0]) / 2,
      (bounds.min[1] + bounds.max[1]) / 2,
      bounds.min[2]
    ];
    const history = new History();
    history.execute(new SetOriginCommand(node, pivot));
    expect(node.transform.position[2]).toBeCloseTo(before[2] + pivot[2]);
    expect(node.mesh.getBounds().min[2]).toBeCloseTo(0);
    const movedVertex = node.mesh.getVertexPosition(0);
    const worldVertex = [
      movedVertex[0] + node.transform.position[0],
      movedVertex[1] + node.transform.position[1],
      movedVertex[2] + node.transform.position[2]
    ];
    expect(worldVertex[0]).toBeCloseTo(beforeVertex[0]);
    expect(worldVertex[2]).toBeCloseTo(beforeVertex[2]);
    history.undo();
    expect(node.transform.position).toEqual(before);
    expect(node.mesh.getVertexPosition(0)).toEqual(beforeVertex);
  });

  it('keeps linked copies visually fixed while sharing the new origin', () => {
    const { source, peer } = linkedPair();
    const sourceVertex = source.mesh.getVertexPosition(0);
    const worldBefore = [
      sourceVertex[0] + source.transform.position[0],
      sourceVertex[1] + source.transform.position[1],
      sourceVertex[2] + source.transform.position[2]
    ];
    const bounds = source.getEvaluatedMesh().mesh.getBounds();
    new SetOriginCommand(source, [
      (bounds.min[0] + bounds.max[0]) / 2,
      (bounds.min[1] + bounds.max[1]) / 2,
      bounds.min[2]
    ]).execute();
    expect(source.mesh).toBe(peer.mesh);
    expect(source.mesh.getBounds().min[2]).toBeCloseTo(0);
    const worldAfter = [
      source.mesh.getVertexPosition(0)[0] + source.transform.position[0],
      source.mesh.getVertexPosition(0)[1] + source.transform.position[1],
      source.mesh.getVertexPosition(0)[2] + source.transform.position[2]
    ];
    expect(worldAfter).toEqual(worldBefore);
    expect(peer.transform.position[0]).toBeCloseTo(5);
  });

  it('replays origin edits through the autosave journal', () => {
    const document = SceneDocument.createDefault();
    const node = document.nodes[0];
    const checkpoint = decodeLpoly(encodeLpoly(document, SETTINGS)).document;
    const bounds = document.nodes[0].getEvaluatedMesh().mesh.getBounds();
    const command = new SetOriginCommand(document.nodes[0], [
      (bounds.min[0] + bounds.max[0]) / 2,
      (bounds.min[1] + bounds.max[1]) / 2,
      bounds.min[2]
    ]);
    command.execute();
    for (const patch of command.journalPatch('forward')) {
      applyJournalPatch(checkpoint, patch);
    }
    expect(checkpoint.nodes[0].mesh.getBounds().min[2]).toBeCloseTo(0);
    expect(checkpoint.nodes[0].transform.position[2]).toBeCloseTo(
      node.transform.position[2]
    );
    for (const patch of command.journalPatch('backward')) {
      applyJournalPatch(checkpoint, patch);
    }
    expect(checkpoint.nodes[0].transform.position[2]).toBeCloseTo(0);
  });

  it('shifts shape-key targets with the origin', () => {
    const document = SceneDocument.createDefault();
    const node = document.nodes[0];
    const key = node.addShapeKey('Moved');
    const target = key.targetPositions[2];
    new SetOriginCommand(node, [0, 0, -1]).execute();
    expect(node.shapeKeys[0].targetPositions[2]).toBeCloseTo(target + 1);
  });
});
