import { describe, expect, it } from 'vitest';
import {
  InstancedMesh,
  LineBasicMaterial,
  LineSegments,
  Matrix4,
  MeshBasicMaterial,
  Vector3,
  type BufferAttribute
} from 'three';
import { FrontWireBatch } from './FrontWireBatch';

describe('FrontWireBatch', () => {
  it('keeps both line and tube data when capacity grows', () => {
    const batch = new FrontWireBatch(
      new LineBasicMaterial(),
      new MeshBasicMaterial()
    );
    const identity = new Matrix4();
    batch.begin(1);
    batch.addEdge(new Vector3(0, 0, 0), new Vector3(0, 1, 0), 0.1, identity);
    batch.addEdge(new Vector3(1, 0, 0), new Vector3(1, 1, 0), 0.1, identity);
    batch.end();

    expect(batch.edgeCount).toBe(2);
    const lines = batch.group.children.find(
      (child): child is LineSegments => child instanceof LineSegments
    );
    const tubes = batch.group.children.find(
      (child): child is InstancedMesh => child instanceof InstancedMesh
    );
    expect(lines).toBeDefined();
    expect(tubes).toBeDefined();
    expect(lines?.geometry.drawRange.count).toBe(4);
    expect(tubes?.count).toBe(2);
    const positions = lines?.geometry.getAttribute(
      'position'
    ) as BufferAttribute;
    expect(positions.getX(0)).toBe(0);
    expect(positions.getY(0)).toBe(0);
    expect(positions.getZ(0)).toBe(0);
    expect(positions.getX(1)).toBe(0);
    expect(positions.getY(1)).toBe(1);
    expect(positions.getZ(1)).toBe(0);
    expect(positions.getX(2)).toBe(1);
    expect(positions.getY(2)).toBe(0);
    expect(positions.getZ(2)).toBe(0);
    batch.dispose();
  });

  it('reuses capacity across frames without retaining old ranges', () => {
    const batch = new FrontWireBatch(
      new LineBasicMaterial(),
      new MeshBasicMaterial()
    );
    const identity = new Matrix4();
    batch.begin(3);
    batch.addEdge(new Vector3(0, 0, 0), new Vector3(1, 0, 0), 0.1, identity);
    batch.end();
    expect(batch.edgeCount).toBe(1);

    batch.begin(3);
    batch.addEdge(new Vector3(2, 0, 0), new Vector3(3, 0, 0), 0.1, identity);
    batch.addEdge(new Vector3(4, 0, 0), new Vector3(5, 0, 0), 0.1, identity);
    batch.end();
    expect(batch.edgeCount).toBe(2);
    const lines = batch.group.children.find(
      (child): child is LineSegments => child instanceof LineSegments
    );
    const positions = lines?.geometry.getAttribute(
      'position'
    ) as BufferAttribute;
    expect(positions.getX(2)).toBe(4);
    batch.dispose();
  });
});
