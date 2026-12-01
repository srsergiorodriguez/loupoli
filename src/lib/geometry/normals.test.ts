import { describe, expect, it } from 'vitest';
import { createCubeMesh } from './primitives';
import { createQuadSphereMesh } from './primitives';

describe('smooth vertex normals', () => {
  it('normalizes area-weighted vertex normals', () => {
    const mesh = createCubeMesh(2);
    const normals = mesh.computeVertexNormals();
    for (let vertex = 0; vertex < mesh.vertexCount; vertex += 1) {
      expect(
        Math.hypot(
          normals[vertex * 3],
          normals[vertex * 3 + 1],
          normals[vertex * 3 + 2]
        )
      ).toBeCloseTo(1, 6);
    }
  });

  it('writes different triangle normals for flat and smooth shading', () => {
    const mesh = createQuadSphereMesh(1);
    const count = mesh.triangleVertexCount;
    const positions = new Float32Array(count * 3);
    const flat = new Float32Array(count * 3);
    const smooth = new Float32Array(count * 3);
    const uvs = new Float32Array(count * 2);
    const vertexNormals = mesh.computeVertexNormals();
    mesh.writeTriangleData(positions, flat, uvs);
    mesh.writeTriangleData(positions, smooth, uvs, vertexNormals);
    let differs = false;
    for (let index = 0; index < flat.length; index += 1) {
      if (Math.abs(flat[index] - smooth[index]) > 1e-5) {
        differs = true;
        break;
      }
    }
    expect(differs).toBe(true);
  });
});
