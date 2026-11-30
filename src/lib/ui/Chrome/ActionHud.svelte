<script lang="ts">
  import type { MeshActionSnapshot } from '../../editor/types';
  import {
    LENGTH_UNIT_LABELS,
    fromMeters,
    lengthUnitPrecision,
    type LengthUnit
  } from '../../units/units';

  /** Transient readout for an armed or dragging ActionDock operation. */
  interface Props {
    state: MeshActionSnapshot | null;
    lengthUnit: LengthUnit;
  }

  let { state, lengthUnit }: Props = $props();

  const label = $derived(
    state?.kind === 'extrude'
      ? 'Extrude'
      : state?.kind === 'inset'
        ? 'Inset'
        : state?.kind === 'bevel'
          ? 'Bevel'
          : state?.kind === 'loop-cut'
            ? 'Loop Cut'
            : state?.kind === 'subdivide'
              ? 'Subdivide'
              : 'Loop Slide'
  );

  const prompt = $derived(
    state?.kind === 'bevel'
      ? 'Drag to set width'
      : state?.kind === 'loop-cut'
        ? 'Drag along the selected edge'
        : state?.kind === 'loop-slide'
          ? 'Drag either way to slide'
          : state?.kind === 'extrude'
            ? 'Drag out; reverse for inward'
            : 'Drag up or right'
  );

  const value = $derived.by(() => {
    if (!state) {
      return '';
    }
    if (state.kind === 'extrude' || state.kind === 'bevel') {
      return `${fromMeters(state.value, lengthUnit).toFixed(lengthUnitPrecision(lengthUnit))} ${LENGTH_UNIT_LABELS[lengthUnit]}`;
    }
    return `${Math.round(state.value * 100)}%`;
  });
</script>

{#if state}
  <div
    class="action-hud loupoli-panel"
    role="status"
    aria-live="polite"
    aria-label="{label} {state.phase === 'armed' ? 'armed' : value}"
  >
    <span class="label">{label}</span>
    {#if state.phase === 'armed'}
      <span class="prompt">{prompt}, or type an exact amount</span>
    {:else if state.phase === 'adjusting'}
      <span class="value">{value}</span>
      <span class="prompt">Enter to apply</span>
    {:else}
      <span class="value">{value}</span>
      <span class="prompt">Release to apply</span>
    {/if}
    <span class="hint">Esc cancels</span>
  </div>
{/if}

<style>
  .action-hud {
    position: fixed;
    z-index: var(--z-hud);
    left: 50%;
    bottom: var(--hud-bottom-raised);
    display: flex;
    align-items: center;
    gap: var(--space-2);
    min-height: var(--control-h);
    max-width: calc(100vw - 24px);
    padding: 0 var(--space-3);
    border-radius: var(--radius-md);
    transform: translateX(-50%);
    pointer-events: none;
    white-space: nowrap;
  }

  .label {
    color: var(--text-secondary);
    font-family: var(--font-ui);
    font-size: var(--text-2xs);
    font-weight: var(--weight-medium);
    letter-spacing: var(--tracking-label);
    text-transform: uppercase;
  }

  .value {
    color: var(--text-primary);
    font-family: var(--font-mono);
    font-size: var(--text-xs);
    font-variant-numeric: tabular-nums;
  }

  .prompt,
  .hint {
    color: var(--text-tertiary);
    font-family: var(--font-body);
    font-size: var(--text-2xs);
  }

  .hint {
    padding-left: var(--space-2);
    border-left: var(--hairline) solid var(--border-subtle);
  }

</style>
