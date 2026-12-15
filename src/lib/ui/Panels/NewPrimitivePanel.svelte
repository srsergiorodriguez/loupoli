<script lang="ts">
  import { onDestroy, untrack } from 'svelte';
  import ActionButton from '../Primitives/ActionButton.svelte';
  import FloatingPanel from '../Primitives/FloatingPanel.svelte';
  import LengthField from '../Primitives/LengthField.svelte';
  import NumberField from '../Primitives/NumberField.svelte';
  import SelectField from '../Primitives/SelectField.svelte';
  import {
    defaultPrimitiveParameters,
    PRIMITIVE_KINDS,
    PRIMITIVE_LABELS,
    primitiveDefinition,
    type PrimitiveKind,
    type PrimitiveParameterDefinition,
    type PrimitiveParameters
  } from '../../geometry/primitives';
  import type { LengthUnit } from '../../units/units';

  /** Non-modal primitive builder with a transient viewport preview. */
  interface Props {
    initialKind: PrimitiveKind;
    initialX: number;
    initialY: number;
    lengthUnit: LengthUnit;
    onCancel: () => void;
    onAdd: (kind: PrimitiveKind, parameters: PrimitiveParameters) => void;
    onPreview: (kind: PrimitiveKind, parameters: PrimitiveParameters) => void;
    onFramePreview: () => void;
  }

  let {
    initialKind,
    initialX,
    initialY,
    lengthUnit,
    onCancel,
    onAdd,
    onPreview,
    onFramePreview
  }: Props = $props();

  let kind = $state<PrimitiveKind>(untrack(() => initialKind));
  let parameters = $state<PrimitiveParameters>(
    untrack(() => defaultPrimitiveParameters(initialKind))
  );
  let pendingPreview = 0;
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

  $effect(() => {
    const nextKind = kind;
    const nextParameters = { ...parameters };
    const preview = onPreview;
    cancelAnimationFrame(pendingPreview);
    pendingPreview = requestAnimationFrame(() => {
      pendingPreview = 0;
      preview(nextKind, nextParameters);
    });
  });

  onDestroy(() => {
    cancelAnimationFrame(pendingPreview);
  });
</script>

<FloatingPanel
  title="Add primitive"
  kicker="Scene"
  {initialX}
  {initialY}
  width={380}
  onClose={onCancel}
>
  <SelectField
    label="Primitive"
    value={kind}
    {options}
    onChange={changeKind}
  />
  <p class="description">{definition.description}</p>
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
    The viewport preview sits at the world origin while you edit. Dimension
    fields remain editable in Transform after creation.
  </p>

  {#snippet actions()}
    <ActionButton label="Cancel" onActivate={onCancel} />
    <ActionButton
      label="Frame preview"
      icon="frame"
      onActivate={onFramePreview}
    />
    <ActionButton
      label="Add primitive"
      variant="primary"
      icon="plus"
      onActivate={add}
    />
  {/snippet}
</FloatingPanel>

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
