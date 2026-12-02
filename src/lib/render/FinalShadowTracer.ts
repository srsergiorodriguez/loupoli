import {
  Matrix4,
  OrthographicCamera,
  Vector3,
  type Camera
} from 'three';
import {
  bvhRayHit,
  bvhRayOccluded,
  buildFlatBvh,
  type FlatBvh
} from '../lighting/bvh';

/** One document light as consumed by the offline shadow tracer. */
export interface FinalShadowLight {
  readonly id: string;
  readonly kind: 'directional' | 'point';
  /** Direction from the light toward the scene. */
  readonly direction: Vector3;
  readonly position: Vector3;
  readonly softness: number;
  readonly castShadow: boolean;
}

/** One composited texture alpha plane used for cutout visibility tests. */
export interface FinalAlphaMask {
  readonly width: number;
  readonly height: number;
  readonly data: Uint8Array;
}

/** Geometry and cutout metadata for one final-render shadow pass. */
export interface FinalCasterGeometry {
  readonly triangles: Float32Array;
  /** Six UV floats per triangle, in the same source order as triangles. */
  readonly uvs: Float32Array;
  /** One mask index per triangle; -1 means opaque shadow casting. */
  readonly maskIds: Int32Array;
  readonly masks: readonly (FinalAlphaMask | null)[];
}

/**
 * Camera-visible surface cache plus per-light direct-shadow masks.
 *
 * The tracer is built once per final frame. Camera rays find the nearest
 * visible surface; each light then traces visibility from the cached hit
 * points. It has no relationship to the interactive PCF path.
 */
export class FinalShadowTracer {
  private bvh: FlatBvh = buildFlatBvh([]);
  private uvs = new Float32Array(0);
  private maskIds = new Int32Array(0);
  private masks: readonly (FinalAlphaMask | null)[] = [];
  private hasAlphaMasks = false;
  private hitPoints = new Float32Array(0);
  private hitNormals = new Float32Array(0);
  private hitValid = new Uint8Array(0);
  private hitDistances = new Float32Array(0);
  private width = 0;
  private height = 0;
  private readonly direction = new Vector3();
  private readonly traceOrigin = new Vector3();
  private readonly tracePoint = new Vector3();
  private readonly inverseProjection = new Matrix4();
  private readonly world = new Matrix4();

  /** Replace the world-space caster/receiver triangle soup. */
  setTriangles(triangles: Float32Array): void {
    this.setGeometry({
      triangles,
      uvs: new Float32Array(0),
      maskIds: new Int32Array(0),
      masks: []
    });
  }

  /**
   * Replace caster geometry together with per-triangle cutout metadata.
   *
   * The BVH reorders triangles into leaf order. UVs and mask IDs are reordered
   * through its source map so a hit can test the exact texel of the triangle it
   * struck. Masks are only consulted for triangles carrying a non-negative ID.
   */
  setGeometry(geometry: FinalCasterGeometry): void {
    const copy = new Float32Array(geometry.triangles.length);
    copy.set(geometry.triangles);
    this.bvh = buildFlatBvh([copy]);
    const triangleCount = copy.length / 9;
    this.uvs = new Float32Array(triangleCount * 6);
    this.maskIds = new Int32Array(triangleCount);
    this.maskIds.fill(-1);
    const order = this.bvh.triangleSources;
    if (geometry.uvs.length >= triangleCount * 6) {
      for (let index = 0; index < triangleCount; index += 1) {
        const source = order[index] ?? index;
        this.uvs.set(
          geometry.uvs.subarray(source * 6, source * 6 + 6),
          index * 6
        );
      }
    }
    const maskCount = Math.min(
      triangleCount,
      Math.floor(geometry.maskIds.length)
    );
    if (geometry.maskIds.length > 0) {
      for (let index = 0; index < triangleCount; index += 1) {
        const source = order[index] ?? index;
        this.maskIds[index] =
          source < maskCount ? geometry.maskIds[source] : -1;
      }
    }
    this.masks = geometry.masks;
    this.hasAlphaMasks = this.masks.some((mask) => mask !== null) &&
      this.maskIds.some((id) => id >= 0);
    this.width = 0;
    this.height = 0;
  }

