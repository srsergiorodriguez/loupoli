<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import type { Snippet } from 'svelte';
  import IconButton from './IconButton.svelte';

  /** A non-modal floating panel with a draggable header. */
  interface Props {
    title: string;
    kicker?: string;
    width?: number;
    initialX?: number;
    initialY?: number;
    children: Snippet;
    actions?: Snippet;
    onClose: () => void;
  }

  interface DragState {
    readonly pointerId: number;
    readonly startX: number;
    readonly startY: number;
    readonly originX: number;
    readonly originY: number;
  }

  let {
    title,
    kicker = '',
    width = 380,
    initialX = 16,
    initialY = 16,
    children,
    actions,
    onClose
  }: Props = $props();

  const titleId = `floating-panel-title-${Math.random().toString(36).slice(2, 9)}`;
  const margin = 12;
  let panel: HTMLDivElement;
  let x = $state(untrack(() => initialX));
  let y = $state(untrack(() => initialY));
  let drag: DragState | null = null;
  let opener: HTMLElement | null = null;

  /** Move the panel to the document body so fixed positioning ignores panel ancestors. */
  function portal(node: HTMLElement): { destroy(): void } {
    document.body.appendChild(node);
    return {
      destroy() {
        node.remove();
      }
    };
  }

  function viewportSize(): { width: number; height: number } {
    const viewport = window.visualViewport;
    return {
      width: viewport?.width ?? window.innerWidth,
      height: viewport?.height ?? window.innerHeight
    };
  }

  function keepInView(): void {
    if (!panel) {
      return;
    }
    const viewport = viewportSize();
    const maxX = Math.max(margin, viewport.width - panel.offsetWidth - margin);
    const maxY = Math.max(margin, viewport.height - panel.offsetHeight - margin);
    x = Math.min(Math.max(margin, x), maxX);
    y = Math.min(Math.max(margin, y), maxY);
  }

  function beginDrag(event: PointerEvent): void {
    if (event.pointerType === 'mouse' && event.button !== 0) {
      return;
    }
    if (
      event.target instanceof Element &&
      event.target.closest('button, input, select, textarea, a')
    ) {
      return;
    }
    drag = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originX: x,
      originY: y
    };
    const header = event.currentTarget as HTMLElement;
    header.setPointerCapture(event.pointerId);
    event.preventDefault();
  }

  function moveDrag(event: PointerEvent): void {
    if (!drag || event.pointerId !== drag.pointerId) {
      return;
    }
    const viewport = viewportSize();
    const maxX = Math.max(margin, viewport.width - panel.offsetWidth - margin);
    const maxY = Math.max(margin, viewport.height - panel.offsetHeight - margin);
    x = Math.min(
      Math.max(margin, drag.originX + event.clientX - drag.startX),
      maxX
    );
    y = Math.min(
      Math.max(margin, drag.originY + event.clientY - drag.startY),
      maxY
    );
  }

  function endDrag(event: PointerEvent): void {
    if (!drag || event.pointerId !== drag.pointerId) {
      return;
    }
    const header = event.currentTarget as HTMLElement;
    if (header.hasPointerCapture(event.pointerId)) {
      header.releasePointerCapture(event.pointerId);
    }
    drag = null;
  }

  function handleKeydown(event: KeyboardEvent): void {
    if (event.key !== 'Escape' || event.isComposing) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    onClose();
  }

  onMount(() => {
    opener =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    keepInView();
    panel.focus({ preventScroll: true });
    const sync = (): void => keepInView();
    window.addEventListener('resize', sync);
    window.visualViewport?.addEventListener('resize', sync);
    const observer = new ResizeObserver(sync);
    observer.observe(panel);
    return () => {
      window.removeEventListener('resize', sync);
      window.visualViewport?.removeEventListener('resize', sync);
      observer.disconnect();
      if (opener?.isConnected) {
        opener.focus({ preventScroll: true });
      }
    };
  });
</script>

<div
  bind:this={panel}
  use:portal
  class="floating-panel loupoli-panel"
  role="dialog"
  aria-modal="false"
  aria-labelledby={titleId}
  tabindex="-1"
  style={`left:${x}px; top:${y}px; width:min(${width}px, calc(100vw - 24px)); max-height:calc(100dvh - ${y}px - var(--safe-bottom) - 12px);`}
  onkeydown={handleKeydown}
>
  <header
    role="group"
    aria-label="Panel header; drag to move"
    title="Drag to move"
    onpointerdown={beginDrag}
    onpointermove={moveDrag}
    onpointerup={endDrag}
    onpointercancel={endDrag}
  >
    <div>
      {#if kicker}<span class="kicker">{kicker}</span>{/if}
      <h2 id={titleId}>{title}</h2>
    </div>
    <IconButton
      label="Close panel"
      icon="close"
      tooltip="Close"
      onActivate={onClose}
    />
  </header>

  <div class="panel-body">
    {@render children()}
  </div>

  {#if actions}
    <footer>
      {@render actions()}
    </footer>
  {/if}
</div>

<style>
  .floating-panel {
    position: fixed;
    z-index: var(--z-popover);
    display: flex;
    flex-direction: column;
    box-sizing: border-box;
    overflow: hidden;
    border: var(--hairline) solid var(--border-strong);
    border-radius: var(--radius-lg);
    background: var(--bg-panel);
    color: var(--text-primary);
    box-shadow: var(--shadow-popover);
    outline: none;
  }

  header {
    display: flex;
    flex: 0 0 auto;
    align-items: flex-start;
    justify-content: space-between;
    gap: var(--space-3);
    padding: var(--space-3) var(--space-3) var(--space-2);
    border-bottom: var(--hairline) solid var(--border-subtle);
    cursor: grab;
    touch-action: none;
    user-select: none;
  }

  header:active {
    cursor: grabbing;
  }

  .kicker {
    display: block;
    color: var(--text-tertiary);
    font-family: var(--font-ui);
    font-size: var(--text-xs);
    font-weight: var(--weight-semibold);
    letter-spacing: 0.12em;
  }

  h2 {
    margin: 2px 0 0;
    color: var(--text-primary);
    font-family: var(--font-ui);
    font-size: var(--text-lg);
    font-weight: var(--weight-medium);
  }

  .panel-body {
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    gap: var(--space-2);
    min-height: 0;
    overflow: auto;
    padding: var(--space-3);
  }

  footer {
    display: flex;
    flex: 0 0 auto;
    flex-wrap: wrap;
    align-items: center;
    justify-content: flex-end;
    gap: var(--space-1);
    padding: var(--space-2) var(--space-3)
      calc(var(--space-3) + var(--safe-bottom));
    border-top: var(--hairline) solid var(--border-subtle);
  }
</style>
