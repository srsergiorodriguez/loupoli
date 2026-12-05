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
  let random = strokeRandom(17);

  const settings = $derived({
    tool,
    color,
    colorAlpha,
    secondaryColor: color,
    secondaryColorAlpha: colorAlpha,
    radius: Math.max(1, Math.min(128, size / 2)),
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

  function clear(): void {
    clearCanvas();
  }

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

<div class="test-pad" bind:this={host}>
  <canvas
    bind:this={canvas}
    aria-label="Brush test canvas"
    onpointerdown={begin}
    onpointermove={move}
    onpointerup={end}
    onpointercancel={end}
  ></canvas>
  <div class="test-pad-bar">
    <span>Test stroke</span>
    <button type="button" onclick={clear}>Clear</button>
  </div>
</div>

<style>
  .test-pad {
    position: relative;
    min-height: 170px;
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
    position: absolute;
    right: var(--space-2);
    bottom: var(--space-2);
    left: var(--space-2);
    display: flex;
    justify-content: space-between;
    color: var(--text-tertiary);
    font-family: var(--font-mono);
    font-size: var(--text-2xs);
    pointer-events: none;
  }

  .test-pad-bar button {
    min-height: 24px;
    padding: 0 var(--space-2);
    border: var(--hairline) solid var(--border-subtle);
    border-radius: var(--radius-xs);
    background: var(--bg-panel);
    color: var(--text-secondary);
    font: inherit;
    pointer-events: auto;
    cursor: pointer;
  }
</style>
