<script lang="ts">
  import SegmentedControl from '../Primitives/SegmentedControl.svelte';
  import Switch from '../Primitives/Switch.svelte';
  import NumberField from '../Primitives/NumberField.svelte';
  import { LENGTH_UNITS, type LengthUnit } from '../../units/units';
  import type { EditorSession } from '../../editor/EditorSession.svelte';

  /** General project and application settings. */
  interface Props {
    session: EditorSession;
  }

  let { session }: Props = $props();

  const lengthUnitOptions = LENGTH_UNITS.map((unit) => ({
    id: unit,
    label: unit
  }));

  const autosaveLabel = $derived.by(() => {
    if (!session.snapshot.autosaveEnabled) {
      return 'Paused';
    }
    if (session.snapshot.autosaveError) {
      return 'Error';
    }
    switch (session.snapshot.autosaveStatus) {
      case 'saving':
        return 'Saving…';
      case 'saved':
        return 'Saved';
      case 'dirty':
        return 'Waiting to save';
      default:
        return 'Ready';
    }
  });

  const autosaveState = $derived(
    !session.snapshot.autosaveEnabled
      ? 'paused'
      : session.snapshot.autosaveError
        ? 'error'
        : session.snapshot.autosaveStatus
  );

  const workspaceLabel = $derived(
    session.snapshot.workspace.charAt(0).toUpperCase() +
      session.snapshot.workspace.slice(1)
  );

  const autosaveDetail = $derived.by(() => {
    if (session.snapshot.autosaveError) {
      return session.snapshot.autosaveError;
    }
    if (!session.snapshot.autosaveEnabled) {
      return 'Background checkpoints are paused until you resume them.';
    }
    if (session.snapshot.lastAutosavedAt) {
      return `Last saved ${new Date(
        session.snapshot.lastAutosavedAt
      ).toLocaleTimeString()}`;
    }
    return 'Checkpoints are written every 30 seconds while the project is dirty.';
  });
</script>

<div class="settings-panel">
  <header class="panel-head">
    <div>
      <p class="eyebrow">General</p>
      <h3>Project and application</h3>
    </div>
    <p class="summary">
      Preferences that affect the whole project, painting, or the way this session preserves work.
    </p>
  </header>

  <section class="settings-section" aria-labelledby="units-heading">
    <div class="section-copy">
      <h4 id="units-heading">Display units</h4>
      <p>
        Geometry always stays in metres. This only changes how lengths, dimensions, and action readouts are shown and entered.
      </p>
    </div>
    <div class="unit-control">
      <SegmentedControl
        label="Project display units"
        options={lengthUnitOptions}
        value={session.snapshot.lengthUnit}
        variant="workspace"
        onSelect={(unit) => session.setLengthUnit(unit as LengthUnit)}
      />
      <span class="fine-print">1 unit = 1 m · imports and exports choose units explicitly</span>
    </div>
  </section>

  <section class="settings-section" aria-labelledby="autosave-heading">
    <div class="section-copy">
      <h4 id="autosave-heading">Background autosave</h4>
      <p>
        A local recovery checkpoint is written while the project is dirty. Pausing does not affect manual saves.
      </p>
    </div>
    <div class="autosave-control">
      <span class="state" data-state={autosaveState}>
        {autosaveLabel}
      </span>
      <Switch
        label="Enable background autosave"
        description={autosaveDetail}
        checked={session.snapshot.autosaveEnabled}
        onChange={(enabled) => session.setAutosaveEnabled(enabled)}
      />
    </div>
  </section>

  <section class="settings-section" aria-labelledby="bleed-heading">
    <div class="section-copy">
      <h4 id="bleed-heading">Paint edge bleed</h4>
      <p>
        Every paint gesture copies its changed UV-edge colour this many pixels into empty texture gutter. This hides filtered seams without painting over another UV island or crossing a paint-selection boundary.
      </p>
    </div>
    <div class="paint-control">
      <div class="paint-number">
        <span class="control-label">Gutter width</span>
        <NumberField
          value={session.snapshot.paintBleedPixels}
          label="Paint edge bleed"
          step={1}
          precision={0}
          min={0}
          max={16}
          unit="px"
          framed
          onCommit={(value) => session.setPaintBleedPixels(value)}
        />
      </div>
      <span class="fine-print">0 disables · stored on this device · fills only the existing gutter</span>
    </div>
  </section>

  <section class="settings-section" aria-labelledby="session-heading">
    <div class="section-copy">
      <h4 id="session-heading">Session</h4>
      <p>
        Workspace layout, selection, camera framing, and active-object state are session-only. The project file stores document data.
      </p>
    </div>
    <dl class="facts">
      <div>
        <dt>Project</dt>
        <dd>{session.snapshot.projectName}</dd>
      </div>
      <div>
        <dt>Active object</dt>
        <dd>{session.snapshot.objectName}</dd>
      </div>
      <div>
        <dt>Workspace</dt>
        <dd>{workspaceLabel}</dd>
      </div>
    </dl>
  </section>
