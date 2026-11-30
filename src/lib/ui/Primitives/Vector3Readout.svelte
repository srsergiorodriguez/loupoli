<script lang="ts">
  import {
    LENGTH_UNIT_LABELS,
    fromMeters,
    lengthUnitPrecision,
    type LengthUnit
  } from '../../units/units';

  /** One labeled, read-only XYZ row for physical dimensions. */
  interface Props {
    label: string;
    values: readonly [number, number, number];
    lengthUnit: LengthUnit;
    precision?: number;
  }

  let {
    label,
    values,
    lengthUnit,
    precision
  }: Props = $props();

  const displayPrecision = $derived(
    precision ?? lengthUnitPrecision(lengthUnit)
  );

  const axes = ['x', 'y', 'z'] as const;
</script>

<div class="vector-readout" role="group" aria-label={`${label}, read-only, in ${LENGTH_UNIT_LABELS[lengthUnit]}`} title={`${label}: read-only`}>
  <div class="vector-label">{label} ({LENGTH_UNIT_LABELS[lengthUnit]})</div>
  <div class="axis-grid">
    {#each axes as axis, index (axis)}
      <div class="axis-value">
        <span class="axis-badge" style:color={`var(--axis-${axis})`}>{axis.toUpperCase()}</span>
        <span class="number">{fromMeters(values[index], lengthUnit).toFixed(displayPrecision)}</span>
      </div>
    {/each}
  </div>
</div>

<style>
  .vector-readout {
    min-width: 0;
  }

  .vector-label {
    margin-bottom: var(--field-label-gap);
    color: var(--text-tertiary);
    font-family: var(--font-ui);
    font-size: var(--text-xs);
    line-height: var(--leading-ui);
  }

  .axis-grid {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    min-width: 0;
    padding: 2px 0;
  }

  .axis-value {
    display: flex;
    align-items: center;
    min-width: 0;
    gap: 5px;
    cursor: default;
  }

  .axis-badge {
    flex: 0 0 auto;
    font-family: var(--font-mono);
    font-size: var(--text-2xs);
    font-weight: var(--weight-semibold);
  }

  .number {
    min-width: 0;
    overflow: hidden;
    color: var(--text-primary);
    font-family: var(--font-mono);
    font-size: var(--text-xs);
    font-variant-numeric: tabular-nums;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
</style>
