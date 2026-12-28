<script lang="ts">
  import type { EditorSession } from '../../editor/EditorSession.svelte';
  import ScrubChip from '../Primitives/ScrubChip.svelte';
  import {
    LENGTH_UNIT_LABELS,
    formatLength
  } from '../../units/units';

  /** The compact, draggable proportional-radius readout on the 3D viewport. */
  interface Props {
    session: EditorSession;
  }

  let { session }: Props = $props();

  const radius = $derived(session.snapshot.proportionalRadius);
  const unit = $derived(session.snapshot.lengthUnit);
  const value = $derived(
    `${formatLength(radius, unit)} ${LENGTH_UNIT_LABELS[unit]}`
  );

  function scrub(deltaX: number, fine: boolean): void {
    const current = session.snapshot.proportionalRadius;
    const next = current * Math.exp(deltaX * (fine ? 0.001 : 0.01));
    if (next !== current) {
      session.setProportionalRadius(next);
    }
  }

  function step(direction: -1 | 1, fine: boolean): void {
    const current = session.snapshot.proportionalRadius;
    const factor = fine ? 1.01 : 1.05;
    const next = current * (direction > 0 ? factor : 1 / factor);
    session.setProportionalRadius(next);
  }
</script>

<div class="proportional-radius-chip">
  <ScrubChip
    label="Radius"
    ariaLabel="Proportional radius"
    {value}
    valueNow={radius}
    valueMin={0.001}
    valueMax={1000}
    title="Proportional radius — drag horizontally; Shift-drag for fine control"
    onScrub={scrub}
    onStep={step}
  />
</div>

<style>
  .proportional-radius-chip {
    position: absolute;
    z-index: var(--z-hud);
    left: 50%;
    top: calc(var(--safe-top) + var(--topbar-h) + var(--space-3) * 2);
    transform: translateX(-50%);
    pointer-events: auto;
  }
</style>
