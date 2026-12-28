<script lang="ts">
  import { onMount } from 'svelte';
  import type { EditorSession } from '../../editor/EditorSession.svelte';
  import { rgbaColor } from '../../paint/brush';
  import {
    DEFAULT_PAINT_SPACING,
    type PaintTool
  } from '../../paint/types';
  import type { IconName } from '../Icons/types';
  import IconButton from '../Primitives/IconButton.svelte';
  import ScrubChip from '../Primitives/ScrubChip.svelte';
  import BrushPreview from './BrushPreview.svelte';
  import PaintColorSwatch from './PaintColorSwatch.svelte';
  import { commandTooltipFor, type CommandId } from '../../input/commands';
  import { scrubNumber } from '../numberScrub';

  interface Props {
    session: EditorSession;
  }

  let { session }: Props = $props();

  let toolsEl: HTMLDivElement | undefined = $state();
  let toolsOverflow = $state(false);
  let toolsAtEnd = $state(false);

  function updateToolScroll(): void {
    if (!toolsEl) {
      return;
    }
    toolsOverflow = toolsEl.scrollWidth > toolsEl.clientWidth + 1;
    toolsAtEnd =
      toolsEl.scrollLeft + toolsEl.clientWidth >= toolsEl.scrollWidth - 1;
  }

  onMount(() => {
    if (!toolsEl) {
      return;
    }
    const observer = new ResizeObserver(updateToolScroll);
    observer.observe(toolsEl);
    updateToolScroll();
    return () => observer.disconnect();
  });

  interface ToolChoice {
    readonly tool: PaintTool;
    readonly icon: IconName;
    readonly command: CommandId;
    readonly key: string;
  }

  const tools: readonly ToolChoice[] = [
    { tool: 'brush', icon: 'brush', command: 'paint.brush', key: 'B' },
    { tool: 'eraser', icon: 'eraser', command: 'paint.eraser', key: 'E' },
    { tool: 'clone', icon: 'stamp', command: 'paint.clone', key: 'C' },
    { tool: 'line', icon: 'line', command: 'paint.line', key: 'L' },
    { tool: 'rectangle', icon: 'rectangle', command: 'paint.rectangle', key: 'R' },
    { tool: 'ellipse', icon: 'ellipse', command: 'paint.ellipse', key: 'O' },
    { tool: 'gradient', icon: 'gradient', command: 'paint.gradient', key: 'G' },
    { tool: 'fill', icon: 'fill', command: 'paint.fill', key: 'F' }
  ];

  const gradientPreview = $derived(
    `linear-gradient(to right, ${rgbaColor(
      session.snapshot.uvBrushColor,
      session.snapshot.uvBrushColorAlpha
    )}, ${rgbaColor(
      session.snapshot.paintSecondaryColor,
      session.snapshot.paintSecondaryColorAlpha
    )})`
  );

  const settings = $derived({
    tool: session.snapshot.paintTool,
    color: session.snapshot.uvBrushColor,
    colorAlpha: session.snapshot.uvBrushColorAlpha,
    secondaryColor: session.snapshot.paintSecondaryColor,
    secondaryColorAlpha: session.snapshot.paintSecondaryColorAlpha,
    radius: session.snapshot.uvBrushSize / 2,
    opacity: session.snapshot.uvBrushOpacity,
    hardness: session.snapshot.paintHardness,
    smoothing: session.snapshot.paintSmoothing,
    noise: session.snapshot.paintNoise,
    pressureOpacity: session.snapshot.paintPressureOpacity,
    pressureCurve: session.snapshot.paintPressureCurve,
    pressureMin: session.snapshot.paintPressureMin,
    tiltEnabled: session.snapshot.paintTiltEnabled,
    taperIn: session.snapshot.paintTaperIn,
    spacing: session.snapshot.paintSpacing ?? DEFAULT_PAINT_SPACING,
    shapeFilled: session.snapshot.paintShapeFilled,
    gradient: session.snapshot.paintGradient
  });

  function scrubBrushSize(deltaX: number, fine: boolean): void {
    const current = session.snapshot.uvBrushSize;
    const next = Math.round(
      scrubNumber(current, deltaX, 1, fine, 1, 512)
    );
    if (next !== current) {
      session.setUvBrushSize(next);
    }
  }

  function stepBrushSize(direction: -1 | 1, fine: boolean): void {
    const current = session.snapshot.uvBrushSize;
    const step = fine ? 1 : Math.max(1, Math.round(current * 0.05));
    const next = Math.min(512, Math.max(1, current + direction * step));
    if (next !== current) {
      session.setUvBrushSize(next);
    }
  }

</script>

