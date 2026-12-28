<script lang="ts">
  /** A compact visible value that adjusts when dragged horizontally. */
  interface Props {
    label: string;
    value: string;
    valueNow: number;
    valueMin: number;
    valueMax: number;
    title: string;
    ariaLabel?: string;
    onScrub: (deltaX: number, fine: boolean) => void;
    onStep: (direction: -1 | 1, fine: boolean) => void;
  }

  let {
    label,
    value,
    valueNow,
    valueMin,
    valueMax,
    title,
    ariaLabel = label,
    onScrub,
    onStep
  }: Props = $props();

  let pointer: { pointerId: number; lastX: number } | null = null;
  let dragging = $state(false);

  function pointerDown(event: PointerEvent): void {
    if (event.pointerType === 'mouse' && event.button !== 0) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    pointer = { pointerId: event.pointerId, lastX: event.clientX };
    dragging = true;
    try {
      (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    } catch {
      // The pointer may already have ended; window-level movement still works.
    }
  }

  function pointerMove(event: PointerEvent): void {
    if (!pointer || pointer.pointerId !== event.pointerId) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    const deltaX = event.clientX - pointer.lastX;
    if (deltaX !== 0) {
      pointer.lastX = event.clientX;
      onScrub(deltaX, event.shiftKey);
    }
  }

  function pointerEnd(event: PointerEvent): void {
    if (!pointer || pointer.pointerId !== event.pointerId) {
      return;
    }
    pointer = null;
    dragging = false;
  }

  function keyDown(event: KeyboardEvent): void {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    onStep(event.key === 'ArrowLeft' ? -1 : 1, event.shiftKey);
  }
</script>

<div
  class="scrub-chip"
  class:dragging
  role="slider"
  tabindex="0"
  aria-label={ariaLabel}
  aria-valuenow={valueNow}
  aria-valuemin={valueMin}
  aria-valuemax={valueMax}
  aria-valuetext={value}
  title={title}
  onpointerdown={pointerDown}
  onpointermove={pointerMove}
  onpointerup={pointerEnd}
  onpointercancel={pointerEnd}
  onlostpointercapture={pointerEnd}
  onkeydown={keyDown}
>
  <span class="chip-label">{label}</span>
  <span class="chip-value">{value}</span>
</div>

<style>
  .scrub-chip {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-height: var(--control-h);
    padding: 0 var(--space-2);
    border: var(--hairline) solid var(--border-subtle);
    border-radius: var(--radius-md);
    background: var(--bg-input);
    color: var(--text-secondary);
    font-family: var(--font-mono);
    font-size: var(--text-2xs);
    line-height: 1;
    white-space: nowrap;
    cursor: ew-resize;
    touch-action: none;
    user-select: none;
    -webkit-user-select: none;
  }

  .scrub-chip:hover,
  .scrub-chip.dragging {
    border-color: color-mix(
      in srgb,
      var(--accent-primary) 45%,
      var(--border-subtle)
    );
    background: var(--bg-hover);
    color: var(--text-primary);
  }

  .scrub-chip.dragging {
    border-color: var(--accent-primary);
  }

  .scrub-chip:focus-visible {
    outline: 2px solid var(--accent-primary);
    outline-offset: 2px;
  }

  .chip-label {
    color: var(--text-tertiary);
    font-family: var(--font-ui);
    font-size: var(--text-2xs);
    letter-spacing: var(--tracking-label);
    text-transform: uppercase;
  }

  .chip-value {
    color: var(--text-secondary);
    font-variant-numeric: tabular-nums;
  }
</style>