  /** Cache camera-visible hit points and normals for the requested frame. */
  computeHits(camera: Camera, width: number, height: number): void {
    this.width = Math.max(1, Math.round(width));
    this.height = Math.max(1, Math.round(height));
    // Typed arrays cannot be resized in place; re-create when the frame size
    // changes. Final frames are rendered sequentially, so this is bounded.
    const points = new Float32Array(this.width * this.height * 3);
    const normals = new Float32Array(this.width * this.height * 3);
    const valid = new Uint8Array(this.width * this.height);
    const distances = new Float32Array(this.width * this.height);
    camera.updateMatrixWorld();
    this.inverseProjection.copy(camera.projectionMatrixInverse);
    this.world.copy(camera.matrixWorld);
    const cameraPosition = camera.position;
    const orthographic = camera instanceof OrthographicCamera;
    const origin = new Vector3();
    const viewDirection = new Vector3();
    if (orthographic) {
      camera.getWorldDirection(viewDirection);
    }
    const triangles = this.bvh.triangles;
    const point = new Vector3();
    const normal = new Vector3();
    const edge1 = new Vector3();
    const edge2 = new Vector3();
    for (let y = 0; y < this.height; y += 1) {
      const ndcY = ((y + 0.5) / this.height) * 2 - 1;
      for (let x = 0; x < this.width; x += 1) {
        const ndcX = ((x + 0.5) / this.width) * 2 - 1;
        if (orthographic) {
          origin
            .set(ndcX, ndcY, -1)
            .applyMatrix4(this.inverseProjection)
            .applyMatrix4(this.world);
          this.direction.copy(viewDirection);
        } else {
          origin.copy(cameraPosition);
          this.direction
            .set(ndcX, ndcY, 1)
            .applyMatrix4(this.inverseProjection)
            .normalize()
            .applyMatrix4(this.world)
            .sub(cameraPosition)
            .normalize();
        }
        const hit = this.nearestOpaqueHit(
          origin,
          this.direction,
          Infinity
        );
        if (hit === null) {
          continue;
        }
        const index = y * this.width + x;
        const offset = index * 3;
        point
          .copy(origin)
          .addScaledVector(this.direction, hit.distance);
        points[offset] = point.x;
        points[offset + 1] = point.y;
        points[offset + 2] = point.z;
        const triangle = hit.triangleOffset;
        const ax = triangles[triangle];
        const ay = triangles[triangle + 1];
        const az = triangles[triangle + 2];
        const bx = triangles[triangle + 3];
        const by = triangles[triangle + 4];
        const bz = triangles[triangle + 5];
        const cx = triangles[triangle + 6];
        const cy = triangles[triangle + 7];
        const cz = triangles[triangle + 8];
        edge1.set(bx - ax, by - ay, bz - az);
        edge2.set(cx - ax, cy - ay, cz - az);
        normal.crossVectors(edge1, edge2).normalize();
        if (normal.dot(this.direction) > 0) {
          normal.multiplyScalar(-1);
        }
        normals[offset] = normal.x;
        normals[offset + 1] = normal.y;
        normals[offset + 2] = normal.z;
        distances[index] = hit.distance;
        valid[index] = 1;
      }
    }
    this.hitPoints = points;
    this.hitNormals = normals;
    this.hitValid = valid;
    this.hitDistances = distances;
  }

  /** Camera hit distance per mask pixel; zero means no visible surface. */
  get cameraDistances(): Float32Array {
    return this.hitDistances;
  }

  /** Mask dimensions cached by the last computeHits call. */
  get maskSize(): { readonly width: number; readonly height: number } {
    return { width: this.width, height: this.height };
  }

