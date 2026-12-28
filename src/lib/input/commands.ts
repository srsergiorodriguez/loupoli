import { MOD_KEY, shortcut, type ShortcutId } from './shortcuts';
import type { IconName } from '../ui/Icons/types';
import type { MeshActionKind } from '../editor/types';

/** The region or editor that owns a command. */
export type CommandScope = 'global' | 'active' | '3d' | 'uv' | 'paint' | 'shell';

/** Stable command ids. New UI actions must register here first. */
export type CommandId =
  | 'edit.undo'
  | 'edit.redo'
  | 'edit.delete'
  | 'edit.duplicate'
  | 'file.new'
  | 'file.open'
  | 'file.save'
  | 'view.sidebar'
  | 'selection.vertex'
  | 'selection.edge'
  | 'selection.face'
  | 'selection.island'
  | 'selection.rectangle'
  | 'selection.lasso'
  | 'selection.loop'
  | 'selection.all'
  | 'selection.none'
  | 'selection.toggle'
  | 'tool.select'
  | 'tool.lasso'
  | 'tool.move'
  | 'tool.rotate'
  | 'tool.scale'
  | 'view.frame'
  | 'view.home'
  | 'transform.axisX'
  | 'transform.axisY'
  | 'transform.axisZ'
  | 'snap.toggle'
  | 'view.projection'
  | 'mesh.extrude'
  | 'mesh.inset'
  | 'mesh.bevel'
  | 'mesh.loopCut'
  | 'mesh.loopSlide'
  | 'mesh.subdivide'
  | 'mesh.fill'
  | 'uv.axisU'
  | 'uv.axisV'
  | 'uv.fine'
  | 'uv.fit'
  | 'uv.clamp'
  | 'paint.brush'
  | 'paint.eraser'
  | 'paint.clone'
  | 'paint.line'
  | 'paint.rectangle'
  | 'paint.ellipse'
  | 'paint.gradient'
  | 'paint.fill'
  | 'paint.sizeDown'
  | 'paint.sizeUp'
  | 'paint.hardnessDown'
  | 'paint.hardnessUp'
  | 'transform.proportionalRadiusDown'
  | 'transform.proportionalRadiusUp';

/** One command's presentation and ownership metadata. */
/** One keyboard binding attached to a command. */
export interface KeyBinding {
  readonly key: string;
  readonly mod?: boolean;
  readonly shift?: boolean;
  readonly alt?: boolean;
}

/** One command's presentation, ownership, and keyboard metadata. */
export interface CommandDefinition {
  readonly id: CommandId;
  readonly label: string;
  readonly scope: CommandScope;
  readonly shortcut?: ShortcutId;
  readonly presentation: 'icon' | 'text' | 'icon-text';
  readonly icon?: IconName;
  readonly bindings?: readonly KeyBinding[];
}

