<script lang="ts">
  import ModalDialog from '../Primitives/ModalDialog.svelte';
  import TabBar from '../Primitives/TabBar.svelte';
  import SliderField from '../Primitives/SliderField.svelte';
  import SliderNumberField from '../Primitives/SliderNumberField.svelte';
  import Switch from '../Primitives/Switch.svelte';
  import InlineNameField from '../Primitives/InlineNameField.svelte';
  import ActionButton from '../Primitives/ActionButton.svelte';
  import BrushTestPad from './BrushTestPad.svelte';
  import type { EditorSession } from '../../editor/EditorSession.svelte';
  import type {
    BrushCharacter,
    PaintBrushDefinition
  } from '../../paint/brushLibrary';

  interface Props {
    session: EditorSession;
    onClose: () => void;
  }

  let { session, onClose }: Props = $props();

  const brushes = $derived(session.snapshot.paintBrushes);
  const builtIns = $derived(brushes.filter((brush) => brush.builtIn));
  const customs = $derived(brushes.filter((brush) => !brush.builtIn));
  function initialBrushId(): string | null {
    return session.snapshot.paintPreset;
  }

  function initialBrush(): PaintBrushDefinition | null {
    const id = initialBrushId();
    return id === null
      ? null
      : (session.snapshot.paintBrushes.find((brush) => brush.id === id) ?? null);
  }

  const openingBrush = initialBrush();
  let selectedId = $state<string | null>(openingBrush?.id ?? null);
  let draftName = $state(
    openingBrush
      ? openingBrush.builtIn
        ? `${openingBrush.name} Copy`
        : openingBrush.name
      : 'Custom brush'
  );
  let tab = $state('shape');
  let draft = $state<BrushCharacter>(
    openingBrush ? characterOf(openingBrush) : currentCharacter()
  );

  const selectedBrush = $derived(
    brushes.find((brush) => brush.id === selectedId) ?? null
  );
  const tabs = [
    { id: 'shape', label: 'Shape' },
    { id: 'dynamics', label: 'Dynamics' },
    { id: 'stroke', label: 'Stroke' }
  ];

  function currentCharacter(): BrushCharacter {
    return {
      hardness: session.snapshot.paintHardness,
      smoothing: session.snapshot.paintSmoothing,
      spacing: session.snapshot.paintSpacing,
      noise: session.snapshot.paintNoise,
      pressureCurve: session.snapshot.paintPressureCurve,
      pressureMin: session.snapshot.paintPressureMin,
      pressureOpacity: session.snapshot.paintPressureOpacity,
      tiltEnabled: session.snapshot.paintTiltEnabled,
      taperIn: session.snapshot.paintTaperIn
    };
  }

  function characterOf(brush: PaintBrushDefinition): BrushCharacter {
    return {
      hardness: brush.hardness,
      smoothing: brush.smoothing,
      spacing: brush.spacing,
      noise: brush.noise,
      pressureCurve: brush.pressureCurve,
      pressureMin: brush.pressureMin,
      pressureOpacity: brush.pressureOpacity,
      tiltEnabled: brush.tiltEnabled,
      taperIn: brush.taperIn
    };
  }

  function sameCharacter(a: BrushCharacter, b: BrushCharacter): boolean {
    return (
      a.hardness === b.hardness &&
      a.smoothing === b.smoothing &&
      a.spacing === b.spacing &&
      a.noise === b.noise &&
      a.pressureCurve === b.pressureCurve &&
      a.pressureMin === b.pressureMin &&
      a.pressureOpacity === b.pressureOpacity &&
      a.tiltEnabled === b.tiltEnabled &&
      a.taperIn === b.taperIn
    );
  }

  function nameFor(brush: PaintBrushDefinition | null): string {
    if (!brush) {
      return 'Custom brush';
    }
    return brush.builtIn ? `${brush.name} Copy` : brush.name;
  }

  function load(brush: PaintBrushDefinition): void {
    selectedId = brush.id;
    draft = characterOf(brush);
    draftName = nameFor(brush);
    tab = 'shape';
  }

  function startNew(): void {
    selectedId = null;
    draft = currentCharacter();
    draftName = 'Custom brush';
    tab = 'shape';
  }

  function resetDraft(): void {
    if (selectedBrush) {
      load(selectedBrush);
    } else {
      draft = currentCharacter();
      draftName = 'Custom brush';
    }
  }

  function deleteSelected(): void {
    if (!selectedBrush || selectedBrush.builtIn) {
      return;
    }
    session.deletePaintBrush(selectedBrush.id);
    selectedId = null;
    draft = currentCharacter();
    draftName = 'Custom brush';
  }

  function apply(): void {
    const unchanged =
      selectedBrush !== null && sameCharacter(draft, characterOf(selectedBrush));
    session.applyPaintBrushDraft(draft, unchanged ? selectedId : null);
    onClose();
  }

  function save(): void {
    const id =
      selectedBrush !== null && !selectedBrush.builtIn
        ? selectedBrush.id
        : null;
    const savedId = session.savePaintBrush(draftName, draft, id);
    if (savedId !== null) {
      onClose();
    }
  }

  const dirty = $derived.by(() => {
    if (!selectedBrush) {
      return true;
    }
    const unchanged = sameCharacter(draft, characterOf(selectedBrush));
    if (selectedBrush.builtIn) {
      return !unchanged;
    }
    return !unchanged || draftName !== selectedBrush.name;
  });

  const testTool = $derived(
    session.snapshot.paintTool === 'eraser' ? 'eraser' : 'brush'
  );
