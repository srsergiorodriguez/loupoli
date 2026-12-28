import type { Matrix4 } from 'three';
import type { HalfEdgeMesh } from '../geometry/HalfEdgeMesh';
import type { ProportionalFalloff } from './types';

/** Weighted vertices affected by one proportional element transform. */
export interface ProportionalInfluence {
  readonly vertices: readonly number[];
  readonly weights: readonly number[];
}

/** Normalized [0, 1] falloff weight used by proportional editing. */
export function proportionalFalloffWeight(
  t: number,
  falloff: ProportionalFalloff
): number {
  const clamped = Math.min(1, Math.max(0, t));
  if (falloff === 'linear') {
    return clamped;
  }
  if (falloff === 'sharp') {
    return clamped * clamped;
  }
  return clamped * clamped * (3 - 2 * clamped);
}

function spatialCells(
  mesh: HalfEdgeMesh,
  selected: ReadonlySet<number>,
  radius: number,
  falloff: ProportionalFalloff,
  positions: Float32Array | Float64Array
): Array<number> | null {
  const cells = new Map<string, number[]>();
  for (const vertex of selected) {
    const offset = vertex * 3;
    const key = `${Math.floor(positions[offset] / radius)},${Math.floor(
      positions[offset + 1] / radius
    )},${Math.floor(positions[offset + 2] / radius)}`;
    const cell = cells.get(key);
    if (cell) {
      cell.push(vertex);
    } else {
      cells.set(key, [vertex]);
    }
  }
  if (cells.size === 0) {
    return null;
  }
  const weights = new Array<number>(mesh.vertexCount).fill(0);
  for (const vertex of selected) {
    weights[vertex] = 1;
  }
  const radiusSquared = radius * radius;
  for (let vertex = 0; vertex < mesh.vertexCount; vertex += 1) {
    if (selected.has(vertex)) {
      continue;
    }
    const offset = vertex * 3;
    const x = positions[offset];
    const y = positions[offset + 1];
    const z = positions[offset + 2];
    const cellX = Math.floor(x / radius);
    const cellY = Math.floor(y / radius);
    const cellZ = Math.floor(z / radius);
    let nearestSquared = Infinity;
    for (let dx = -1; dx <= 1; dx += 1) {
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dz = -1; dz <= 1; dz += 1) {
          const cell = cells.get(
            `${cellX + dx},${cellY + dy},${cellZ + dz}`
          );
          if (!cell) {
            continue;
          }
          for (const candidate of cell) {
            const candidateOffset = candidate * 3;
            const candidateX = positions[candidateOffset] - x;
            const candidateY = positions[candidateOffset + 1] - y;
            const candidateZ = positions[candidateOffset + 2] - z;
            nearestSquared = Math.min(
              nearestSquared,
              candidateX * candidateX +
                candidateY * candidateY +
                candidateZ * candidateZ
            );
          }
        }
      }
    }
    if (nearestSquared < radiusSquared) {
      weights[vertex] = proportionalFalloffWeight(
        1 - Math.sqrt(nearestSquared) / radius,
        falloff
      );
    }
  }
  return weights;
}