const definitions: Record<CommandId, Omit<CommandDefinition, 'id'>> = {
  'edit.undo': { label: 'Undo', scope: 'global', shortcut: 'undo', presentation: 'icon', bindings: [{ key: 'z', mod: true, shift: false }] },
  'edit.redo': { label: 'Redo', scope: 'global', shortcut: 'redo', presentation: 'icon', bindings: [{ key: 'z', mod: true, shift: true }, { key: 'y', mod: true }] },
  'file.new': { label: 'New project', scope: 'global', shortcut: 'newProject', presentation: 'icon', bindings: [{ key: 'n', mod: true }] },
  'file.open': { label: 'Open project', scope: 'global', shortcut: 'open', presentation: 'icon', bindings: [{ key: 'o', mod: true }] },
  'file.save': { label: 'Save project', scope: 'global', shortcut: 'save', presentation: 'icon', bindings: [{ key: 's', mod: true }] },
  'edit.duplicate': { label: 'Duplicate object', scope: 'active', shortcut: 'duplicate', presentation: 'icon', icon: 'copy', bindings: [{ key: 'd', mod: true }] },
  'view.sidebar': { label: 'Toggle sidebar', scope: 'shell', presentation: 'icon' },
  'selection.vertex': { label: 'Vertex', scope: 'active', shortcut: 'vertexMode', presentation: 'text', bindings: [{ key: '1' }] },
  'selection.edge': { label: 'Edge', scope: 'active', shortcut: 'edgeMode', presentation: 'text', bindings: [{ key: '2' }] },
  'selection.face': { label: 'Face', scope: 'active', shortcut: 'faceMode', presentation: 'text', bindings: [{ key: '3' }] },
  'selection.island': { label: 'Island', scope: 'uv', presentation: 'text' },
  'selection.rectangle': { label: 'Rectangle', scope: 'paint', presentation: 'icon' },
  'selection.lasso': { label: 'Lasso', scope: 'paint', presentation: 'icon' },
  'selection.loop': { label: 'Loop', scope: 'active', presentation: 'text' },
  'selection.all': { label: 'All', scope: 'active', shortcut: 'selectAll', presentation: 'text', bindings: [{ key: 'a', mod: true }] },
  'selection.none': { label: 'None', scope: 'active', shortcut: 'selectNone', presentation: 'text', bindings: [{ key: 'a', alt: true }] },
  'selection.toggle': { label: 'Multi', scope: 'active', presentation: 'text' },
  'tool.select': { label: 'Select', scope: 'active', presentation: 'icon', icon: 'cursor' },
  'tool.lasso': { label: 'Lasso', scope: 'active', presentation: 'icon', icon: 'lasso' },
  'tool.move': { label: 'Move', scope: 'active', shortcut: 'move', presentation: 'icon', icon: 'move', bindings: [{ key: 'g' }] },
  'tool.rotate': { label: 'Rotate', scope: 'active', shortcut: 'rotate', presentation: 'icon', icon: 'rotate', bindings: [{ key: 'r' }] },
  'tool.scale': { label: 'Scale', scope: 'active', shortcut: 'scale', presentation: 'icon', icon: 'scale', bindings: [{ key: 's' }] },
  'view.frame': { label: 'Frame', scope: 'active', shortcut: 'frame', presentation: 'icon', icon: 'frame', bindings: [{ key: 'f', shift: false }] },
  'view.home': { label: 'Home', scope: 'active', shortcut: 'home', presentation: 'icon', icon: 'home', bindings: [{ key: 'home' }] },
  'edit.delete': { label: 'Delete selection', scope: 'active', shortcut: 'delete', presentation: 'icon-text', icon: 'trash', bindings: [{ key: 'delete' }, { key: 'backspace' }] },
  'transform.axisX': { label: 'X axis lock', scope: '3d', presentation: 'text', bindings: [{ key: 'x' }] },
  'transform.axisY': { label: 'Y axis lock', scope: '3d', presentation: 'text', bindings: [{ key: 'y' }] },
  'transform.axisZ': { label: 'Z axis lock', scope: '3d', presentation: 'text', bindings: [{ key: 'z' }] },
  'snap.toggle': { label: 'Toggle grid snap', scope: '3d', shortcut: 'snap', presentation: 'text', bindings: [{ key: 'tab', shift: true }] },
  'view.projection': { label: 'Toggle orthographic view', scope: '3d', shortcut: 'projection', presentation: 'icon', icon: 'projection-orthographic', bindings: [{ key: 'o' }] },
  'mesh.extrude': { label: 'Extrude', scope: '3d', shortcut: 'extrude', presentation: 'icon-text', icon: 'extrude', bindings: [{ key: 'e' }] },
  'mesh.inset': { label: 'Inset', scope: '3d', shortcut: 'inset', presentation: 'icon-text', icon: 'inset', bindings: [{ key: 'i' }] },
  'mesh.bevel': { label: 'Bevel', scope: '3d', presentation: 'icon-text', icon: 'bevel' },
  'mesh.loopCut': { label: 'Loop Cut', scope: '3d', shortcut: 'loopCut', presentation: 'icon-text', icon: 'loop-cut', bindings: [{ key: 'l', shift: false }] },
  'mesh.loopSlide': { label: 'Loop Slide', scope: '3d', shortcut: 'loopSlide', presentation: 'icon-text', icon: 'loop-slide', bindings: [{ key: 'l', shift: true }] },
  'mesh.subdivide': { label: 'Subdivide', scope: '3d', presentation: 'icon-text', icon: 'subdivide' },
  'mesh.fill': { label: 'Fill', scope: '3d', shortcut: 'fillFace', presentation: 'icon-text', icon: 'face-fill', bindings: [{ key: 'f', shift: true }] },
  'uv.axisU': { label: 'U axis lock', scope: 'uv', presentation: 'text', bindings: [{ key: 'u' }] },
  'uv.axisV': { label: 'V axis lock', scope: 'uv', presentation: 'text', bindings: [{ key: 'v' }] },
  'uv.fine': { label: 'Fine', scope: 'uv', presentation: 'text' },
  'uv.fit': { label: 'Fit', scope: 'uv', presentation: 'text' },
  'uv.clamp': { label: 'Clamp', scope: 'uv', presentation: 'text' },
  'paint.brush': { label: 'Brush', scope: 'paint', presentation: 'icon', bindings: [{ key: 'b' }] },
  'paint.eraser': { label: 'Eraser', scope: 'paint', presentation: 'icon', bindings: [{ key: 'e' }] },
  'paint.clone': { label: 'Clone stamp', scope: 'paint', presentation: 'icon', bindings: [{ key: 'c' }] },
  'paint.line': { label: 'Line', scope: 'paint', presentation: 'icon', bindings: [{ key: 'l' }] },
  'paint.rectangle': { label: 'Rectangle', scope: 'paint', presentation: 'icon', bindings: [{ key: 'r' }] },
  'paint.ellipse': { label: 'Ellipse', scope: 'paint', presentation: 'icon', bindings: [{ key: 'o' }] },
  'paint.gradient': { label: 'Gradient', scope: 'paint', presentation: 'icon', bindings: [{ key: 'g' }] },
  'paint.fill': { label: 'Fill', scope: 'paint', presentation: 'icon', bindings: [{ key: 'f' }] },
  'paint.sizeDown': { label: 'Decrease brush size', scope: 'paint', presentation: 'text', bindings: [{ key: '[', shift: false }] },
  'paint.sizeUp': { label: 'Increase brush size', scope: 'paint', presentation: 'text', bindings: [{ key: ']', shift: false }] },
  'paint.hardnessDown': { label: 'Decrease brush hardness', scope: 'paint', presentation: 'text', bindings: [{ key: '[', shift: true }] },
  'paint.hardnessUp': { label: 'Increase brush hardness', scope: 'paint', presentation: 'text', bindings: [{ key: ']', shift: true }] },
  'transform.proportionalRadiusDown': { label: 'Decrease proportional radius', scope: '3d', presentation: 'text', bindings: [{ key: '[', shift: false }] },
  'transform.proportionalRadiusUp': { label: 'Increase proportional radius', scope: '3d', presentation: 'text', bindings: [{ key: ']', shift: false }] }
};

