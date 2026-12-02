<script lang="ts">
  import ModalDialog from '../Primitives/ModalDialog.svelte';
  import NumberField from '../Primitives/NumberField.svelte';
  import ColorField from '../Primitives/ColorField.svelte';
  import SelectField from '../Primitives/SelectField.svelte';
  import Switch from '../Primitives/Switch.svelte';
  import ActionButton from '../Primitives/ActionButton.svelte';
  import type { NodeSummary } from '../../scene/MeshNode';
  import {
    MAX_SCATTER_INSTANCES,
    type ScatterOptions
  } from '../../editor/commands/ScatterInstancesCommand';

  /** Scatter linked copies over the evaluated vertices of one emitter. */
  interface Props {
    nodes: readonly NodeSummary[];
    initialEmitterId: string | null;
    initialPrototypeIds: readonly string[];
    onCancel: () => void;
    onApply: (
      emitterId: string,
      prototypeIds: readonly string[],
      options: ScatterOptions
    ) => void;
  }

  let {
    nodes,
    initialEmitterId,
    initialPrototypeIds,
    onCancel,
    onApply
  }: Props = $props();

  const emitters = $derived(
    nodes.filter((node) => !node.reference)
  );
  const emitterOptions = $derived(
    emitters.map((node) => ({ value: node.id, label: node.name }))
  );
  // The dialog is recreated when opened; these are one-time defaults.
  // svelte-ignore state_referenced_locally
  let emitterId = $state(initialEmitterId ?? emitters[0]?.id ?? '');
  // svelte-ignore state_referenced_locally
  let prototypeIds = $state(
    new Set(
      initialPrototypeIds.filter(
        (id) =>
          id !== (initialEmitterId ?? emitters[0]?.id ?? '') &&
          emitters.some((node) => node.id === id)
      )
    )
  );
  let count = $state(32);
  let seed = $state(1);
  let minScale = $state(0.85);
  let maxScale = $state(1.15);
  let jitter = $state(0.15);
  let randomRotation = $state(true);
  let alignNormals = $state(true);
  let tintColor = $state('#ffffff');
  let colorVariation = $state(0);

  const prototypes = $derived(
    emitters.filter((node) => node.id !== emitterId)
  );
  const canApply = $derived(prototypeIds.size > 0 && emitterId.length > 0);

  function togglePrototype(id: string, checked: boolean): void {
    const next = new Set(prototypeIds);
    if (checked) {
      next.add(id);
    } else {
      next.delete(id);
    }
    prototypeIds = next;
  }

  function apply(): void {
    if (!canApply) {
      return;
    }
    onApply(emitterId, [...prototypeIds], {
      count: Math.min(MAX_SCATTER_INSTANCES, Math.max(1, Math.round(count))),
      seed: Math.max(0, Math.round(seed)),
      minScale: Math.max(0.01, minScale),
      maxScale: Math.max(Math.max(0.01, minScale), maxScale),
      jitter: Math.max(0, jitter),
      randomRotation,
      alignNormals,
      tintColor,
      colorVariation
    });
  }
</script>

<ModalDialog
  title="Scatter linked copies"
  kicker="Instances"
  scrollBody
  onClose={onCancel}