function connectedWeights(
  mesh: HalfEdgeMesh,
  selected: ReadonlySet<number>,
  radius: number,
  falloff: ProportionalFalloff,
  positions: Float32Array | Float64Array
): Array<number> {
  const weights = new Array<number>(mesh.vertexCount).fill(0);
  for (const vertex of selected) {
    weights[vertex] = 1;
  }
  const distances = new Float64Array(mesh.vertexCount).fill(Infinity);
  const heap: Array<{ distance: number; vertex: number }> = [];
  const push = (distance: number, vertex: number): void => {
    heap.push({ distance, vertex });
    let index = heap.length - 1;
    while (index > 0) {
      const parent = (index - 1) >> 1;
      if (heap[parent].distance <= heap[index].distance) {
        break;
      }
      [heap[parent], heap[index]] = [heap[index], heap[parent]];
      index = parent;
    }
  };
  const pop = (): { distance: number; vertex: number } | null => {
    if (heap.length === 0) {
      return null;
    }
    const top = heap[0];
    const last = heap.pop() as { distance: number; vertex: number };
    if (heap.length > 0) {
      heap[0] = last;
      let index = 0;
      while (true) {
        const left = index * 2 + 1;
        const right = left + 1;
        let smallest = index;
        if (
          left < heap.length &&
          heap[left].distance < heap[smallest].distance
        ) {
          smallest = left;
        }
        if (
          right < heap.length &&
          heap[right].distance < heap[smallest].distance
        ) {
          smallest = right;
        }
        if (smallest === index) {
          break;
        }
        [heap[smallest], heap[index]] = [heap[index], heap[smallest]];
        index = smallest;
      }
    }
    return top;
  };
  for (const vertex of selected) {
    distances[vertex] = 0;
    push(0, vertex);
  }

  const adjacency: Array<Array<{ to: number; length: number }>> = Array.from(
    { length: mesh.vertexCount },
    () => []
  );
  for (let edge = 0; edge < mesh.edgeCount; edge += 1) {
    const [a, b] = mesh.getEdgeVertices(edge);
    const offset = a * 3;
    const next = b * 3;
    const length = Math.hypot(
      positions[offset] - positions[next],
      positions[offset + 1] - positions[next + 1],
      positions[offset + 2] - positions[next + 2]
    );
    adjacency[a].push({ to: b, length });
    adjacency[b].push({ to: a, length });
  }

  while (heap.length > 0) {
    const current = pop() as { distance: number; vertex: number };
    if (current.distance > distances[current.vertex] + 1e-12) {
      continue;
    }
    if (current.distance >= radius) {
      continue;
    }
    for (const next of adjacency[current.vertex]) {
      const distance = current.distance + next.length;
      if (distance < distances[next.to] && distance < radius) {
        distances[next.to] = distance;
        push(distance, next.to);
      }
    }
  }

  for (let vertex = 0; vertex < mesh.vertexCount; vertex += 1) {
    if (selected.has(vertex) || !Number.isFinite(distances[vertex])) {
      continue;
    }
    weights[vertex] = proportionalFalloffWeight(
      1 - distances[vertex] / radius,
      falloff
    );
  }
  return weights;
}

/**
 * Build vertex weights for one proportional element transform.
 *
 * Selected vertices always have weight 1. Unselected vertices inside the
 * radius receive a falloff weight based on straight-line distance to the
 * nearest selected vertex, or shortest edge-path distance when connected-only
 * is enabled. Results are sorted by vertex index.
 */
export function proportionalInfluence(
  mesh: HalfEdgeMesh,
  selectedVertices: readonly number[],
  radius: number,
  falloff: ProportionalFalloff,
  connectedOnly: boolean,
  worldMatrix?: Matrix4
): ProportionalInfluence {
  const selected = new Set<number>();
  for (const vertex of selectedVertices) {
    if (vertex >= 0 && vertex < mesh.vertexCount) {
      selected.add(vertex);
    }
  }
  if (selected.size === 0) {
    return { vertices: [], weights: [] };
  }
  if (selected.size === mesh.vertexCount) {
    return {
      vertices: Array.from({ length: mesh.vertexCount }, (_, vertex) => vertex),
      weights: Array.from({ length: mesh.vertexCount }, () => 1)
    };
  }
  let positions: Float32Array | Float64Array = mesh.positions;
  if (worldMatrix) {
    const worldPositions = new Float64Array(mesh.vertexCount * 3);
    for (let vertex = 0; vertex < mesh.vertexCount; vertex += 1) {
      const offset = vertex * 3;
      const x = mesh.positions[offset];
      const y = mesh.positions[offset + 1];
      const z = mesh.positions[offset + 2];
      const elements = worldMatrix.elements;
      worldPositions[offset] =
        elements[0] * x + elements[4] * y + elements[8] * z + elements[12];
      worldPositions[offset + 1] =
        elements[1] * x + elements[5] * y + elements[9] * z + elements[13];
      worldPositions[offset + 2] =
        elements[2] * x + elements[6] * y + elements[10] * z + elements[14];
    }
    positions = worldPositions;
  }
  const rawWeights =
    Number.isFinite(radius) && radius > 0
      ? connectedOnly
        ? connectedWeights(mesh, selected, radius, falloff, positions)
        : spatialCells(mesh, selected, radius, falloff, positions)
      : null;
  if (!rawWeights) {
    return {
      vertices: Array.from(selected).sort((a, b) => a - b),
      weights: Array.from({ length: selected.size }, () => 1)
    };
  }
  const vertices: number[] = [];
  const weights: number[] = [];
  for (let vertex = 0; vertex < mesh.vertexCount; vertex += 1) {
    const weight = rawWeights[vertex] ?? 0;
    if (weight > 0) {
      vertices.push(vertex);
      weights.push(selected.has(vertex) ? 1 : weight);
    }
  }
  return { vertices, weights };
}