/** Canonical mapping from mesh action kind to its registered command. */
export const MESH_ACTION_COMMANDS: Readonly<Record<MeshActionKind, CommandId>> = {
  extrude: 'mesh.extrude',
  inset: 'mesh.inset',
  bevel: 'mesh.bevel',
  'loop-cut': 'mesh.loopCut',
  'loop-slide': 'mesh.loopSlide',
  subdivide: 'mesh.subdivide'
};

/** Look up one command definition. */
export function command(id: CommandId): CommandDefinition {
  return { id, ...definitions[id] };
}

/** Tooltip use of the command's label and shortcut. */
export function commandTooltipFor(id: CommandId): string {
  const definition = command(id);
  return definition.shortcut
    ? `${definition.label} — ${shortcut(definition.shortcut).display}`
    : definition.label;
}


/** One shortcut row derived from central command metadata. */
export interface ShortcutReferenceEntry {
  readonly id: CommandId;
  readonly label: string;
  readonly scope: CommandScope;
  readonly display: string;
}

function keyLabel(key: string): string {
  if (key === ' ') return 'Space';
  if (key === 'escape') return 'Esc';
  if (key === 'delete') return 'Delete';
  if (key === 'backspace') return '⌫';
  if (key.length === 1) return key.toUpperCase();
  return key.charAt(0).toUpperCase() + key.slice(1);
}

function bindingDisplay(binding: KeyBinding): string {
  let prefix = '';
  if (binding.mod) prefix += MOD_KEY;
  if (binding.shift) prefix += '⇧';
  if (binding.alt) prefix += '⌥';
  return `${prefix}${keyLabel(binding.key)}`;
}

/** Build the shortcut reference directly from the command registry. */
export function commandShortcutReference(): readonly ShortcutReferenceEntry[] {
  const scopeOrder: Record<CommandScope, number> = {
    global: 0,
    shell: 1,
    active: 2,
    '3d': 3,
    uv: 4,
    paint: 5
  };
  return Object.entries(definitions)
    .map(([id, definition]) => {
      const display = definition.shortcut
        ? shortcut(definition.shortcut).display
        : definition.bindings?.[0]
          ? bindingDisplay(definition.bindings[0])
          : '';
      return {
        id: id as CommandId,
        label: definition.label,
        scope: definition.scope as CommandScope,
        display
      };
    })
    .filter((entry) => entry.display.length > 0)
    .sort(
      (a, b) =>
        scopeOrder[a.scope] - scopeOrder[b.scope] ||
        a.label.localeCompare(b.label)
    );
}

function bindingMatches(binding: KeyBinding, event: KeyboardEvent): boolean {
  const key = event.key.toLowerCase();
  // Shifted bracket keys often arrive as `{` and `}`; fall back to the
  // physical key so size/hardness bindings remain layout-robust.
  const codeKey =
    event.code === 'BracketLeft'
      ? '['
      : event.code === 'BracketRight'
        ? ']'
        : key;
  if (key !== binding.key && codeKey !== binding.key) {
    return false;
  }
  const mod = event.metaKey || event.ctrlKey;
  if (Boolean(binding.mod) !== mod) {
    return false;
  }
  if (binding.shift !== undefined && binding.shift !== event.shiftKey) {
    return false;
  }
  return binding.alt === undefined ? !event.altKey : binding.alt === event.altKey;
}

/**
 * Resolve a keyboard event to a registered command, if one matches. The
 * optional preferred scope wins when two workspaces share the same key.
 */
export function commandForKeyboardEvent(
  event: KeyboardEvent,
  preferredScope?: CommandScope
): CommandId | null {
  if (preferredScope) {
    for (const [id, definition] of Object.entries(definitions)) {
      if (
        definition.scope === preferredScope &&
        definition.bindings?.some((binding) => bindingMatches(binding, event))
      ) {
        return id as CommandId;
      }
    }
  }
  for (const [id, definition] of Object.entries(definitions)) {
    if (definition.bindings?.some((binding) => bindingMatches(binding, event))) {
      return id as CommandId;
    }
  }
  return null;
}
