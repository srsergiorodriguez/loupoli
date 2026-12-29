<script lang="ts">
  import { onDestroy, onMount } from 'svelte';
  import Icon from '../Icons/Icon.svelte';
  import type { IconName } from '../Icons/types';
  import IconButton from '../Primitives/IconButton.svelte';
  import Switch from '../Primitives/Switch.svelte';
  import Vector3Field from '../Primitives/Vector3Field.svelte';
  import Vector3LengthField from '../Primitives/Vector3LengthField.svelte';
  import Vector3Readout from '../Primitives/Vector3Readout.svelte';
  import LengthField from '../Primitives/LengthField.svelte';
  import SegmentedControl from '../Primitives/SegmentedControl.svelte';
  import NumberField from '../Primitives/NumberField.svelte';
  import SliderField from '../Primitives/SliderField.svelte';
  import SliderNumberField from '../Primitives/SliderNumberField.svelte';
  import SelectField from '../Primitives/SelectField.svelte';
  import {
    OUTPUT_RESOLUTION_PRESETS,
    VIRTUAL_RESOLUTION_PRESETS,
    resolutionPresetById,
    resolutionPresetValue
  } from '../../render/renderPresets';
  import { SKYBOX_PRESETS, skyboxPresetFor } from '../../render/background';
  import ColorField from '../Primitives/ColorField.svelte';
  import ActionButton from '../Primitives/ActionButton.svelte';
  import ActionRow from '../Primitives/ActionRow.svelte';
  import CreateRow from '../Primitives/CreateRow.svelte';
  import DangerAction from '../Primitives/DangerAction.svelte';
  import ActionMenu from '../Primitives/ActionMenu.svelte';
  import ModulatorPanel from '../Animation/ModulatorPanel.svelte';
  import RenderEffectsPanel from '../Render/RenderEffectsPanel.svelte';
  import NewTextureDialog from './NewTextureDialog.svelte';
  import NewPrimitivePanel from './NewPrimitivePanel.svelte';
  import ImageImportDialog from './ImageImportDialog.svelte';
  import InlineNameField from '../Primitives/InlineNameField.svelte';
  import ScatterDialog from './ScatterDialog.svelte';
  import SubdivideDialog from './SubdivideDialog.svelte';
  import BrushStudioDialog from '../Paint/BrushStudioDialog.svelte';
  import OutlinerRow from '../Primitives/OutlinerRow.svelte';
  import {
    defaultInspectorOpen,
    inspectorSectionsFor,
    type InspectorSectionId
  } from './inspectorLayout';
  import InspectorSection from './InspectorSection.svelte';
  import type { EditorSession } from '../../editor/EditorSession.svelte';
  import type { TransformPivotMode } from '../../editor/transformPivot';
  import type { ProportionalFalloff } from '../../editor/types';
  import { formatAnimationDuration } from '../../animation/formatDuration';
  import {
    TRANSFORM_CHANNELS,
    type TransformChannel
  } from '../../scene/SceneAnimation';
  import {
    type AnimationTrackSummary,
    type AxisLock,
    type ModifierPatch
  } from '../../editor/types';
  import {
    MODIFIER_DEFINITIONS,
    MODIFIER_KINDS,
    MODIFIER_LABELS,
    type ModifierAxis,
    type ModifierKind,
    type OutlineUnits
  } from '../../geometry/modifiers';
  import {
    planVideoLoops,
    videoMimeFor
  } from '../../render/videoExport';
  import {
    PRIMITIVE_KINDS,
    PRIMITIVE_LABELS,
    type PrimitiveKind
  } from '../../geometry/primitives';

  /** Session projection used by the object and viewport inspector. */
  interface Props {
    session: EditorSession;
  }

  let { session }: Props = $props();

  const primitiveGlyph: Readonly<Record<PrimitiveKind, IconName>> = {
    quadsphere: 'sphere',
    cylinder: 'cylinder',
    grid: 'grid',
    cube: 'cube',
    cone: 'mesh',
    torus: 'ellipse',
    disc: 'ellipse',
    wedge: 'cube',
    pyramid: 'mesh',
    imported: 'mesh',
    reference: 'image'
  };

  const counts = $derived(
    session.snapshot.modifiersActive
      ? session.snapshot.evaluatedCounts
      : session.snapshot.counts
  );
  const selectedElements = $derived(session.snapshot.selectedElements);
  const selectionCount = $derived(selectedElements.length);
  const primarySelection = $derived(
    selectedElements.length > 0 ? selectedElements[0] : null
  );
  const selectedPosition = $derived(session.snapshot.selectedPosition);
  const activeTransform = $derived(session.snapshot.activeTransform);
  const lengthUnit = $derived(session.snapshot.lengthUnit);
  const activeDimensions = $derived(session.snapshot.activeDimensions);
  const globalTransform = $derived(session.snapshot.globalTransform);
  const transformValueSpace = $derived(
    session.snapshot.transformValueSpace
  );
  const gizmoOrientation = $derived(
    session.snapshot.transformOrientation
  );
  const transformPivotMode = $derived(session.snapshot.transformPivotMode);
  const customTransformPivot = $derived(
    session.snapshot.customTransformPivot
  );
  const proportionalEditing = $derived(session.snapshot.proportionalEditing);
  const proportionalFalloff = $derived(
    session.snapshot.proportionalFalloff
  );
  const useGlobalOrientation = $derived(
    transformValueSpace === 'global' && session.snapshot.activeGroupId === null
  );
  const displayTransform = $derived(
    useGlobalOrientation ? (globalTransform ?? activeTransform) : activeTransform
  );
  const nodes = $derived(session.snapshot.nodes);
  const sceneNodes = $derived(
    session.snapshot.workspace === 'model' ||
      session.snapshot.workspace === 'animation'
      ? nodes
      : nodes.filter((node) => !node.reference)
  );
  const selectedNodeIds = $derived(session.snapshot.selectedNodeIds);
  const activeNodeId = $derived(session.snapshot.activeNodeId);
  const activeGroupId = $derived(session.snapshot.activeGroupId);
  const groups = $derived(session.snapshot.groups);
  const COLLAPSED_GROUPS_STORAGE_KEY =
    'loupoli:inspector:collapsed-groups:v1';
  let collapsedGroupIds = $state<Record<string, boolean>>({});
  const sceneGroupChildren = $derived.by(
    (): Map<string, (typeof sceneNodes)[number][]> => {
      const children = new Map<string, (typeof sceneNodes)[number][]>();
      for (const node of sceneNodes) {
        if (node.parentId === null) {
          continue;
        }
        const list = children.get(node.parentId);
        if (list) {
          list.push(node);
        } else {
          children.set(node.parentId, [node]);
        }
      }
      return children;
    }
  );
  type SceneListRow =
    | {
        readonly key: string;
        readonly kind: 'group';
        readonly group: (typeof groups)[number];
      }
    | {
        readonly key: string;
        readonly kind: 'node';
        readonly node: (typeof sceneNodes)[number];
        readonly child: boolean;
      };
  const sceneListRows = $derived.by((): SceneListRow[] => {
    const rows: SceneListRow[] = [];
    for (const group of groups) {
      rows.push({ key: `group:${group.id}`, kind: 'group', group });
      if (collapsedGroupIds[group.id]) {
        continue;
      }
      for (const node of sceneGroupChildren.get(group.id) ?? []) {
        rows.push({
          key: `node:${node.id}`,
          kind: 'node',
          node,
          child: true
        });
      }
    }
    for (const node of sceneNodes) {
      if (node.parentId === null) {
        rows.push({
          key: `node:${node.id}`,
          kind: 'node',
          node,
          child: false
        });
      }
    }
    return rows;
  });
  const activeNode = $derived(nodes.find((node) => node.id === activeNodeId) ?? null);
  const activeNodeLinked = $derived(activeNode?.linked === true);
  const activeLinkGroupSize = $derived(activeNode?.linkGroupSize ?? 1);
  const scatterNodes = $derived(nodes.filter((node) => !node.reference));
  const scatterCapable = $derived(scatterNodes.length >= 2);
  let scatterOpen = $state(false);
  let subdivideOpen = $state(false);
  let brushStudioOpen = $state(false);
  let subdivideCuts = $state(1);
  let subdivideSmoothness = $state(0);
  const subdivideSummary = $derived.by(() => {
    const snapshot = session.snapshot;
    const count = snapshot.selectedElements.length;
    if (count === 0) {
      return 'No element selection: every edge on the active mesh will be split.';
    }
    if (snapshot.selectionMode === 'face') {
      return `Every edge included in ${count} selected face${count === 1 ? '' : 's'} will be split. Adjacent faces absorb the cuts as n-gons.`;
    }
    if (snapshot.selectionMode === 'edge') {
      return `${count} selected edge${count === 1 ? '' : 's'} will be split; adjacent faces absorb the cuts as n-gons.`;
    }
    return `Edges incident to ${count} selected vertex${count === 1 ? '' : 'es'} will be split.`;
  });
  let scatterEmitterId = $state<string | null>(null);
  let scatterPrototypeIds = $state<readonly string[]>([]);

  function openScatter(): void {
    const emitterId =
      activeNode && !activeNode.reference
        ? activeNode.id
        : (scatterNodes[0]?.id ?? null);
    scatterEmitterId = emitterId;
    scatterPrototypeIds = selectedNodeIds.filter(
      (id) =>
        id !== emitterId && scatterNodes.some((node) => node.id === id)
    );
    scatterOpen = true;
  }
  const activeGroup = $derived(groups.find((group) => group.id === activeGroupId) ?? null);
  const lights = $derived(session.snapshot.lights);
  const cameras = $derived(session.snapshot.cameras);
  const activeCamera = $derived(
    cameras.find((camera) => camera.id === session.snapshot.activeCameraId) ?? null
  );
  const animationTracks = $derived(session.snapshot.animationTracks);
  const selectedAnimationKeys = $derived(session.selectedAnimationKeys);
  const selectedAnimationTrack = $derived(
    animationTracks.find(
      (track) => track.id === session.selectedAnimationTrackId
    ) ?? null
  );
  const selectedAnimationKeyData = $derived.by(() => {
    if (selectedAnimationKeys.length !== 1) {
      return null;
    }
    const selection = selectedAnimationKeys[0];
    const track = animationTracks.find((item) => item.id === selection.trackId);
    const key = track?.keyframes.find((item) => item.frame === selection.frame);
    return track && key ? { track, key } : null;
  });
  const activeClipAudio = $derived(session.snapshot.activeClipAudio);
  const animationClips = $derived(session.snapshot.animationClips);
  const activeClip = $derived(
    animationClips.find(
      (clip) => clip.id === session.snapshot.animationClipId
    ) ??
      animationClips[0] ??
      null
  );
  const rigAssets = $derived(session.snapshot.rigAssets);
  const activeRigAsset = $derived(
    activeNode?.rig
      ? (rigAssets.find((asset) => asset.id === activeNode?.rig?.assetId) ?? null)
      : null
  );
  const activeRigClip = $derived(
    activeNode?.rig && activeClip
      ? (activeNode.rig.clipBindings[activeClip.id] ?? null)
      : null
  );
  const meshPoseEditing = $derived(session.snapshot.meshPoseEditing);
  const meshPoseFrame = $derived(session.snapshot.meshPoseFrame);
  const activeMeshTrack = $derived(
    animationTracks.find(
      (track) =>
        track.kind === 'mesh' && track.targetId === session.snapshot.activeNodeId
    ) ?? null
  );
  const activeReference = $derived(activeNode?.reference ?? null);
  const activeTextureTrack = $derived(
    animationTracks.find(
      (track) =>
        track.kind === 'texture' &&
        track.targetId === session.snapshot.activeNodeId &&
        track.hasTrack
    ) ?? null
  );
  const activeAnimationTargetId = $derived(
    session.snapshot.activeGroupId ?? session.snapshot.activeNodeId
  );
  const activeTransformTrack = $derived(
    animationTracks.find(
      (track) =>
        track.kind === 'transform' &&
        track.targetId === activeAnimationTargetId
    ) ?? null
  );
  const currentAnimationFrame = $derived(
    Math.round(session.snapshot.animationFrame)
  );
  const activeTransformKey = $derived(
    activeTransformTrack?.keyframes.find(
      (key) => key.frame === currentAnimationFrame
    ) ?? null
  );
  const activeTransformHasKey = $derived(activeTransformKey !== null);
  const keyingChannels = $derived(session.snapshot.transformKeyingChannels);
  const selectedTrackHasKey = $derived(
    selectedAnimationTrack?.keyframes.some(
      (key) => key.frame === currentAnimationFrame
    ) ?? false
  );
  // A lane belongs to the target that was active when it was selected. Drop a
  // stale node/group lane after switching objects, and stale camera/light
  // lanes after switching those targets. Camera and light lanes remain valid
  // in Animate because they can be authored there before moving to Render.
  $effect(() => {
    const track = session.snapshot.animationTracks.find(
      (candidate) => candidate.id === session.selectedAnimationTrackId
    );
    if (!track) {
      return;
    }
    const target =
      track.targetKind === 'camera'
        ? session.snapshot.activeCameraId
        : track.targetKind === 'light'
          ? session.snapshot.activeLightId
          : activeAnimationTargetId;
    if (target !== null && track.targetId !== target) {
      session.clearAnimationSelection();
    }
  });
  const virtualResolutionPreset = $derived(
    resolutionPresetValue(
      VIRTUAL_RESOLUTION_PRESETS,
      session.snapshot.renderVirtualWidth,
      session.snapshot.renderVirtualHeight
    )
  );
  const outputResolutionPreset = $derived(
    resolutionPresetValue(
      OUTPUT_RESOLUTION_PRESETS,
      session.snapshot.renderOutputWidth,
      session.snapshot.renderOutputHeight
    )
  );
  const renderKindOptions = $derived.by(() => {
    const options: { value: string; label: string }[] = [
      { value: 'still', label: 'Still PNG' },
      { value: 'sequence', label: 'PNG frame sequence' },
      { value: 'gif', label: 'Animated GIF' }
    ];
    if (videoMimeFor('webm')) options.push({ value: 'webm', label: 'WebM video' });
    if (
      session.snapshot.nativeMp4Available ||
      videoMimeFor('mp4')
    ) {
      options.push({ value: 'mp4', label: 'MP4 video' });
    }
    return options;
  });
  const shapeKeys = $derived(session.snapshot.shapeKeys);
  const shapeEditingId = $derived(session.snapshot.shapeEditingId);
  const editingShapeName = $derived(
    shapeKeys.find((key) => key.id === shapeEditingId)?.name ?? 'Shape'
  );
  const activeShapeKey = $derived(
    shapeKeys.find((key) => key.id === session.snapshot.activeShapeKeyId) ??
      shapeKeys[0] ??
      null
  );
  const activeShapeWeightTrack = $derived(
    activeShapeKey
      ? animationTracks.find(
          (track) =>
            track.kind === 'shape' &&
            track.targetId === session.snapshot.activeNodeId &&
            track.shapeKeyId === activeShapeKey.id &&
            track.hasTrack
        ) ?? null
      : null
  );
  const activeLight = $derived(
    lights.find((light) => light.id === session.snapshot.activeLightId) ?? null
  );
  /** Count plus a correctly inflected noun for compact Inspector labels. */
  function plural(
    count: number,
    singular: string,
    pluralForm = `${singular}s`
  ): string {
    return `${count} ${count === 1 ? singular : pluralForm}`;
  }

  const PRIMITIVE_ITEM_KIND: Readonly<Record<PrimitiveKind, string>> = {
    quadsphere: 'Sphere',
    cube: 'Cube',
    cylinder: 'Cylinder',
    grid: 'Grid',
    cone: 'Cone',
    torus: 'Torus',
    disc: 'Disc',
    wedge: 'Wedge',
    pyramid: 'Pyramid',
    imported: 'Mesh',
    reference: 'Reference'
  };

  function itemKind(node: (typeof nodes)[number]): string {
    if (node.rig) {
      return 'Rig';
    }
    return node.linked
      ? `Linked · ${node.linkGroupSize}`
      : PRIMITIVE_ITEM_KIND[node.primitive];
  }

  const activeItemKind = $derived(
    activeGroup
      ? activeGroup.sourceGroupId
        ? 'Instance'
        : plural(
            nodes.filter((node) => node.parentId === activeGroup.id).length,
            'object'
          )
      : activeNode
        ? itemKind(activeNode)
        : ''
  );
  const modifiers = $derived(session.snapshot.modifiers);
  const modifiersActive = $derived(session.snapshot.modifiersActive);
  const subdivisionLevel = $derived.by(() => {
    let level = 0;
    for (const modifier of modifiers) {
      if (modifier.type === 'subdivision' && modifier.enabled) {
        level = Math.max(level, modifier.levels);
      }
    }
    return level > 0 ? level : null;
  });
  const modifierDomainSummary = $derived.by(() => {
    const level = subdivisionLevel;
    if (level === null) {
      return null;
    }
    const workspace = session.snapshot.workspace;
    if (workspace === 'model') {
      return session.snapshot.subdivisionResultView
        ? `Showing the level ${level} shaded result; the pre-subdivision cage remains the source.`
        : `Editing the pre-subdivision cage; the level ${level} result is a non-pickable ghost.`;
    }
    if (workspace === 'uv') {
      return `Editing base-cage UVs and seams; the level ${level} result follows.`;
    }
    if (workspace === 'paint') {
      return `Painting the level ${level} result; UVs and paint-selection faces are cage-space.`;
    }
    if (workspace === 'animation') {
      return `Animating the base cage; the level ${level} result follows.`;
    }
    return `Showing the level ${level} evaluated result.`;
  });
  const modifierError = $derived(session.snapshot.modifierError);
  const boundaryEdges = $derived(session.snapshot.boundaryEdges);
  const textureAssets = $derived(session.snapshot.textureAssets);
  const activeTextureAsset = $derived(
    textureAssets.find((asset) => asset.id === session.snapshot.textureAssetId) ??
      null
  );
  const selectionUsesActiveTexture = $derived(
    selectedNodeIds.length > 0 &&
      nodes
        .filter((node) => selectedNodeIds.includes(node.id))
        .every((node) => node.textureId === session.snapshot.textureAssetId)
  );
  const textureUsage = $derived(
    nodes.filter((node) => node.textureId === session.snapshot.textureAssetId).length
  );
  let textureImportInput: HTMLInputElement;
  let pendingTextureFile = $state<File | null>(null);
  let animationAudioInput = $state<HTMLInputElement>();
  let referenceImportInput: HTMLInputElement;
  let referenceReplaceInput: HTMLInputElement;
  const textureLayers = $derived(session.snapshot.textureLayers);
  const activeTextureLayer = $derived(
    textureLayers.find((layer) => layer.id === session.snapshot.textureActiveId) ??
      textureLayers[textureLayers.length - 1] ??
      null
  );

  function importTextureImage(event: Event): void {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (file) {
      pendingTextureFile = file;
    }
  }
  const textureLayersTopFirst = $derived(
    textureLayers
      .map((layer, index) => ({ layer, index }))
      .reverse()
  );
  const modeLabel = $derived(
    session.snapshot.selectionMode === 'vertex'
      ? 'Vertex'
      : session.snapshot.selectionMode === 'edge'
        ? 'Edge'
        : 'Face'
  );
  const modePlural = $derived(
    session.snapshot.selectionMode === 'vertex'
      ? 'vertices'
      : session.snapshot.selectionMode === 'edge'
        ? 'edges'
        : 'faces'
  );

  const sceneMeta = $derived(
    `${plural(sceneNodes.length, 'object')}${
      selectedNodeIds.length > 1 ? ` · ${selectedNodeIds.length} selected` : ''
    }`
  );
  const meshMeta = $derived(
    activeGroupId !== null
      ? activeGroup?.sourceGroupId
        ? `Instance · ${activeGroup.sourceGroupName ?? 'source'}`
        : `Group · ${nodes.filter((node) => node.parentId === activeGroupId).length} objects`
      : activeNodeId === null
        ? 'No object'
        : modifiersActive
          ? 'Evaluated'
          : boundaryEdges === 0
            ? 'Closed manifold'
            : `${boundaryEdges} boundary edges`
  );
  const paintSelection = $derived(session.snapshot.paintSelection);
  const selectionMeta = $derived.by(() => {
    if (session.snapshot.workspace === 'paint') {
      return paintSelection.active
        ? `${paintSelection.selectedFaces} face${paintSelection.selectedFaces === 1 ? '' : 's'} · ${Math.round(paintSelection.coveragePercent)}%`
        : session.snapshot.paintSelectionMode
          ? 'Paint area'
          : 'Paint';
    }
    return selectionCount > 0 ? `${selectionCount} selected` : modeLabel;
  });

  const selectionTitle = $derived(
    selectionCount === 1
      ? `${modeLabel} ${primarySelection === null ? '' : primarySelection + 1}`
      : `${modePlural.charAt(0).toUpperCase()}${modePlural.slice(1)}`
  );

  const selectionSubtitle = $derived.by(() => {
    const mode = session.snapshot.selectionMode;
    if (session.snapshot.workspace === 'uv') {
      return mode === 'edge'
        ? 'Select edges, then use Seam in the viewport Action Dock.'
        : 'Switch to edge selection to toggle seams from the Action Dock.';
    }
    if (selectionCount === 1) {
      if (!session.can('edit3d')) {
        return 'Shared with the 3D viewport.';
      }
      if (mode === 'edge') {
        return session.snapshot.workspace === 'model'
          ? 'Extrude, Bevel, and Loop Cut are in the Action Dock. Fill and Loop Slide are in Topology.'
          : 'Edge topology actions are available in Model.';
      }
      if (mode === 'face') {
        return session.snapshot.workspace === 'model'
          ? 'Extrude, Inset, and Bevel are in the Action Dock. Secondary operations are in Topology.'
          : 'Face topology actions are available in Model.';
      }
      return session.snapshot.workspace === 'model'
        ? 'Merge and Dissolve live in Topology.'
        : 'Vertex topology actions are available in Model.';
    }
    if (!session.can('edit3d')) {
      return 'Shared with the 3D viewport.';
    }
    if (mode === 'edge') {
      return 'Fill closes any rim; Grid Fill uses quads; Tri Fill triangulates; Bridge joins two loops.';
    }
    if (mode === 'vertex') {
      return 'Merge, dissolve, or transform the selected vertices.';
    }
    return 'Extrude, inset, or dissolve the selected faces.';
  });
  const transformMeta = $derived(
    activeTransform === null
      ? 'No object'
      : session.snapshot.workspace === 'animation' &&
          activeTransformTrack?.hasTrack === true
        ? transformValueSpace === 'local'
          ? 'Local · keyed'
          : 'World · keyed'
        : transformValueSpace === 'local'
          ? 'Local'
          : 'World'
  );
  const modifiersMeta = $derived(
    activeNodeId === null
      ? 'No object'
      : modifiers.length === 0
        ? 'None'
        : modifiersActive
          ? 'Evaluated'
          : 'Disabled'
  );
  const textureMeta = $derived(
    `${activeTextureAsset?.width ?? session.snapshot.textureSize} × ${activeTextureAsset?.height ?? session.snapshot.textureHeight} · ${plural(textureLayers.length, 'layer')}`
  );
  const pixelTexture = $derived(
    textureAssets.find((asset) => asset.id === activeNode?.textureId) ??
      activeTextureAsset
  );
  const visibleSections = $derived(
    inspectorSectionsFor(session.snapshot.workspace).filter(
      (section) =>
        (section !== 'pixel' || session.snapshot.pixelArtMode) &&
        (activeReference === null ||
          !['selection', 'mesh', 'modifiers', 'clip', 'playback', 'track', 'shape', 'mesh-motion', 'deformation', 'texture-animation', 'modulators', 'effects', 'brush', 'pixel', 'texture'].includes(
            section
          )) &&
        (!activeIsRig ||
          !['selection', 'topology', 'mesh', 'modifiers', 'shape', 'mesh-motion', 'deformation', 'texture-animation', 'modulators', 'brush', 'pixel', 'texture'].includes(
            section
          ))
    )
  );
  const activeIsRig = $derived(activeNode?.rig != null);
  const canEdit3d = $derived(session.can('edit3d'));

  const paintCloneSource = $derived(session.snapshot.paintCloneSource);
  const paintBrushes = $derived(session.snapshot.paintBrushes);
  const brushOptions = $derived([
    { value: '', label: 'Custom' },
    ...paintBrushes.map((brush) => ({
      value: brush.id,
      label: brush.builtIn ? brush.name : `${brush.name} · Custom`
    }))
  ]);
  const paintTool = $derived(session.snapshot.paintTool);
  const brushHasCharacter = $derived(
    paintTool === 'brush' ||
      paintTool === 'eraser' ||
      paintTool === 'clone' ||
      paintTool === 'line' ||
      paintTool === 'rectangle' ||
      paintTool === 'ellipse'
  );
  const brushShowsSmoothing = $derived(
    paintTool === 'brush' || paintTool === 'eraser' || paintTool === 'clone'
  );
  const paintToolLabel = $derived(
    session.snapshot.paintTool === 'brush'
      ? 'Brush'
      : session.snapshot.paintTool === 'eraser'
        ? 'Eraser'
        : session.snapshot.paintTool === 'clone'
          ? 'Clone stamp'
        : session.snapshot.paintTool === 'rectangle'
          ? 'Rectangle'
          : session.snapshot.paintTool === 'ellipse'
            ? 'Ellipse'
            : session.snapshot.paintTool[0].toUpperCase() +
              session.snapshot.paintTool.slice(1)
  );

  function sourceFrameCount(): number {
    return Math.abs(
      session.snapshot.renderEndFrame - session.snapshot.renderStartFrame
    ) + 1;
  }

  function repeatPlan() {
    return planVideoLoops(
      sourceFrameCount(),
      session.snapshot.renderRepeats
    );
  }

  type SectionKey = InspectorSectionId;

  const SECTION_DEFAULTS: Record<SectionKey, boolean> = defaultInspectorOpen();

  const valueSpaceOptions = [
    { id: 'local', label: 'Local', title: 'Edit parent-local transform values' },
    { id: 'global', label: 'World', title: 'Edit world-space transform values' }
  ] as const;
  const gizmoOrientationOptions = [
    { id: 'global', label: 'World', title: 'Align gizmo axes to the world' },
    { id: 'local', label: 'Local', title: 'Align gizmo axes to the object' }
  ] as const;
  const transformPivotOptions = [
    {
      id: 'median',
      label: 'Median',
      title: 'Transform around the selection median'
    },
    {
      id: 'origin',
      label: 'Object',
      title: 'Transform around the active object origin'
    },
    {
      id: 'custom',
      label: 'Custom',
      title: 'Transform around a session custom pivot'
    }
  ] as const;
  const proportionalFalloffOptions = [
    {
      id: 'smooth',
      label: 'Smooth',
      title: 'Soft ease from full influence to none'
    },
    {
      id: 'linear',
      label: 'Linear',
      title: 'Straight linear falloff'
    },
    {
      id: 'sharp',
      label: 'Sharp',
      title: 'Fast falloff near the selected vertices'
    }
  ] as const;

  let primitive = $state<PrimitiveKind>('quadsphere');
  let primitivePanelOpen = $state(false);
  let primitivePanelX = $state(16);
  let primitivePanelY = $state(16);
  let modifierKind = $state<ModifierKind>('mirror');
  const primitiveOptions = PRIMITIVE_KINDS.map((kind) => ({
    value: kind,
    label: PRIMITIVE_LABELS[kind]
  }));
  const modifierOptions = MODIFIER_KINDS.map((kind) => ({
    value: kind,
    label: MODIFIER_LABELS[kind]
  }));
  let newTextureOpen = $state(false);

  const SECTION_STORAGE_KEY = 'loupoli:inspector:sections:v4';
  let sections = $state<Record<SectionKey, boolean>>({ ...SECTION_DEFAULTS });
  type ReorderKind = 'group' | 'node' | 'layer' | 'shape';
  interface ReorderState {
    readonly kind: ReorderKind;
    readonly id: string;
    readonly pointerId: number;
    readonly targetId: string | null;
    readonly after: boolean;
  }

  const REORDER_TARGETS: Readonly<
    Record<ReorderKind, { readonly selector: string; readonly data: string }>
  > = {
    group: { selector: '[data-group-id]', data: 'groupId' },
    node: { selector: '[data-node-id]', data: 'nodeId' },
    layer: { selector: '[data-texture-layer-id]', data: 'textureLayerId' },
    shape: { selector: '[data-shape-key-id]', data: 'shapeKeyId' }
  };

  let reorder = $state<ReorderState | null>(null);

  // The Scene outliner keeps its full scroll height but only mounts the rows
  // that intersect the Inspector viewport plus a small overscan window.
  let panelBody = $state<HTMLDivElement>();
  let sceneObjectList = $state<HTMLDivElement>();
  let sceneWindowStart = $state(0);
  let sceneWindowEnd = $state(32);
  let sceneRowHeight = $state(sceneRowHeightFallback());
  let sceneWindowRaf = 0;
  const sceneRowSlot = $derived(sceneRowHeight + 2);
  const sceneListHeight = $derived(
    sceneListRows.length === 0
      ? 0
      : sceneListRows.length * sceneRowHeight +
          (sceneListRows.length - 1) * 2
  );
  const visibleSceneRows = $derived(
    sceneListRows.slice(sceneWindowStart, sceneWindowEnd)
  );

  function sceneRowHeightFallback(): number {
    if (typeof document === 'undefined') {
      return 38;
    }
    const controlHeight = Number.parseFloat(
      getComputedStyle(document.documentElement).getPropertyValue(
        '--control-h'
      )
    );
    // A row adds 2px padding and 1px border on both vertical sides.
    return Number.isFinite(controlHeight) ? controlHeight + 6 : 38;
  }

  function updateSceneWindow(): void {
    const total = sceneListRows.length;
    const list = sceneObjectList;
    const panel = panelBody;
    if (!list || !panel || !sections.scene || total === 0) {
      sceneWindowStart = 0;
      sceneWindowEnd = 0;
      return;
    }
    const sample = list.querySelector<HTMLElement>(
      '.scene-object-window .outliner-row'
    );
    const measured = sample?.getBoundingClientRect().height ?? 0;
    const rowHeight =
      measured > 0 ? measured : sceneRowHeightFallback();
    if (measured > 0 && Math.abs(measured - sceneRowHeight) > 0.5) {
      sceneRowHeight = measured;
    }
    const slot = rowHeight + 2;
    const listRect = list.getBoundingClientRect();
    const panelRect = panel.getBoundingClientRect();
    const viewportTop = panelRect.top - listRect.top;
    const viewportBottom = panelRect.bottom - listRect.top;
    const overscan = 6;
    let start = Math.floor(viewportTop / slot) - overscan;
    let end = Math.ceil(viewportBottom / slot) + overscan;
    start = Math.max(0, Math.min(total, start));
    end = Math.max(start, Math.min(total, end));
    if (sceneWindowStart !== start) {
      sceneWindowStart = start;
    }
    if (sceneWindowEnd !== end) {
      sceneWindowEnd = end;
    }
  }

  function scheduleSceneWindowUpdate(): void {
    if (sceneWindowRaf !== 0) {
      return;
    }
    sceneWindowRaf = requestAnimationFrame(() => {
      sceneWindowRaf = 0;
      updateSceneWindow();
    });
  }

  onDestroy(cleanupReorder);
  onDestroy(() => session.clearPrimitivePreview());
  onDestroy(() => {
    if (sceneWindowRaf !== 0) {
      cancelAnimationFrame(sceneWindowRaf);
      sceneWindowRaf = 0;
    }
  });

  onMount(() => {
    const pointerQuery = window.matchMedia('(pointer: coarse)');
    pointerQuery.addEventListener('change', scheduleSceneWindowUpdate);
    scheduleSceneWindowUpdate();
    return () => {
      pointerQuery.removeEventListener('change', scheduleSceneWindowUpdate);
    };
  });

  onMount(() => {
    if (!panelBody) {
      return;
    }
    const observer = new ResizeObserver(scheduleSceneWindowUpdate);
    observer.observe(panelBody);
    return () => observer.disconnect();
  });

  $effect(() => {
    void sections.scene;
    void canEdit3d;
    void sceneListRows.length;
    void panelBody;
    void sceneObjectList;
    scheduleSceneWindowUpdate();
  });

  function beginReorder(
    kind: ReorderKind,
    event: PointerEvent,
    id: string
  ): void {
    if (
      ((kind === 'node' || kind === 'group') && !canEdit3d) ||
      (event.pointerType === 'mouse' && event.button !== 0)
    ) {
      return;
    }
    event.preventDefault();
    reorder = {
      kind,
      id,
      pointerId: event.pointerId,
      targetId: null,
      after: false
    };
    window.addEventListener('pointermove', reorderMove);
    window.addEventListener('pointerup', reorderEnd);
    window.addEventListener('pointercancel', cleanupReorder);
  }

  function reorderMove(event: PointerEvent): void {
    const current = reorder;
    if (!current || event.pointerId !== current.pointerId) {
      return;
    }
    event.preventDefault();
    const config = REORDER_TARGETS[current.kind];
    const target = document
      .elementFromPoint(event.clientX, event.clientY)
      ?.closest<HTMLElement>(config.selector);
    const id = target?.dataset[config.data] ?? null;
    if (!id || id === current.id) {
      if (current.targetId !== null) {
        reorder = { ...current, targetId: null };
      }
      return;
    }
    const rect = target!.getBoundingClientRect();
    reorder = {
      ...current,
      targetId: id,
      after: event.clientY > rect.top + rect.height / 2
    };
  }

  function reorderEnd(event: PointerEvent): void {
    const current = reorder;
    if (!current || event.pointerId !== current.pointerId) {
      return;
    }
    cleanupReorder();
    if (!current.targetId) {
      return;
    }
    if (current.kind === 'node') {
      session.reorderNode(current.id, current.targetId, current.after);
    } else if (current.kind === 'group') {
      session.reorderGroup(current.id, current.targetId, current.after);
    } else if (current.kind === 'layer') {
      session.reorderTextureLayer(current.id, current.targetId, current.after);
    } else {
      session.reorderShapeKeys(current.id, current.targetId, current.after);
    }
  }

  function cleanupReorder(): void {
    window.removeEventListener('pointermove', reorderMove);
    window.removeEventListener('pointerup', reorderEnd);
    window.removeEventListener('pointercancel', cleanupReorder);
    reorder = null;
  }

  function toggleNodeVisibility(
    event: MouseEvent,
    nodeId: string,
    visible: boolean
  ): void {
    event.stopPropagation();
    session.setNodeVisibility(nodeId, !visible);
  }

  function toggleGroupVisibility(
    event: MouseEvent,
    groupId: string,
    visible: boolean
  ): void {
    event.stopPropagation();
    session.setGroupVisibility(groupId, !visible);
  }

  function toggleSceneGroupCollapsed(groupId: string): void {
    const next = { ...collapsedGroupIds };
    if (next[groupId]) {
      delete next[groupId];
    } else {
      next[groupId] = true;
    }
    collapsedGroupIds = next;
    try {
      localStorage.setItem(
        COLLAPSED_GROUPS_STORAGE_KEY,
        JSON.stringify(
          Object.keys(next).filter((id) => next[id])
        )
      );
    } catch {
      // Collapse state is a view preference; persistence is best-effort.
    }
  }

  onMount(() => {
    try {
      const stored = localStorage.getItem(SECTION_STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored) as Partial<Record<SectionKey, boolean>>;
        sections = { ...SECTION_DEFAULTS, ...parsed };
      }
    } catch {
      // Corrupt or unavailable storage falls back to open sections.
    }
  });

  onMount(() => {
    try {
      const stored = localStorage.getItem(COLLAPSED_GROUPS_STORAGE_KEY);
      if (!stored) {
        return;
      }
      const parsed: unknown = JSON.parse(stored);
      if (!Array.isArray(parsed)) {
        return;
      }
      const next: Record<string, boolean> = {};
      for (const id of parsed) {
        if (typeof id === 'string' && id.length > 0) {
          next[id] = true;
        }
      }
      collapsedGroupIds = next;
    } catch {
      // Collapse state is a view preference; ignore corrupt storage.
    }
  });

  function setSection(key: SectionKey, open: boolean): void {
    if (sections[key] === open) {
      return;
    }
    sections = { ...sections, [key]: open };
    try {
      localStorage.setItem(SECTION_STORAGE_KEY, JSON.stringify(sections));
    } catch {
      // Persistence is best-effort.
    }
  }

  function channelLabel(channels: readonly TransformChannel[]): string {
    if (channels.length >= TRANSFORM_CHANNELS.length) {
      return 'All channels';
    }
    return TRANSFORM_CHANNELS.filter((channel) => channels.includes(channel))
      .map((channel) =>
        channel === 'position'
          ? 'Position'
          : channel === 'rotation'
            ? 'Rotation'
            : 'Scale'
      )
      .join(' + ');
  }

  function toggleKeyingChannel(channel: TransformChannel): void {
    const current = new Set(keyingChannels);
    if (current.has(channel)) {
      if (current.size === 1) {
        return;
      }
      current.delete(channel);
    } else {
      current.add(channel);
    }
    session.setTransformKeyingChannels(
      TRANSFORM_CHANNELS.filter((entry) => current.has(entry))
    );
  }

  function trackKindLabel(track: AnimationTrackSummary): string {
    return track.kind === 'shape'
      ? 'Shape key'
      : track.kind === 'mesh'
        ? 'Mesh motion'
        : track.kind === 'deform'
          ? 'Deformation'
          : track.kind === 'texture'
            ? 'Texture'
            : track.kind === 'camera'
              ? 'Camera'
              : track.kind === 'light'
                ? 'Light'
                : 'Transform';
  }

  function keySelectedTrack(): void {
    const track = selectedAnimationTrack;
    if (!track) {
      return;
    }
    session.keyAnimationTrack(track);
    const next = session.snapshot.animationTracks.find(
      (candidate) =>
        candidate.targetId === track.targetId &&
        candidate.targetKind === track.targetKind &&
        candidate.kind === track.kind &&
        candidate.shapeKeyId === track.shapeKeyId
    );
    if (next && next.id !== track.id) {
      session.selectAnimationTrack(next.id);
      session.selectAnimationKeys([]);
    }
  }

  function deleteSelectedTrack(): void {
    if (!selectedAnimationTrack) {
      return;
    }
    session.deleteAnimationTrack(selectedAnimationTrack);
    session.clearAnimationSelection();
  }

  /** Delete the selected keys, or the selected lane's key at the playhead. */
  function deleteSelectedKey(): void {
    if (selectedAnimationKeys.length > 0) {
      session.deleteAnimationKeys(selectedAnimationKeys);
      session.selectAnimationKeys([]);
      return;
    }
    if (selectedAnimationTrack) {
      session.deleteAnimationKeyAt(
        selectedAnimationTrack,
        currentAnimationFrame
      );
      session.selectAnimationKeys([]);
    }
  }

  /** Key the active object or group transform from the Transform section. */
  function keyTransform(): void {
    session.keyActiveTransform();
    const track = session.snapshot.animationTracks.find(
      (candidate) =>
        candidate.kind === 'transform' &&
        candidate.targetId === activeAnimationTargetId
    );
    if (track) {
      session.selectAnimationTrack(track.id);
      session.selectAnimationKeys([
        { trackId: track.id, frame: currentAnimationFrame }
      ]);
    }
  }

  /** Remove the active transform's key at the playhead. */
  function deleteTransformKey(): void {
    session.deleteActiveAnimationKey();
    session.selectAnimationKeys([]);
  }

  async function chooseAnimationAudio(event: Event): Promise<void> {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    input.value = '';
    if (file) {
      await session.importAudioFile(file);
    }
  }

  function addPrimitive(): void {
    if (primitivePanelOpen) {
      return;
    }
    const panelWidth = 380;
    const gap = 12;
    const inspector = document
      .getElementById('inspector-panel')
      ?.getBoundingClientRect();
    const topbar = document
      .querySelector<HTMLElement>('[aria-label="Application"]')
      ?.getBoundingClientRect();
    const sidebar =
      inspector !== undefined &&
      inspector.width > 0 &&
      inspector.width < window.innerWidth * 0.5;
    const rightEdge = sidebar
      ? inspector.left - 16
      : window.innerWidth - gap;
    primitivePanelX = Math.max(gap, rightEdge - panelWidth);
    primitivePanelY = Math.max(gap, (topbar?.bottom ?? 0) + gap);
    primitivePanelOpen = true;
  }

  function previewPrimitive(
    kind: PrimitiveKind,
    parameters: Record<string, number>
  ): void {
    session.setPrimitivePreview(kind, parameters);
  }

  function framePrimitivePreview(): void {
    session.framePrimitivePreview();
  }

  function closePrimitivePanel(): void {
    primitivePanelOpen = false;
    session.clearPrimitivePreview();
  }

  function createPrimitiveFromPanel(
    kind: PrimitiveKind,
    parameters: Record<string, number>
  ): void {
    primitivePanelOpen = false;
    primitive = kind;
    session.createPrimitive(kind, parameters);
  }

  function deleteObject(): void {
    session.deleteActiveNode();
  }

  function objectMenuOptions(): Array<{
    label: string;
    icon?: IconName;
    disabled?: boolean;
    destructive?: boolean;
    separatorBefore?: boolean;
    onSelect: () => void;
  }> {
    const options: Array<{
      label: string;
      icon?: IconName;
      disabled?: boolean;
      destructive?: boolean;
      separatorBefore?: boolean;
      onSelect: () => void;
    }> = [];
    if (activeReference || activeNode?.rig) {
      return options;
    }
    if (activeGroupId !== null) {
      if (activeGroup?.sourceGroupId) {
        options.push({
          label: 'Edit source',
          icon: 'stack-edit',
          onSelect: () => session.editGroupInstanceSource()
        });
      } else {
        options.push({
          label: 'Group instance',
          icon: 'stack',
          onSelect: () => session.createGroupInstance()
        });
      }
      options.push({
        label: 'Ungroup',
        icon: 'ungroup',
        separatorBefore: true,
        onSelect: () => session.ungroupActiveGroup()
      });
    } else if (activeNodeId !== null) {
      options.push({
        label: 'Linked copy',
        icon: 'link',
        onSelect: () => session.duplicateLinkedActiveNode()
      });
      options.push({
        label: 'Scatter…',
        icon: 'scatter',
        disabled: !scatterCapable,
        onSelect: openScatter
      });
      if (activeNodeLinked) {
        options.push({
          label: 'Make unique',
          icon: 'link-off',
          separatorBefore: true,
          onSelect: () => session.makeActiveNodeUnique()
        });
      }
      if (selectedNodeIds.length > 0) {
        options.push({
          label: 'Group selection',
          icon: 'folder-plus',
          separatorBefore: true,
          onSelect: () => session.groupSelectedNodes()
        });
      }
      if (selectedNodeIds.length > 1) {
        options.push({
          label: 'Join',
          icon: 'merge',
          onSelect: () => session.joinSelectedNodes()
        });
        options.push({
          label: 'Merge textures…',
          icon: 'layers',
          onSelect: () => void session.mergeSelectedTextures()
        });
      }
    }
    return options;
  }

  function addReferenceImage(event: Event): void {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (file) {
      void session.addReferenceImage(file);
    }
  }

  function replaceReferenceImage(event: Event): void {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (file) {
      void session.replaceActiveReferenceImage(file);
    }
  }

  function rotationDegrees(): [number, number, number] {
    if (!displayTransform) {
      return [0, 0, 0];
    }
    const factor = 180 / Math.PI;
    return [
      displayTransform.rotation[0] * factor,
      displayTransform.rotation[1] * factor,
      displayTransform.rotation[2] * factor
    ];
  }

  function commitPosition(position: [number, number, number]): void {
    if (!activeTransform || !displayTransform) {
      return;
    }
    session.setActiveTransform(
      {
        position,
        rotation: [...displayTransform.rotation],
        scale: [...activeTransform.scale]
      },
      useGlobalOrientation ? 'global' : 'local'
    );
  }

  function commitRotation(degrees: [number, number, number]): void {
    if (!activeTransform || !displayTransform) {
      return;
    }
    const factor = Math.PI / 180;
    session.setActiveTransform(
      {
        position: [...displayTransform.position],
        rotation: [
          degrees[0] * factor,
          degrees[1] * factor,
          degrees[2] * factor
        ],
        scale: [...activeTransform.scale]
      },
      useGlobalOrientation ? 'global' : 'local'
    );
  }

  function commitScale(scale: [number, number, number]): void {
    if (!activeTransform) {
      return;
    }
    session.setActiveTransform({ ...activeTransform, scale }, 'local');
  }

  function updateModifierAxis(modifierId: string, event: Event): void {
    const axis = (event.currentTarget as HTMLSelectElement)
      .value as ModifierAxis;
    session.updateModifier(modifierId, { axis });
  }

  function updateModifierNumber(
    modifierId: string,
    key:
      | 'countX'
      | 'countY'
      | 'spacingX'
      | 'spacingY'
      | 'count'
      | 'amount'
      | 'strength'
      | 'frequency'
      | 'evolution'
      | 'seed'
      | 'amplitude'
      | 'wavelength'
      | 'speed'
      | 'phase'
      | 'falloff'
      | 'threshold'
      | 'mergeThreshold'
      | 'thickness'
      | 'offset'
      | 'levels',
    value: number
  ): void {
    if (!Number.isFinite(value)) {
      return;
    }
    session.updateModifier(modifierId, {
      [key]: value
    } as ModifierPatch);
  }

  function updateModifierFlag(
    modifierId: string,
    key: 'flip' | 'clip' | 'merge' | 'mirrorUv',
    value: boolean
  ): void {
    session.updateModifier(modifierId, { [key]: value } as ModifierPatch);
  }

  function updateModifierColor(modifierId: string, value: string): void {
    session.updateModifier(modifierId, { color: value } as ModifierPatch);
  }

  function updateOutlineUnits(modifierId: string, event: Event): void {
    const units = (event.currentTarget as HTMLSelectElement)
      .value as OutlineUnits;
    session.updateModifier(modifierId, { units } as ModifierPatch);
  }

  /** True when Apply through would also bake earlier geometry modifiers. */
  function hasEarlierGeometry(index: number): boolean {
    return modifiers
      .slice(0, index)
      .some(
        (item) =>
          item.enabled &&
          MODIFIER_DEFINITIONS[item.type].category === 'geometry'
      );
  }

  function toggleAxis(axis: Exclude<AxisLock, null>): void {
    session.setAxisLock(
      session.snapshot.axisLock === axis ? null : axis
    );
  }

