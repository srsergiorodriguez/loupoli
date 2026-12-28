<script lang="ts">
  import Icon from '../Icons/Icon.svelte';
  import SeamAnglePopover from './SeamAnglePopover.svelte';
  import type { EditorSession } from '../../editor/EditorSession.svelte';
  import type { MeshActionKind, SeamAngleScope } from '../../editor/types';
  import {
    command as commandDefinition,
    commandTooltipFor,
    MESH_ACTION_COMMANDS
  } from '../../input/commands';
  import { shortcut as shortcutDefinition } from '../../input/shortcuts';

  /** Session projection for the primary topology action dock. */
  interface Props {
    session: EditorSession;
  }

  let { session }: Props = $props();

  const primaryKinds: readonly MeshActionKind[] = [
    'extrude',
    'inset',
    'bevel',
    'loop-cut'
  ];
  const actions = primaryKinds.map((kind) => {
    const command = MESH_ACTION_COMMANDS[kind];
    const definition = commandDefinition(command);
    return {
      kind,
      command,
      label: definition.label,
      icon: definition.icon ?? 'bevel'
    };
  });

  const workspace = $derived(session.snapshot.workspace);
  const activeNode = $derived(
    session.snapshot.nodes.find(
      (node) => node.id === session.snapshot.activeNodeId
    ) ?? null
  );
  const activeKind = $derived(session.snapshot.actionState?.kind ?? null);
  const busy = $derived(
    session.snapshot.actionState !== null &&
      session.snapshot.actionState.phase !== 'armed'
  );
  const showModelDock = $derived(
    workspace === 'model' &&
      actions.some(
        (action) => session.snapshot.meshActions[action.kind].available
      )
  );
  const hasSeamSelection = $derived(
    (session.snapshot.selectionMode === 'edge' &&
      session.snapshot.selectedElements.length > 0) ||
      (session.snapshot.uvSelectionMode === 'edge' &&
        session.snapshot.uvSelectedCorners.length > 0)
  );
  const hasSeamFaceSelection = $derived(
    (session.snapshot.uvSelectionMode === 'face' ||
      session.snapshot.uvSelectionMode === 'island') &&
      session.snapshot.uvSelectedCorners.length > 0
  );
  const showSeamDock = $derived(
    workspace === 'uv' &&
      session.can('seamAuthoring') &&
      activeNode !== null &&
      activeNode.reference === null &&
      session.snapshot.activeGroupId === null
  );
  const seamCount = $derived(session.snapshot.seamCount);

  let seamAngleOpen = $state(false);
  let seamAngle = $state(60);
  let seamScope = $state<SeamAngleScope>('all');
  let seamAngleButton: HTMLButtonElement | undefined = $state();

  const seamAnglePreviewCount = $derived.by(() => {
    if (!seamAngleOpen || !showSeamDock) {
      return 0;
    }
    // Reading the snapshot makes the preview follow selection and undo changes.
    const snapshot = session.snapshot;
    void snapshot.activeNodeId;
    void snapshot.seamCount;
    void snapshot.uvSelectionMode;
    void snapshot.uvSelectedCorners.length;
    return session.seamAnglePreview(seamAngle, seamScope);
  });

  $effect(() => {
    if (!showSeamDock) {
      seamAngleOpen = false;
    }
  });

  $effect(() => {
    if (!hasSeamFaceSelection && seamScope === 'selected-faces') {
      seamScope = 'all';
    }
  });

  function openSeamAngleOptions(): void {
    seamScope = hasSeamFaceSelection ? 'selected-faces' : 'all';
    seamAngleOpen = true;
  }

  function toggleSeamAngleOptions(): void {
    if (seamAngleOpen) {
      seamAngleOpen = false;
      return;
    }
    openSeamAngleOptions();
  }

  function tooltip(action: (typeof actions)[number]): string {
    const state = session.snapshot.meshActions[action.kind];
    return state.available
      ? commandTooltipFor(action.command)
      : `${action.label} — ${state.reason ?? 'Unavailable'}`;
  }

  function shortcut(action: (typeof actions)[number]): string {
    const id = commandDefinition(action.command).shortcut;
    return id ? shortcutDefinition(id).display : '';
  }