</div>

<style>
  .settings-panel {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    width: 100%;
    max-width: none;
    margin: 0;
    padding-bottom: var(--space-4);
  }

  .panel-head {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: var(--space-5);
    padding-bottom: var(--space-3);
    border-bottom: var(--hairline) solid var(--border-subtle);
  }

  .eyebrow {
    margin: 0 0 var(--space-1);
    color: var(--text-tertiary);
    font-family: var(--font-mono);
    font-size: var(--text-md);
  }

  h3 {
    margin: 0;
    color: var(--text-primary);
    font-family: var(--font-ui);
    font-size: var(--text-2xl);
    font-weight: var(--weight-medium);
    line-height: var(--leading-tight);
  }

  .summary {
    max-width: 56ch;
    margin: 0;
    color: var(--text-secondary);
    font-size: var(--text-lg);
    line-height: var(--leading-body);
    text-align: right;
  }

  .settings-section {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(260px, 0.9fr);
    align-items: start;
    gap: var(--space-5);
    padding: var(--space-3);
    border: var(--hairline) solid var(--border-subtle);
    border-radius: var(--radius-md);
    background: var(--bg-input);
  }

  h4 {
    margin: 0;
    color: var(--text-primary);
    font-family: var(--font-ui);
    font-size: var(--text-lg);
    font-weight: var(--weight-semibold);
  }

  p {
    max-width: 58ch;
    margin: var(--space-1) 0 0;
    color: var(--text-tertiary);
    font-size: var(--text-lg);
    line-height: var(--leading-body);
  }

  .unit-control,
  .autosave-control,
  .paint-control {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    min-width: 0;
  }

  .paint-number {
    display: flex;
    flex-direction: column;
    gap: var(--field-label-gap);
    width: 140px;
    max-width: 100%;
  }

  .control-label {
    color: var(--text-tertiary);
    font-size: var(--text-md);
  }

  .fine-print {
    color: var(--text-tertiary);
    font-family: var(--font-mono);
    font-size: var(--text-md);
    line-height: var(--leading-ui);
  }

  .state {
    align-self: flex-start;
    padding: 2px 8px;
    border: var(--hairline) solid var(--border-subtle);
    border-radius: var(--radius-pill);
    color: var(--text-tertiary);
    font-family: var(--font-mono);
    font-size: var(--text-md);
  }

  .state[data-state='saved'] {
    border-color: var(--accent-primary);
    color: var(--accent-primary);
  }

  .state[data-state='error'] {
    border-color: var(--accent-warning);
    color: var(--accent-warning);
  }

  .facts {
    display: flex;
    flex-direction: column;
    gap: 1px;
    margin: 0;
    overflow: hidden;
    border: var(--hairline) solid var(--border-subtle);
    border-radius: var(--radius-sm);
    background: var(--border-subtle);
  }

  .facts div {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: var(--space-2);
    padding: var(--space-2);
    background: var(--bg-input);
  }

  .facts dt {
    color: var(--text-tertiary);
    font-size: var(--text-md);
  }

  .facts dd {
    margin: 0;
    color: var(--text-primary);
    font-family: var(--font-mono);
    font-size: var(--text-md);
  }

  @media (max-width: 760px) {
    .panel-head,
    .settings-section {
      grid-template-columns: minmax(0, 1fr);
      flex-direction: column;
      align-items: flex-start;
      gap: var(--space-2);
    }

    .panel-head {
      display: flex;
    }

    .summary {
      text-align: left;
    }
  }
</style>
