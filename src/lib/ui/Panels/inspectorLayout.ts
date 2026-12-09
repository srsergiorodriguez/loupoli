import type { Workspace } from '../../editor/types';
import {
  workspaceCan,
  type WorkspaceCapability
} from '../../editor/workspaces';

/** Stable IDs for the Inspector's independently rendered sections. */
export type InspectorSectionId =
  | 'scene'
  | 'object'
  | 'clip'
  | 'transform'
  | 'light'
  | 'environment'
  | 'camera'
  | 'camera-animation'
  | 'playback'
  | 'track'
  | 'shape'
  | 'mesh-motion'
  | 'deformation'
  | 'texture-animation'
  | 'render'
  | 'selection'
  | 'topology'
  | 'mesh'
  | 'modifiers'
  | 'brush'
  | 'pixel'
  | 'texture'
  | 'modulators'
  | 'effects';


/** One policy-driven Inspector section. */
export interface InspectorSectionDefinition {
  readonly id: InspectorSectionId;
  readonly requires?: WorkspaceCapability;
  readonly order: number;
  readonly defaultOpen: boolean;
}

export const INSPECTOR_SECTIONS: readonly InspectorSectionDefinition[] = [
  { id: 'scene', order: 10, defaultOpen: true },
  { id: 'object', order: 12, defaultOpen: true },
  { id: 'clip', requires: 'editAnimation', order: 20, defaultOpen: true },
  { id: 'playback', requires: 'editAnimation', order: 21, defaultOpen: true },
  { id: 'light', requires: 'bakeLighting', order: 15, defaultOpen: true },
  { id: 'environment', requires: 'editEnvironment', order: 16, defaultOpen: false },
  { id: 'camera', requires: 'editCamera', order: 20, defaultOpen: true },
  { id: 'camera-animation', requires: 'editCamera', order: 21, defaultOpen: true },
  { id: 'track', requires: 'keyAnimation', order: 22, defaultOpen: true },
  { id: 'shape', requires: 'editAnimation', order: 24, defaultOpen: false },
  { id: 'mesh-motion', requires: 'editAnimation', order: 25, defaultOpen: false },
  { id: 'deformation', requires: 'editAnimation', order: 26, defaultOpen: false },
  { id: 'texture-animation', requires: 'editAnimation', order: 27, defaultOpen: false },
  { id: 'modulators', requires: 'editAnimation', order: 28, defaultOpen: false },
  { id: 'render', requires: 'editCamera', order: 25, defaultOpen: true },
  { id: 'effects', requires: 'editCamera', order: 24, defaultOpen: true },
  { id: 'transform', requires: 'edit3d', order: 23, defaultOpen: true },
  { id: 'selection', requires: 'select3d', order: 29, defaultOpen: true },
  { id: 'topology', requires: 'editTopology', order: 30, defaultOpen: false },
  { id: 'mesh', requires: 'editTopology', order: 31, defaultOpen: false },
  { id: 'modifiers', requires: 'editTopology', order: 40, defaultOpen: false },
  { id: 'brush', requires: 'paintTexture', order: 70, defaultOpen: true },
  { id: 'pixel', requires: 'editUv', order: 65, defaultOpen: true },
  { id: 'texture', requires: 'paintTexture', order: 80, defaultOpen: true }
];

/** Ordered, filtered section IDs for the active workspace. */
export function inspectorSectionsFor(
  workspace: Workspace
): readonly InspectorSectionId[] {
  return INSPECTOR_SECTIONS.filter(
    (section) =>
      section.requires === undefined ||
      workspaceCan(workspace, section.requires)
  )
    .slice()
    .sort((a, b) => a.order - b.order)
    .map((section) => section.id);
}

/** Default open state for every section, independent of workspace. */
export function defaultInspectorOpen(): Record<InspectorSectionId, boolean> {
  return Object.fromEntries(
    INSPECTOR_SECTIONS.map((section) => [section.id, section.defaultOpen])
  ) as Record<InspectorSectionId, boolean>;
}
