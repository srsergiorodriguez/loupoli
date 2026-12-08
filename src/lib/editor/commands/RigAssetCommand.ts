import type { RigAsset } from '../../scene/RigAsset';
import type { SceneDocument } from '../../scene/SceneDocument';
import type { JournalPatch } from '../../project/journal';
import type { EditorCommand } from './EditorCommand';

/** Insert one project-level imported rig asset. */
export class CreateRigAssetCommand implements EditorCommand {
  readonly label: string;
  readonly estimatedBytes: number;

  constructor(
    private readonly document: SceneDocument,
    readonly asset: RigAsset
  ) {
    this.label = `Import ${asset.name}`;
    this.estimatedBytes = asset.byteLength;
  }

  execute(): void {
    this.document.insertRigAsset(this.asset);
  }

  undo(): void {
    this.document.removeRigAsset(this.asset.id);
  }

  /** Rig bytes are checkpointed in the project rather than journal deltas. */
  journalPatch(): JournalPatch | null {
    return null;
  }
}