<div class="paint-toolbar">
  <div class="paint-tools-shell">
    <div
      class="paint-tools"
      role="group"
      aria-label="Paint tool"
      bind:this={toolsEl}
      onscroll={updateToolScroll}
    >
      {#each tools as item (item.tool)}
        <IconButton
          label={commandTooltipFor(item.command)}
          icon={item.icon}
          active={session.snapshot.paintTool === item.tool}
          tooltip={commandTooltipFor(item.command)}
          shortcut={item.key}
          tooltipPlacement="bottom"
          onActivate={() => session.setPaintTool(item.tool)}
        />
      {/each}
    </div>
    {#if toolsOverflow && !toolsAtEnd}
      <span class="paint-tools-fade" aria-hidden="true"></span>
    {/if}
  </div>
  <div class="paint-brush-row">
  {#if session.snapshot.paintTool !== 'clone'}
  <div class="paint-color-pair">
    <PaintColorSwatch
      label={session.snapshot.paintTool === 'gradient' ? 'From' : 'Color'}
      color={session.snapshot.uvBrushColor}
      alpha={session.snapshot.uvBrushColorAlpha}
      onColor={(color) => session.setUvBrushColor(color)}
      onAlpha={(alpha) => session.setUvBrushColorAlpha(alpha)}
      onEyedropper={() => session.beginPaintEyedropper('primary')}
    />
    {#if session.snapshot.paintTool === 'gradient'}
      <span class="paint-gradient-preview" aria-hidden="true">
        <span style:background={gradientPreview}></span>
      </span>
      <PaintColorSwatch
        label="To"
        color={session.snapshot.paintSecondaryColor}
        alpha={session.snapshot.paintSecondaryColorAlpha}
        onColor={(color) => session.setPaintSecondaryColor(color)}
        onAlpha={(alpha) => session.setPaintSecondaryColorAlpha(alpha)}
        onEyedropper={() => session.beginPaintEyedropper('secondary')}
      />
    {/if}
  </div>
  {/if}
  {#if session.snapshot.paintTool !== 'gradient' && session.snapshot.paintTool !== 'clone'}
    <BrushPreview {settings} />
  {/if}
  <ScrubChip
    label="Size"
    value={`${session.snapshot.uvBrushSize} texel${session.snapshot.uvBrushSize === 1 ? '' : 's'}`}
    valueNow={session.snapshot.uvBrushSize}
    valueMin={1}
    valueMax={512}
    title="Drag horizontally to change brush size; Shift-drag for fine control"
    onScrub={scrubBrushSize}
    onStep={stepBrushSize}
  />
  <span class="paint-divider" aria-hidden="true"></span>
  <IconButton
    label={session.snapshot.pixelArtMode ? 'Hide pixel grid' : 'Show pixel grid'}
    icon="pixel-grid"
    active={session.snapshot.pixelArtMode}
    pressed={session.snapshot.pixelArtMode}
    tooltip={session.snapshot.pixelArtMode ? 'Hide 1 px pixel grid' : 'Show 1 px pixel grid'}
    tooltipPlacement="bottom"
    onActivate={() => session.setPixelArtMode(!session.snapshot.pixelArtMode)}
  />
  <IconButton
    label={session.snapshot.paintUvOverlay ? 'Hide UV overlay' : 'Show UV overlay'}
    icon={session.snapshot.paintUvOverlay ? 'eye' : 'eye-off'}
    active={session.snapshot.paintUvOverlay}
    pressed={session.snapshot.paintUvOverlay}
    tooltip={session.snapshot.paintUvOverlay ? 'Hide UV overlay' : 'Show UV overlay'}
    tooltipPlacement="bottom"
    disabled={!session.snapshot.activeNodeId}
    onActivate={() => session.togglePaintUvOverlay()}
  />
  <span class="paint-divider" aria-hidden="true"></span>
  <IconButton
    label="Zoom out"
    icon="minus"
    tooltip="Zoom texture out"
    tooltipPlacement="bottom"
    onActivate={() => session.zoomPaintCenter(1 / 1.25)}
  />
  <IconButton
    label="Fit texture"
    icon="frame"
    tooltip="Fit texture"
    tooltipPlacement="bottom"
    onActivate={() => session.resetPaintView()}
  />
  <IconButton
    label="Zoom in"
    icon="plus"
    tooltip="Zoom texture in"
    tooltipPlacement="bottom"
    onActivate={() => session.zoomPaintCenter(1.25)}
  />
  <span class="paint-size">{Math.round(session.snapshot.paintZoom * 100)}%</span>
  </div>
</div>

<style>
  .paint-toolbar {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-height: var(--hit-min);
  }

  .paint-toolbar::-webkit-scrollbar {
    display: none;
  }

  .paint-tools,
  .paint-brush-row {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    min-width: 0;
  }

  .paint-tools-shell {
    position: relative;
    display: flex;
    flex: 1 1 auto;
    min-width: 0;
  }

  .paint-tools {
    flex: 1 1 auto;
    min-width: 0;
    gap: 1px;
    overflow-x: auto;
    overscroll-behavior-x: contain;
    scrollbar-width: none;
  }

  .paint-tools::-webkit-scrollbar {
    display: none;
  }

  .paint-tools-fade {
    position: absolute;
    top: 0;
    right: 0;
    bottom: 0;
    width: 18px;
    background: linear-gradient(to right, transparent, var(--bg-panel-strong));
    pointer-events: none;
  }

  .paint-color-pair {
    display: flex;
    flex: 0 0 auto;
    align-items: center;
    gap: var(--space-1);
  }

  .paint-gradient-preview {
    position: relative;
    display: block;
    width: 42px;
    height: 18px;
    overflow: hidden;
    border: var(--hairline) solid var(--border-subtle);
    border-radius: var(--radius-xs);
    background:
      linear-gradient(45deg, var(--bg-raised) 25%, transparent 25%) 0 0 / 8px 8px,
      linear-gradient(-45deg, var(--bg-raised) 25%, transparent 25%) 0 4px / 8px 8px,
      linear-gradient(45deg, transparent 75%, var(--bg-raised) 75%) 4px -4px / 8px 8px,
      linear-gradient(-45deg, transparent 75%, var(--bg-raised) 75%) -4px 0 / 8px 8px,
      var(--bg-input);
  }

  .paint-gradient-preview > span {
    position: absolute;
    inset: 0;
  }

  .paint-divider {
    flex: 0 0 auto;
    width: 1px;
    height: 24px;
    background: var(--border-subtle);
  }

  .paint-size {
    flex: 0 0 auto;
    color: var(--text-tertiary);
    font-family: var(--font-mono);
    font-size: var(--text-2xs);
    font-variant-numeric: tabular-nums;
  }
</style>
