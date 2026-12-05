<script lang="ts">
  import { onMount } from 'svelte';
  import {
    drawStamp,
    strokeRandom
  } from '../../paint/brush';
  import { StrokeSampler } from '../../paint/StrokeSampler';
  import { paintPressure, type PaintSample } from '../../paint/types';
  import type { BrushCharacter } from '../../paint/brushLibrary';

  interface Props {
    character: BrushCharacter;
    size: number;
    opacity: number;
    color: string;
    colorAlpha: number;
    tool: 'brush' | 'eraser';
  }

  let {
    character,
    size,
    opacity,
    color,
    colorAlpha,
    tool
  }: Props = $props();

  let canvas: HTMLCanvasElement;
  let host: HTMLDivElement;
  let width = $state(0);
  let height = $state(0);
  let sampler: StrokeSampler | null = null;
  let activePointer: number | null = null;
  let previewMode = $state(true);
  let random = strokeRandom(17);

  const settings = $derived({
    tool,
    color,
    colorAlpha,
    secondaryColor: color,
    secondaryColorAlpha: colorAlpha,
    radius: Math.max(1, Math.min(512, size / 2)),
    opacity,
    hardness: character.hardness,
    smoothing: character.smoothing,
    noise: character.noise,
    pressureOpacity: character.pressureOpacity,
    pressureCurve: character.pressureCurve,
    pressureMin: character.pressureMin,
    tiltEnabled: character.tiltEnabled,
    taperIn: character.taperIn,
    spacing: character.spacing,
    shapeFilled: true,
    gradient: 'linear' as const
  });

  const stampSettings = $derived({ ...settings, noise: 0 });

  function setup(): void {
    if (!canvas || width <= 0 || height <= 0) {
      return;
    }
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    const context = canvas.getContext('2d');
    if (!context) {
      return;
    }
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    clearCanvas();
  }

  function point(event: PointerEvent): PaintSample {
    const rect = canvas.getBoundingClientRect();
    return {
      x: event.clientX - rect.left,
      y: event.clientY - rect.top,
      pressure: paintPressure(event.pointerType, event.pressure),
      tiltX: event.tiltX,
      tiltY: event.tiltY
    };
  }

  function clearCanvas(): void {
    const context = canvas?.getContext('2d');
    if (!context || width <= 0 || height <= 0) {
      return;
    }
    context.clearRect(0, 0, width, height);
    if (tool === 'eraser') {
      context.fillStyle = 'rgba(150, 150, 150, 0.32)';
      context.fillRect(0, 0, width, height);
    }
  }

  function paintDabs(dabs: readonly import('../../paint/StrokeSampler').StrokeDab[]): void {
    const context = canvas?.getContext('2d');
    if (!context) {
      return;
    }
    for (const dab of dabs) {
      const tilt = character.tiltEnabled
        ? {
            x: Math.cos(dab.angle) * (1 - dab.aspect) * 90,
            y: Math.sin(dab.angle) * (1 - dab.aspect) * 90
          }
        : undefined;
      drawStamp(
        context,
        dab.x,
        dab.y,
        dab.radius,
        { ...stampSettings, opacity: stampSettings.opacity * dab.flow },
        1,
        random,
        tool === 'eraser',
        tilt
      );
    }
  }

  function begin(event: PointerEvent): void {
    if (activePointer !== null || event.button !== 0) {
      return;
    }
    if (previewMode) {
      previewMode = false;
      clearCanvas();
    }
    canvas.setPointerCapture(event.pointerId);
    activePointer = event.pointerId;
    random = strokeRandom(Math.floor(Math.random() * 0x7fffffff));
    sampler = new StrokeSampler({
      ...settings,
      random
    });
    paintDabs(sampler.begin(point(event)));
  }

  function move(event: PointerEvent): void {
    if (activePointer !== event.pointerId || !sampler) {
      return;
    }
    const events = event.getCoalescedEvents?.() ?? [];
    const samples = events.length > 0 ? events : [event];
    for (const sample of samples) {
      paintDabs(sampler.add(point(sample)));
    }
  }

  function end(event: PointerEvent): void {
    if (activePointer !== event.pointerId || !sampler) {
      return;
    }
    paintDabs(sampler.finish());
    activePointer = null;
    sampler = null;
    if (canvas.hasPointerCapture(event.pointerId)) {
      canvas.releasePointerCapture(event.pointerId);
    }
  }

  /**
   * Draw a deterministic curved sample that exercises the brush's pressure
   * response, spacing, smoothing, taper, and tilt over a full stroke.
   */
  function drawSample(): void {
    if (activePointer !== null || width <= 0 || height <= 0) {
      return;
    }
    clearCanvas();
    random = strokeRandom(41);
    const sample = new StrokeSampler({
      ...settings,
      random
    });
    const bezier = (a: number, b: number, c: number, d: number, t: number): number => {
      const inverse = 1 - t;
      return (
        inverse ** 3 * a +
        3 * inverse ** 2 * t * b +
        3 * inverse * t ** 2 * c +
        t ** 3 * d
      );
    };
    const pointAt = (t: number): PaintSample => {
      // Two cubic segments make a readable S with continuous direction at the
      // midpoint. Pressure rises to the center and falls at both ends so both
      // pressure size and taper are visible without a test stroke.
      const first = t <= 0.5;
      const local = first ? t * 2 : (t - 0.5) * 2;
      const x0 = first ? 0.78 : 0.5;
      const y0 = first ? 0.16 : 0.5;
      const x1 = first ? 0.35 : 0.75;
      const y1 = first ? 0.08 : 0.66;
      const x2 = first ? 0.25 : 0.68;
      const y2 = first ? 0.32 : 0.9;
      const x3 = first ? 0.5 : 0.3;
      const y3 = first ? 0.5 : 0.82;
      return {
        x: bezier(x0, x1, x2, x3, local) * width,
        y: bezier(y0, y1, y2, y3, local) * height,
        pressure: 0.08 + 0.92 * Math.sin(t * Math.PI) ** 0.72
      };
    };
    paintDabs(sample.begin(pointAt(0)));
    const samples = 52;
    for (let index = 1; index <= samples; index += 1) {
      paintDabs(sample.add(pointAt(index / samples)));
    }
    paintDabs(sample.finish());
  }

  function showSample(): void {
    previewMode = true;
    drawSample();
  }

  function clear(): void {
    previewMode = false;
    clearCanvas();
  }

  $effect(() => {
    // Rebuild the sample whenever the brush character or render context
    // changes, but never erase a stroke the user is testing by hand.
    settings;
    width;
    height;
    if (previewMode && activePointer === null) {
      drawSample();
    }
  });

  onMount(() => {
    const observer = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      width = Math.max(1, Math.round(rect?.width ?? 0));
      height = Math.max(1, Math.round(rect?.height ?? 0));
      setup();
    });
    observer.observe(host);
    return () => observer.disconnect();
  });
