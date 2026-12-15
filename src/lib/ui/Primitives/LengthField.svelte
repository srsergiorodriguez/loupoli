<script lang="ts">
  import NumberField from './NumberField.svelte';
  import {
    LENGTH_UNIT_LABELS,
    fromMeters,
    lengthDisplayStep,
    lengthPrecisionForMinimum,
    lengthUnitPrecision,
    toMeters,
    type LengthUnit
  } from '../../units/units';

  /** A numeric field whose stored value is in meters and display uses `lengthUnit`. */
  interface Props {
    value: number;
    label: string;
    lengthUnit: LengthUnit;
    stepMeters?: number;
    precision?: number;
    min?: number;
    max?: number;
    framed?: boolean;
    prefix?: string;
    accent?: string;
    disabled?: boolean;
    onCommit: (value: number) => void;
    /** Report a clamped display value while typing or dragging, before commit. */
    onPreview?: (valueMeters: number) => void;
  }

  let {
    value,
    label,
    lengthUnit,
    stepMeters = 0.01,
    precision,
    min,
    max,
    framed = false,
    prefix = '',
    accent,
    disabled = false,
    onCommit,
    onPreview
  }: Props = $props();

  const displayValue = $derived(fromMeters(value, lengthUnit));
  const displayStep = $derived(lengthDisplayStep(stepMeters, lengthUnit));
  const displayPrecision = $derived(
    precision ??
      (min === undefined
        ? lengthUnitPrecision(lengthUnit)
        : lengthPrecisionForMinimum(min, lengthUnit))
  );
  const displayMin = $derived(
    min === undefined ? undefined : fromMeters(min, lengthUnit)
  );
  const displayMax = $derived(
    max === undefined ? undefined : fromMeters(max, lengthUnit)
  );
</script>

<NumberField
  value={displayValue}
  {label}
  step={displayStep}
  precision={displayPrecision}
  min={displayMin}
  max={displayMax}
  unit={LENGTH_UNIT_LABELS[lengthUnit]}
  {framed}
  {prefix}
  {accent}
  {disabled}
  onCommit={(next) => onCommit(toMeters(next, lengthUnit))}
  onPreview={(next) => onPreview?.(toMeters(next, lengthUnit))}
/>