</script>

{#if showSeamDock}
  <aside class="action-dock loupoli-panel" aria-label="UV seam actions">
    <div class="action-grid">
      <button
        type="button"
        disabled={!hasSeamSelection}
        aria-label="Toggle seams on the selected edges"
        title={hasSeamSelection
          ? 'Toggle seams on the selected edges'
          : 'Select edges to toggle seams'}
        onclick={() => session.toggleSelectedSeams()}
      >
        <Icon name="seam" size={20} />
        <span>Seam</span>
      </button>
      <button
        type="button"
        disabled={!hasSeamFaceSelection}
        aria-label="Mark selected face boundary as seams"
        title={hasSeamFaceSelection
          ? 'Mark the boundary of the selected faces as seams'
          : 'Select faces to mark their boundary'}
        onclick={() => session.markFaceBoundarySeams()}
      >
        <Icon name="seam-boundary" size={20} />
        <span>Boundary</span>
      </button>
      <button
        type="button"
        bind:this={seamAngleButton}
        aria-haspopup="dialog"
        aria-expanded={seamAngleOpen}
        aria-label="Mark seams by face angle"
        title="Mark seams by face angle"
        onclick={toggleSeamAngleOptions}
      >
        <Icon name="seam-angle" size={20} />
        <span>By angle…</span>
      </button>
      <button
        type="button"
        disabled={seamCount === 0}
        aria-label="Clear all seams"
        title={seamCount === 0
          ? 'No seams to clear'
          : `Clear all ${seamCount} seam${seamCount === 1 ? '' : 's'}`}
        onclick={() => session.clearAllSeams()}
      >
        <Icon name="seam-clear" size={20} />
        <span>Unseam all</span>
      </button>
    </div>
    {#if seamAngleOpen}
      <SeamAnglePopover
        {session}
        anchor={seamAngleButton}
        angle={seamAngle}
        scope={seamScope}
        hasFaceSelection={hasSeamFaceSelection}
        previewCount={seamAnglePreviewCount}
        onAngleChange={(value) => (seamAngle = value)}
        onScopeChange={(value) => (seamScope = value)}
        onClose={() => (seamAngleOpen = false)}
      />
    {/if}
  </aside>
{:else if showModelDock && session.snapshot.activeNodeId !== null && session.snapshot.activeGroupId === null}
  <aside class="action-dock loupoli-panel" aria-label="Primary topology actions">
    <div class="action-grid">
      {#each actions as action (action.kind)}
        <button
          type="button"
          class:active={activeKind === action.kind}
          aria-pressed={activeKind === action.kind}
          aria-keyshortcuts={shortcut(action) || undefined}
          disabled={!session.snapshot.meshActions[action.kind].available || busy}
          aria-label={tooltip(action)}
          title={tooltip(action)}
          onclick={() => session.armAction(action.kind)}
        >
          <Icon name={action.icon} size={20} />
          <span>{action.label}</span>
        </button>
      {/each}
    </div>
  </aside>
{/if}

<style>
  .action-dock {
    position: fixed;
    z-index: var(--z-hud);
    left: var(--app-inset-left);
    bottom: calc(var(--safe-bottom) + var(--status-h) + var(--space-3));
    padding: 4px;
    border-radius: var(--radius-lg);
    -webkit-backdrop-filter: blur(var(--blur-panel));
    backdrop-filter: blur(var(--blur-panel));
  }

  .action-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(64px, 1fr));
    gap: 4px;
  }

  button {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    min-width: 64px;
    min-height: var(--hit-min);
    gap: 3px;
    padding: 4px 6px;
    border: var(--hairline) solid var(--border-subtle);
    border-radius: var(--radius-md);
    background: var(--bg-input);
    color: var(--text-secondary);
    font-family: var(--font-body);
    font-size: var(--text-2xs);
    line-height: 1.1;
    cursor: pointer;
  }

  button:hover:not(:disabled) {
    color: var(--text-primary);
    background: var(--bg-hover);
  }

  button.active {
    border-color: var(--border-focus);
    color: var(--accent-primary);
    background: var(--bg-selected);
  }

  button:disabled {
    opacity: 0.42;
    cursor: default;
  }
</style>
