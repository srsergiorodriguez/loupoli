import type { MeshNode } from '../../scene/MeshNode';
import type { RigNodeSettings } from '../../scene/RigAsset';
import type { JournalPatch } from '../../project/journal';
import type { EditorCommand } from './EditorCommand';

/** Edit render-only rig bindings or material policy with undo. */
export class RigSettingsCommand implements EditorCommand {
  readonly label = 'Edit rig settings';
  readonly estimatedBytes = 512;

  constructor(
    private readonly node: MeshNode,
    private readonly before: RigNodeSettings | null,
    private readonly after: RigNodeSettings | null
  ) {}

  execute(): void {
    this.node.setRig(this.after);
  }

  undo(): void {
    this.node.setRig(this.before);
  }

  journalPatch(direction: 'forward' | 'backward'): JournalPatch {
    return {
      type: 'set-node-rig',
      nodeId: this.node.id,
      rig: direction === 'forward' ? this.after : this.before
    };
  }
}
