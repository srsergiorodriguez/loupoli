<script lang="ts">
  import LengthField from '../Primitives/LengthField.svelte';
  import NumberField from '../Primitives/NumberField.svelte';
  import type { LengthUnit } from '../../units/units';

  /** A modulator scalar that is either a physical length or a unitless value. */
  interface Props {
    label: string;
    value: number;
    isLength: boolean;
    lengthUnit: LengthUnit;
    step?: number;
    precision?: number;
    framed?: boolean;
    onCommit: (value: number) => void;
  }

  let {
    label,
    value,
    isLength,
    lengthUnit,
    step = 0.05,
    precision = 3,
    framed = true,
    onCommit
  }: Props = $props();
</script>

{#if isLength}
  <LengthField
    {label}
    {value}
    {lengthUnit}
    stepMeters={0.01}
    {framed}
    {onCommit}
  />
{:else}
  <NumberField
    {label}
    {value}
    {step}
    {precision}
    {framed}
    {onCommit}
  />
{/if}
