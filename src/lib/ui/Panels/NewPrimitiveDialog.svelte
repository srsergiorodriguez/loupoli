<script lang="ts">
  import { untrack } from 'svelte';
  import ActionButton from '../Primitives/ActionButton.svelte';
  import LengthField from '../Primitives/LengthField.svelte';
  import ModalDialog from '../Primitives/ModalDialog.svelte';
  import NumberField from '../Primitives/NumberField.svelte';
  import SelectField from '../Primitives/SelectField.svelte';
  import PrimitivePreview from './PrimitivePreview.svelte';
  import {
    defaultPrimitiveParameters,
    PRIMITIVE_KINDS,
    PRIMITIVE_LABELS,
    primitiveDefinition,
    type PrimitiveParameterDefinition,
    type PrimitiveKind,
    type PrimitiveParameters
  } from '../../geometry/primitives';
  import type { LengthUnit } from '../../units/units';

  /** Initialization dialog for a native editable primitive. */
  interface Props {
    initialKind: PrimitiveKind;
    lengthUnit: LengthUnit;
    onCancel: () => void;
    onAdd: (kind: PrimitiveKind, parameters: PrimitiveParameters) => void;
  }

  let { initialKind, lengthUnit, onCancel, onAdd }: Props = $props();

  let kind = $state<PrimitiveKind>(untrack(() => initialKind));
  let parameters = $state<PrimitiveParameters>(
    untrack(() => defaultPrimitiveParameters(initialKind))
  );
  const options = PRIMITIVE_KINDS.map((value) => ({
    value,
    label: PRIMITIVE_LABELS[value]
  }));
  const definition = $derived(primitiveDefinition(kind));

  function changeKind(value: string): void {
    kind = value as PrimitiveKind;
    parameters = defaultPrimitiveParameters(kind);
  }

  function setParameter(
    parameter: PrimitiveParameterDefinition,
    value: number
  ): void {
    const rounded =
      parameter.kind === 'count' ? Math.round(value) : value;
    const next = Math.min(
      parameter.max,
      Math.max(parameter.min, rounded)
    );
    parameters = { ...parameters, [parameter.key]: next };
  }

  function add(): void {
    onAdd(kind, { ...parameters });
  }
</script>

<ModalDialog
  title="Add primitive"
  kicker="Scene"
  width="500px"
  scrollBody
  onClose={onCancel}
>
  <SelectField
    label="Primitive"
    value={kind}
    {options}
    onChange={changeKind}
  />
  <p class="description">{definition.description}</p>
  <PrimitivePreview {kind} {parameters} {lengthUnit} />
  <div class="parameter-grid">
    {#each definition.parameters as parameter (kind + parameter.key)}
      <label class="parameter-field">
        <span>{parameter.label}</span>
        {#if parameter.kind === 'length'}
          <LengthField
            label={`${definition.label} ${parameter.label}`}
            value={parameters[parameter.key]}
            {lengthUnit}
            stepMeters={0.01}
            min={parameter.min}
            max={parameter.max}
            framed
            onCommit={(value) => setParameter(parameter, value)}
            onPreview={(value) => setParameter(parameter, value)}
          />
        {:else}
          <NumberField
            label={`${definition.label} ${parameter.label}`}
            value={parameters[parameter.key]}
            step={1}
            precision={0}
            min={parameter.min}
            max={parameter.max}
            framed
            onCommit={(value) => setParameter(parameter, value)}
            onPreview={(value) => setParameter(parameter, value)}
          />
        {/if}
      </label>
    {/each}
  </div>
  <p class="hint">
    Parameters choose the initial mesh. Dimensions remain editable in Transform
    after creation.
  </p>

  {#snippet actions()}
    <ActionButton label="Cancel" onActivate={onCancel} />
    <ActionButton
      label="Add primitive"
      variant="primary"
      icon="plus"
      onActivate={add}
    />
  {/snippet}
</ModalDialog>

<style>
  .description,
  .hint {
    margin: 0;
    color: var(--text-tertiary);
    font-size: var(--text-2xs);
    line-height: var(--leading-ui);
  }

  .parameter-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
    gap: var(--space-2);
    padding-top: var(--space-2);
    border-top: var(--hairline) solid var(--border-subtle);
  }

  .parameter-field {
    display: flex;
    min-width: 0;
    flex-direction: column;
    gap: var(--field-label-gap);
    color: var(--text-tertiary);
    font-size: var(--text-2xs);
  }
</style>
