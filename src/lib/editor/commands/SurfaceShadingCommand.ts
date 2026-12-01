import type { MeshNode, SurfaceShading } from '../../scene/MeshNode';
import type { JournalPatch } from '../../project/journal';
import type { EditorCommand } from './EditorCommand';

/** Change one mesh object's flat/smooth normal interpolation. */
export class SetNodeSurfaceShadingCommand implements EditorCommand {
  readonly label: string;
  readonly estimatedBytes = 32;

  constructor(
    private readonly node: MeshNode,
    private readonly before: SurfaceShading,
    private readonly after: SurfaceShading
  ) {
    this.label = after === 'smooth' ? 'Smooth shading' : 'Flat shading';
  }

  execute(): void {
    this.node.surfaceShading = this.after;
  }

  undo(): void {
    this.node.surfaceShading = this.before;
  }

  journalPatch(direction: 'forward' | 'backward'): JournalPatch {
    return {
      type: 'set-node-surface-shading',
      nodeId: this.node.id,
      shading: direction === 'forward' ? this.after : this.before
    };
  }
}
