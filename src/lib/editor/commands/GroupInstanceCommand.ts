import type { SceneDocument } from '../../scene/SceneDocument';
import { SceneGroup } from '../../scene/SceneGroup';
import type { JournalPatch } from '../../project/journal';
import { snapshotGroup } from '../../project/lpoly';
import type { EditorCommand } from './EditorCommand';

/** Create a transform-only instance of one authored source group. */
export class CreateGroupInstanceCommand implements EditorCommand {
  readonly label: string;
  readonly estimatedBytes = 192;
  readonly group: SceneGroup;
  private readonly hideSource: boolean;

  constructor(
    private readonly document: SceneDocument,
    private readonly source: SceneGroup,
    private readonly index: number
  ) {
    if (source.sourceGroupId !== null) {
      throw new Error('A group instance cannot be used as another instance source.');
    }
    const names = new Set(document.groups.map((group) => group.name));
    let name = `${source.name} instance`;
    let suffix = 2;
    while (names.has(name)) {
      name = `${source.name} instance ${suffix}`;
      suffix += 1;
    }
    const group = new SceneGroup(name);
    group.sourceGroupId = source.id;
    group.transform = {
      position: [...source.transform.position],
      rotation: [...source.transform.rotation],
      scale: [...source.transform.scale]
    };
    group.visible = true;
    this.group = group;
    this.hideSource =
      source.visible &&
      !document.groups.some((item) => item.sourceGroupId === source.id);
    this.label = `Instance ${source.name}`;
  }

  execute(): void {
    this.document.insertGroup(this.group, this.index);
    if (this.hideSource) {
      this.source.visible = false;
    }
  }

  undo(): void {
    this.document.removeGroup(this.group.id);
    if (
      this.hideSource &&
      !this.document.groups.some(
        (item) => item.sourceGroupId === this.source.id
      )
    ) {
      this.source.visible = true;
    }
  }

  journalPatch(direction: 'forward' | 'backward'): readonly JournalPatch[] {
    if (direction === 'forward') {
      const patches: JournalPatch[] = [
        {
          type: 'insert-group',
          index: this.index,
          group: snapshotGroup(this.group)
        }
      ];
      if (this.hideSource) {
        patches.push({
          type: 'set-group-visible',
          groupId: this.source.id,
          visible: false
        });
      }
      return patches;
    }
    const patches: JournalPatch[] = [
      { type: 'remove-group', groupId: this.group.id }
    ];
    if (this.hideSource) {
      patches.push({
        type: 'set-group-visible',
        groupId: this.source.id,
        visible: true
      });
    }
    return patches;
  }
}
