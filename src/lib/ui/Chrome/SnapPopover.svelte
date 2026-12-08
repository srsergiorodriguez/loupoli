<script lang="ts">
  import { onMount } from 'svelte';
  import SelectField from '../Primitives/SelectField.svelte';
  import Switch from '../Primitives/Switch.svelte';
  import {
    GRID_SNAP_STEPS,
    ROTATION_SNAP_STEPS,
    SCALE_SNAP_STEPS,
    UV_SNAP_STEPS
  } from '../../editor/types';
  import type { EditorSession } from '../../editor/EditorSession.svelte';
  import {
    LENGTH_UNIT_LABELS,
    fromMeters
  } from '../../units/units';

  /** Properties for the global snapping controls. */
  interface Props {
    session: EditorSession;
    anchor: HTMLButtonElement | undefined;
    onClose: () => void;
  }

  let { session, anchor, onClose }: Props = $props();
  let host: HTMLDivElement;

  onMount(() => {
    // Escape the status bar's stacking context so the Inspector cannot cover
    // the popover.
    document.body.appendChild(host);
    const outside = (event: PointerEvent): void => {
      const target = event.target as Node;
      if (!host.contains(target) && !anchor?.contains(target)) {
        onClose();
      }
    };
    const escape = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    document.addEventListener('pointerdown', outside);
    window.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      window.removeEventListener('keydown', escape);
      host.remove();
    };
  });
</script>

<div
  class="snap-popover loupoli-panel"
  bind:this={host}
  role="dialog"
  aria-label="Snapping settings"
>
  <div class="snap-head">
    <span>Snapping</span>
    <span class="snap-meta">Session</span>
  </div>
  <Switch
    label="Snapping"
    description="Grid rounding and geometry targets."
    checked={session.snapshot.snapEnabled}
    onChange={(value) => session.setSnapEnabled(value)}
  />
  <Switch
    label="Geometry"
    description="Snap to vertices, edges, midpoints, or face centers."
    checked={session.snapshot.geometrySnapEnabled}
    disabled={!session.snapshot.snapEnabled}
    onChange={(value) => session.setGeometrySnapEnabled(value)}
  />
  <SelectField
    label="Target"
    value={session.snapshot.geometrySnapTarget}
    options={[
      { value: 'auto', label: 'Auto (nearest)' },
      { value: 'vertex', label: 'Vertex' },
      { value: 'edge', label: 'Edge' },
      { value: 'midpoint', label: 'Midpoint' },
      { value: 'face', label: 'Face center' }
    ]}
    disabled={!session.snapshot.snapEnabled || !session.snapshot.geometrySnapEnabled}
    onChange={(value) =>
      session.setGeometrySnapTarget(
        value as import('../../editor/snapping').GeometrySnapTarget
      )}
  />
  <SelectField
    label={`World (${LENGTH_UNIT_LABELS[session.snapshot.lengthUnit]})`}
    value={String(session.snapshot.snapStep)}
    options={GRID_SNAP_STEPS.map((step) => ({
      value: String(step),
      label: `${fromMeters(step, session.snapshot.lengthUnit)} ${LENGTH_UNIT_LABELS[session.snapshot.lengthUnit]}`
    }))}
    onChange={(value) => session.setSnapStep(Number(value))}
  />
  <SelectField
    label="UV"
    value={String(session.snapshot.uvSnapStep)}
    options={UV_SNAP_STEPS.map((step) => ({
      value: String(step),
      label: String(step)
    }))}
    onChange={(value) => session.setUvSnapStep(Number(value))}
  />
  <SelectField
    label="Rotation"
    value={String(session.snapshot.rotationSnapStep)}
    options={ROTATION_SNAP_STEPS.map((step) => ({
      value: String(step),
      label: `${step}°`
    }))}
    onChange={(value) => session.setRotationSnapStep(Number(value))}
  />
  <SelectField
    label="Scale"
    value={String(session.snapshot.scaleSnapStep)}
    options={SCALE_SNAP_STEPS.map((step) => ({
      value: String(step),
      label: `×${step}`
    }))}
    onChange={(value) => session.setScaleSnapStep(Number(value))}
  />
  <p class="snap-hint">
    World applies to object, camera, light, and vertex positions, plus world
    action amounts. UV position, rotation, and scale factors use their own
    steps. Image placement snaps to whole texels plus the rotation and scale
    steps. Geometry takes priority when a target is inside the snap radius.
  </p>
</div>

<style>
  .snap-popover {
    position: fixed;
    z-index: var(--z-popover);
    right: var(--app-inset-right);
    bottom: calc(var(--status-h) + var(--safe-bottom) + var(--space-2));
    box-sizing: border-box;
    width: min(300px, calc(100vw - var(--space-4)));
    max-height: calc(100dvh - var(--status-h) - var(--safe-bottom) - var(--space-4));
    overflow-y: auto;
    overscroll-behavior: contain;
    padding: var(--space-3);
  }

  .snap-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: var(--space-2);
    color: var(--text-primary);
    font-family: var(--font-ui);
    font-size: var(--text-sm);
    font-weight: var(--weight-semibold);
  }

  .snap-meta {
    color: var(--text-tertiary);
    font-family: var(--font-mono);
    font-size: var(--text-2xs);
    font-weight: var(--weight-regular);
  }

  .snap-hint {
    margin: var(--space-2) 0 0;
    color: var(--text-tertiary);
    font-size: var(--text-2xs);
    line-height: var(--leading-ui);
  }
</style>