  /** Whether a triangle hit is opaque after sampling its cutout texture. */
  private triangleOpaque(triangleOffset: number, point: Vector3): boolean {
    if (!this.hasAlphaMasks) {
      return true;
    }
    const triangle = triangleOffset / 9;
    const maskId = this.maskIds[triangle] ?? -1;
    if (maskId < 0) {
      return true;
    }
    const mask = this.masks[maskId];
    if (!mask) {
      return true;
    }
    const uvOffset = triangle * 6;
    if (uvOffset + 5 >= this.uvs.length) {
      return true;
    }
    const triangles = this.bvh.triangles;
    const ax = triangles[triangleOffset];
    const ay = triangles[triangleOffset + 1];
    const az = triangles[triangleOffset + 2];
    const bx = triangles[triangleOffset + 3];
    const by = triangles[triangleOffset + 4];
    const bz = triangles[triangleOffset + 5];
    const cx = triangles[triangleOffset + 6];
    const cy = triangles[triangleOffset + 7];
    const cz = triangles[triangleOffset + 8];
    const v0x = bx - ax;
    const v0y = by - ay;
    const v0z = bz - az;
    const v1x = cx - ax;
    const v1y = cy - ay;
    const v1z = cz - az;
    const v2x = point.x - ax;
    const v2y = point.y - ay;
    const v2z = point.z - az;
    const dot00 = v0x * v0x + v0y * v0y + v0z * v0z;
    const dot01 = v0x * v1x + v0y * v1y + v0z * v1z;
    const dot02 = v0x * v2x + v0y * v2y + v0z * v2z;
    const dot11 = v1x * v1x + v1y * v1y + v1z * v1z;
    const dot12 = v1x * v2x + v1y * v2y + v1z * v2z;
    const denominator = dot00 * dot11 - dot01 * dot01;
    if (Math.abs(denominator) < 1e-12) {
      return true;
    }
    const inverse = 1 / denominator;
    const baryB = (dot11 * dot02 - dot01 * dot12) * inverse;
    const baryC = (dot00 * dot12 - dot01 * dot02) * inverse;
    const baryA = 1 - baryB - baryC;
    const u =
      this.uvs[uvOffset] * baryA +
      this.uvs[uvOffset + 2] * baryB +
      this.uvs[uvOffset + 4] * baryC;
    const v =
      this.uvs[uvOffset + 1] * baryA +
      this.uvs[uvOffset + 3] * baryB +
      this.uvs[uvOffset + 5] * baryC;
    const x = Math.min(
      mask.width - 1,
      Math.max(0, Math.floor(u * mask.width))
    );
    const y = Math.min(
      mask.height - 1,
      Math.max(0, Math.floor((1 - v) * mask.height))
    );
    return (mask.data[y * mask.width + x] ?? 255) >= 128;
  }

  /** Nearest camera hit after skipping transparent cutout texels. */
  private nearestOpaqueHit(
    origin: Vector3,
    direction: Vector3,
    maxDistance: number
  ): { distance: number; triangleOffset: number } | null {
    if (!this.hasAlphaMasks) {
      return bvhRayHit(this.bvh, origin, direction, maxDistance);
    }
    const current = this.traceOrigin;
    const point = this.tracePoint;
    current.copy(origin);
    let remaining = maxDistance;
    let travelled = 0;
    for (let attempt = 0; attempt < 64; attempt += 1) {
      const hit = bvhRayHit(this.bvh, current, direction, remaining);
      if (!hit) {
        return null;
      }
      travelled += hit.distance;
      point.copy(current).addScaledVector(direction, hit.distance);
      if (this.triangleOpaque(hit.triangleOffset, point)) {
        return { distance: travelled, triangleOffset: hit.triangleOffset };
      }
      const advance = hit.distance + 1e-4;
      current.addScaledVector(direction, advance);
      remaining -= advance;
      if (remaining <= 0) {
        return null;
      }
    }
    return null;
  }

  /** Any-hit light query that lets rays pass through transparent cutout texels. */
  private occluded(
    origin: Vector3,
    direction: Vector3,
    maxDistance: number
  ): boolean {
    if (!this.hasAlphaMasks) {
      return bvhRayOccluded(this.bvh, origin, direction, maxDistance);
    }
    const current = this.traceOrigin;
    const point = this.tracePoint;
    current.copy(origin);
    let remaining = maxDistance;
    for (let attempt = 0; attempt < 64; attempt += 1) {
      const hit = bvhRayHit(this.bvh, current, direction, remaining);
      if (!hit) {
        return false;
      }
      point.copy(current).addScaledVector(direction, hit.distance);
      if (this.triangleOpaque(hit.triangleOffset, point)) {
        return true;
      }
      const advance = hit.distance + 1e-4;
      current.addScaledVector(direction, advance);
      remaining -= advance;
      if (remaining <= 0) {
        return false;
      }
    }
    return false;
  }

