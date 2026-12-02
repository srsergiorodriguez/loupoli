<script lang="ts">
  import ModalDialog from '../Primitives/ModalDialog.svelte';
  import NumberField from '../Primitives/NumberField.svelte';
  import ActionButton from '../Primitives/ActionButton.svelte';
  import { MAX_SUBDIVIDE_CUTS } from '../../geometry/subdivide';

  /** Subdivide amount and curvature options for the current selection. */
  interface Props {
    summary: string;
    initialCuts: number;
    initialSmoothness: number;
    onCancel: () => void;
    onApply: (cuts: number, smoothness: number) => void;
  }

  let {
    summary,
    initialCuts,
    initialSmoothness,
    onCancel,
    onApply
  }: Props = $props();

  // The dialog is recreated each time it opens; these are one-time defaults.
  // svelte-ignore state_referenced_locally
  let cuts = $state(initialCuts);
  // svelte-ignore state_referenced_locally
  let smoothness = $state(initialSmoothness);

  function apply(): void {
    onApply(
      Math.min(MAX_SUBDIVIDE_CUTS, Math.max(1, Math.round(cuts))),
      Math.min(1, Math.max(0, smoothness))
    );
  }
</script>

<ModalDialog title="Subdivide" kicker="Mesh" onClose={onCancel}>
  <p class="summary">{summary}</p>
  <div class="fields">
    <label>
      <span>Number of cuts</span>
      <NumberField
        label="Number of cuts"
        value={cuts}
        step={1}
        precision={0}
        min={1}
        max={MAX_SUBDIVIDE_CUTS}
        framed
        onCommit={(value) => (cuts = Math.round(value))}
      />
    </label>
    <label>
      <span>Smoothness</span>
      <NumberField
        label="Subdivide smoothness"
        value={smoothness * 100}
        step={5}
        precision={0}
        min={0}
        max={100}
        unit="%"
        framed
        onCommit={(value) => (smoothness = value / 100)}
      />
    </label>
  </div>
  <p class="hint">
    Cuts split every selected edge into equal segments. Smoothness bends the new
    points outward along the surrounding curvature while original corners stay
    fixed. Open boundaries remain straight.
  </p>
  <p class="hint">
    Quads receive a full grid. Triangles and n-gons use quad-based rings, and
    neighboring faces absorb boundary cuts as n-gons instead of triangle fans.
  </p>

  {#snippet actions()}
    <ActionButton label="Cancel" onActivate={onCancel} />
    <ActionButton
      label="Subdivide"
      variant="primary"
      icon="subdivide"
      onActivate={apply}
    />
  {/snippet}
</ModalDialog>

<style>
  .summary,
  .hint {
    margin: 0;
    color: var(--text-secondary);
    font-size: var(--text-sm);
    line-height: var(--leading-body);
  }

  .hint {
    margin-top: var(--space-2);
    color: var(--text-tertiary);
    font-size: var(--text-2xs);
  }

  .fields {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--space-3);
    margin: var(--space-3) 0;
  }

  label {
    display: flex;
    flex-direction: column;
    gap: var(--field-label-gap);
    color: var(--text-secondary);
    font-size: var(--text-2xs);
  }
</style>
