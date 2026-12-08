import { Box3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RigAsset } from '../scene/RigAsset';

/** Maximum accepted GLB size for one imported rig. */
export const MAX_RIG_BYTES = 48 * 1024 * 1024;
/** Maximum animation clips accepted from one rig. */
export const MAX_RIG_CLIPS = 32;

/** One inspected rig ready to become a project asset. */
export interface ImportedRig {
  readonly name: string;
  readonly bytes: Uint8Array;
  readonly clips: readonly {
    index: number;
    name: string;
    duration: number;
  }[];
  readonly bounds: {
    min: [number, number, number];
    max: [number, number, number];
  };
}

/**
 * Parse a GLB and validate that it contains skinned geometry.
 *
 * The source bytes are retained as the portable asset payload. Runtime skinning
 * and clips are reparsed when the renderer instantiates the asset.
 */
export async function inspectRiggedGlb(
  data: ArrayBuffer,
  name: string
): Promise<ImportedRig> {
  if (data.byteLength === 0 || data.byteLength > MAX_RIG_BYTES) {
    throw new Error('The rigged GLB is empty or exceeds the size limit.');
  }
  const loader = new GLTFLoader();
  const gltf = await loader.parseAsync(data, '');
  let skinnedMeshes = 0;
  gltf.scene.traverse((object) => {
    if ((object as { isSkinnedMesh?: boolean }).isSkinnedMesh) {
      skinnedMeshes += 1;
    }
  });
  if (skinnedMeshes === 0) {
    throw new Error('This GLB has no skinned mesh. Import it as a normal GLB instead.');
  }
  if (gltf.animations.length > MAX_RIG_CLIPS) {
    throw new Error(`Rigged assets support at most ${MAX_RIG_CLIPS} animation clips.`);
  }
  gltf.scene.rotation.x = Math.PI / 2;
  gltf.scene.updateMatrixWorld(true);
  const box = new Box3().setFromObject(gltf.scene);
  if (box.isEmpty()) {
    throw new Error('The rigged GLB has no visible bounds.');
  }
  // Rotating the root applies the Y-up to Z-up conversion before bounds are
  // measured. Runtime views apply the same rotation to the reparsed scene.
  const min = box.min.clone();
  const max = box.max.clone();
  const clips = gltf.animations.map((clip, index) => ({
    index,
    name: clip.name.trim().slice(0, 200) || `Animation ${index + 1}`,
    duration: Math.max(0, clip.duration)
  }));
  return {
    name,
    bytes: new Uint8Array(data.slice(0)),
    clips,
    bounds: {
      min: [Math.min(min.x, max.x), Math.min(min.y, max.y), Math.min(min.z, max.z)],
      max: [Math.max(min.x, max.x), Math.max(min.y, max.y), Math.max(min.z, max.z)]
    }
  };
}

/** Cast a validated imported rig into a project asset. */
export function rigAssetFromImport(imported: ImportedRig): RigAsset {
  return new RigAsset({
    name: imported.name,
    bytes: imported.bytes,
    clips: imported.clips,
    bounds: imported.bounds
  });
}