</script>

<div class="test-pad">
  <div class="test-pad-surface" bind:this={host}>
    <canvas
      bind:this={canvas}
      aria-label="Brush test canvas"
      onpointerdown={begin}
      onpointermove={move}
      onpointerup={end}
      onpointercancel={end}
    ></canvas>
  </div>
  <div class="test-pad-bar">
    <span>Test stroke</span>
    <div class="test-actions">
      <button type="button" onclick={showSample}>S preview</button>
      <button type="button" onclick={clear}>Clear</button>
    </div>
  </div>
</div>

<style>
  .test-pad {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    min-width: 0;
  }

  .test-pad-surface {
    position: relative;
    overflow: hidden;
    border: var(--hairline) solid var(--border-subtle);
    border-radius: var(--radius-sm);
    background:
      linear-gradient(45deg, var(--bg-raised) 25%, transparent 25%) 0 0 / 12px 12px,
      linear-gradient(-45deg, var(--bg-raised) 25%, transparent 25%) 0 6px / 12px 12px,
      linear-gradient(45deg, transparent 75%, var(--bg-raised) 75%) 6px -6px / 12px 12px,
      linear-gradient(-45deg, transparent 75%, var(--bg-raised) 75%) -6px 0 / 12px 12px,
      var(--bg-input);
  }

  canvas {
    display: block;
    width: 100%;
    height: 170px;
    cursor: crosshair;
    touch-action: none;
  }

  .test-pad-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    min-height: var(--control-h);
    color: var(--text-tertiary);
    font-family: var(--font-mono);
    font-size: var(--text-2xs);
  }

  .test-actions {
    display: flex;
    gap: var(--space-1);
  }

  .test-pad-bar button {
    min-height: var(--control-h);
    padding: 0 var(--space-2);
    border: var(--hairline) solid var(--border-subtle);
    border-radius: var(--radius-xs);
    background: var(--bg-panel);
    color: var(--text-secondary);
    font: inherit;
    pointer-events: auto;
    cursor: pointer;
  }

  @media (pointer: coarse) {
    .test-pad-bar {
      min-height: var(--hit-min);
    }

    .test-pad-bar button {
      min-height: var(--hit-min);
    }
  }
</style>