</script>

      {#snippet sceneGroupRow(group: (typeof groups)[number])}
        {@const children = sceneGroupChildren.get(group.id) ?? []}
        <OutlinerRow
          group
          groupId={group.id}
          active={group.id === activeGroupId}
          hidden={!group.visible}
          dragging={reorder?.kind === 'group' && reorder.id === group.id}
          dropTarget={reorder?.kind === 'group' && reorder.targetId === group.id}
          dropAfter={reorder?.kind === 'group' && reorder.after}
          visible={group.visible}
          visibilityLabel={group.visible ? `Hide ${group.name}` : `Show ${group.name}`}
          onToggleVisibility={(event) =>
            toggleGroupVisibility(event, group.id, group.visible)}
          dragLabel={`Drag to reorder ${group.name}`}
          dragTitle={canEdit3d ? 'Drag to reorder' : 'Reordering is available in Model'}
          dragDisabled={!canEdit3d}
          onDragStart={(event) => beginReorder('group', event, group.id)}
          expanded={!collapsedGroupIds[group.id]}
          expandLabel={
            collapsedGroupIds[group.id]
              ? `Expand ${group.name}`
              : `Collapse ${group.name}`
          }
          onToggleExpand={
            children.length > 0
              ? () => toggleSceneGroupCollapsed(group.id)
              : undefined
          }
          selectLabel={`Select ${group.name}`}
          onSelect={() => session.selectGroup(group.id)}
        >
          <span class="object-glyph">
            <Icon name={group.sourceGroupId ? 'stack' : 'folder'} size={14} />
          </span>
          <span class="object-name">{group.name}</span>
          <span class="object-kind">
            {group.sourceGroupId
              ? `Instance · ${group.sourceGroupName ?? 'source'}`
              : plural(children.length, 'object')}
          </span>
        </OutlinerRow>
      {/snippet}

      {#snippet objectRow(node: (typeof nodes)[number], child: boolean)}
        <OutlinerRow
          active={node.id === activeNodeId}
          selected={selectedNodeIds.includes(node.id)}
          {child}
          hidden={!node.visible}
          dragging={reorder?.kind === 'node' && reorder.id === node.id}
          dropTarget={reorder?.kind === 'node' && reorder.targetId === node.id}
          dropAfter={reorder?.kind === 'node' && reorder.after}
          nodeId={node.id}
          dragLabel={`Drag to reorder ${node.name}`}
          dragTitle={canEdit3d ? 'Drag to reorder' : 'Reordering is available in Model'}
          dragDisabled={!canEdit3d}
          onDragStart={(event) => beginReorder('node', event, node.id)}
          visible={node.visible}
          visibilityLabel={node.visible ? `Hide ${node.name}` : `Show ${node.name}`}
          onToggleVisibility={(event) => toggleNodeVisibility(event, node.id, node.visible)}
          selectLabel={`Select ${node.name}`}
          onSelect={(event) =>
            session.selectNode(
              node.id,
              event.shiftKey || event.metaKey || event.ctrlKey
            )}
        >
          <span class="object-glyph">
            <Icon
              name={node.rig
                ? 'lock'
                : node.linked
                  ? 'stack'
                  : primitiveGlyph[node.primitive]}
              size={14}
            />
          </span>
          <span class="object-name">{node.name}</span>
          <span class="object-kind">{itemKind(node)}</span>
        </OutlinerRow>
      {/snippet}

<svelte:window onresize={scheduleSceneWindowUpdate} />

<aside
  id="inspector-panel"
  class="inspector loupoli-panel"
  data-open={session.inspectorOpen}
  data-sidebar-open={session.sidebarOpen}
  aria-label="Inspector"
>
  <header class="panel-head">
    <div>
      <h2 class="section-label">Inspector</h2>
      <p class="panel-title">{session.snapshot.objectName}</p>
    </div>
    <IconButton
      label="Hide inspector"
      icon="eye-off"
      tooltip="Hide inspector"
      onActivate={() => session.hideInspector()}
    />
  </header>

  <div
    class="panel-body"
    bind:this={panelBody}
    onscroll={scheduleSceneWindowUpdate}
  >
    {#snippet sceneSection()}
<InspectorSection
      title="Scene"
      meta={sceneMeta}
      open={sections.scene}
      onToggle={(open) => setSection('scene', open)}
    >
      <input
        bind:this={referenceImportInput}
        class="visually-hidden"
        type="file"
        accept="image/*"
        aria-label="Add reference image"
        onchange={addReferenceImage}
      />
      <input
        bind:this={referenceReplaceInput}
        class="visually-hidden"
        type="file"
        accept="image/*"
        aria-label="Replace reference image"
        onchange={replaceReferenceImage}
      />
      {#if canEdit3d}
        <CreateRow
          label="Primitive type"
          value={primitive}
          options={primitiveOptions}
          onChange={(value) => (primitive = value as PrimitiveKind)}
          addLabel="Add…"
          onAdd={addPrimitive}
        >
          <ActionButton
            label="Reference"
            icon="image"
            disabled={session.snapshot.fileBusy}
            onActivate={() => referenceImportInput.click()}
          />
        </CreateRow>
      {/if}

      {#if canEdit3d && (nodes.length > 0 || groups.length > 0)}
        <ActionRow>
          <ActionButton
            label="Multi-object"
            icon="multi-object"
            active={session.snapshot.additiveNodeSelection}
            onActivate={() =>
              session.setAdditiveNodeSelection(
                !session.snapshot.additiveNodeSelection
              )}
          />
        </ActionRow>
      {/if}

      <div
        class="object-list scene-object-list"
        bind:this={sceneObjectList}
        style:height={`${sceneListHeight}px`}
      >
        {#if visibleSceneRows.length > 0}
          <div
            class="scene-object-window"
            style:top={`${sceneWindowStart * sceneRowSlot}px`}
          >
            {#each visibleSceneRows as row (row.key)}
              {#if row.kind === 'group'}
                {@render sceneGroupRow(row.group)}
              {:else}
                {@render objectRow(row.node, row.child)}
              {/if}
            {/each}
          </div>
        {/if}
      </div>

    </InspectorSection>
{/snippet}

    {#snippet objectSection()}
<InspectorSection
      title="Object"
      meta={activeItemKind}
      open={sections.object}
      onToggle={(open) => setSection('object', open)}
    >
      {#if activeGroup || activeNode}
        <div class="selected-name-row">
          <InlineNameField
            label={activeGroup ? 'Group name' : 'Object name'}
            value={activeGroup?.name ?? activeNode?.name ?? ''}
            onCommit={(value) => session.renameActiveObject(value)}
          />
          <span class="texture-kind">{activeItemKind}</span>
        </div>
      {:else}
        <p class="empty-state">Select an object or group in the outliner.</p>
      {/if}

      {#if activeReference}
        <div class="texture-block">
          <div class="render-look-head">
            <span>Reference image</span>
            <span>{activeReference.inFront ? 'In front' : 'Behind model'}</span>
          </div>
          <SliderField
            label="Opacity"
            value={activeReference.opacity}
            min={0.05}
            max={1}
            step={0.01}
            precision={2}
            onChange={(value) => session.setReferenceOpacity(value)}
          />
          <Switch
            label="Draw in front"
            checked={activeReference.inFront}
            onChange={(value) => session.setReferenceInFront(value)}
          />
          <ActionRow>
            <ActionButton
              label="Match aspect"
              icon="frame"
              onActivate={() => session.matchReferenceAspect()}
            />
            <ActionButton
              label="Replace image…"
              icon="image"
              onActivate={() => referenceReplaceInput.click()}
            />
          </ActionRow>
          <p class="hint">Editor-only; excluded from renders and exports.</p>
        </div>
      {/if}

      {#if activeNode?.rig}
        <div class="texture-block">
          <div class="render-look-head">
            <span>Rigged asset</span>
            <span>
              {activeRigAsset
                ? `${activeRigAsset.clips.length} clip${activeRigAsset.clips.length === 1 ? '' : 's'} · render-only`
                : 'Missing source'}
            </span>
          </div>
          {#if activeRigAsset}
            <SelectField
              label="Clip"
              value={activeRigClip === null ? '' : String(activeRigClip)}
              options={[
                { value: '', label: 'No animation' },
                ...activeRigAsset.clips.map((clip) => ({
                  value: String(clip.index),
                  label: `${clip.name} · ${clip.duration.toFixed(1)}s`
                }))
              ]}
              onChange={(value) => {
                if (!activeClip) return;
                session.setRigClipBinding(
                  activeNode.id,
                  activeClip.id,
                  value === '' ? null : Number(value)
                );
              }}
            />
            <SelectField
              label="Materials"
              value={activeNode.rig.materialMode}
              options={[
                { value: 'loupoli', label: 'Loupoli-compatible' },
                { value: 'source', label: 'Source glTF' }
              ]}
              onChange={(value) =>
                session.setRigMaterialMode(
                  activeNode.id,
                  value === 'source' ? 'source' : 'loupoli'
                )}
            />
            <SelectField
              label="Texture"
              value={activeNode.textureId ?? ''}
              disabled={activeNode.rig.materialMode === 'source'}
              options={[
                { value: '', label: 'Imported material' },
                ...textureAssets
                  .filter((asset) => (asset.role ?? 'model') === 'model')
                  .map((asset) => ({
                    value: asset.id,
                    label: asset.name
                  }))
              ]}
              onChange={(value) =>
                session.assignTextureToSelection(value === '' ? null : value)}
            />
            <p class="hint">
              Clip time follows the current project animation clip. Bones are not editable.
              Source glTF materials are Lit-only.
            </p>
          {:else}
            <p class="hint">The imported GLB asset is missing.</p>
          {/if}
        </div>
      {/if}

      {#if canEdit3d && (activeGroup || activeNode)}
        <ActionRow>
          {#if activeGroupId === null && activeNodeId !== null && !activeReference}
            <ActionButton
              label="Duplicate"
              icon="copy"
              onActivate={() => session.duplicateActiveNode()}
            />
          {/if}
          {#if objectMenuOptions().length > 0}
            <ActionMenu
              label="Object…"
              icon="more"
              menuTitle="Object actions"
              align="start"
              options={objectMenuOptions()}
            />
          {/if}
        </ActionRow>
        {#if activeGroupId !== null && activeGroup?.sourceGroupId}
          <p class="hint">
            Live source instance. Edit the source group to change its children.
          </p>
        {:else if activeGroupId === null && activeNodeLinked}
          <p class="hint">
            Topology is shared across {activeLinkGroupSize} linked copies.
          </p>
        {/if}
        {#if activeGroupId === null && activeNodeId !== null}
          <DangerAction label="Delete object" onActivate={deleteObject} />
        {/if}
      {/if}
    </InspectorSection>
{/snippet}

    {#snippet clipSection()}
      <InspectorSection
        title="Clip"
        meta={`${activeClip?.name ?? 'Animation'} · ${formatAnimationDuration(
          Math.max(
            0,
            (session.snapshot.animationEndFrame -
              session.snapshot.animationStartFrame) /
              Math.max(1, session.snapshot.animationFps)
          )
        )}`}
        open={sections.clip}
        onToggle={(open) => setSection('clip', open)}
      >
        <div class="module-body">
          <div class="selected-name-row">
            <InlineNameField
              label="Clip name"
              value={activeClip?.name ?? 'Animation 1'}
              onCommit={(value) => session.renameAnimationClip(value)}
            />
            <span class="texture-kind">
              {plural(animationClips.length, 'clip')}
            </span>
          </div>
          <ActionRow>
            <ActionMenu
              label="Clip actions"
              icon="more"
              menuTitle="Animation clips"
              disabled={meshPoseEditing}
              options={[
                {
                  label: 'New clip',
                  icon: 'plus',
                  onSelect: () => session.addAnimationClip()
                },
                {
                  label: 'Duplicate clip',
                  icon: 'copy',
                  onSelect: () => session.duplicateAnimationClip()
                },
                {
                  label: 'Delete clip',
                  icon: 'trash',
                  destructive: true,
                  separatorBefore: true,
                  disabled: animationClips.length <= 1,
                  onSelect: () => session.deleteAnimationClip()
                }
              ]}
            />
          </ActionRow>
          <div class="render-field">
            <span>Start frame</span>
            <NumberField
              label="Start frame"
              value={session.snapshot.animationStartFrame}
              step={1}
              precision={0}
              min={0}
              disabled={meshPoseEditing}
              onCommit={(value) =>
                session.setAnimationSettings({ startFrame: value })}
            />
          </div>
          <div class="render-field">
            <span>End frame</span>
            <NumberField
              label="End frame"
              value={session.snapshot.animationEndFrame}
              step={1}
              precision={0}
              min={1}
              disabled={meshPoseEditing}
              onCommit={(value) =>
                session.setAnimationSettings({ endFrame: value })}
            />
          </div>
          <p class="hint">
            Start and end define this clip. Project timing and key defaults live in Playback.
          </p>
          <input
            bind:this={animationAudioInput}
            class="visually-hidden"
            type="file"
            accept="audio/*"
            aria-label="Import clip audio"
            onchange={chooseAnimationAudio}
          />
          <div class="render-look">
            <div class="render-look-head">
              <span>Audio</span>
              <span>{activeClipAudio ? 'Clip audio' : 'No audio'}</span>
            </div>
            {#if activeClipAudio}
              <span class="texture-note">{activeClipAudio.name}</span>
              <Switch
                label="Mute clip audio"
                checked={activeClipAudio.muted}
                onChange={(value) => session.setClipAudioMuted(value)}
              />
              <ActionRow>
                <ActionButton
                  label="Replace audio"
                  icon="volume"
                  disabled={session.snapshot.fileBusy}
                  onActivate={() => animationAudioInput?.click()}
                />
                <ActionButton
                  label="Remove audio"
                  icon="trash"
                  variant="danger"
                  onActivate={() => session.removeClipAudio()}
                />
              </ActionRow>
            {:else}
              <ActionButton
                label="Add audio"
                icon="volume"
                disabled={session.snapshot.fileBusy}
                onActivate={() => animationAudioInput?.click()}
              />
            {/if}
          </div>
        </div>
      </InspectorSection>
    {/snippet}

    {#snippet playbackSection()}
      <InspectorSection
        title="Playback"
        meta={`${session.snapshot.animationFps} fps · project`}
        open={sections.playback}
        onToggle={(open) => setSection('playback', open)}
      >
        <div class="module-body">
          <div class="render-field">
            <span>Project FPS</span>
            <NumberField
              label="Project frames per second"
              value={session.snapshot.animationFps}
              step={1}
              precision={0}
              min={1}
              max={120}
              disabled={meshPoseEditing}
              onCommit={(value) =>
                session.setAnimationSettings({ fps: value })}
            />
          </div>
          <p class="hint">Project FPS applies to every clip.</p>
          <SelectField
            label="New key interpolation"
            value={session.snapshot.animationInterpolation}
            options={[
              { value: 'linear', label: 'Linear' },
              { value: 'step', label: 'Step' }
            ]}
            onChange={(value) =>
              session.setAnimationInterpolation(value as 'linear' | 'step')}
          />
          <p class="hint">Used for keys created from now on; existing keys keep their interpolation.</p>
          <Switch
            label="Loop playback"
            checked={session.snapshot.animationLoop}
            onChange={(value) => session.setAnimationLoop(value)}
          />
          <p class="hint">Looping is a playback preference, not clip data.</p>
        </div>
      </InspectorSection>
    {/snippet}

    {#snippet shapeKeysBlock()}
      <div class="shape-keys-block">
        {#if activeNode}
          {#if shapeEditingId}
            <div class="shape-edit-banner">
              <div>
                <span class="kicker">Editing {editingShapeName}</span>
                <span class="sub">Live target · one undo step</span>
              </div>
              <div class="shape-edit-actions">
                <ActionButton
                  label="Finish"
                  icon="checker"
                  variant="primary"
                  onActivate={() => session.finishShapeEdit()}
                />
                <ActionButton
                  label="Cancel"
                  icon="close"
                  onActivate={() => session.cancelShapeEdit()}
                />
              </div>
            </div>
          {:else}
            <ActionRow>
              <ActionButton
                label="Add shape key"
                icon="plus"
                onActivate={() => session.addShapeKey()}
              />
            </ActionRow>
          {/if}
          {#if shapeKeys.length === 0}
            <p class="hint">
              Add a key, edit its target, then key its weight.
            </p>
          {:else}
            <div class="shape-key-list">
              {#each shapeKeys as key (key.id)}
                <div data-shape-key-id={key.id}>
                  <OutlinerRow
                    active={key.id === activeShapeKey?.id}
                    hidden={!key.visible}
                    dragging={reorder?.kind === 'shape' && reorder.id === key.id}
                    dropTarget={reorder?.kind === 'shape' && reorder.targetId === key.id}
                    dropAfter={reorder?.kind === 'shape' && reorder.after}
                    showVisibility
                    visible={key.visible}
                    visibilityLabel={key.visible
                      ? `Hide ${key.name}`
                      : `Show ${key.name}`}
                    dragLabel={`Reorder ${key.name}`}
                    dragTitle="Drag to reorder"
                    onDragStart={(event) => beginReorder('shape', event, key.id)}
                    onToggleVisibility={() =>
                      session.setShapeKeyVisible(key.id, !key.visible)}
                    selectLabel={`Select ${key.name}`}
                    onSelect={() => {
                      if (!shapeEditingId) session.selectShapeKey(key.id);
                    }}
                  >
                    <span class="object-glyph">
                      <Icon name="checker" size={13} />
                    </span>
                    <span class="object-name">{key.name}</span>
                    <span class="object-kind">{key.weight.toFixed(2)}</span>
                  </OutlinerRow>
                </div>
              {/each}
            </div>
            {#if activeShapeKey}
              <div class="shape-key-detail">
                <InlineNameField
                  label="Shape key name"
                  value={activeShapeKey.name}
                  onCommit={(value) =>
                    session.renameShapeKey(activeShapeKey.id, value)}
                />
                {#if !shapeEditingId}
                  <SliderField
                    label="Weight"
                    value={activeShapeKey.weight}
                    min={0}
                    max={1}
                    step={0.01}
                    precision={2}
                    onChange={(value) =>
                      session.setShapeKeyWeight(activeShapeKey.id, value)}
                  />
                  <ActionRow>
                    <ActionButton
                      label="Key weight"
                      icon="plus"
                      onActivate={() =>
                        session.keyShapeWeight(activeShapeKey.id)}
                    />
                    <ActionButton
                      label="Edit target"
                      icon="cursor"
                      variant="primary"
                      onActivate={() =>
                        session.beginShapeEdit(activeShapeKey.id)}
                    />
                    <ActionButton
                      label="Capture current mesh"
                      icon="checker"
                      onActivate={() =>
                        session.captureShapeKeyFromMesh(activeShapeKey.id)}
                    />
                  </ActionRow>
                  <p class="hint">
                    {#if activeShapeWeightTrack}
                      {plural(activeShapeWeightTrack.keyframes.length, 'weight key')}.
                    {:else}
                      No weight keys. Key weight adds one at the playhead.
                    {/if}
                  </p>
                  <DangerAction
                    label="Delete shape key"
                    onActivate={() => session.removeShapeKey(activeShapeKey.id)}
                  />
                {/if}
              </div>
            {/if}
          {/if}
        {:else}
          <p class="hint">Select an object to edit its shape keys.</p>
        {/if}
      </div>
    {/snippet}

    {#snippet meshMotionSection()}
      <InspectorSection
        title="Mesh motion"
        meta={activeMeshTrack
          ? plural(activeMeshTrack.keyframes.length, 'key')
          : 'No keys'}
        open={sections['mesh-motion']}
        onToggle={(open) => setSection('mesh-motion', open)}
      >
        <div class="module-body">
          {#if meshPoseEditing}
            <div class="shape-edit-banner mesh-pose-banner">
              <div>
                <span class="kicker">Editing mesh pose · frame {meshPoseFrame}</span>
                <span class="sub">Temporary pose · shape keys paused.</span>
              </div>
              <div class="shape-edit-actions">
                <ActionButton
                  label="Finish pose"
                  icon="checker"
                  variant="primary"
                  onActivate={() => session.finishMeshPoseEdit()}
                />
                <ActionButton
                  label="Cancel"
                  icon="close"
                  onActivate={() => session.cancelMeshPoseEdit()}
                />
              </div>
            </div>
          {:else if activeNode}
            <ActionButton
              label="Edit mesh pose"
              icon="move"
              variant="primary"
              disabled={shapeEditingId !== null}
              onActivate={() => session.beginMeshPoseEdit()}
            />
            <p class="hint">Move elements, then Finish to key the pose.</p>
            {#if activeMeshTrack && activeMeshTrack.keyframes.length > 0}
              <p class="hint">Topology is locked by Mesh motion keys.</p>
            {/if}
          {:else}
            <p class="hint">Select a mesh object to animate its mesh pose.</p>
          {/if}
        </div>
      </InspectorSection>
    {/snippet}

    {#snippet textureAnimationSection()}
      <InspectorSection
        title="Texture animation"
        meta={activeTextureTrack
          ? plural(activeTextureTrack.keyframes.length, 'key')
          : 'No track'}
        open={sections['texture-animation']}
        onToggle={(open) => setSection('texture-animation', open)}
      >
        <div class="module-body">
          {#if activeNode && !activeNode.reference}
            <SelectField
              label="Texture"
              value={session.snapshot.activeNodeTextureId ?? ''}
              options={[
                { value: '', label: 'No texture' },
                ...textureAssets.map((asset) => ({
                  value: asset.id,
                  label: asset.name
                }))
              ]}
              onChange={(value) =>
                session.setActiveTextureKey(value === '' ? null : value)}
            />
            <ActionButton
              label={activeTextureTrack ? 'Update texture key' : 'Key texture'}
              icon="image"
              onActivate={() => session.keyActiveTexture()}
            />
            <p class="hint">
              {#if activeTextureTrack}
                {plural(activeTextureTrack.keyframes.length, 'key')} store the assigned texture per frame.
              {:else}
                Key texture creates a track at the current frame.
              {/if}
            </p>
          {:else}
            <p class="hint">Select a mesh object to animate its texture.</p>
          {/if}
        </div>
      </InspectorSection>
    {/snippet}

    {#snippet deformationSection()}
      <InspectorSection
        title="Deformation"
        meta={session.snapshot.animationDeform.hasTrack
          ? plural(session.snapshot.animationDeform.keyCount, 'key')
          : 'Preview'}
        open={sections.deformation}
        onToggle={(open) => setSection('deformation', open)}
      >
        <div class="module-body">
          {#if activeNode && !activeNode.reference}
            <SelectField
              label="Axis"
              value={session.snapshot.animationDeform.axis}
              options={[
                { value: 'x', label: 'X axis' },
                { value: 'y', label: 'Y axis' },
                { value: 'z', label: 'Z axis' }
              ]}
              onChange={(value) =>
                session.setAnimationDeformAxis(value as 'x' | 'y' | 'z')}
            />
            <SliderNumberField
              label="Twist"
              value={session.snapshot.animationDeform.values.twist}
              min={-180}
              max={180}
              step={1}
              precision={0}
              unit="°"
              disabled={meshPoseEditing}
              onChange={(value) => session.setAnimationDeform({ twist: value })}
            />
            <SliderNumberField
              label="Stretch"
              value={session.snapshot.animationDeform.values.stretch}
              min={0.1}
              max={4}
              step={0.01}
              precision={2}
              unit="×"
              disabled={meshPoseEditing}
              onChange={(value) => session.setAnimationDeform({ stretch: value })}
            />
            <SliderNumberField
              label="Bend"
              value={session.snapshot.animationDeform.values.bend}
              min={-180}
              max={180}
              step={1}
              precision={0}
              unit="°"
              disabled={meshPoseEditing}
              onChange={(value) => session.setAnimationDeform({ bend: value })}
            />
            <SliderNumberField
              label="Taper"
              value={session.snapshot.animationDeform.values.taper}
              min={0.1}
              max={4}
              step={0.01}
              precision={2}
              unit="×"
              disabled={meshPoseEditing}
              onChange={(value) => session.setAnimationDeform({ taper: value })}
            />
            <ActionButton
              label="Key deformation"
              icon="plus"
              disabled={meshPoseEditing}
              onActivate={() => session.keyActiveDeform()}
            />
            <p class="hint">
              Previewed live. Key deformation writes all four values at the current frame.
            </p>
          {:else}
            <p class="hint">Select a mesh object to animate deformation.</p>
          {/if}
        </div>
      </InspectorSection>
    {/snippet}

    {#snippet shapeSection()}
      <InspectorSection
        title="Shape keys"
        meta={activeShapeWeightTrack
          ? `${plural(shapeKeys.length, 'key')} · ${plural(activeShapeWeightTrack.keyframes.length, 'weight key')}`
          : plural(shapeKeys.length, 'key')}
        open={sections.shape}
        onToggle={(open) => setSection('shape', open)}
      >
        <div class="module-body">
          {@render shapeKeysBlock()}
        </div>
      </InspectorSection>
    {/snippet}

    {#snippet cameraAnimationSection()}
      <InspectorSection
        title="Camera animation"
        meta={activeCamera
          ? `${activeCamera.name} · ${session.snapshot.animationModulators.filter((modulator) => modulator.targetKind === 'camera').length} modulator${session.snapshot.animationModulators.filter((modulator) => modulator.targetKind === 'camera').length === 1 ? '' : 's'}`
          : 'No camera'}
        open={sections['camera-animation']}
        onToggle={(open) => setSection('camera-animation', open)}
      >
        <div class="module-body">
          {#if activeCamera}
            <ModulatorPanel
              {session}
              showHeader={false}
              scope="camera"
              targetId={activeCamera.id}
            />
            <ActionRow>
              <ActionButton
                label={session.snapshot.timelineVisible ? 'Timeline shown' : 'Show timeline'}
                icon="rows"
                active={session.snapshot.timelineVisible}
                onActivate={() => session.setTimelineVisible(!session.snapshot.timelineVisible)}
              />
            </ActionRow>
          {:else}
            <p class="hint">Add or select a camera.</p>
          {/if}
        </div>
      </InspectorSection>
    {/snippet}

    {#snippet trackSection()}
      <InspectorSection
        title="Keying"
        meta={selectedAnimationTrack
          ? selectedAnimationTrack.targetName
          : activeTransform
            ? 'No lane selected'
            : 'Nothing selected'}
        open={sections.track}
        onToggle={(open) => setSection('track', open)}
      >
        <div class="module-body">
          <Switch
            label="Auto-key"
            description="Create transform, camera, and light keys on edit."
            checked={session.snapshot.animationAutoKey}
            onChange={(value) => session.setAnimationAutoKey(value)}
          />
          <p class="hint">
            When off, edits update only a key already at the playhead.
          </p>
          {#if activeTransform && (!selectedAnimationTrack || selectedAnimationTrack.kind === 'transform')}
            <div class="keying-set">
              <span class="keying-set-label">Keying set</span>
              <div
                class="keying-set-channels"
                role="group"
                aria-label="Transform keying set"
              >
                {#each TRANSFORM_CHANNELS as channel (channel)}
                  <button
                    type="button"
                    class="keying-channel"
                    class:is-on={keyingChannels.includes(channel)}
                    aria-pressed={keyingChannels.includes(channel)}
                    disabled={meshPoseEditing ||
                      (keyingChannels.length === 1 &&
                        keyingChannels.includes(channel))}
                    onclick={() => toggleKeyingChannel(channel)}
                  >
                    <span class="keying-channel-box" aria-hidden="true">
                      {#if keyingChannels.includes(channel)}
                        <Icon name="check" size={10} />
                      {/if}
                    </span>
                    <span>
                      {channel === 'position'
                        ? 'Position'
                        : channel === 'rotation'
                          ? 'Rotation'
                          : 'Scale'}
                    </span>
                  </button>
                {/each}
              </div>
              <p class="hint">Key and Auto-key write only the checked channels.</p>
            </div>
          {/if}
          {#if selectedAnimationTrack}
            <div class="render-look-head">
              <span>{trackKindLabel(selectedAnimationTrack)}</span>
              <span>
                {selectedAnimationTrack.keyframes.length} key{selectedAnimationTrack.keyframes.length === 1 ? '' : 's'}
              </span>
            </div>
            {#if selectedAnimationKeys.length > 0}
              <p class="hint">{selectedAnimationKeys.length} key selected.</p>
            {/if}
            <ActionRow>
              <ActionButton
                label="Key at playhead"
                icon="plus"
                variant="primary"
                disabled={meshPoseEditing}
                onActivate={keySelectedTrack}
              />
              <ActionButton
                label="Delete key"
                icon="trash"
                variant="danger"
                disabled={meshPoseEditing ||
                  (selectedAnimationKeys.length === 0 && !selectedTrackHasKey)}
                onActivate={deleteSelectedKey}
              />
            </ActionRow>
            {#if selectedAnimationKeyData && selectedAnimationKeyData.track.kind !== 'texture'}
              <div class="render-field">
                <span>Selected key</span>
                <span>
                  Frame {selectedAnimationKeyData.key.frame}
                  {#if selectedAnimationKeyData.track.kind === 'transform'}
                    · {channelLabel(
                      selectedAnimationKeyData.key.channels ?? TRANSFORM_CHANNELS
                    )}
                  {/if}
                </span>
              </div>
              <SelectField
                label="Key interpolation"
                value={selectedAnimationKeyData.key.interpolation}
                options={[
                  { value: 'linear', label: 'Linear' },
                  { value: 'step', label: 'Step' }
                ]}
                onChange={(value) =>
                  session.setAnimationKeyInterpolation(
                    selectedAnimationKeyData.track,
                    selectedAnimationKeyData.key.frame,
                    value as 'linear' | 'step'
                  )}
              />
            {/if}
            {#if selectedAnimationTrack.kind === 'camera' &&
              session.snapshot.workspace !== 'render'}
              <ActionButton
                label="Edit in Render"
                icon="camera"
                onActivate={() => session.setWorkspace('render')}
              />
            {/if}
            <DangerAction
              label="Delete track"
              disabled={!selectedAnimationTrack.hasTrack || meshPoseEditing}
              onActivate={deleteSelectedTrack}
            />
          {:else if activeTransform && !activeReference}
            <p class="hint">
              Select a timeline lane to edit its keys, or use Key transform in Transform.
            </p>
          {:else}
            <p class="hint">
              Select a timeline lane or an object to start keying.
            </p>
          {/if}
        </div>
      </InspectorSection>
    {/snippet}

    {#snippet modulatorsSection()}
      <InspectorSection
        title="Modulators"
        meta={plural(
          session.snapshot.animationModulators.filter(
            (modulator) => modulator.targetKind !== 'camera'
          ).length,
          'modulator'
        )}
        open={sections.modulators}
        onToggle={(open) => setSection('modulators', open)}
      >
        <div class="module-body">
          <ModulatorPanel
            {session}
            showHeader={false}
            scope="non-camera"
            targetId={activeNode?.id ?? ''}
          />
          {#if session.snapshot.animationModulators.some((modulator) => modulator.targetKind === 'camera')}
            <p class="hint">
              Camera-targeted modulators live in Render → Camera animation.
            </p>
          {/if}
        </div>
      </InspectorSection>
    {/snippet}

    {#snippet cameraSection()}
<InspectorSection
      title="Camera"
      meta={plural(cameras.length, 'camera')}
      open={sections.camera}
      onToggle={(open) => setSection('camera', open)}
    >
      <div class="module-body">
        <ActionRow>
          <ActionButton
            label="Add from view"
            icon="plus"
            onActivate={() => session.addCameraFromCurrentView()}
          />
        </ActionRow>
        {#if activeCamera && animationTracks.some((track) => track.kind === 'camera' && track.targetId === activeCamera.id)}
          <p class="hint">Edits auto-key when Auto-key is on or this frame is already keyed.</p>
        {/if}
        <div class="object-list">
          {#each cameras as camera (camera.id)}
            <OutlinerRow
              active={activeCamera?.id === camera.id}
              hidden={false}
              cameraId={camera.id}
              showVisibility={false}
              visible={true}
              visibilityLabel={`Camera ${camera.name}`}
              onToggleVisibility={() => session.selectCamera(camera.id)}
              selectLabel={`Select ${camera.name}`}
              onSelect={() => session.selectCamera(camera.id)}
            >
              <span class="object-glyph">
                <Icon name="camera" size={14} />
              </span>
              <span class="object-name">{camera.name}</span>
              <span class="object-kind">
                {camera.projection === 'orthographic'
                  ? `${(camera.orthoScale ?? 5).toFixed(1)} m ortho`
                  : `${camera.fov.toFixed(0)}°`}
              </span>
            </OutlinerRow>
          {/each}
        </div>
        {#if cameras.length === 0}
          <p class="hint">No cameras yet.</p>
        {/if}
        {#if activeCamera}
          <div class="selected-name-row">
            <InlineNameField
              label="Camera name"
              value={activeCamera.name}
              onCommit={(value) => session.updateActiveCamera({ name: value })}
            />
            <span class="texture-kind">
              {activeCamera.projection === 'orthographic'
                ? 'orthographic'
                : 'perspective'}
            </span>
          </div>
          <Vector3LengthField
            label="Position"
            values={activeCamera.position}
            {lengthUnit}
            stepMeters={0.01}
            onCommit={(value) => session.updateActiveCamera({ position: value })}
          />
          <Vector3LengthField
            label="Target"
            values={activeCamera.target}
            {lengthUnit}
            stepMeters={0.01}
            onCommit={(value) => session.updateActiveCamera({ target: value })}
          />
          <SegmentedControl
            label="Projection"
            value={activeCamera.projection ?? 'perspective'}
            options={[
              { id: 'perspective', label: 'Perspective', title: 'Perspective camera' },
              { id: 'orthographic', label: 'Orthographic', title: 'Parallel orthographic camera' }
            ]}
            onSelect={(id) =>
              session.updateActiveCamera({
                projection:
                  id === 'orthographic' ? 'orthographic' : 'perspective'
              })}
          />
          {#if activeCamera.projection === 'orthographic'}
            <label class="bevel-field">
              <span>View height</span>
              <LengthField
                label="Orthographic view height"
                value={activeCamera.orthoScale ?? 5}
                {lengthUnit}
                min={0.01}
                max={1000}
                stepMeters={0.1}
                framed
                onCommit={(value) =>
                  session.updateActiveCamera({ orthoScale: value })}
              />
            </label>
          {:else}
            <SliderField
              label="Field of view"
              value={activeCamera.fov}
              min={5}
              max={160}
              step={1}
              precision={1}
              onChange={(value) => session.updateActiveCamera({ fov: value })}
            />
          {/if}
          <ActionRow>
            <ActionButton
              label="Frame"
              icon="frame"
              onActivate={() => session.frameActiveCamera()}
            />
            <ActionButton
              label="From view"
              icon="camera"
              onActivate={() => session.setActiveCameraFromView()}
            />
            <ActionButton
              label={session.snapshot.renderCameraView ? 'Exit' : 'Through'}
              icon="eye"
              active={session.snapshot.renderCameraView}
              onActivate={() => session.toggleCameraView()}
            />
          </ActionRow>
          <DangerAction
            label="Delete camera"
            onActivate={() => session.deleteActiveCamera()}
          />
        {/if}
      </div>
    </InspectorSection>
    {/snippet}

    {#snippet renderSection()}
<InspectorSection
      title="Render"
      meta={`${session.snapshot.renderVirtualWidth} × ${session.snapshot.renderVirtualHeight} → ${session.snapshot.renderOutputWidth} × ${session.snapshot.renderOutputHeight}`}
      open={sections.render}
      onToggle={(open) => setSection('render', open)}
    >
      <div class="module-body">
        <SelectField
          label="Output kind"
          value={session.snapshot.renderKind}
          options={renderKindOptions}
          onChange={(value) =>
            session.updateRenderSettings({
              renderKind: value as 'still' | 'sequence' | 'gif' | 'webm' | 'mp4'
            })}
        />
        <SelectField
          label="Virtual preset"
          value={virtualResolutionPreset}
          options={[
            ...VIRTUAL_RESOLUTION_PRESETS.map((preset) => ({
              value: preset.id,
              label: preset.label
            })),
            { value: 'custom', label: 'Custom' }
          ]}
          onChange={(value) => {
            const preset = resolutionPresetById(VIRTUAL_RESOLUTION_PRESETS, value);
            if (preset) {
              session.updateRenderSettings({
                renderVirtualWidth: preset.width,
                renderVirtualHeight: preset.height
              });
            }
          }}
        />
        <SelectField
          label="Output preset"
          value={outputResolutionPreset}
          options={[
            ...OUTPUT_RESOLUTION_PRESETS.map((preset) => ({
              value: preset.id,
              label: preset.label
            })),
            { value: 'custom', label: 'Custom' }
          ]}
          onChange={(value) => {
            const preset = resolutionPresetById(OUTPUT_RESOLUTION_PRESETS, value);
            if (preset) {
              session.updateRenderSettings({
                renderOutputWidth: preset.width,
                renderOutputHeight: preset.height
              });
            }
          }}
        />
        <p class="hint">
          Virtual sets the camera frame; Output sets the saved image size.
        </p>
        <div class="render-field">
          <span>Virtual width</span>
          <NumberField
            label="Virtual width"
            value={session.snapshot.renderVirtualWidth}
            step={1}
            precision={0}
            min={1}
            max={4096}
            onCommit={(value) => session.updateRenderSettings({ renderVirtualWidth: value })}
          />
        </div>
        <div class="render-field">
          <span>Virtual height</span>
          <NumberField
            label="Virtual height"
            value={session.snapshot.renderVirtualHeight}
            step={1}
            precision={0}
            min={1}
            max={4096}
            onCommit={(value) => session.updateRenderSettings({ renderVirtualHeight: value })}
          />
        </div>
        <div class="render-field">
          <span>Output width</span>
          <NumberField
            label="Output width"
            value={session.snapshot.renderOutputWidth}
            step={1}
            precision={0}
            min={1}
            max={4096}
            onCommit={(value) => session.updateRenderSettings({ renderOutputWidth: value })}
          />
        </div>
        <div class="render-field">
          <span>Output height</span>
          <NumberField
            label="Output height"
            value={session.snapshot.renderOutputHeight}
            step={1}
            precision={0}
            min={1}
            max={4096}
            onCommit={(value) => session.updateRenderSettings({ renderOutputHeight: value })}
          />
        </div>
        {#if session.snapshot.renderKind !== 'still'}
          <div class="render-field">
            <span>Start frame</span>
            <NumberField
              label="Render start frame"
              value={session.snapshot.renderStartFrame}
              step={1}
              precision={0}
              min={0}
              onCommit={(value) =>
                session.updateRenderSettings({ renderStartFrame: value })}
            />
          </div>
          <div class="render-field">
            <span>End frame</span>
            <NumberField
              label="Render end frame"
              value={session.snapshot.renderEndFrame}
              step={1}
              precision={0}
              min={1}
              onCommit={(value) =>
                session.updateRenderSettings({ renderEndFrame: value })}
            />
          </div>
          {#if session.snapshot.renderKind === 'webm' || session.snapshot.renderKind === 'mp4'}
            <div class="render-field">
              <span>Loop repeats</span>
              <NumberField
                label="Video loop repeats"
                value={session.snapshot.renderRepeats}
                step={1}
                precision={0}
                min={1}
                max={20}
                onCommit={(value) =>
                  session.updateRenderSettings({ renderRepeats: value })}
              />
            </div>
            <p class="texture-note">
              {repeatPlan().sourceFrames} source frames × {repeatPlan().requestedRepeats}
              = {repeatPlan().outputFrames} output frames
              {#if repeatPlan().limited}
                · limited to {repeatPlan().repeats} loops by the 1200-frame cap
              {/if}
            </p>
          {/if}
          {#if session.snapshot.renderKind === 'gif'}
            <p class="texture-note">
              Animated GIF loops forever at up to 256 colors with one-bit transparency and no audio.
            </p>
          {/if}
        {/if}
        <SelectField
          label="Upscale"
          value={session.snapshot.renderUpscale}
          options={[
            { value: 'nearest', label: 'Nearest' },
            { value: 'smooth', label: 'Smooth' }
          ]}
          onChange={(value) =>
            session.updateRenderSettings({
              renderUpscale: value as 'nearest' | 'smooth'
            })}
        />
        <SelectField
          label="Shading"
          value={session.snapshot.renderShading}
          options={[
            { value: 'lit', label: 'Lit + realtime shadows' },
            { value: 'texture', label: 'Texture / baked' },
            { value: 'solid', label: 'Solid' }
          ]}
          onChange={(value) =>
            session.updateRenderSettings({
              renderShading: value as 'lit' | 'texture' | 'solid'
            })}
        />
        <SelectField
          label="Final shadows"
          value={session.snapshot.renderShadowMode}
          options={[
            { value: 'pcf', label: 'PCF · fast preview quality' },
            { value: 'raytraced', label: 'Ray traced · all lights' },
            { value: 'baked', label: 'Baked · static lighting' }
          ]}
          onChange={(value) =>
            session.updateRenderSettings({
              renderShadowMode: value as 'pcf' | 'raytraced' | 'baked'
            })}
        />
        <p class="texture-note">Preview uses PCF shadows.</p>
        <Switch
          label="Transparent background"
          checked={session.snapshot.renderTransparent}
          onChange={(value) =>
            session.updateRenderSettings({ renderTransparent: value })}
        />
        {#if !session.snapshot.renderTransparent}
          <p class="texture-note">
            Background and skybox are controlled in Environment.
          </p>
        {/if}
        {#if !activeCamera}
          <p class="texture-note">
            Add a camera for camera renders, or render the current view.
          </p>
        {/if}
        <ActionRow align="end">
          {#if session.snapshot.renderKind === 'still'}
            <ActionButton
              label="Render view"
              icon={session.snapshot.projectionMode === 'orthographic'
                ? 'projection-orthographic'
                : 'camera'}
              disabled={session.snapshot.renderBusy}
              onActivate={() => session.renderStillFromView()}
            />
          {:else if session.snapshot.renderKind === 'sequence'}
            <ActionButton
              label="Render view frames"
              icon={session.snapshot.projectionMode === 'orthographic'
                ? 'projection-orthographic'
                : 'camera'}
              disabled={session.snapshot.renderBusy}
              onActivate={() => session.renderFramesFromView()}
            />
          {/if}
          <ActionButton
            label={session.snapshot.renderBusy
              ? 'Rendering…'
              : session.snapshot.renderKind === 'sequence'
                ? 'Render frames'
                : session.snapshot.renderKind === 'gif'
                  ? 'Render GIF'
                  : session.snapshot.renderKind === 'webm' ||
                    session.snapshot.renderKind === 'mp4'
                  ? `Render ${session.snapshot.renderKind.toUpperCase()}`
                  : 'Render PNG'}
            icon="camera"
            disabled={activeCamera === null || session.snapshot.renderBusy}
            onActivate={() => {
              if (session.snapshot.renderKind === 'sequence') {
                void session.renderFrames();
              } else if (
                session.snapshot.renderKind === 'webm' ||
                session.snapshot.renderKind === 'mp4'
              ) {
                void session.renderVideo();
              } else if (session.snapshot.renderKind === 'gif') {
                void session.renderGif();
              } else {
                void session.renderStill();
              }
            }}
          />
        </ActionRow>
      </div>
    </InspectorSection>
    {/snippet}

    {#snippet environmentSection()}
<InspectorSection
      title="Environment"
      meta={session.snapshot.background.mode === 'solid'
        ? 'Solid background'
        : session.snapshot.background.mode === 'gradient'
          ? 'Gradient background'
          : 'Skybox'}
      open={sections.environment}
      onToggle={(open) => setSection('environment', open)}
    >
      <div class="module-body">
        <SelectField
          label="Background"
          value={session.snapshot.background.mode}
          options={[
            { value: 'solid', label: 'Solid' },
            { value: 'gradient', label: 'Gradient' },
            { value: 'skybox', label: 'Skybox' }
          ]}
          onChange={(value) =>
            session.setBackground({
              mode: value as 'solid' | 'gradient' | 'skybox'
            })}
        />
        {#if session.snapshot.background.mode === 'solid'}
          <ColorField
            label="Color"
            value={session.snapshot.background.solid}
            onChange={(value) => session.setBackground({ solid: value })}
          />
        {:else if session.snapshot.background.mode === 'gradient'}
          <ColorField
            label="Top"
            value={session.snapshot.background.gradientTop}
            onChange={(value) =>
              session.setBackground({ gradientTop: value })}
          />
          <ColorField
            label="Bottom"
            value={session.snapshot.background.gradientBottom}
            onChange={(value) =>
              session.setBackground({ gradientBottom: value })}
          />
        {:else}
          <SelectField
            label="Sky style"
            value={skyboxPresetFor(session.snapshot.background)}
            options={[
              ...SKYBOX_PRESETS.map((preset) => ({
                value: preset.id,
                label: preset.label
              })),
              { value: 'custom', label: 'Custom' }
            ]}
            onChange={(value) => {
              const preset = SKYBOX_PRESETS.find((item) => item.id === value);
              if (preset) session.setBackground(preset.values);
            }}
          />
          <ColorField
            label="Sky top"
            value={session.snapshot.background.skyTop}
            onChange={(value) => session.setBackground({ skyTop: value })}
          />
          <ColorField
            label="Horizon"
            value={session.snapshot.background.skyHorizon}
            onChange={(value) =>
              session.setBackground({ skyHorizon: value })}
          />
          <ColorField
            label="Ground"
            value={session.snapshot.background.skyGround}
            onChange={(value) => session.setBackground({ skyGround: value })}
          />
          <SliderField
            label="Clouds"
            value={session.snapshot.background.cloudCoverage}
            min={0}
            max={1}
            step={0.01}
            precision={2}
            onChange={(value) =>
              session.setBackground({ cloudCoverage: value })}
          />
          <p class="texture-note">
            Styles set the sky colors and cloud cover. Use Color depth or Dither in Render effects for a retro look.
          </p>
        {/if}
        <Switch
          label="Fog"
          description="Affects viewport and final output."
          checked={session.snapshot.fog.enabled}
          onChange={(value) => session.setFog({ enabled: value })}
        />
        {#if session.snapshot.fog.enabled}
          <ColorField
            label="Color"
            value={session.snapshot.fog.color}
            onChange={(value) => session.setFog({ color: value })}
          />
          <SelectField
            label="Mode"
            value={session.snapshot.fog.mode}
            options={[
              { value: 'linear', label: 'Linear' },
              { value: 'exp2', label: 'Exponential' }
            ]}
            onChange={(value) =>
              session.setFog({ mode: value as 'linear' | 'exp2' })}
          />
          {#if session.snapshot.fog.mode === 'linear'}
            <div class="render-field">
              <span>Near</span>
              <LengthField
                label="Fog near"
                value={session.snapshot.fog.near}
                {lengthUnit}
                stepMeters={0.1}
                min={0}
                onCommit={(value) => session.setFog({ near: value })}
              />
            </div>
            <div class="render-field">
              <span>Far</span>
              <LengthField
                label="Fog far"
                value={session.snapshot.fog.far}
                {lengthUnit}
                stepMeters={0.1}
                min={0.01}
                onCommit={(value) => session.setFog({ far: value })}
              />
            </div>
          {:else}
            <SliderField
              label="Density"
              value={session.snapshot.fog.density}
              min={0.001}
              max={0.5}
              step={0.001}
              precision={3}
              onChange={(value) => session.setFog({ density: value })}
            />
          {/if}
        {/if}
      </div>
    </InspectorSection>
    {/snippet}

    {#snippet lightSection()}
<InspectorSection
      title="Lighting"
      meta={plural(lights.length, 'light')}
      open={sections.light}
      onToggle={(open) => setSection('light', open)}
    >
      <div class="module-body">
        <ActionRow>
          <ActionMenu
            label="Add light"
            icon="plus"
            menuTitle="Add light"
            options={[
              {
                label: 'Directional light',
                icon: 'sun',
                onSelect: () => session.addLight('directional')
              },
              {
                label: 'Point light',
                icon: 'lamp',
                onSelect: () => session.addLight('point')
              }
            ]}
          />
        </ActionRow>
        {#if activeLight && animationTracks.some((track) => track.kind === 'light' && track.targetId === activeLight.id)}
          <p class="hint">Edits auto-key when Auto-key is on or this frame is already keyed.</p>
        {/if}
        <div class="light-list">
          {#each lights as light (light.id)}
            <OutlinerRow
              active={activeLight?.id === light.id}
              hidden={!light.enabled}
              lightId={light.id}
              visible={light.enabled}
              visibilityLabel={light.enabled ? `Disable ${light.name}` : `Enable ${light.name}`}
              onToggleVisibility={() => session.setLightEnabled(light.id, !light.enabled)}
              selectLabel={`Select ${light.name}`}
              onSelect={() => session.selectLight(light.id)}
            >
              <span class="object-glyph">
                <Icon name={light.kind === 'directional' ? 'sun' : 'lamp'} size={14} />
              </span>
              <span class="object-name">{light.name}</span>
              <span class="object-kind">{light.kind === 'directional' ? 'Directional' : 'Point'}</span>
            </OutlinerRow>
          {/each}
        </div>
        {#if lights.length === 0}
          <p class="hint">No lights yet.</p>
        {/if}
        {#if activeLight}
          <div class="selected-name-row">
            <InlineNameField
              label="Light name"
              value={activeLight.name}
              onCommit={(value) => session.updateActiveLight({ name: value })}
            />
            <span class="texture-kind">{activeLight.kind === 'directional' ? 'Directional' : 'Point'}</span>
          </div>
          <ColorField
            label="Color"
            value={activeLight.color}
            onChange={(value) => session.updateActiveLight({ color: value })}
          />
          <SliderField
            label="Intensity"
            value={activeLight.intensity}
            min={0}
            max={10}
            step={0.01}
            onChange={(value) => session.updateActiveLight({ intensity: value })}
          />
          <Vector3LengthField
            label="Position"
            values={activeLight.position}
            {lengthUnit}
            stepMeters={0.01}
            onCommit={(value) => session.updateActiveLight({ position: value })}
          />
          {#if activeLight.kind === 'directional'}
            <Vector3Field
              label="Direction"
              values={activeLight.direction}
              step={0.01}
              onCommit={(value) => session.updateActiveLight({ direction: value })}
            />
          {/if}
          <Switch
            label="Cast shadows"
            description="Hard or soft shadow in Lit and baked lighting."
            checked={activeLight.castShadows}
            onChange={(value) => session.updateActiveLight({ castShadows: value })}
          />
          {#if activeLight.castShadows}
            <SliderField
              label="Shadow softness"
              value={activeLight.shadowSoftness}
              min={0}
              max={1}
              step={0.01}
              precision={2}
              onChange={(value) =>
                session.updateActiveLight({ shadowSoftness: value })}
            />
          {/if}
          <ActionRow>
            <ActionButton
              label={session.snapshot.timelineVisible ? 'Timeline shown' : 'Show timeline'}
              icon="rows"
              active={session.snapshot.timelineVisible}
              onActivate={() =>
                session.setTimelineVisible(!session.snapshot.timelineVisible)}
            />
          </ActionRow>
          <DangerAction
            label="Delete light"
            onActivate={() => session.deleteActiveLight()}
          />
        {/if}
        <div class="light-divider"></div>
        <div class="light-subhead">
          <span>Ambient</span>
          <span class="texture-note">{session.snapshot.ambientIntensity.toFixed(2)}</span>
        </div>
        <ColorField
          label="Color"
          value={session.snapshot.ambientColor}
          onChange={(value) => session.setAmbientColor(value)}
        />
        <SliderField
          label="Intensity"
          value={session.snapshot.ambientIntensity}
          min={0}
          max={2}
          step={0.01}
          precision={2}
          onChange={(value) => session.setAmbientIntensity(value)}
        />
        <div class="light-divider"></div>
        <Switch
          label="Ambient occlusion"
          description="Preview crevice shading in Lit and include it in Bake lighting."
          checked={session.snapshot.ambientOcclusion.enabled}
          onChange={(value) => session.setAmbientOcclusion({ enabled: value })}
        />
        {#if session.snapshot.ambientOcclusion.enabled}
          <SliderField
            label="Strength"
            value={session.snapshot.ambientOcclusion.strength}
            min={0}
            max={1}
            step={0.01}
            precision={2}
            onChange={(value) =>
              session.setAmbientOcclusion({ strength: value })}
          />
          <div class="render-field">
            <span>Distance</span>
            <LengthField
              label="AO distance"
              value={session.snapshot.ambientOcclusion.distance}
              {lengthUnit}
              stepMeters={0.1}
              min={0.01}
              max={20}
              onCommit={(value) =>
                session.setAmbientOcclusion({ distance: value })}
            />
          </div>
          <div class="render-field">
            <span>Bias</span>
            <LengthField
              label="AO bias"
              value={session.snapshot.ambientOcclusion.bias}
              {lengthUnit}
              stepMeters={0.001}
              min={0}
              max={0.2}
              onCommit={(value) =>
                session.setAmbientOcclusion({ bias: value })}
            />
          </div>
          <SelectField
            label="Samples"
            value={String(session.snapshot.ambientOcclusion.samples)}
            options={[
              { value: '8', label: '8 rays' },
              { value: '16', label: '16 rays' },
              { value: '32', label: '32 rays' }
            ]}
            onChange={(value) =>
              session.setAmbientOcclusion({ samples: Number(value) })}
          />

        {/if}
        <div class="light-divider"></div>
        <div class="light-bake">
          <span class="light-bake-title">Bake lighting</span>
          <span class="texture-note">
            {activeNode ? activeNode.name : 'Select an object first.'}
          </span>
          <span class="texture-note">
            Direct light, shadows, and AO · overlapping UVs use a bake copy.
          </span>
          {#if subdivisionLevel}
            <span class="texture-note">
              Source: evaluated result at level {subdivisionLevel}.
            </span>
          {/if}
          <ActionButton
            label={session.snapshot.bakeBusy ? 'Baking…' : 'Bake lighting'}
            icon="lit"
            disabled={activeNode === null || activeIsRig || session.snapshot.bakeBusy}
            onActivate={() => void session.bakeLighting()}
          />
        </div>
      </div>
    </InspectorSection>
{/snippet}

    {#snippet applyTransformsAction()}
      <ActionRow align="end">
        <ActionButton
          label="Apply transforms"
          icon="merge"
          disabled={!session.snapshot.canApplyTransforms}
          onActivate={() => session.applyAllTransforms()}
        />
      </ActionRow>
      {#if session.snapshot.applyTransformsBlockedReason}
        <p class="hint">{session.snapshot.applyTransformsBlockedReason}</p>
      {:else}
        <p class="hint">
          Bakes position, rotation, and scale into mesh and shape keys.
        </p>
      {/if}
    {/snippet}

    {#snippet meshSection()}
<InspectorSection
      title="Mesh"
      meta={meshMeta}
      open={sections.mesh}
      onToggle={(open) => setSection('mesh', open)}
    >
      {#if activeGroupId !== null}
        <p class="empty-state">
          {activeGroup?.sourceGroupId
            ? 'Instance transform only. Edit the source group to change its children.'
            : 'Group transform only. Select a child object to edit its mesh.'}
        </p>
      {:else}
      <dl class="stats">
        <div>
          <dt>Vertices</dt>
          <dd class="text-mono">{counts.vertices}</dd>
        </div>
        <div>
          <dt>Edges</dt>
          <dd class="text-mono">{counts.edges}</dd>
        </div>
        <div>
          <dt>Faces</dt>
          <dd class="text-mono">{counts.faces}</dd>
        </div>
        <div>
          <dt>Triangles</dt>
          <dd class="text-mono">{counts.triangles}</dd>
        </div>
      </dl>
      <Switch
        label="Two-sided"
        description="Render backfaces for cards and planes."
        checked={activeNode?.doubleSided ?? false}
        onChange={(value) => session.setActiveNodeDoubleSided(value)}
      />
      <Switch
        label="Smooth shading"
        description="Interpolate normals; off is faceted."
        checked={activeNode?.surfaceShading === 'smooth'}
        onChange={(value) =>
          session.setActiveNodeSurfaceShading(value ? 'smooth' : 'flat')}
      />
      {/if}
    </InspectorSection>
{/snippet}

    {#snippet selectionSection()}
<InspectorSection
      title="Selection"
      meta={selectionMeta}
      open={sections.selection}
      onToggle={(open) => setSection('selection', open)}
    >
      {#if session.snapshot.workspace === 'paint'}
        <div class="selection-summary">
          <span class="selection-badge">
            {paintSelection.active ? paintSelection.selectedFaces : 'S'}
          </span>
          <div class="selection-summary-text">
            <p class="selection-title">
              {paintSelection.active
                ? `${paintSelection.selectedFaces} face${paintSelection.selectedFaces === 1 ? '' : 's'} selected`
                : 'No paint selection'}
            </p>
            <p class="selection-subtitle">
              {paintSelection.active
                ? `${Math.round(paintSelection.coveragePercent)}% of the active UV area`
                : 'No texels selected.'}
            </p>
          </div>
        </div>
        {#if paintSelection.active}
          <ActionRow>
            <ActionButton
              label="Invert selection"
              onActivate={() => session.invertPaintSelection()}
            />
            <ActionButton
              label="Frame selection"
              icon="frame"
              onActivate={() => session.framePaintSelection()}
            />
          </ActionRow>
        {:else}
          <p class="hint">Choose a selection mode in the Selection Bar.</p>
        {/if}
        {#if modifierDomainSummary}
          <p class="hint">{modifierDomainSummary}</p>
        {/if}
      {:else if activeGroupId !== null}
        <div class="selection-summary">
          <span class="selection-badge">G</span>
          <div class="selection-summary-text">
            <p class="selection-title">Group selected</p>
            <p class="selection-subtitle">Object transform only</p>
          </div>
        </div>

      {:else if modifiersActive}
        <div class="selection-summary">
          <span class="selection-badge">{selectionCount > 0 ? selectionCount : 'M'}</span>
          <div class="selection-summary-text">
            <p class="selection-title">
              {selectionCount > 0 ? `${selectionCount} ${modePlural} selected` : 'Modifiers active'}
            </p>
            <p class="selection-subtitle">
              {modifierDomainSummary ??
                (session.snapshot.subdivisionResultView
                  ? 'Showing shaded result'
                  : 'Editing the base mesh')}
            </p>
          </div>
        </div>

      {:else if activeNodeId === null}
        <p class="empty-state">
          Scene is empty. Add a primitive above.
        </p>
      {:else if selectionCount === 0}
        <p class="empty-state">
          No {modeLabel.toLowerCase()} selected.
        </p>
      {:else}
        <div class="selection-summary">
          <span class="selection-badge">{selectionCount}</span>
          <div class="selection-summary-text">
            <p class="selection-title">{selectionTitle}</p>
            <p class="selection-subtitle">{selectionSubtitle}</p>
          </div>
        </div>
      {/if}

      {#if canEdit3d && session.snapshot.selectionMode === 'vertex' && selectionCount === 1 && selectedPosition}
        <div class="selection-block">
          <span class="selection-group-label">Position (object)</span>
          <Vector3LengthField
            label="Position"
            values={selectedPosition}
            {lengthUnit}
            stepMeters={0.01}
            onCommit={(position) => session.setSelectedVertexPosition(position)}
          />
          <div class="axis-lock" role="group" aria-label="Vertex move axis lock">
            <span class="axis-lock-label">Move axis</span>
            {#each ['x', 'y', 'z'] as const as axis (axis)}
              <button
                type="button"
                class="axis-chip axis-chip--{axis}"
                class:is-active={session.snapshot.axisLock === axis}
                aria-pressed={session.snapshot.axisLock === axis}
                onclick={() => toggleAxis(axis)}
              >
                {axis.toUpperCase()}
              </button>
            {/each}
          </div>
        </div>

      {/if}

    </InspectorSection>
{/snippet}


    {#snippet topologySection()}
<InspectorSection
      title="Topology"
      meta={selectionCount > 0 ? `${modeLabel} · ${selectionCount}` : modeLabel}
      open={sections.topology}
      onToggle={(open) => setSection('topology', open)}
    >
      {#if activeNodeId === null}
        <p class="empty-state">Select a mesh object to edit its topology.</p>
      {:else if selectionCount === 0}
        <p class="hint">Select components in the viewport.</p>
        <ActionRow>
          <ActionButton
            label="Subdivide all edges"
            icon="subdivide"
            onActivate={() => (subdivideOpen = true)}
          />
        </ActionRow>
      {:else}
        {#if session.snapshot.selectionMode === 'vertex'}
          <div class="selection-group">
            <span class="selection-group-label">Vertices</span>
            <ActionRow>
              {#if selectionCount >= 2}
                <ActionButton
                  label="Merge"
                  icon="merge"
                  onActivate={() => session.mergeSelectedVertices()}
                />
              {/if}
              <ActionButton
                label="Dissolve"
                icon="dissolve"
                onActivate={() => session.dissolveSelection()}
              />
              <ActionButton
                label="Subdivide"
                icon="subdivide"
                onActivate={() => (subdivideOpen = true)}
              />
            </ActionRow>
          </div>
        {:else if session.snapshot.selectionMode === 'face'}
          <div class="selection-group">
            <span class="selection-group-label">Faces</span>
            <ActionRow>
              {#if selectionCount >= 2}
                <ActionButton
                  label="Dissolve"
                  icon="dissolve"
                  onActivate={() => session.dissolveSelection()}
                />
              {/if}
              <ActionButton
                label="Subdivide"
                icon="subdivide"
                onActivate={() => (subdivideOpen = true)}
              />
            </ActionRow>
          </div>
        {:else if session.snapshot.selectionMode === 'edge'}
          <div class="selection-group">
            <span class="selection-group-label">Edges</span>
            <ActionRow>
              {#if session.snapshot.selectedBoundaryEdges > 0}
                <ActionButton
                  label="Fill"
                  icon="face-fill"
                  onActivate={() => session.fillSelectedBoundaryLoops()}
                />
                <ActionButton
                  label="Grid Fill"
                  icon="grid"
                  onActivate={() => session.gridFillSelectedBoundaryLoop()}
                />
                <ActionButton
                  label="Tri Fill"
                  icon="triangulate"
                  onActivate={() => session.triangulateSelectedBoundaryLoops()}
                />
              {/if}
              {#if session.snapshot.selectedBoundaryEdges > 1}
                <ActionButton
                  label="Bridge"
                  icon="bridge"
                  onActivate={() => session.bridgeSelectedEdges()}
                />
              {/if}
              <ActionButton
                label="Loop Slide"
                icon="loop-slide"
                disabled={!session.snapshot.loopSlideAvailable}
                onActivate={() => session.armAction('loop-slide')}
              />
              <ActionButton
                label="Dissolve"
                icon="dissolve"
                onActivate={() => session.dissolveSelection()}
              />
              <ActionButton
                label="Subdivide"
                icon="subdivide"
                onActivate={() => (subdivideOpen = true)}
              />
            </ActionRow>
          </div>

          {#if selectionCount === 1}
            <div class="selection-group">
              <span class="selection-group-label">Bevel options</span>
              <div class="bevel-fields">
                <label class="bevel-field">
                  <span>Segments</span>
                  <NumberField
                    label="Bevel segments"
                    value={session.snapshot.bevelSegments}
                    step={1}
                    precision={0}
                    min={1}
                    max={16}
                    framed
                    onCommit={(value) => session.setBevelSegments(value)}
                  />
                </label>
                <label class="bevel-field">
                  <span>Profile</span>
                  <NumberField
                    label="Bevel profile"
                    value={session.snapshot.bevelProfile}
                    step={0.05}
                    precision={2}
                    min={0}
                    max={1}
                    framed
                    onCommit={(value) => session.setBevelProfile(value)}
                  />
                </label>
              </div>
            </div>
          {/if}

        {/if}

        <DangerAction
          label={`Delete ${selectionCount === 1 ? modeLabel.toLowerCase() : modePlural}`}
          onActivate={() => session.deleteSelection()}
        />
      {/if}
    </InspectorSection>
{/snippet}

      {#snippet brushSection()}
<InspectorSection
        title="Brush"
        meta={paintToolLabel}
        open={sections.brush}
        onToggle={(open) => setSection('brush', open)}
      >
        <div class="module-body brush-body">
          {#if paintTool === 'fill'}
            <p class="hint">Fill uses the current color and alpha.</p>
          {:else}
            {#if paintTool === 'clone'}
              <div class="brush-group">
                <span class="brush-group-title">Mode</span>
                {#if paintCloneSource}
                  <p class="hint">
                    Source U {(paintCloneSource.u * 100).toFixed(1)}% · V {(paintCloneSource.v * 100).toFixed(1)}%. Alt-click resets.
                  </p>
                  <ActionButton
                    label="Clear source"
                    onActivate={() => session.clearPaintCloneSource()}
                  />
                {:else}
                  <p class="hint">Click a source in the texture or 3D viewport.</p>
                {/if}
              </div>
            {:else if paintTool === 'gradient'}
              <div class="brush-group">
                <span class="brush-group-title">Mode</span>
                <SelectField
                  label="Gradient"
                  value={session.snapshot.paintGradient}
                  options={[
                    { value: 'linear', label: 'Linear' },
                    { value: 'radial', label: 'Radial' }
                  ]}
                  onChange={(value) =>
                    session.setPaintGradient(value as 'linear' | 'radial')}
                />
              </div>
            {:else if paintTool === 'rectangle' || paintTool === 'ellipse'}
              <div class="brush-group">
                <span class="brush-group-title">Mode</span>
                <ActionButton
                  label={session.snapshot.paintShapeFilled ? 'Filled shape' : 'Outline shape'}
                  icon="rectangle"
                  active={session.snapshot.paintShapeFilled}
                  onActivate={() =>
                    session.setPaintShapeFilled(!session.snapshot.paintShapeFilled)}
                />
              </div>
            {/if}

            {#if brushHasCharacter}
              <div class="brush-group">
                <span class="brush-group-title">Brush</span>
                <SelectField
                  label="Brush preset"
                  value={session.snapshot.paintPreset ?? ''}
                  options={brushOptions}
                  onChange={(value) => {
                    if (value === '') {
                      session.clearPaintBrushPreset();
                    } else {
                      session.applyBrushPreset(value);
                    }
                  }}
                />
                <ActionRow>
                  <ActionButton
                    label="Edit brush…"
                    icon="brush"
                    onActivate={() => (brushStudioOpen = true)}
                  />
                </ActionRow>
                <SliderNumberField
                  label="Size"
                  value={session.snapshot.uvBrushSize}
                  min={1}
                  max={512}
                  step={1}
                  precision={0}
                  unit="texels"
                  onChange={(value) => session.setUvBrushSize(value)}
                />
                <SliderField
                  label="Opacity"
                  value={session.snapshot.uvBrushOpacity}
                  percent
                  onChange={(value) => session.setUvBrushOpacity(value)}
                />
                <SliderField
                  label="Hardness"
                  value={session.snapshot.paintHardness}
                  percent
                  onChange={(value) => session.setPaintHardness(value)}
                />
                {#if brushShowsSmoothing}
                  <SliderField
                    label="Smoothing"
                    value={session.snapshot.paintSmoothing}
                    min={0}
                    max={0.96}
                    step={0.01}
                    precision={2}
                    onChange={(value) => session.setPaintSmoothing(value)}
                  />
                {/if}
              </div>
            {:else}
              <div class="brush-group">
                <span class="brush-group-title">Paint</span>
                <SliderField
                  label="Opacity"
                  value={session.snapshot.uvBrushOpacity}
                  percent
                  onChange={(value) => session.setUvBrushOpacity(value)}
                />
              </div>
            {/if}
          {/if}
        </div>
      </InspectorSection>
{/snippet}

    {#snippet transformSection()}
<InspectorSection
      title="Transform"
      meta={transformMeta}
      open={sections.transform}
      onToggle={(open) => setSection('transform', open)}
    >
      <div id="transform-body" class="module-body">
        {#if session.snapshot.workspace === 'animation' && activeTransform && !activeReference}
          <div class="transform-key-row">
            <div class="transform-key-copy">
              <span class="kicker">Transform key</span>
              <span class="sub">
                {#if activeTransformKey}
                  Keyed at frame {currentAnimationFrame} ·
                  {channelLabel(
                    activeTransformKey.channels ?? TRANSFORM_CHANNELS
                  )}
                {:else if activeTransformTrack?.hasTrack}
                  No key at frame {currentAnimationFrame}
                {:else}
                  No transform track
                {/if}
              </span>
            </div>
            <ActionRow>
              <ActionButton
                label={activeTransformHasKey ? 'Update key' : 'Key transform'}
                icon="plus"
                variant="primary"
                disabled={meshPoseEditing || shapeEditingId !== null}
                onActivate={keyTransform}
              />
              <ActionButton
                label="Delete key"
                icon="trash"
                variant="danger"
                disabled={!activeTransformHasKey || meshPoseEditing}
                onActivate={deleteTransformKey}
              />
            </ActionRow>
          </div>
          <p class="hint">
            Keys {channelLabel(keyingChannels).toLowerCase()} at the current frame.
          </p>
        {/if}
        {#if activeNodeId !== null}
          <div class="transform-spaces">
            <div class="space-row">
              <span class="space-label">Values</span>
              <SegmentedControl
                label="Transform values space"
                options={valueSpaceOptions}
                value={transformValueSpace}
                variant="workspace"
                onSelect={(id) =>
                  session.setTransformValueSpace(id === 'global' ? 'global' : 'local')}
              />
            </div>
            <div class="space-row">
              <span class="space-label">Gizmo</span>
              <SegmentedControl
                label="Gizmo axis orientation"
                options={gizmoOrientationOptions}
                value={gizmoOrientation}
                variant="workspace"
                onSelect={(id) =>
                  session.setTransformOrientation(id === 'local' ? 'local' : 'global')}
              />
            </div>
            {#if selectionCount > 0}
              <div class="space-row">
                <span class="space-label">Pivot</span>
                <SegmentedControl
                  label="Transform pivot"
                  options={transformPivotOptions}
                  value={transformPivotMode}
                  variant="workspace"
                  onSelect={(id) =>
                    session.setTransformPivotMode(id as TransformPivotMode)}
                />
              </div>
              {#if transformPivotMode === 'custom'}
                <div class="custom-pivot-block">
                  {#if customTransformPivot}
                    <Vector3LengthField
                      label="Custom pivot"
                      values={customTransformPivot}
                      {lengthUnit}
                      stepMeters={0.01}
                      onCommit={(value) =>
                        session.setCustomTransformPivot(value)}
                    />
                  {:else}
                    <p class="hint">
                      No custom pivot is set for this object. Select a vertex, then
                      use From selection; transforms use the selection median
                      until a point is stored.
                    </p>
                  {/if}
                  <ActionRow>
                    <ActionButton
                      label="From selection"
                      onActivate={() =>
                        session.setCustomTransformPivotFromSelection()}
                    />
                  </ActionRow>
                  <p class="hint">
                    Node-local point. Select one vertex for an exact joint, then
                    rotate or scale the limb around it.
                  </p>
                </div>
              {/if}
              <div class="proportional-block">
                <Switch
                  label="Proportional"
                  description="Unselected vertices within the radius follow the transform."
                  checked={proportionalEditing}
                  onChange={(value) => session.setProportionalEditing(value)}
                />
                {#if proportionalEditing}
                  <div class="space-row">
                    <span class="space-label">Radius</span>
                    <LengthField
                      label="Proportional radius"
                      value={session.snapshot.proportionalRadius}
                      {lengthUnit}
                      stepMeters={0.05}
                      min={0.001}
                      max={1000}
                      framed
                      onCommit={(value) =>
                        session.setProportionalRadius(value)}
                    />
                  </div>
                  <div class="space-row">
                    <span class="space-label">Falloff</span>
                    <SegmentedControl
                      label="Proportional falloff"
                      options={proportionalFalloffOptions}
                      value={proportionalFalloff}
                      variant="workspace"
                      onSelect={(id) =>
                        session.setProportionalFalloff(
                          id as ProportionalFalloff
                        )}
                    />
                  </div>
                  <Switch
                    label="Connected only"
                    description="Follow mesh edges; nearby disconnected parts stay still."
                    checked={session.snapshot.proportionalConnectedOnly}
                    onChange={(value) =>
                      session.setProportionalConnectedOnly(value)}
                  />
                {/if}
              </div>
            {/if}
          </div>
        {/if}
        {#if activeTransform}
          <div class="transform-stack">
            <Vector3LengthField
              label="Position"
              values={displayTransform?.position ?? activeTransform.position}
              {lengthUnit}
              stepMeters={0.01}
              onCommit={commitPosition}
            />
            <Vector3Field
              label="Rotation"
              values={rotationDegrees()}
              step={1}
              precision={1}
              unit="°"
              onCommit={commitRotation}
            />
            <Vector3Field
              label={useGlobalOrientation ? 'Scale (local)' : 'Scale'}
              values={activeTransform.scale}
              step={0.05}
              precision={3}
              min={0.001}
              onCommit={commitScale}
            />
            {#if activeDimensions}
              <Vector3Readout
                label="Dimensions"
                values={activeDimensions}
                {lengthUnit}
              />
            {/if}
          </div>
          {#if activeNodeId !== null && !activeIsRig && session.snapshot.workspace !== 'animation'}
            {@render applyTransformsAction()}
            {#if activeNode && !activeNode.reference}
              <div class="origin-block">
                <p class="origin-label">Set origin</p>
                <ActionRow>
                  <ActionButton
                    label="Bottom"
                    onActivate={() => session.setOrigin('bounds-bottom')}
                  />
                  <ActionButton
                    label="Center"
                    onActivate={() => session.setOrigin('bounds-center')}
                  />
                  <ActionButton
                    label="Selection"
                    disabled={selectedElements.length === 0}
                    onActivate={() => session.setOrigin('selection')}
                  />
                </ActionRow>
                <p class="hint">
                  Moves the local origin without moving geometry. Linked copies
                  share the origin.
                </p>
              </div>
            {/if}
          {/if}
        {:else}
          <p class="empty-state">No active object to transform.</p>
        {/if}
      </div>
    </InspectorSection>
{/snippet}

    {#snippet modifiersSection()}
<InspectorSection
        title="Modifiers"
        meta={modifiersMeta}
        open={sections.modifiers}
        onToggle={(open) => setSection('modifiers', open)}
      >
        <div id="modifiers-body" class="module-body">
        {#if activeNodeId === null}
          <p class="empty-state">Select a mesh object to edit its modifier stack.</p>
        {:else}
          <CreateRow
            label="Modifier type"
            value={modifierKind}
            options={modifierOptions}
            onChange={(value) => (modifierKind = value as ModifierKind)}
            onAdd={() => session.addModifier(modifierKind)}
          />

          {#if modifierError}
            <p class="modifier-error">{modifierError}</p>
          {/if}

          {#if modifiers.length > 0}
            <div class="modifier-list">
              {#each modifiers as modifier, index (modifier.id)}
                <div
                  class="modifier-card"
                  class:is-disabled={!modifier.enabled}
                >
                  <div class="modifier-head">
                    <button
                      type="button"
                      class="modifier-enabled"
                      class:is-active={modifier.enabled}
                      aria-pressed={modifier.enabled}
                      onclick={() => session.toggleModifier(modifier.id)}
                    >
                      <span class="modifier-dot" aria-hidden="true"></span>
                      {modifier.enabled ? 'On' : 'Off'}
                    </button>
                    <span class="modifier-name">
                      {MODIFIER_LABELS[modifier.type]}
                    </span>
                    <span class="modifier-index text-mono">
                      {index + 1}
                    </span>
                    <span class="modifier-actions">
                      <IconButton
                        label="Move modifier up"
                        icon="chevron-up"
                        tooltip="Move modifier up"
                        disabled={index === 0}
                        onActivate={() => session.moveModifier(modifier.id, -1)}
                      />
                      <IconButton
                        label="Move modifier down"
                        icon="chevron-down"
                        tooltip="Move modifier down"
                        disabled={index === modifiers.length - 1}
                        onActivate={() => session.moveModifier(modifier.id, 1)}
                      />
                    </span>
                  </div>

                  <div class="modifier-controls">
                    {#if modifier.type === 'mirror'}
                      <label class="modifier-field">
                        <span>Axis</span>
                        <select
                          value={modifier.axis}
                          aria-label="Mirror axis"
                          onchange={(event) =>
                            updateModifierAxis(modifier.id, event)}
                        >
                          <option value="x">X</option>
                          <option value="y">Y</option>
                          <option value="z">Z</option>
                        </select>
                      </label>
                      <div class="modifier-switch">
                        <Switch
                          label="Flip side"
                          description="Keep the negative local side."
                          checked={modifier.flip}
                          onChange={(value) =>
                            updateModifierFlag(modifier.id, 'flip', value)}
                        />
                      </div>
                      <div class="modifier-switch">
                        <Switch
                          label="Clip"
                          description="Remove geometry beyond the plane before reflecting."
                          checked={modifier.clip}
                          onChange={(value) =>
                            updateModifierFlag(modifier.id, 'clip', value)}
                        />
                      </div>
                      <div class="modifier-switch">
                        <Switch
                          label="Merge seam"
                          description="Snap near-plane vertices into one seam."
                          checked={modifier.merge}
                          onChange={(value) =>
                            updateModifierFlag(modifier.id, 'merge', value)}
                        />
                      </div>
                      <label class="modifier-field">
                        <span>Merge threshold</span>
                        <LengthField
                          value={modifier.mergeThreshold}
                          label="Mirror merge threshold"
                          {lengthUnit}
                          stepMeters={0.001}
                          min={0.000001}
                          max={10}
                          framed
                          onCommit={(value) =>
                            updateModifierNumber(
                              modifier.id,
                              'mergeThreshold',
                              value
                            )}
                        />
                      </label>
                      <div class="modifier-switch">
                        <Switch
                          label="Mirror U"
                          description="Mirror the reflected texture coordinate."
                          checked={modifier.mirrorUv}
                          onChange={(value) =>
                            updateModifierFlag(modifier.id, 'mirrorUv', value)}
                        />
                      </div>
                    {:else if modifier.type === 'grid-array'}
                      <label class="modifier-field">
                        <span>X count</span>
                        <NumberField
                          value={modifier.countX}
                          label="Grid array X count"
                          step={1}
                          precision={0}
                          min={1}
                          max={64}
                          framed
                          onCommit={(value) =>
                            updateModifierNumber(modifier.id, 'countX', value)}
                        />
                      </label>
                      <label class="modifier-field">
                        <span>Y count</span>
                        <NumberField
                          value={modifier.countY}
                          label="Grid array Y count"
                          step={1}
                          precision={0}
                          min={1}
                          max={64}
                          framed
                          onCommit={(value) =>
                            updateModifierNumber(modifier.id, 'countY', value)}
                        />
                      </label>
                      <label class="modifier-field">
                        <span>X spacing</span>
                        <LengthField
                          value={modifier.spacingX}
                          label="Grid array X spacing"
                          {lengthUnit}
                          stepMeters={0.1}
                          framed
                          onCommit={(value) =>
                            updateModifierNumber(modifier.id, 'spacingX', value)}
                        />
                      </label>
                      <label class="modifier-field">
                        <span>Y spacing</span>
                        <LengthField
                          value={modifier.spacingY}
                          label="Grid array Y spacing"
                          {lengthUnit}
                          stepMeters={0.1}
                          framed
                          onCommit={(value) =>
                            updateModifierNumber(modifier.id, 'spacingY', value)}
                        />
                      </label>
                    {:else if modifier.type === 'radial-array'}
                      <label class="modifier-field">
                        <span>Axis</span>
                        <select
                          value={modifier.axis}
                          aria-label="Radial axis"
                          onchange={(event) =>
                            updateModifierAxis(modifier.id, event)}
                        >
                          <option value="x">X</option>
                          <option value="y">Y</option>
                          <option value="z">Z</option>
                        </select>
                      </label>
                      <label class="modifier-field">
                        <span>Count</span>
                        <NumberField
                          value={modifier.count}
                          label="Radial array count"
                          step={1}
                          precision={0}
                          min={1}
                          max={128}
                          framed
                          onCommit={(value) =>
                            updateModifierNumber(modifier.id, 'count', value)}
                        />
                      </label>
                    {:else if modifier.type === 'deform'}
                      <label class="modifier-field">
                        <span>Mode</span>
                        <select
                          value={modifier.mode}
                          aria-label="Deform mode"
                          onchange={(event) => {
                            const mode = event.currentTarget.value as
                              | 'bend'
                              | 'twist'
                              | 'taper';
                            session.updateModifier(modifier.id, {
                              mode,
                              amount: mode === 'taper' ? 0.5 : 30
                            });
                          }}
                        >
                          <option value="twist">Twist</option>
                          <option value="bend">Bend</option>
                          <option value="taper">Taper</option>
                        </select>
                      </label>
                      <label class="modifier-field">
                        <span>{modifier.mode === 'bend' ? 'Plane axis' : 'Axis'}</span>
                        <select
                          value={modifier.axis}
                          aria-label="Deform axis"
                          onchange={(event) =>
                            updateModifierAxis(modifier.id, event)}
                        >
                          <option value="x">X</option>
                          <option value="y">Y</option>
                          <option value="z">Z</option>
                        </select>
                      </label>
                      <label class="modifier-field">
                        <span>{modifier.mode === 'taper' ? 'End scale' : 'Angle'}</span>
                        <NumberField
                          value={modifier.amount}
                          label={modifier.mode === 'taper'
                            ? 'Deform taper end scale'
                            : 'Deform angle in degrees'}
                          step={modifier.mode === 'taper' ? 0.05 : 1}
                          precision={modifier.mode === 'taper' ? 2 : 1}
                          min={modifier.mode === 'taper' ? 0.05 : -720}
                          max={modifier.mode === 'taper' ? 10 : 720}
                          framed
                          onCommit={(value) =>
                            updateModifierNumber(modifier.id, 'amount', value)}
                        />
                      </label>
                    {:else if modifier.type === 'noise-displace'}
                      <label class="modifier-field">
                        <span>Strength</span>
                        <LengthField
                          value={modifier.strength}
                          label="Noise displacement strength"
                          {lengthUnit}
                          stepMeters={0.01}
                          min={-100}
                          max={100}
                          framed
                          onCommit={(value) =>
                            updateModifierNumber(modifier.id, 'strength', value)}
                        />
                      </label>
                      <label class="modifier-field">
                        <span>Frequency</span>
                        <NumberField
                          value={modifier.frequency}
                          label="Noise displacement frequency"
                          step={0.05}
                          precision={2}
                          min={0.001}
                          max={100}
                          unit="1/m"
                          framed
                          onCommit={(value) =>
                            updateModifierNumber(modifier.id, 'frequency', value)}
                        />
                      </label>
                      <label class="modifier-field">
                        <span>Evolution</span>
                        <NumberField
                          value={modifier.evolution}
                          label="Noise displacement evolution"
                          step={0.05}
                          precision={2}
                          min={-10000}
                          max={10000}
                          framed
                          onCommit={(value) =>
                            updateModifierNumber(modifier.id, 'evolution', value)}
                        />
                      </label>
                      <label class="modifier-field">
                        <span>Seed</span>
                        <NumberField
                          value={modifier.seed}
                          label="Noise displacement seed"
                          step={1}
                          precision={0}
                          framed
                          onCommit={(value) =>
                            updateModifierNumber(modifier.id, 'seed', value)}
                        />
                      </label>
                    {:else if modifier.type === 'wave'}
                      <label class="modifier-field">
                        <span>Along axis</span>
                        <select
                          value={modifier.axis}
                          aria-label="Wave travel axis"
                          onchange={(event) =>
                            updateModifierAxis(modifier.id, event)}
                        >
                          <option value="x">X</option>
                          <option value="y">Y</option>
                          <option value="z">Z</option>
                        </select>
                      </label>
                      <label class="modifier-field">
                        <span>Displace axis</span>
                        <select
                          value={modifier.direction}
                          aria-label="Wave displacement axis"
                          onchange={(event) =>
                            session.updateModifier(modifier.id, {
                              direction: event.currentTarget.value as ModifierAxis
                            })}
                        >
                          <option value="x">X</option>
                          <option value="y">Y</option>
                          <option value="z">Z</option>
                        </select>
                      </label>
                      <label class="modifier-field">
                        <span>Amplitude</span>
                        <LengthField
                          value={modifier.amplitude}
                          label="Wave amplitude"
                          {lengthUnit}
                          stepMeters={0.01}
                          min={-100}
                          max={100}
                          framed
                          onCommit={(value) =>
                            updateModifierNumber(modifier.id, 'amplitude', value)}
                        />
                      </label>
                      <label class="modifier-field">
                        <span>Wavelength</span>
                        <LengthField
                          value={modifier.wavelength}
                          label="Wave wavelength"
                          {lengthUnit}
                          stepMeters={0.05}
                          min={0.001}
                          max={1000}
                          framed
                          onCommit={(value) =>
                            updateModifierNumber(modifier.id, 'wavelength', value)}
                        />
                      </label>
                      <label class="modifier-field">
                        <span>Speed</span>
                        <NumberField
                          value={modifier.speed}
                          label="Wave speed"
                          step={0.05}
                          precision={2}
                          min={-100}
                          max={100}
                          unit="Hz"
                          framed
                          onCommit={(value) =>
                            updateModifierNumber(modifier.id, 'speed', value)}
                        />
                      </label>
                      <label class="modifier-field">
                        <span>Phase</span>
                        <NumberField
                          value={modifier.phase}
                          label="Wave phase"
                          step={0.05}
                          precision={2}
                          min={-10000}
                          max={10000}
                          unit="cycles"
                          framed
                          onCommit={(value) =>
                            updateModifierNumber(modifier.id, 'phase', value)}
                        />
                      </label>
                      <label class="modifier-field">
                        <span>Root falloff</span>
                        <NumberField
                          value={modifier.falloff}
                          label="Wave root falloff"
                          step={0.05}
                          precision={2}
                          min={0}
                          max={1}
                          framed
                          onCommit={(value) =>
                            updateModifierNumber(modifier.id, 'falloff', value)}
                        />
                      </label>
                      <label class="modifier-field">
                        <span>Seed</span>
                        <NumberField
                          value={modifier.seed}
                          label="Wave seed"
                          step={1}
                          precision={0}
                          framed
                          onCommit={(value) =>
                            updateModifierNumber(modifier.id, 'seed', value)}
                        />
                      </label>
                    {:else if modifier.type === 'weld'}
                      <label class="modifier-field">
                        <span>Threshold</span>
                        <LengthField
                          value={modifier.threshold}
                          label="Weld distance threshold"
                          {lengthUnit}
                          stepMeters={0.001}
                          min={0.00001}
                          max={10}
                          framed
                          onCommit={(value) =>
                            updateModifierNumber(modifier.id, 'threshold', value)}
                        />
                      </label>
                    {:else if modifier.type === 'outline'}
                      <label class="modifier-field">
                        <span>Units</span>
                        <select
                          value={modifier.units}
                          aria-label="Outline units"
                          onchange={(event) =>
                            updateOutlineUnits(modifier.id, event)}
                        >
                          <option value="screen">Screen</option>
                          <option value="world">World</option>
                        </select>
                      </label>
                      <label class="modifier-field">
                        <span>{modifier.units === 'screen' ? 'Width' : 'Thickness'}</span>
                        {#if modifier.units === 'world'}
                          <LengthField
                            value={modifier.thickness}
                            label="Outline thickness"
                            {lengthUnit}
                            stepMeters={0.005}
                            min={0.001}
                            max={1}
                            framed
                            onCommit={(value) =>
                              updateModifierNumber(modifier.id, 'thickness', value)}
                          />
                        {:else}
                          <NumberField
                            value={modifier.thickness}
                            label="Outline width in pixels"
                            step={0.5}
                            precision={1}
                            min={0.5}
                            max={24}
                            framed
                            onCommit={(value) =>
                              updateModifierNumber(modifier.id, 'thickness', value)}
                          />
                        {/if}
                      </label>
                      <div class="modifier-switch">
                        <ColorField
                          label="Color"
                          value={modifier.color}
                          onChange={(value) =>
                            updateModifierColor(modifier.id, value)}
                        />
                      </div>
                    {:else if modifier.type === 'subdivision'}
                      <label class="modifier-field">
                        <span>Levels</span>
                        <NumberField
                          value={modifier.levels}
                          label="Subdivision levels"
                          step={1}
                          precision={0}
                          min={1}
                          max={2}
                          framed
                          onCommit={(value) =>
                            updateModifierNumber(modifier.id, 'levels', value)}
                        />
                      </label>
                      <Switch
                        label="Show shaded result"
                        description="Off edits the pre-subdivision cage with a ghost preview."
                        checked={session.snapshot.subdivisionResultView}
                        onChange={(value) =>
                          session.setSubdivisionResultView(value)}
                      />
                    {:else if modifier.type === 'solidify'}
                      <label class="modifier-field">
                        <span>Thickness</span>
                        <LengthField
                          value={modifier.thickness}
                          label="Solidify thickness"
                          {lengthUnit}
                          stepMeters={0.01}
                          min={0.0001}
                          max={10}
                          framed
                          onCommit={(value) =>
                            updateModifierNumber(modifier.id, 'thickness', value)}
                        />
                      </label>
                      <label class="modifier-field">
                        <span>Offset</span>
                        <NumberField
                          value={modifier.offset}
                          label="Solidify offset"
                          step={0.05}
                          precision={2}
                          min={-1}
                          max={1}
                          framed
                          onCommit={(value) =>
                            updateModifierNumber(modifier.id, 'offset', value)}
                        />
                      </label>
                    {/if}
                  </div>
                  {#if MODIFIER_DEFINITIONS[modifier.type].category === 'geometry'}
                    <ActionRow align="end">
                      <span
                        class="modifier-apply"
                        title={hasEarlierGeometry(index)
                          ? 'Applies this and earlier enabled geometry modifiers so the remaining stack is unchanged.'
                          : 'Bake this modifier into the editable base mesh.'}
                      >
                        <ActionButton
                          label={hasEarlierGeometry(index)
                            ? 'Apply through'
                            : 'Apply modifier'}
                          icon="merge"
                          disabled={!modifier.enabled || !session.snapshot.canApplyModifiers}
                          onActivate={() => session.applyModifier(modifier.id)}
                        />
                      </span>
                    </ActionRow>
                  {/if}
                  <DangerAction
                    label="Remove modifier"
                    onActivate={() => session.removeModifier(modifier.id)}
                  />
                </div>
              {/each}
            </div>
          {/if}

          {#if modifiers.length > 0}
            <ActionRow align="end">
              <ActionButton
                label="Apply all"
                icon="merge"
                disabled={!session.snapshot.canApplyModifiers}
                onActivate={() => session.applyModifierStack()}
              />
            </ActionRow>
            {#if session.snapshot.modifierApplyBlockedReason}
              <p class="hint">{session.snapshot.modifierApplyBlockedReason}</p>
            {/if}
          {/if}


        {/if}
        </div>
            </InspectorSection>
{/snippet}

    {#snippet textureSection()}
<InspectorSection
      title="Texture"
      meta={textureMeta}
      open={sections.texture}
      onToggle={(open) => setSection('texture', open)}
    >
      <div class="module-body">
        <input
          bind:this={textureImportInput}
          class="visually-hidden"
          type="file"
          accept="image/*"
          aria-label="Import image as a texture layer"
          onchange={importTextureImage}
        />
        <div class="texture-block">
          <SelectField
            label="Asset"
            value={session.snapshot.textureAssetId ?? ''}
            options={textureAssets.map((asset) => ({
              value: asset.id,
              label: asset.name
            }))}
            onChange={(value) => session.setActiveTextureAsset(value)}
          />
          <div class="selected-name-row">
            <InlineNameField
              label="Texture name"
              value={activeTextureAsset?.name ?? ''}
              onCommit={(value) => session.renameTextureAsset(value)}
            />
            <span class="texture-kind">
              {activeTextureAsset?.width ?? session.snapshot.textureSize} × {activeTextureAsset?.height ?? session.snapshot.textureHeight}
            </span>
          </div>
          <div class="texture-asset-meta">
            <span>{plural(textureUsage, 'object')}</span>
            <ActionButton
              label={selectionUsesActiveTexture ? 'Unassign' : 'Assign'}
              icon={selectionUsesActiveTexture ? 'close' : 'texture-wire'}
              disabled={selectedNodeIds.length === 0}
              onActivate={() =>
                session.assignTextureToSelection(
                  selectionUsesActiveTexture
                    ? null
                    : session.snapshot.textureAssetId
                )}
            />
          </div>
          <ActionRow>
            <ActionMenu
              label="New"
              icon="plus"
              menuTitle="New texture"
              options={[
                ...[64, 128, 256, 512, 1024, 2048, 4096].map((size) => ({
                  label: `${size}² texture`,
                  onSelect: () => session.createTextureAsset(size, size)
                })),
                {
                  label: 'Custom size…',
                  separatorBefore: true,
                  onSelect: () => (newTextureOpen = true)
                }
              ]}
            />
            <ActionButton
              label="Duplicate"
              icon="copy"
              disabled={session.snapshot.fileBusy}
              onActivate={() => void session.duplicateActiveTextureAsset()}
            />
          </ActionRow>
          <div class="texture-property-pair">
            <SelectField
              label="Filter"
              value={activeTextureAsset?.filter ?? 'nearest'}
              options={[
                { value: 'nearest', label: 'Nearest' },
                { value: 'linear', label: 'Linear' }
              ]}
              onChange={(value) =>
                session.setTextureAssetFilter(value as 'nearest' | 'linear')}
            />
            <SelectField
              label="Alpha"
              value={activeTextureAsset?.alphaMode ?? 'opaque'}
              options={[
                { value: 'opaque', label: 'Opaque' },
                { value: 'cutout', label: 'Cutout' },
                { value: 'blend', label: 'Blend' }
              ]}
              onChange={(value) =>
                session.setTextureAlphaMode(
                  value as 'opaque' | 'cutout' | 'blend'
                )}
            />
          </div>
          <DangerAction
            label="Delete texture"
            disabled={textureUsage > 0 || textureAssets.length <= 1}
            onActivate={() => session.deleteActiveTextureAsset()}
          />
        </div>

        <div class="texture-block">
          <ActionRow align="between">
            <ActionMenu
              label="Add layer"
              icon="plus"
              menuTitle="Add layer"
              options={[
                {
                  label: 'Solid layer',
                  icon: 'solid',
                  onSelect: () => session.addTextureLayer('solid')
                },
                {
                  label: 'Checker layer',
                  icon: 'checker',
                  onSelect: () => session.addTextureLayer('checker')
                },
                {
                  label: 'Transparent layer',
                  icon: 'transparent',
                  onSelect: () => session.addTextureLayer('transparent')
                },
                {
                  label: 'Place image layer',
                  icon: 'image',
                  separatorBefore: true,
                  onSelect: () => textureImportInput?.click()
                }
              ]}
            />
            <span class="texture-note">{textureLayers.length}/8 layers</span>
          </ActionRow>
          <div class="texture-layer-list" role="list">
            {#each textureLayersTopFirst as { layer } (layer.id)}
              <OutlinerRow
                active={session.snapshot.textureActiveId === layer.id}
                hidden={!layer.visible}
                dragging={reorder?.kind === 'layer' && reorder.id === layer.id}
                dropTarget={reorder?.kind === 'layer' && reorder.targetId === layer.id}
                dropAfter={reorder?.kind === 'layer' && reorder.after}
                textureLayerId={layer.id}
                dragLabel={`Drag to reorder ${layer.name}`}
                onDragStart={(event) => beginReorder('layer', event, layer.id)}
                visible={layer.visible}
                visibilityLabel={layer.visible ? `Hide ${layer.name}` : `Show ${layer.name}`}
                onToggleVisibility={() => session.toggleTextureLayer(layer.id)}
                selectLabel={`Select ${layer.name}`}
                onSelect={() => session.setActiveTextureLayer(layer.id)}
              >
                <span
                  class="texture-layer-swatch"
                  class:transparent={layer.pattern === 'transparent'}
                  class:checker={layer.pattern === 'checker'}
                  class:raster={layer.kind === 'raster'}
                  style:background={layer.pattern === 'solid' ? layer.color : undefined}
                ></span>
                <span class="texture-layer-name">{layer.name}</span>
                <span class="texture-layer-meta">
                  {`${layer.kind === 'raster' ? 'raster' : layer.pattern} · ${layer.role}`}
                </span>
              </OutlinerRow>
            {/each}
          </div>
          <DangerAction
            label="Delete layer"
            disabled={textureLayers.length <= 1}
            onActivate={() => session.removeTextureLayer(activeTextureLayer?.id ?? '')}
          />
        </div>

        {#if activeTextureLayer}
          <div class="texture-block">
            <div class="selected-name-row">
              <InlineNameField
                label={`${activeTextureLayer.name} layer name`}
                value={activeTextureLayer.name}
                onCommit={(value) =>
                  session.renameTextureLayer(activeTextureLayer.id, value)}
              />
              <span class="texture-kind">
                {activeTextureLayer.kind === 'raster'
                  ? 'raster'
                  : activeTextureLayer.pattern}
              </span>

            </div>
            {#if activeTextureLayer.kind === 'fill'}
              <SelectField
                label="Type"
                value={activeTextureLayer.pattern}
                options={[
                  { value: 'solid', label: 'Solid' },
                  { value: 'checker', label: 'Checker' },
                  { value: 'transparent', label: 'Transparent' }
                ]}
                onChange={(value) =>
                  session.setTextureLayerPattern(
                    activeTextureLayer.id,
                    value as 'solid' | 'checker' | 'transparent'
                  )}
              />
            {/if}
            <SliderField
              label="Opacity"
              value={activeTextureLayer.opacity}
              percent
              onChange={(value) =>
                session.setTextureLayerOpacity(activeTextureLayer.id, value)}
            />
            <div class="texture-property-pair">
              <SelectField
                label="Blend"
                value={activeTextureLayer.blendMode}
                options={[
                  { value: 'normal', label: 'Normal' },
                  { value: 'multiply', label: 'Multiply' },
                  { value: 'screen', label: 'Screen' }
                ]}
                onChange={(value) =>
                  session.setTextureLayerBlendMode(
                    activeTextureLayer.id,
                    value as 'normal' | 'multiply' | 'screen'
                  )}
              />
              <SelectField
                label="Role"
                value={activeTextureLayer.role}
                options={[
                  { value: 'color', label: 'Color' },
                  { value: 'detail', label: 'Detail' },
                  { value: 'lighting', label: 'Lighting' }
                ]}
                onChange={(value) =>
                  session.setTextureLayerRole(
                    activeTextureLayer.id,
                    value as 'color' | 'detail' | 'lighting'
                  )}
              />
            </div>
            {#if activeTextureLayer.kind === 'fill' && activeTextureLayer.pattern === 'solid'}
              <ColorField
                label="Color"
                value={activeTextureLayer.color}
                onChange={(value) =>
                  session.setTextureLayerColor(activeTextureLayer.id, value)}
              />
            {/if}
          </div>
        {/if}
      </div>
    </InspectorSection>
{/snippet}

    {#snippet pixelSection()}
      <InspectorSection
        title="Pixel art"
        meta={pixelTexture
          ? `${pixelTexture.width} × ${pixelTexture.height}`
          : 'No texture'}
        open={sections.pixel}
        onToggle={(open) => setSection('pixel', open)}
      >
        <div class="module-body">
          {#if activeNode && pixelTexture}
            <dl class="stats">
              <div>
                <dt>Grid</dt>
                <dd class="text-mono">1 px</dd>
              </div>
              <div>
                <dt>Padding</dt>
                <dd class="text-mono">2 px</dd>
              </div>
            </dl>
            <ActionRow>
              <ActionButton
                label="Relax"
                onActivate={() => session.relaxPixelUv()}
              />
              <ActionButton
                label="Pack islands"
                icon="pack"
                variant="primary"
                onActivate={() => session.packPixelUv()}
              />
            </ActionRow>
            <p class="hint">
              Re-pack after resizing. Thin cuts stay unsnapped.
            </p>
          {:else if !activeNode}
            <p class="hint">Select a mesh object to use the pixel grid.</p>
          {:else}
            <p class="hint">
              Assign a texture in Paint to enable the pixel grid.
            </p>
          {/if}
        </div>
      </InspectorSection>
    {/snippet}

    {#snippet effectsSection()}
      <InspectorSection
        title="Render effects"
        meta={`${plural(session.snapshot.renderEffects.length, 'effect')} · project`}
        open={sections.effects}
        onToggle={(open) => setSection('effects', open)}
      >
        <div class="module-body">
          <RenderEffectsPanel {session} />
        </div>
      </InspectorSection>
    {/snippet}

      {#key session.snapshot.workspace}
        {#each visibleSections as section (section)}
          {#if section === 'scene'}{@render sceneSection()}
          {:else if section === 'object'}{@render objectSection()}
          {:else if section === 'clip'}{@render clipSection()}
          {:else if section === 'playback'}{@render playbackSection()}
          {:else if section === 'track'}{@render trackSection()}
          {:else if section === 'shape'}{@render shapeSection()}
          {:else if section === 'mesh-motion'}{@render meshMotionSection()}
          {:else if section === 'deformation'}{@render deformationSection()}
          {:else if section === 'texture-animation'}{@render textureAnimationSection()}
          {:else if section === 'modulators'}{@render modulatorsSection()}
          {:else if section === 'camera'}{@render cameraSection()}
          {:else if section === 'camera-animation'}{@render cameraAnimationSection()}
          {:else if section === 'render'}{@render renderSection()}
          {:else if section === 'effects'}{@render effectsSection()}
          {:else if section === 'light'}{@render lightSection()}
          {:else if section === 'environment'}{@render environmentSection()}
          {:else if section === 'transform'}{@render transformSection()}
          {:else if section === 'selection'}{@render selectionSection()}
          {:else if section === 'topology'}{@render topologySection()}
          {:else if section === 'mesh'}{@render meshSection()}
          {:else if section === 'modifiers'}{@render modifiersSection()}
          {:else if section === 'brush'}{@render brushSection()}
          {:else if section === 'pixel'}{@render pixelSection()}
          {:else if section === 'texture'}{@render textureSection()}
          {/if}
        {/each}
      {/key}
  </div>

  {#if subdivideOpen}
    <SubdivideDialog
      summary={subdivideSummary}
      initialCuts={subdivideCuts}
      initialSmoothness={subdivideSmoothness}
      onCancel={() => (subdivideOpen = false)}
      onApply={(cuts, smoothness) => {
        subdivideCuts = cuts;
        subdivideSmoothness = smoothness;
        subdivideOpen = false;
        session.subdivide(cuts, smoothness);
      }}
    />
  {/if}
  {#if newTextureOpen}
    <NewTextureDialog
      onCancel={() => (newTextureOpen = false)}
      onCreate={(width, height) => {
        newTextureOpen = false;
        session.createTextureAsset(width, height);
      }}
    />
  {/if}
  {#if primitivePanelOpen}
    <NewPrimitivePanel
      initialKind={primitive}
      initialX={primitivePanelX}
      initialY={primitivePanelY}
      {lengthUnit}
      onCancel={closePrimitivePanel}
      onAdd={createPrimitiveFromPanel}
      onPreview={previewPrimitive}
      onFramePreview={framePrimitivePreview}
    />
  {/if}
  {#if pendingTextureFile}
    <ImageImportDialog
      file={pendingTextureFile}
      textureWidth={activeTextureAsset?.width ?? session.snapshot.textureSize}
      textureHeight={activeTextureAsset?.height ?? session.snapshot.textureHeight}
      onCancel={() => (pendingTextureFile = null)}
      onImport={(fit) => {
        const file = pendingTextureFile;
        pendingTextureFile = null;
        if (file) {
          void session.beginImagePlacement(
            file,
            file.name.replace(/\.[^.]+$/, ''),
            fit
          );
        }
      }}
    />
  {/if}
</aside>

{#if scatterOpen}
  <ScatterDialog
    nodes={nodes}
    initialEmitterId={scatterEmitterId}
    initialPrototypeIds={scatterPrototypeIds}
    onCancel={() => (scatterOpen = false)}
    onApply={(emitterId, prototypeIds, options) => {
      scatterOpen = false;
      session.scatterInstances(emitterId, prototypeIds, options);
    }}
  />
{/if}

{#if brushStudioOpen}
  <BrushStudioDialog
    {session}
    onClose={() => (brushStudioOpen = false)}
  />
{/if}


<style>
  .inspector {
    position: fixed;
    z-index: var(--z-panel);
    top: calc(var(--safe-top) + var(--topbar-h) + var(--space-3) * 2);
    right: var(--app-inset-right);
    bottom: calc(var(--safe-bottom) + var(--status-h) + var(--space-3));
    display: flex;
    flex-direction: column;
    width: var(--inspector-w);
    overflow: hidden;
    border-radius: var(--radius-lg);
    pointer-events: auto;
  }

  .panel-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex: 0 0 auto;
    padding: var(--space-3) var(--space-3) var(--space-2);
    border-bottom: var(--hairline) solid var(--border-subtle);
  }

  .panel-title {
    margin: 2px 0 0;
    color: var(--text-primary);
    font-size: var(--text-sm);
    font-weight: var(--weight-medium);
    line-height: var(--leading-tight);
  }

  @media (min-width: 900px) {
    .inspector[data-sidebar-open='false'] {
      display: none;
    }
  }

  .panel-body {
    display: flex;
    flex-direction: column;
    min-height: 0;
    overflow-y: auto;
    overscroll-behavior: contain;
  }

  .object-list {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .scene-object-list {
    position: relative;
    display: block;
    flex: 0 0 auto;
  }

  .scene-object-window {
    position: absolute;
    right: 0;
    left: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .object-glyph {
    display: grid;
    place-items: center;
    width: 24px;
    height: 24px;
    border-radius: var(--radius-xs);
    background: var(--bg-selected);
    color: var(--accent-primary);
  }

  .object-name {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    color: var(--text-primary);
    font-size: var(--text-xs);
    font-weight: var(--weight-medium);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .object-kind {
    color: var(--text-tertiary);
    font-family: var(--font-mono);
    font-size: var(--text-2xs);
  }

  .origin-block {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    margin-top: var(--space-2);
  }

  .origin-label {
    margin: 0;
    color: var(--text-tertiary);
    font-family: var(--font-mono);
    font-size: var(--text-2xs);
    font-weight: var(--weight-medium);
    letter-spacing: var(--tracking-label);
    text-transform: uppercase;
  }

  .transform-stack {
    display: flex;
    flex-direction: column;
    gap: var(--inspector-row-gap);
  }

  .stats {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 1px;
    margin: 0;
    overflow: hidden;
    border: var(--hairline) solid var(--border-subtle);
    border-radius: var(--radius-md);
    background: var(--border-subtle);
  }

  .stats div {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: var(--space-2);
    padding: var(--space-2) var(--space-3);
    background: var(--bg-input);
  }

  .stats dt {
    color: var(--text-tertiary);
    font-size: var(--text-2xs);
  }

  .stats dd {
    margin: 0;
    color: var(--text-primary);
    font-size: var(--text-xs);
  }

  .selection-title {
    margin: 0;
    color: var(--text-secondary);
    font-size: var(--text-xs);
  }

  .transform-spaces {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }

  .space-row {
    display: grid;
    grid-template-columns: 48px minmax(0, 1fr);
    align-items: center;
    gap: var(--space-2);
  }

  .space-row :global(.segmented) {
    justify-self: end;
  }

  .custom-pivot-block {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }

  .proportional-block {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }

  .brush-body {
    gap: var(--inspector-row-gap);
  }

  .brush-group {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
  }

  .brush-group + .brush-group {
    padding-top: var(--space-2);
    border-top: var(--hairline) solid var(--border-subtle);
  }

  .brush-group-title {
    color: var(--text-tertiary);
    font-family: var(--font-ui);
    font-size: var(--text-2xs);
    letter-spacing: var(--tracking-label);
    text-transform: uppercase;
  }

  .space-label {
    color: var(--text-tertiary);
    font-family: var(--font-ui);
    font-size: var(--text-2xs);
    letter-spacing: var(--tracking-label);
    line-height: 1;
    text-align: right;
    text-transform: uppercase;
    white-space: nowrap;
  }

  .axis-lock {
    display: flex;
    align-items: center;
    gap: var(--space-1);
  }

  .axis-lock-label {
    flex: 1;
    color: var(--text-tertiary);
    font-size: var(--text-2xs);
  }

  .axis-chip {
    width: var(--hit-min);
    height: var(--hit-min);
    border: var(--hairline) solid var(--border-subtle);
    border-radius: var(--radius-md);
    background: var(--bg-input);
    color: var(--text-tertiary);
    font-family: var(--font-mono);
    font-size: var(--text-2xs);
    cursor: pointer;
  }

  .axis-chip--x {
    color: var(--axis-x);
  }

  .axis-chip--y {
    color: var(--axis-y);
  }

  .axis-chip--z {
    color: var(--axis-z);
  }

  .axis-chip.is-active {
    border-color: currentColor;
    background: var(--bg-selected);
    box-shadow: inset 0 0 0 1px currentColor;
  }

  .modifier-error {
    margin: 0;
    padding: var(--space-2);
    border: var(--hairline) solid var(--border-subtle);
    border-radius: var(--radius-md);
    color: var(--accent-warning);
    font-size: var(--text-2xs);
    line-height: var(--leading-normal);
  }

  .modifier-list {
    display: flex;
    flex-direction: column;
    gap: var(--inspector-row-gap);
  }

  .modifier-card {
    display: flex;
    flex-direction: column;
    gap: var(--inspector-row-gap);
    padding: var(--space-2);
    border: var(--hairline) solid var(--border-subtle);
    border-radius: var(--radius-md);
    background: var(--bg-input);
  }

  .modifier-card.is-disabled {
    opacity: 0.7;
  }

  .modifier-head {
    display: flex;
    align-items: center;
    gap: var(--space-1);
  }

  .modifier-enabled {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-height: var(--control-h);
    min-width: var(--control-h);
    gap: 5px;
    border: var(--hairline) solid var(--border-subtle);
    border-radius: var(--radius-sm);
    background: transparent;
    color: var(--text-tertiary);
    font-family: var(--font-mono);
    font-size: var(--text-2xs);
    cursor: pointer;
  }

  .modifier-enabled.is-active {
    color: var(--accent-primary);
  }

  .modifier-dot {
    width: 5px;
    height: 5px;
    border-radius: 50%;
    background: currentColor;
  }

  .modifier-name {
    flex: 1;
    min-width: 0;
    color: var(--text-primary);
    font-size: var(--text-xs);
  }

  .modifier-index {
    color: var(--text-tertiary);
    font-size: var(--text-2xs);
  }

  .modifier-actions {
    display: flex;
    align-items: center;
  }

  .modifier-actions :global(.icon-button) {
    width: var(--control-h);
    height: var(--control-h);
  }

  .modifier-controls {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--space-1);
  }

  .modifier-field {
    display: flex;
    flex-direction: column;
    gap: var(--field-label-gap);
    color: var(--text-tertiary);
    font-size: var(--text-2xs);
  }

  .modifier-field select {
    box-sizing: border-box;
    width: 100%;
    height: var(--control-h);
    min-height: var(--control-h);
    padding: 0 var(--space-2);
    border: var(--hairline) solid var(--border-subtle);
    border-radius: var(--radius-sm);
    background: var(--bg-input);
    color: var(--text-primary);
    font-family: var(--font-ui);
    font-size: var(--text-xs);
    line-height: normal;
  }

  .modifier-apply {
    display: inline-flex;
  }

  .modifier-switch {
    grid-column: 1 / -1;
  }

  .selection-summary {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    align-items: center;
    gap: var(--space-2);
    padding-bottom: var(--space-2);
  }

  .selection-badge {
    display: inline-grid;
    place-items: center;
    min-width: 28px;
    height: 28px;
    padding: 0 6px;
    border: var(--hairline) solid var(--border-subtle);
    border-radius: var(--radius-sm);
    background: var(--bg-input);
    color: var(--accent-primary);
    font-family: var(--font-mono);
    font-size: var(--text-xs);
    font-variant-numeric: tabular-nums;
  }

  .selection-summary-text {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }

  .selection-subtitle {
    margin: 0;
    color: var(--text-tertiary);
    font-size: var(--text-2xs);
    line-height: var(--leading-tight);
  }

  .selection-block,
  .selection-group {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
  }

  .selection-block {
    gap: var(--inspector-row-gap);
  }

  .selection-group {
    padding-top: var(--space-2);
    border-top: var(--hairline) solid var(--border-subtle);
  }

  .bevel-fields {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    gap: var(--inspector-row-gap);
  }

  .bevel-field {
    display: flex;
    flex-direction: column;
    gap: var(--field-label-gap);
    color: var(--text-tertiary);
    font-family: var(--font-ui);
    font-size: var(--text-xs);
  }

  .selection-group-label {
    color: var(--text-tertiary);
    font-family: var(--font-ui);
    font-size: var(--text-2xs);
    font-weight: var(--weight-medium);
    letter-spacing: var(--tracking-label);
    text-transform: uppercase;
  }

  .empty-state,
  .hint {
    margin: 0;
    color: var(--text-tertiary);
    font-size: var(--text-2xs);
    line-height: var(--leading-body);
  }

  .empty-state {
    padding: var(--space-3);
    border: 1px dashed var(--border-subtle);
    border-radius: var(--radius-md);
  }


  .texture-block {
    display: flex;
    flex-direction: column;
    gap: var(--inspector-row-gap);
    border-bottom: var(--hairline) solid var(--border-subtle);
  }

  .texture-block:last-child {
    border-bottom: 0;
  }

  .texture-asset-meta {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2);
    color: var(--text-tertiary);
    font-family: var(--font-mono);
    font-size: var(--text-2xs);
  }

  .texture-property-pair {
    display: flex;
    flex-direction: column;
    gap: var(--inspector-row-gap);
  }

  .texture-note {
    margin: 0;
    color: var(--text-tertiary);
    font-family: var(--font-mono);
    font-size: var(--text-2xs);
  }

  .texture-layer-list {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .light-list {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .light-divider {
    height: var(--hairline);
    background: var(--border-subtle);
  }

  .light-subhead {
    display: flex;
    justify-content: space-between;
    color: var(--text-secondary);
    font-size: var(--text-xs);
  }

  .light-bake {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--inspector-row-gap);
    color: var(--text-tertiary);
    font-size: var(--text-2xs);
    line-height: var(--leading-ui);
  }

  .light-bake-title {
    color: var(--text-secondary);
    font-size: var(--text-xs);
  }

  .texture-layer-swatch {
    width: 16px;
    height: 16px;
    border: var(--hairline) solid var(--border-strong);
    border-radius: 2px;
    background: var(--bg-input);
  }

  .texture-layer-swatch.checker,
  .texture-layer-swatch.transparent {
    background:
      linear-gradient(45deg, var(--bg-raised) 25%, transparent 25%) 0 0 / 8px 8px,
      linear-gradient(-45deg, var(--bg-raised) 25%, transparent 25%) 0 4px / 8px 8px,
      linear-gradient(45deg, transparent 75%, var(--bg-raised) 75%) 4px -4px / 8px 8px,
      linear-gradient(-45deg, transparent 75%, var(--bg-raised) 75%) -4px 0 / 8px 8px,
      var(--bg-input);
  }

  .texture-layer-name {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    font-family: var(--font-ui);
    font-size: var(--text-xs);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .texture-layer-meta {
    color: var(--text-tertiary);
    font-family: var(--font-mono);
    font-size: var(--text-2xs);
    white-space: nowrap;
  }

  .selected-name-row {
    display: flex;
    align-items: center;
    gap: var(--space-2);
  }

  .texture-kind {
    flex: 0 0 auto;
    color: var(--text-tertiary);
    font-family: var(--font-mono);
    font-size: var(--text-2xs);
    text-transform: uppercase;
  }

  .render-field {
    display: grid;
    grid-template-columns: var(--inspector-label-width) minmax(0, 1fr);
    align-items: center;
    gap: var(--inspector-row-gap);
    min-height: var(--control-h);
    color: var(--text-secondary);
    font-size: var(--text-xs);
  }

  .render-field > span {
    min-width: 0;
  }

  .render-look {
    display: flex;
    flex-direction: column;
    gap: var(--inspector-row-gap);
    margin-top: var(--space-2);
    padding-top: var(--space-2);
    border-top: var(--hairline) solid var(--border-subtle);
  }

  .render-look-head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: var(--space-2);
    color: var(--text-secondary);
    font-family: var(--font-ui);
    font-size: var(--text-xs);
  }

  .render-look-head span:last-child {
    color: var(--text-tertiary);
    font-family: var(--font-mono);
    font-size: var(--text-2xs);
  }

  .render-field :global(.number-field) {
    max-width: 96px;
    justify-self: end;
  }

  .shape-key-list {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .shape-key-detail {
    display: flex;
    flex-direction: column;
    gap: var(--inspector-row-gap);
  }

  .shape-edit-banner {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
    padding: var(--space-2);
    border: var(--hairline) solid var(--accent-primary);
    border-radius: var(--radius-md);
    background: color-mix(in srgb, var(--accent-primary) 8%, transparent);
  }

  .shape-edit-banner .kicker {
    display: block;
    color: var(--text-primary);
    font-family: var(--font-ui);
    font-size: var(--text-2xs);
    font-weight: var(--weight-semibold);
    letter-spacing: 0.1em;
    text-transform: uppercase;
  }

  .shape-edit-banner .sub {
    display: block;
    margin-top: 2px;
    color: var(--text-tertiary);
    font-size: 10px;
  }

  .shape-edit-actions {
    display: flex;
    gap: var(--space-1);
    flex: 0 0 auto;
  }

  .shape-edit-banner.mesh-pose-banner {
    flex-direction: column;
    align-items: stretch;
    gap: var(--space-2);
  }

  .mesh-pose-banner .shape-edit-actions {
    justify-content: flex-end;
  }

  .keying-set {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    padding: var(--space-2);
    border: var(--hairline) solid var(--border-subtle);
    border-radius: var(--radius-md);
    background: var(--bg-input);
  }

  .keying-set-label {
    color: var(--text-tertiary);
    font-family: var(--font-ui);
    font-size: var(--text-2xs);
    letter-spacing: 0.1em;
    text-transform: uppercase;
  }

  .keying-set-channels {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-1);
  }

  .keying-channel {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-height: var(--control-h);
    gap: var(--space-1);
    padding: 0 var(--space-2);
    border: var(--hairline) solid var(--border-subtle);
    border-radius: var(--radius-sm);
    background: var(--bg-input);
    color: var(--text-secondary);
    font-family: var(--font-ui);
    font-size: var(--text-xs);
    cursor: pointer;
  }

  .keying-channel:hover:not(:disabled) {
    border-color: var(--border-strong);
    color: var(--text-primary);
    background: var(--bg-hover);
  }

  .keying-channel.is-on {
    border-color: var(--accent-primary);
    background: color-mix(in srgb, var(--accent-primary) 14%, var(--bg-input));
    color: var(--accent-primary);
  }

  .keying-channel:disabled {
    opacity: var(--opacity-disabled);
    cursor: default;
  }

  .keying-channel:focus-visible {
    outline: var(--focus-ring-width) solid var(--border-focus);
    outline-offset: 1px;
  }

  .keying-channel-box {
    display: grid;
    place-items: center;
    width: 14px;
    height: 14px;
    border: var(--hairline) solid var(--border-strong);
    border-radius: 3px;
    color: var(--bg-canvas);
  }

  .keying-channel.is-on .keying-channel-box {
    border-color: var(--accent-primary);
    background: var(--accent-primary);
    color: var(--bg-canvas);
  }

  :global(:root[data-density='touch']) .keying-channel {
    min-height: var(--hit-min);
  }

  .transform-key-row {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    padding: var(--space-2);
    border: var(--hairline) solid var(--border-subtle);
    border-radius: var(--radius-md);
    background: var(--bg-input);
  }

  .transform-key-copy .kicker {
    display: block;
    color: var(--text-primary);
    font-family: var(--font-ui);
    font-size: var(--text-2xs);
    font-weight: var(--weight-semibold);
    letter-spacing: 0.1em;
    text-transform: uppercase;
  }

  .transform-key-copy .sub {
    display: block;
    margin-top: 2px;
    color: var(--text-tertiary);
    font-size: 10px;
  }

  .transform-key-row :global(.action-row) {
    justify-content: flex-start;
  }

  .module-body {
    display: flex;
    flex-direction: column;
    gap: var(--inspector-row-gap);
  }

  @media (max-width: 899px) {
    .inspector {
      top: auto;
      right: var(--app-inset-right);
      bottom: calc(var(--safe-bottom) + var(--status-h) + var(--space-3));
      left: var(--app-inset-left);
      width: auto;
      max-height: min(55dvh, 560px);
      background: var(--bg-panel-strong);
      opacity: 0;
      visibility: hidden;
      transform: translateY(calc(100% + var(--space-6)));
      transition:
        transform var(--motion-panel) var(--ease-out),
        opacity var(--motion-panel) var(--ease-out),
        visibility 0s linear var(--motion-panel);
    }

    .inspector[data-open='true'] {
      opacity: 1;
      visibility: visible;
      transform: translateY(0);
      transition:
        transform var(--motion-panel) var(--ease-out),
        opacity var(--motion-panel) var(--ease-out),
        visibility 0s linear 0s;
    }


    .inspector .panel-body {
      padding-bottom: var(--safe-bottom);
    }
  }

  @media (max-width: 899px) {
    :global(.app-shell.timeline-visible) .inspector {
      bottom: calc(
        var(--safe-bottom) + var(--status-h) + var(--space-3) +
          var(--animation-timeline-height, 0px) + var(--space-2)
      );
      max-height: min(
        55dvh,
        calc(
          100dvh - var(--topbar-h) - var(--status-h) -
            var(--animation-timeline-height, 0px) - 32px
        )
      );
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .inspector {
      transition: none;
    }
  }
</style>
