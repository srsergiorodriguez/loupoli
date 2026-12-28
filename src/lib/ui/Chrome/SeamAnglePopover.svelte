<script lang="ts">
  import { onMount } from 'svelte';
  import ActionButton from '../Primitives/ActionButton.svelte';
  import NumberField from '../Primitives/NumberField.svelte';
  import SegmentedControl from '../Primitives/SegmentedControl.svelte';
  import type { EditorSession } from '../../editor/EditorSession.svelte';
  import type { SeamAngleScope } from '../../editor/types';

  /** Auto-seam settings anchored above the UV seam ActionDock. */
  interface Props {
    session: EditorSession;
    anchor: HTMLButtonElement | undefined;
    angle: number;
    scope: SeamAngleScope;
    hasFaceSelection: boolean;
    previewCount: number;
    onAngleChange: (angle: number) => void;
    onScopeChange: (scope: SeamAngleScope) => void;
    onClose: () => void;
  }

  let {
    session,
    anchor,
    angle,
    scope,
    hasFaceSelection,
    previewCount,
    onAngleChange,
    onScopeChange,
    onClose
  }: Props = $props();

  let host: HTMLDivElement;

  const scopeOptions = $derived([
    {
      id: 'all',
      label: 'Whole mesh',
      title: 'Consider every face on the active object'
    },
    {
      id: 'selected-faces',
      label: 'Selected faces',
      title: hasFaceSelection
        ? 'Only edges between selected faces; use Boundary for the selection perimeter'
        : 'Select faces in UV mode first',
      disabled: !hasFaceSelection
    }
  ]);

  const previewLabel = $derived(
    previewCount === 1 ? 'Adds 1 seam' : `Adds ${previewCount} seams`
  );

  function apply(): void {
    if (previewCount === 0) {
      return;
    }
    session.markSeamsByAngle(angle, scope);
    onClose();
  }

  onMount(() => {
    // Escape the dock's stacking context so the panel can sit above other HUDs.
    document.body.appendChild(host);
    const place = (): void => {
      if (!anchor) {
        return;
      }
      const rect = anchor.getBoundingClientRect();
      const margin = 8;
      const width = host.offsetWidth;
      const left = Math.min(
        Math.max(margin, rect.left),
        Math.max(margin, window.innerWidth - width - margin)
      );
      host.style.left = `${left}px`;
      host.style.bottom = `${Math.max(margin, window.innerHeight - rect.top + margin)}px`;
    };
    place();
    window.addEventListener('resize', place);
    const outside = (event: PointerEvent): void => {
      const target = event.target as Node;
      if (!host.contains(target) && !anchor?.contains(target)) {
        onClose();
      }
    };
    const escape = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    document.addEventListener('pointerdown', outside);
    window.addEventListener('keydown', escape);
    return () => {
      window.removeEventListener('resize', place);
      document.removeEventListener('pointerdown', outside);
      window.removeEventListener('keydown', escape);
      host.remove();
    };
  });
</script>

<div
  class="seam-angle-popover loupoli-panel"
  bind:this={host}
  role="dialog"
  aria-label="Mark seams by angle"
>
  <div class="seam-angle-head">
    <span>Seams by angle</span>
    <span class="seam-angle-meta">Add only</span>
  </div>
  <div class="seam-angle-setting">
    <span class="seam-angle-label">Angle limit</span>
    <div class="seam-angle-number">
      <NumberField
        label="Angle limit"
        value={angle}
        min={1}
        max={179}
        step={5}
        precision={0}
        unit="°"
        framed={true}
        onPreview={onAngleChange}
        onCommit={onAngleChange}
      />
    </div>
  </div>
  <div class="seam-angle-scope">
    <span class="seam-angle-label">Scope</span>
    <SegmentedControl
      label="Angle seam scope"
      options={scopeOptions}
      value={scope}
      onSelect={(id) => onScopeChange(id as SeamAngleScope)}
    />
  </div>
  <p class="seam-angle-preview" aria-live="polite">{previewLabel}</p>
  <p class="seam-angle-hint">
    Edges where adjacent faces bend by at least this angle. Existing seams stay
    marked.
  </p>
  <div class="seam-angle-actions">
    <ActionButton label="Close" onActivate={onClose} />
    <ActionButton
      label="Mark seams"
      variant="primary"
      disabled={previewCount === 0}
      onActivate={apply}
    />
  </div>
</div>

<style>
  .seam-angle-popover {
    position: fixed;
    z-index: var(--z-popover);
    box-sizing: border-box;
    width: min(284px, calc(100vw - var(--space-4)));
    max-height: calc(100dvh - var(--status-h) - var(--safe-bottom) - var(--space-4));
    overflow-y: auto;
    overscroll-behavior: contain;
    padding: var(--space-3);
  }

  .seam-angle-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: var(--space-2);
    color: var(--text-primary);
    font-family: var(--font-ui);
    font-size: var(--text-sm);
    font-weight: var(--weight-semibold);
  }

  .seam-angle-meta,
  .seam-angle-label {
    color: var(--text-tertiary);
    font-family: var(--font-mono);
    font-size: var(--text-2xs);
    font-weight: var(--weight-regular);
  }

  .seam-angle-scope {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2);
    margin-top: var(--space-2);
  }

  .seam-angle-setting {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 92px;
    align-items: center;
    gap: var(--space-2);
  }

  .seam-angle-number {
    min-width: 0;
  }

  .seam-angle-scope :global(.segmented) {
    max-width: 100%;
  }

  .seam-angle-preview {
    margin: var(--space-3) 0 0;
    color: var(--text-primary);
    font-family: var(--font-ui);
    font-size: var(--text-sm);
    font-weight: var(--weight-semibold);
  }

  .seam-angle-hint {
    margin: var(--space-1) 0 0;
    color: var(--text-tertiary);
    font-size: var(--text-2xs);
    line-height: var(--leading-ui);
  }

  .seam-angle-actions {
    display: flex;
    justify-content: flex-end;
    gap: var(--space-2);
    margin-top: var(--space-3);
  }
</style>