>
  <p class="summary">
    Place linked copies of the chosen prototypes on the emitter's evaluated
    vertices. Editing a prototype's topology updates every copy; transforms
    remain independent.
  </p>

  <div class="fields">
    <SelectField
      label="Emitter"
      value={emitterId}
      options={emitterOptions}
      onChange={(value) => {
        emitterId = value;
        if (prototypeIds.has(value)) {
          const next = new Set(prototypeIds);
          next.delete(value);
          prototypeIds = next;
        }
      }}
    />
    <label class="field">
      <span>Max instances</span>
      <NumberField
        label="Max instances"
        value={count}
        step={1}
        precision={0}
        min={1}
        max={MAX_SCATTER_INSTANCES}
        framed
        onCommit={(value) => (count = value)}
      />
    </label>
    <label class="field">
      <span>Seed</span>
      <NumberField
        label="Seed"
        value={seed}
        step={1}
        precision={0}
        min={0}
        max={2147483647}
        framed
        onCommit={(value) => (seed = value)}
      />
    </label>
    <label class="field">
      <span>Jitter</span>
      <NumberField
        label="Jitter"
        value={jitter}
        step={0.05}
        precision={2}
        min={0}
        max={10}
        unit="m"
        framed
        onCommit={(value) => (jitter = value)}
      />
    </label>
    <label class="field">
      <span>Scale min</span>
      <NumberField
        label="Scale min"
        value={minScale}
        step={0.05}
        precision={2}
        min={0.01}
        max={100}
        unit="×"
        framed
        onCommit={(value) => (minScale = value)}
      />
    </label>
    <label class="field">
      <span>Scale max</span>
      <NumberField
        label="Scale max"
        value={maxScale}
        step={0.05}
        precision={2}
        min={0.01}
        max={100}
        unit="×"
        framed
        onCommit={(value) => (maxScale = value)}
      />
    </label>
    <ColorField
      label="Tint"
      value={tintColor}
      onChange={(value) => (tintColor = value)}
    />
    <label class="field">
      <span>Color variation</span>
      <NumberField
        label="Color variation"
        value={colorVariation * 100}
        step={5}
        precision={0}
        min={0}
        max={100}
        unit="%"
        framed
        onCommit={(value) => (colorVariation = value / 100)}
      />
    </label>
  </div>

  <div class="prototypes">
    <p class="label">Prototypes</p>
    <div class="prototype-list">
      {#each prototypes as node (node.id)}
        <label class="prototype">
          <input
            type="checkbox"
            checked={prototypeIds.has(node.id)}
            onchange={(event) =>
              togglePrototype(node.id, event.currentTarget.checked)}
          />
          <span>{node.name}</span>
          {#if node.linked}<span class="linked">Linked</span>{/if}
        </label>
      {:else}
        <p class="empty">Add another object to use as a prototype.</p>
      {/each}
    </div>
  </div>

  <div class="switches">
    <Switch
      label="Align to surface"
      description="Orient local Z to the emitter vertex normal."
      checked={alignNormals}
      onChange={(value) => (alignNormals = value)}
    />
    <Switch
      label="Random rotation"
      description="Vary yaw per instance around the surface normal."
      checked={randomRotation}
      onChange={(value) => (randomRotation = value)}
    />
  </div>

  <p class="hint">
    If the emitter has fewer vertices than Max instances, every vertex receives
    one copy. Otherwise a deterministic subset is selected by Seed. Tint blends
    from white toward the chosen color; variation is per-instance. Up to
    {MAX_SCATTER_INSTANCES} copies are created per scatter.
  </p>

  {#snippet actions()}
    <ActionButton label="Cancel" onActivate={onCancel} />
    <ActionButton
      label="Scatter"
      variant="primary"
      icon="grid"
      disabled={!canApply}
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
    gap: var(--space-2) var(--space-3);
    margin: var(--space-3) 0;
  }

  .field {
    display: flex;
    flex-direction: column;
    gap: var(--field-label-gap);
    color: var(--text-tertiary);
    font-size: var(--text-2xs);
  }

  .prototypes {
    margin: var(--space-2) 0;
  }

  .label {
    margin: 0 0 var(--space-1);
    color: var(--text-tertiary);
    font-size: var(--text-2xs);
    font-weight: var(--weight-medium);
  }

  .prototype-list {
    max-height: 164px;
    overflow-y: auto;
    border: var(--hairline) solid var(--border-subtle);
    border-radius: var(--radius-sm);
    background: var(--bg-input);
  }

  .prototype {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    min-height: var(--control-h);
    padding: 0 var(--space-2);
    color: var(--text-primary);
    font-size: var(--text-xs);
    cursor: pointer;
  }

  .prototype + .prototype {
    border-top: var(--hairline) solid var(--border-subtle);
  }

  .prototype input {
    width: 18px;
    height: 18px;
    margin: 0;
    accent-color: var(--accent-primary);
  }

  .prototype span:nth-of-type(1) {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .linked {
    color: var(--accent-primary);
    font-family: var(--font-mono);
    font-size: var(--text-2xs);
  }

  .empty {
    margin: 0;
    padding: var(--space-2);
    color: var(--text-tertiary);
    font-size: var(--text-2xs);
  }

  .switches {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--space-3);
    margin-top: var(--space-2);
  }

  @media (max-width: 520px) {
    .fields,
    .switches {
      grid-template-columns: 1fr;
    }
  }
</style>