</script>

<ModalDialog
  title="Brush Studio"
  kicker={selectedBrush?.builtIn ? 'Built-in brush' : selectedId ? 'Custom brush' : 'Unsaved brush'}
  width="860px"
  scrollBody
  {onClose}
>
  <div class="studio-layout">
    <aside class="brush-library" aria-label="Brush library">
      <div class="library-head">
        <span>Library</span>
        <span class="library-count">{brushes.length}</span>
      </div>
      <div class="library-list">
      <div class="library-group">
        <span class="library-label">Built-in</span>
        {#each builtIns as brush (brush.id)}
          <button
            type="button"
            class="library-row"
            class:active={selectedId === brush.id}
            onclick={() => load(brush)}
          >
            <span>{brush.name}</span>
            <span class="library-kind">Built-in</span>
          </button>
        {/each}
      </div>
      <div class="library-group">
        <span class="library-label">Custom</span>
        {#if customs.length === 0}
          <p class="library-empty">No saved brushes.</p>
        {:else}
          {#each customs as brush (brush.id)}
            <button
              type="button"
              class="library-row"
              class:active={selectedId === brush.id}
              onclick={() => load(brush)}
            >
              <span>{brush.name}</span>
              <span class="library-kind">Custom</span>
            </button>
          {/each}
        {/if}
      </div>
      </div>
      <div class="library-actions">
        <ActionButton label="New" icon="plus" onActivate={startNew} />
      </div>
    </aside>

    <section class="brush-editor">
      <div class="editor-top">
        <InlineNameField
          label="Brush name"
          value={draftName}
          onCommit={(value) => (draftName = value)}
        />
        <span class="editor-kind">
          {selectedBrush?.builtIn ? 'Built-in' : selectedId ? 'Custom' : 'New'}
        </span>
      </div>

      <div class="editor-main">
        <div class="editor-controls">
          <TabBar
            tabs={tabs}
            activeId={tab}
            ariaLabel="Brush settings"
            idPrefix="brush-studio"
            variant="secondary"
            onSelect={(id) => (tab = id)}
          />
          {#if tab === 'shape'}
            <SliderField
              label="Hardness"
              value={draft.hardness}
              percent
              onChange={(value) => (draft = { ...draft, hardness: value })}
            />
            <SliderField
              label="Spacing"
              value={draft.spacing}
              min={0.02}
              max={2}
              step={0.01}
              percent
              onChange={(value) => (draft = { ...draft, spacing: value })}
            />
            <p class="note">
              Spacing is a percentage of the pressure-adjusted diameter.
            </p>
          {:else if tab === 'dynamics'}
            <SliderField
              label="Pressure curve"
              value={draft.pressureCurve}
              min={0.2}
              max={4}
              step={0.05}
              precision={2}
              onChange={(value) =>
                (draft = { ...draft, pressureCurve: value })}
            />
            <SliderField
              label="Min size"
              value={draft.pressureMin}
              min={0}
              max={0.95}
              step={0.01}
              percent
              onChange={(value) =>
                (draft = { ...draft, pressureMin: value })}
            />
            <Switch
              label="Pressure affects opacity"
              checked={draft.pressureOpacity}
              onChange={(value) =>
                (draft = { ...draft, pressureOpacity: value })}
            />
            <Switch
              label="Tilt shapes stamp"
              checked={draft.tiltEnabled}
              onChange={(value) =>
                (draft = { ...draft, tiltEnabled: value })}
            />
          {:else}
            <SliderField
              label="Smoothing"
              value={draft.smoothing}
              min={0}
              max={0.96}
              step={0.01}
              precision={2}
              onChange={(value) =>
                (draft = { ...draft, smoothing: value })}
            />
            <SliderField
              label="Noise"
              value={draft.noise}
              onChange={(value) => (draft = { ...draft, noise: value })}
            />
            <SliderNumberField
              label="Taper"
              value={draft.taperIn}
              min={0}
              max={256}
              step={1}
              precision={0}
              unit="px"
              onChange={(value) => (draft = { ...draft, taperIn: value })}
            />
          {/if}
        </div>

        <div class="editor-preview">
          <div class="preview-head">
            <span>Test</span>
            <span class="preview-note">Current size, opacity, and color</span>
          </div>
          <BrushTestPad
            character={draft}
            size={session.snapshot.uvBrushSize}
            opacity={session.snapshot.uvBrushOpacity}
            color={session.snapshot.uvBrushColor}
            colorAlpha={session.snapshot.uvBrushColorAlpha}
            tool={testTool}
          />
        </div>
      </div>
    </section>
  </div>

  {#snippet actions()}
    <ActionButton label="Cancel" icon="close" onActivate={onClose} />
    {#if selectedBrush && !selectedBrush.builtIn}
      <ActionButton
        label="Delete"
        icon="trash"
        variant="danger"
        onActivate={deleteSelected}
      />
    {/if}
    <ActionButton label="Reset" icon="undo" onActivate={resetDraft} />
    <ActionButton
      label={selectedBrush?.builtIn ? 'Save as new brush' : 'Save brush'}
      icon="save"
      disabled={!dirty}
      onActivate={save}
    />
    <ActionButton label="Apply" icon="brush" variant="primary" onActivate={apply} />
  {/snippet}
</ModalDialog>

<style>
  .studio-layout {
    display: grid;
    grid-template-columns: 190px minmax(0, 1fr);
    min-height: 0;
    gap: var(--space-3);
  }

  .brush-library {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    min-height: 0;
    padding-right: var(--space-2);
    border-right: var(--hairline) solid var(--border-subtle);
  }

  .library-head,
  .preview-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    color: var(--text-tertiary);
    font-family: var(--font-ui);
    font-size: var(--text-xs);
    font-weight: var(--weight-semibold);
    letter-spacing: var(--tracking-label);
    text-transform: uppercase;
  }

  .library-count {
    color: var(--text-tertiary);
    font-family: var(--font-mono);
    font-weight: var(--weight-regular);
  }

  .library-list {
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    min-height: 0;
    overflow-y: auto;
    gap: var(--space-3);
  }

  .library-group {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .library-label {
    margin-bottom: var(--space-1);
    color: var(--text-tertiary);
    font-family: var(--font-mono);
    font-size: var(--text-2xs);
    text-transform: uppercase;
  }

  .library-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    min-height: var(--control-h);
    padding: 0 var(--space-2);
    border: var(--hairline) solid transparent;
    border-radius: var(--radius-xs);
    background: transparent;
    color: var(--text-secondary);
    font-family: var(--font-ui);
    font-size: var(--text-sm);
    text-align: left;
    cursor: pointer;
  }

  .library-row:hover {
    background: var(--bg-hover);
    color: var(--text-primary);
  }

  .library-row.active {
    border-color: var(--border-subtle);
    background: var(--bg-selected);
    color: var(--accent-primary);
  }

  .library-kind {
    color: var(--text-tertiary);
    font-family: var(--font-mono);
    font-size: var(--text-2xs);
  }

  @media (pointer: coarse) {
    .library-row {
      min-height: var(--hit-min);
    }
  }

  .library-empty {
    margin: 0;
    padding: var(--space-1) var(--space-2);
    color: var(--text-tertiary);
    font-size: var(--text-sm);
  }

  .library-actions {
    margin-top: auto;
    padding-top: var(--space-2);
    border-top: var(--hairline) solid var(--border-subtle);
  }

  .brush-editor {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    min-width: 0;
  }

  .editor-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
  }

  .editor-kind {
    color: var(--text-tertiary);
    font-family: var(--font-mono);
    font-size: var(--text-2xs);
    text-transform: uppercase;
  }

  .editor-main {
    display: grid;
    grid-template-columns: minmax(240px, 0.9fr) minmax(260px, 1.1fr);
    gap: var(--space-4);
    min-height: 0;
  }

  .editor-controls {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    min-width: 0;
  }

  .editor-preview {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    min-width: 0;
  }

  .preview-note {
    color: var(--text-tertiary);
    font-family: var(--font-mono);
    font-size: var(--text-2xs);
    font-weight: var(--weight-regular);
    letter-spacing: 0;
    text-transform: none;
  }

  .note {
    margin: 0;
    color: var(--text-tertiary);
    font-size: var(--text-xs);
  }

  @media (max-width: 760px) {
    .studio-layout {
      grid-template-columns: 1fr;
    }

    .brush-library {
      max-height: 34dvh;
      padding-right: 0;
      border-right: 0;
      border-bottom: var(--hairline) solid var(--border-subtle);
      padding-bottom: var(--space-2);
    }

    .library-list {
      overflow-y: auto;
    }

    .library-group {
      flex-direction: row;
      flex-wrap: wrap;
    }

    .library-label {
      width: 100%;
    }

    .library-row {
      flex: 1 1 140px;
    }

    .editor-main {
      grid-template-columns: 1fr;
    }
  }
</style>
