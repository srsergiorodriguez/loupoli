<script lang="ts">
  import ActionButton from '../Primitives/ActionButton.svelte';
  import ModalDialog from '../Primitives/ModalDialog.svelte';
  import SelectField from '../Primitives/SelectField.svelte';
  import {
    LENGTH_UNITS,
    toMeters,
    type LengthUnit
  } from '../../units/units';

  /** Confirms the physical unit of a unitless OBJ file before import. */
  interface Props {
    fileName: string;
    busy: boolean;
    onCancel: () => void;
    onImport: (unit: LengthUnit) => void;
  }

  let {
    fileName,
    busy,
    onCancel,
    onImport
  }: Props = $props();

  let unit = $state<LengthUnit>('m');
  const exampleMeters = $derived(toMeters(10, unit).toPrecision(3));
</script>

<ModalDialog
  title="Import OBJ"
  kicker="Interchange"
  width="460px"
  onClose={onCancel}
>
  <p class="file-name">{fileName}</p>
  <p class="hint">
    OBJ coordinates do not declare a unit. Choose the units used by the source
    file; loupoli converts them to metres internally.
  </p>
  <SelectField
    label="Source units"
    value={unit}
    options={LENGTH_UNITS.map((value) => ({ value, label: value }))}
    onChange={(value) => (unit = value as LengthUnit)}
  />
  <p class="hint">Example: a 10 {unit} source distance imports as {exampleMeters} scene units (metres).</p>

  {#snippet actions()}
    <ActionButton label="Cancel" disabled={busy} onActivate={onCancel} />
    <ActionButton
      label={busy ? 'Importing…' : 'Import'}
      variant="primary"
      icon="open"
      disabled={busy}
      onActivate={() => onImport(unit)}
    />
  {/snippet}
</ModalDialog>

<style>
  .file-name {
    margin: 0;
    overflow: hidden;
    color: var(--text-primary);
    font-family: var(--font-mono);
    font-size: var(--text-xs);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .hint {
    margin: 0;
  }
</style>
