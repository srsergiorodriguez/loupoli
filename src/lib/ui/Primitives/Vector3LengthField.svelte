<script lang="ts">
  import Vector3Field from './Vector3Field.svelte';
  import {
    LENGTH_UNIT_LABELS,
    fromMeters,
    lengthDisplayStep,
    lengthUnitPrecision,
    toMeters,
    type LengthUnit
  } from '../../units/units';

  /** One labeled XYZ row for values stored internally in meters. */
  interface Props {
    label: string;
    values: readonly [number, number, number];
    lengthUnit: LengthUnit;
    stepMeters?: number;
    precision?: number;
    onCommit: (values: [number, number, number]) => void;
  }

  let {
    label,
    values,
    lengthUnit,
    stepMeters = 0.01,
    precision,
    onCommit
  }: Props = $props();

  const displayValues = $derived([
    fromMeters(values[0], lengthUnit),
    fromMeters(values[1], lengthUnit),
    fromMeters(values[2], lengthUnit)
  ] as [number, number, number]);
  const displayStep = $derived(lengthDisplayStep(stepMeters, lengthUnit));
  const displayPrecision = $derived(
    precision ?? lengthUnitPrecision(lengthUnit)
  );
</script>

<Vector3Field
  {label}
  values={displayValues}
  step={displayStep}
  precision={displayPrecision}
  unit={LENGTH_UNIT_LABELS[lengthUnit]}
  onCommit={(next) =>
    onCommit([
      toMeters(next[0], lengthUnit),
      toMeters(next[1], lengthUnit),
      toMeters(next[2], lengthUnit)
    ])}
/>