  /**
   * Build one light's visibility mask. 255 is fully lit, 0 fully shadowed.
   * The pattern is stable across the frame to avoid baked-style grain.
   */
  maskFor(light: FinalShadowLight, softnessSamples = 8): Uint8Array {
    const size = this.width * this.height;
    const mask = new Uint8Array(size);
    mask.fill(255);
    if (!light.castShadow || size === 0) {
      return mask;
    }
    const samples = Math.max(1, Math.round(softnessSamples));
    const softness = Math.max(0, Math.min(1, light.softness));
    const directional = light.kind === 'directional';
    const baseDirection = new Vector3();
    if (directional) {
      baseDirection.copy(light.direction).multiplyScalar(-1).normalize();
    }
    const origin = new Vector3();
    const tangent = new Vector3();
    const bitangent = new Vector3();
    const up = new Vector3();
    const sampleDirection = new Vector3();
    for (let index = 0; index < size; index += 1) {
      if (this.hitValid[index] === 0) {
        continue;
      }
      const offset = index * 3;
      origin.set(
        this.hitPoints[offset] + this.hitNormals[offset] * 0.005,
        this.hitPoints[offset + 1] + this.hitNormals[offset + 1] * 0.005,
        this.hitPoints[offset + 2] + this.hitNormals[offset + 2] * 0.005
      );
      let maxDistance = Infinity;
      if (!directional) {
        baseDirection.copy(light.position).sub(origin);
        maxDistance = baseDirection.length();
        if (maxDistance < 1e-4) {
          mask[index] = 0;
          continue;
        }
        baseDirection.multiplyScalar(1 / maxDistance);
      }
      const count = softness > 0 ? samples : 1;
      const sourceRadius = directional
        ? Math.tan(softness * 0.04)
        : Math.min(maxDistance * 0.8, softness * 0.12);
      up.set(
        Math.abs(baseDirection.z) < 0.9 ? 0 : 1,
        0,
        Math.abs(baseDirection.z) < 0.9 ? 1 : 0
      );
      tangent.crossVectors(baseDirection, up).normalize();
      bitangent.crossVectors(baseDirection, tangent).normalize();
      let visible = 0;
      for (let sample = 0; sample < count; sample += 1) {
        sampleDirection.copy(baseDirection);
        if (count > 1) {
          const angle = sample * 2.399963;
          const radius = sourceRadius * Math.sqrt((sample + 0.5) / count);
          sampleDirection
            .addScaledVector(tangent, Math.cos(angle) * radius)
            .addScaledVector(bitangent, Math.sin(angle) * radius)
            .normalize();
        }
        if (!this.occluded(origin, sampleDirection, maxDistance)) {
          visible += 1;
        }
      }
      mask[index] = Math.round((visible / count) * 255);
    }
    if (softness > 0) {
      return blurMask(
        mask,
        this.width,
        this.height,
        Math.round(1 + softness * 2)
      );
    }
    return mask;
  }
}


/** Separable box blur for a visibility mask. */
function blurMask(
  mask: Uint8Array,
  width: number,
  height: number,
  radius: number
): Uint8Array {
  if (radius <= 0 || width < 3 || height < 3) {
    return mask;
  }
  const horizontal = new Float32Array(mask.length);
  const output = new Uint8Array(mask.length);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      let sum = 0;
      let count = 0;
      for (let dx = -radius; dx <= radius; dx += 1) {
        const sampleX = x + dx;
        if (sampleX < 0 || sampleX >= width) {
          continue;
        }
        sum += mask[y * width + sampleX];
        count += 1;
      }
      horizontal[y * width + x] = sum / count;
    }
  }
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      let sum = 0;
      let count = 0;
      for (let dy = -radius; dy <= radius; dy += 1) {
        const sampleY = y + dy;
        if (sampleY < 0 || sampleY >= height) {
          continue;
        }
        sum += horizontal[sampleY * width + x];
        count += 1;
      }
      output[y * width + x] = Math.round(sum / count);
    }
  }
  return output;
}
