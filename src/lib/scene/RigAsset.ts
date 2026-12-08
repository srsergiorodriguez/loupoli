import type { Vec3 } from '../geometry/HalfEdgeMesh';

/** One animation clip embedded in an imported rigged glTF asset. */
export interface RigClipInfo {
  readonly index: number;
  readonly name: string;
  readonly duration: number;
}

/** Axis-aligned bounds of the rig's bind-pose scene in app Z-up space. */
export interface RigBounds {
  readonly min: Vec3;
  readonly max: Vec3;
}

/** Per-project-clip binding from a project clip id to an imported clip index. */
export type RigClipBindings = Readonly<Record<string, number>>;

/** Render-only rig settings attached to a scene node. */
export interface RigNodeSettings {
  readonly assetId: string;
  readonly clipBindings: RigClipBindings;
  /** Source uses imported base-color materials; loupoli maps them to the shared look. */
  readonly materialMode: 'source' | 'loupoli';
}

/** Lightweight, rune-safe rig asset metadata for UI selection. */
export interface RigAssetSummary {
  readonly id: string;
  readonly name: string;
  readonly clips: readonly RigClipInfo[];
  readonly byteLength: number;
}

/** A project-level imported skinned glTF asset. */
export class RigAsset {
  readonly id: string;
  readonly name: string;
  readonly bytes: Uint8Array;
  readonly clips: readonly RigClipInfo[];
  readonly bounds: RigBounds;
  readonly byteLength: number;

  constructor(input: {
    id?: string;
    name: string;
    bytes: Uint8Array;
    clips: readonly RigClipInfo[];
    bounds: RigBounds;
  }) {
    this.id = input.id ?? `rig-${Date.now().toString(36)}-${nextRigNumber++}`;
    this.name = input.name.trim().slice(0, 200) || 'Rigged asset';
    this.bytes = input.bytes;
    this.clips = input.clips.map((clip) => ({ ...clip }));
    this.bounds = {
      min: [...input.bounds.min] as Vec3,
      max: [...input.bounds.max] as Vec3
    };
    this.byteLength = this.bytes.byteLength;
  }

  /** Find one clip by index. */
  clip(index: number): RigClipInfo | null {
    return this.clips[index] ?? null;
  }

  /** Snapshot metadata without retaining the source bytes in reactive state. */
  summary(): RigAssetSummary {
    return {
      id: this.id,
      name: this.name,
      clips: this.clips.map((clip) => ({ ...clip })),
      byteLength: this.byteLength
    };
  }
}

let nextRigNumber = 1;
