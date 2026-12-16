<script lang="ts">
  import { onMount } from 'svelte';
  import TopBar from './lib/ui/Chrome/TopBar.svelte';
  import ToolRail from './lib/ui/Chrome/ToolRail.svelte';
  import ShadingControl from './lib/ui/Chrome/ShadingControl.svelte';
  import SelectionModeControl from './lib/ui/Chrome/SelectionModeControl.svelte';
  import TransformHud from './lib/ui/Chrome/TransformHud.svelte';
  import ActionDock from './lib/ui/Chrome/ActionDock.svelte';
  import ActionHud from './lib/ui/Chrome/ActionHud.svelte';
  import OrientationGizmo from './lib/ui/Chrome/OrientationGizmo.svelte';
  import StatusBar from './lib/ui/Chrome/StatusBar.svelte';
  import JobProgress from './lib/ui/Chrome/JobProgress.svelte';
  import Inspector from './lib/ui/Panels/Inspector.svelte';
  import ProjectBanner from './lib/ui/Chrome/ProjectBanner.svelte';
  import UvPanel from './lib/ui/Uv/UvPanel.svelte';
  import PaintPanel from './lib/ui/Paint/PaintPanel.svelte';
  import PaintShapePreview from './lib/ui/Paint/PaintShapePreview.svelte';
  import PaneHost from './lib/ui/Panels/PaneHost.svelte';
  import IconButton from './lib/ui/Primitives/IconButton.svelte';
  import ActionButton from './lib/ui/Primitives/ActionButton.svelte';
  import TooltipLayer from './lib/ui/Primitives/TooltipLayer.svelte';
  import AnimationTimeline from './lib/ui/Animation/AnimationTimeline.svelte';
  import RenderPreviewPanel from './lib/ui/Render/RenderPreviewPanel.svelte';
  import BakeAtlasDialog from './lib/ui/Light/BakeAtlasDialog.svelte';
  import NewProjectDialog from './lib/ui/Panels/NewProjectDialog.svelte';
  import ToastStack from './lib/ui/Chrome/ToastStack.svelte';
  import { shortcutBus } from './lib/input/ShortcutBus';
  import { commandForKeyboardEvent } from './lib/input/commands';
  import { EditorSession } from './lib/editor/EditorSession.svelte';
  import { EditorRuntime } from './lib/editor/EditorRuntime';
  import { primitiveCatalog } from './lib/geometry/primitives';

  const session = new EditorSession();

  let canvas: HTMLCanvasElement;
  let startupError = $state<string | null>(null);
  let paneEpoch = $state(0);
  let resumeTimer = 0;
  const toolRailVisible = $derived(
    !session.snapshot.paneMaximized &&
      session.snapshot.activeEditor !== 'paint' &&
      session.snapshot.workspace !== 'light' &&
      session.snapshot.workspace !== 'render'
  );
  const activeReference = $derived(
    session.snapshot.nodes.find(
      (node) => node.id === session.snapshot.activeNodeId
    )?.reference ?? null
  );
  const activeSubdivisionLevel = $derived.by(() => {
    let level = 0;
    for (const modifier of session.snapshot.modifiers) {
      if (modifier.type === 'subdivision' && modifier.enabled) {
        level = Math.max(level, modifier.levels);
      }
    }
    return level > 0 ? level : null;
  });
  const editingDomain = $derived.by(() => {
    const level = activeSubdivisionLevel;
    if (level === null) {
      return null;
    }
    const workspace = session.snapshot.workspace;
    if (workspace === 'model') {
      return session.snapshot.subdivisionResultView
        ? {
            label: 'Result',
            title: `Showing the shaded subdivision result (level ${level}). The base cage remains the editable source.`
          }
        : {
            label: 'Cage',
            title: `Editing the base cage. The level ${level} subdivision result is shown as a non-pickable ghost.`
          };
    }
    if (workspace === 'uv') {
      return {
        label: 'Cage UVs',
        title: `Editing UVs and seams on the base cage. The level ${level} subdivision result follows those UVs.`
      };
    }
    if (workspace === 'paint') {
      return {
        label: 'Result paint',
        title: `Painting the evaluated level ${level} surface. UVs and paint-selection faces are authored on the base cage.`
      };
    }
    if (workspace === 'animation') {
      return {
        label: 'Cage anim',
        title: `Animating the base cage. The level ${level} subdivision result follows the animation.`
      };
    }
    return {
      label: 'Result',
      title: `Showing the evaluated level ${level} subdivision result.`
    };
  });
  const annotationsActive = $derived(session.snapshot.annotationMode);
  const orthographic = $derived(
    session.snapshot.projectionMode === 'orthographic'
  );

  const selectionDockVisible = $derived(
    !annotationsActive &&
      activeReference === null &&
      (toolRailVisible || session.snapshot.workspace === 'paint')
  );

  function focusViewport(): void {
    canvas?.focus({ preventScroll: true });
  }

  onMount(() => {
    if (!canvas) {
      return;
    }

    const compactQuery = window.matchMedia('(max-width: 899px)');
    const syncCompact = (): void => {
      session.setCompactLayout(compactQuery.matches);
    };
    syncCompact();
    compactQuery.addEventListener('change', syncCompact);

    const pointerQuery = window.matchMedia('(pointer: coarse)');
    const syncDensity = (): void => {
      document.documentElement.dataset.density = pointerQuery.matches
        ? 'touch'
        : 'fine';
    };
    syncDensity();
    pointerQuery.addEventListener('change', syncDensity);

    try {
      const runtime = new EditorRuntime(canvas, {
        onSnapshot: session.receive
      });
      session.attach(runtime);
      if (import.meta.env.DEV) {
        window.__LOUPOLI_DEBUG__ = { runtime, session };
        window.__LOUPOLI_AUTOMATION__ = {
          version: 1,
          primitives: () => primitiveCatalog(),
          createPrimitive: (kind, parameters) =>
            session.createPrimitive(kind, parameters),
          applyRecipe: (recipe) =>
            typeof recipe === 'object' &&
            recipe !== null &&
            (recipe as { version?: unknown }).version === 2
              ? session.applySceneRecipe(recipe)
              : session.applySceneRecipeSync(recipe),
          scene: () => ({
            projectName: session.snapshot.projectName,
            activeNodeId: session.snapshot.activeNodeId,
            selectedNodeIds: [...session.snapshot.selectedNodeIds],
            nodes: session.snapshot.nodes.map(
              ({ id, name, primitive, visible }) => ({
                id,
                name,
                primitive,
                visible
              })
            )
          })
        };
      }
    } catch (error) {
      startupError =
        error instanceof Error
          ? error.message
          : 'The 3D viewport could not be initialized.';
    }

    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape' && session.snapshot.paneMaximized) {
        event.preventDefault();
        session.setPaneMaximized(false);
        return;
      }
      if (event.key === 'Escape' && session.inspectorOpen) {
        session.closeInspector();
      }
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      const matched = commandForKeyboardEvent(event);
      if (matched === 'file.new') {
        event.preventDefault();
        session.requestNewProject();
      } else if (matched === 'file.save') {
        event.preventDefault();
        void session.saveProject();
      } else if (matched === 'file.open') {
        event.preventDefault();
        void session.openProject();
      }
    };
    const unregisterShortcuts = shortcutBus.register(onKeyDown);

    let hiddenForResume = false;
    let disposed = false;
    const unlistenNative: Array<() => void> = [];
    const resume = (): void => {
      syncCompact();
      syncDensity();
      session.resumeFromBackground();
      paneEpoch += 1;
      window.dispatchEvent(new Event('resize'));
      // WKWebView can report its old viewport for a few frames after returning.
      window.setTimeout(() => session.resumeFromBackground(), 250);
      window.setTimeout(() => {
        session.resumeFromBackground();
        window.dispatchEvent(new Event('resize'));
      }, 850);
    };
    const scheduleResume = (): void => {
      if (resumeTimer !== 0) {
        window.clearTimeout(resumeTimer);
      }
      resumeTimer = window.setTimeout(() => {
        resumeTimer = 0;
        resume();
      }, 120);
    };
    const onVisibilityChange = (): void => {
      if (document.visibilityState === 'hidden') {
        hiddenForResume = true;
      } else if (hiddenForResume) {
        hiddenForResume = false;
        scheduleResume();
      }
    };
    const onPageShow = (): void => scheduleResume();
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('pageshow', onPageShow);
    void (async () => {
      if (!('__TAURI_INTERNALS__' in window)) {
        return;
      }
      try {
        const [{ getCurrentWindow }, { listen }] = await Promise.all([
          import('@tauri-apps/api/window'),
          import('@tauri-apps/api/event')
        ]);
        const current = getCurrentWindow();
        const offFocus = await current.onFocusChanged(({ payload }) => {
          if (payload) {
            scheduleResume();
          }
        });
        const offResize = await current.onResized(() => scheduleResume());
        // Tauri's mobile runtime emits `tauri://resumed` when iOS scenes become
        // active again. Window focus is not guaranteed to fire for a locked and
        // re-opened iPad app.
        const offResumed = await listen('tauri://resumed', () => {
          scheduleResume();
        });
        if (disposed) {
          offFocus();
          offResize();
          offResumed();
        } else {
          unlistenNative.push(offFocus, offResize, offResumed);
        }
      } catch {
        // Lifecycle listeners are best-effort; DOM events still cover browsers.
      }
    })();
    return () => {
      disposed = true;
      if (resumeTimer !== 0) {
        window.clearTimeout(resumeTimer);
        resumeTimer = 0;
      }
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('pageshow', onPageShow);
      for (const off of unlistenNative) {
        off();
      }
      compactQuery.removeEventListener('change', syncCompact);
      pointerQuery.removeEventListener('change', syncDensity);
      unregisterShortcuts();
      if (
        import.meta.env.DEV &&
        window.__LOUPOLI_DEBUG__?.session === session
      ) {
        delete window.__LOUPOLI_DEBUG__;
        delete window.__LOUPOLI_AUTOMATION__;
      }
      session.dispose();
    };
  });
</script>

<svelte:head>
  <title>loupoli</title>
</svelte:head>

<div
  class="app-shell"
  class:animation-timeline-docked={!session.snapshot.paneMaximized &&
    session.snapshot.workspace === 'animation'}
  class:timeline-visible={!session.snapshot.paneMaximized &&
    (session.snapshot.workspace === 'animation' ||
      ((session.snapshot.workspace === 'render' ||
        session.snapshot.workspace === 'light') &&
        session.snapshot.timelineVisible))}
  data-sidebar-open={session.sidebarOpen}
>
  <main
    class="viewport"
    class:uv-open={session.snapshot.uvOpen}
    class:pane-open={!session.snapshot.workspacePaneHidden &&
      (session.snapshot.uvOpen || session.snapshot.workspace === 'render')}
    class:pane-maximized={session.snapshot.paneMaximized}
    style={`--pane-width:${
      (session.snapshot.uvOpen
        ? session.snapshot.uvSplit
        : session.snapshot.renderPreviewSplit) * 100
    }%`}
    aria-label="3D viewport"
  >
    <section class="viewport-stage" aria-label="3D viewport stage">
    <p id="viewport-help" class="visually-hidden">
      Z-up 3D viewport. Choose vertex, edge, or face selection. With a pen or the
      primary mouse button, select elements; use Add mode or Shift/Cmd-click to
      select multiple; right-drag pans. With elements selected, Move, Rotate, and Scale place a
      gizmo at their median; drag its axes with the Pencil, mouse, or touch. In Model the
      ActionDock exposes Extrude, Inset, Bevel, and Loop Cut. In UV it becomes a
      single Seam toggle action for selected edges. Secondary topology operations
      live in Topology. Cut is available only in Model. Desktop G/R/S transforms selections or the active object. Use one finger to orbit, two fingers to pan and pinch,
      two-finger tap to undo, and three-finger tap to redo.
    </p>
    <canvas
      bind:this={canvas}
      tabindex="0"
      aria-label="loupoli 3D viewport"
      aria-describedby="viewport-help"
    >
      Your device does not support the WebGL2 canvas required by loupoli.
    </canvas>

    {#if !startupError}
      <div
        class="viewport-context"
        class:no-toolrail={!toolRailVisible}
        aria-live="polite"
      >
        <span
          class="context-editor"
          class:active={session.snapshot.activeEditor === '3d'}
        >
          3D<span class="context-dot" aria-hidden="true"></span>
        </span>
        <span class="context-scene">Scene</span>
        <span class="context-separator" aria-hidden="true">/</span>
        <span class="context-object">{session.snapshot.objectName}</span>
        <span class="selection-badge">
          {#if annotationsActive}
            Annotate
          {:else if activeReference}
            Reference
          {:else if session.snapshot.workspace === 'paint'}
            Paint
          {:else if session.snapshot.workspace === 'light'}
            Light
          {:else if session.snapshot.workspace === 'animation'}
            Animate
          {:else if session.snapshot.workspace === 'render'}
            Render
          {:else}
            {session.snapshot.selectionMode === 'vertex'
              ? 'Vertex'
              : session.snapshot.selectionMode === 'edge'
                ? 'Edge'
                : 'Face'}{session.snapshot.selectedElements.length > 1
              ? ` · ${session.snapshot.selectedElements.length}`
              : ''}
          {/if}
        </span>
        {#if editingDomain}
          <span
            class="domain-badge"
            title={editingDomain.title}
            aria-label={editingDomain.title}
          >{editingDomain.label}</span>
        {/if}
      </div>

      <div
        class="selection-mode-wrap"
        class:no-selection-mode={!toolRailVisible || activeReference !== null}
      >
        {#if selectionDockVisible}
          <SelectionModeControl {session} />
        {/if}
        <ShadingControl {session} />
      </div>

      {#if session.snapshot.workspace !== 'animation'}
        <div class="viewport-hud">
        <div class="view-actions">
          <IconButton
            label="Frame selection"
            icon="frame"
            tooltip="Frame selection"
            shortcut="F"
            tooltipPlacement="bottom"
            onActivate={() => session.frameSelection()}
          />
          <IconButton
            label="Reset view"
            icon="home"
            tooltip="Reset view"
            shortcut="Home"
            tooltipPlacement="bottom"
            onActivate={() => session.resetView()}
          />
          <IconButton
            label={orthographic ? 'Perspective view' : 'Orthographic view'}
            icon={orthographic ? 'projection-orthographic' : 'camera'}
            active={orthographic}
            pressed={orthographic}
            tooltip={orthographic ? 'Perspective view' : 'Orthographic view'}
            shortcut="O"
            tooltipPlacement="bottom"
            onActivate={() => session.toggleProjectionMode()}
          />
          {#if !(session.snapshot.workspace === 'render' && session.snapshot.renderCameraView)}
            <IconButton
              label="Annotate"
              icon="line"
              tooltip="Annotate in any workspace"
              active={annotationsActive}
              pressed={annotationsActive}
              tooltipPlacement="bottom"
              onActivate={() =>
                session.setAnnotationMode(!session.snapshot.annotationMode)}
            />
          {/if}
        </div>
          <OrientationGizmo {session} />
        </div>
      {/if}

      {#if annotationsActive}
        <div class="annotation-hud loupoli-panel">
          <span class="annotation-title">Annotate</span>
          <span class="annotation-hint">Draw with Pencil or mouse</span>
          <ActionButton
            label="Undo"
            icon="undo"
            disabled={session.snapshot.annotationCount === 0}
            onActivate={() => session.undoLastAnnotation()}
          />
          <ActionButton
            label="Clear"
            icon="trash"
            variant="danger"
            disabled={session.snapshot.annotationCount === 0}
            onActivate={() => session.clearAnnotations()}
          />
          <ActionButton
            label="Done"
            icon="checker"
            onActivate={() => session.setAnnotationMode(false)}
          />
        </div>
      {/if}

      {#if session.snapshot.cutMode && session.snapshot.cutLine}
        <svg class="lasso-overlay" aria-hidden="true">
          <line
            x1={session.snapshot.cutLine[0][0]}
            y1={session.snapshot.cutLine[0][1]}
            x2={session.snapshot.cutLine[1][0]}
            y2={session.snapshot.cutLine[1][1]}
          />
        </svg>
      {:else if session.snapshot.lassoMode && session.snapshot.lassoPath.length > 1}
        <svg class="lasso-overlay" aria-hidden="true">
          <polygon
            points={session.snapshot.lassoPath
              .map(([x, y]) => `${x},${y}`)
              .join(' ')}
          />
        </svg>
      {:else if session.snapshot.paintScreenSelectionPath.length > 1}
        <svg class="lasso-overlay" aria-hidden="true">
          <polygon
            points={session.snapshot.paintScreenSelectionPath
              .map(([x, y]) => `${x},${y}`)
              .join(' ')}
          />
        </svg>
      {/if}

      <TransformHud
        modal={session.snapshot.modalTransform}
        lengthUnit={session.snapshot.lengthUnit}
      />
      {#if ((!session.snapshot.uvOpen &&
        session.snapshot.workspace === 'model') ||
        session.snapshot.workspace === 'uv') &&
        activeReference === null &&
        !annotationsActive}
        <ActionDock {session} />
      {/if}
      <ActionHud
        state={session.snapshot.actionState}
        lengthUnit={session.snapshot.lengthUnit}
      />
      {#if !session.snapshot.paneMaximized &&
        (session.snapshot.workspace === 'animation' ||
          ((session.snapshot.workspace === 'render' ||
            session.snapshot.workspace === 'light') &&
            session.snapshot.timelineVisible))}
        <AnimationTimeline {session} />
      {/if}
    {:else}
      <section class="startup-error loupoli-panel" role="alert">
        <p class="error-kicker">Graphics unavailable</p>
        <h1>The viewport could not start.</h1>
        <p>{startupError}</p>
        <p class="error-hint">
          loupoli requires a WebGL2-capable WebView with hardware acceleration
          enabled. On desktop, update the graphics driver or try a WebGL2 browser.
        </p>
      </section>
    {/if}
    </section>

    {#key paneEpoch}
      {#if !startupError &&
        !session.snapshot.workspacePaneHidden &&
        (session.snapshot.uvOpen || session.snapshot.workspace === 'render')}
        <PaneHost
        label={session.snapshot.uvOpen
          ? session.snapshot.uvPaintMode
            ? 'Paint editor'
            : 'UV editor'
          : 'Render preview'}
        width={session.snapshot.uvOpen
          ? session.snapshot.uvSplit
          : session.snapshot.renderPreviewSplit}
        maximized={session.snapshot.paneMaximized}
        onResize={(fraction) =>
          session.snapshot.uvOpen
            ? session.setUvSplit(fraction)
            : session.setRenderPreviewSplit(fraction)}
      >
        {#if session.snapshot.uvOpen}
          {#if session.snapshot.uvPaintMode}
            <PaintPanel {session} />
          {:else}
            <UvPanel {session} />
          {/if}
        {:else}
          <RenderPreviewPanel {session} />
        {/if}
        </PaneHost>
      {/if}
    {/key}
  </main>

  {#if session.snapshot.projectionPreview}
    <PaintShapePreview preview={session.snapshot.projectionPreview} />
  {/if}

  {#if session.snapshot.surfaceCursor}
    <div
      class="surface-paint-cursor"
      style:left={`${session.snapshot.surfaceCursor.x}px`}
      style:top={`${session.snapshot.surfaceCursor.y}px`}
      style:width={`${session.snapshot.surfaceCursor.size}px`}
      style:height={`${session.snapshot.surfaceCursor.size}px`}
      style:transform={`translate(-50%, -50%) rotate(${session.snapshot.surfaceCursor.angle}rad) scaleY(${session.snapshot.surfaceCursor.aspect})`}
      aria-hidden="true"
    ></div>
  {/if}

  <TopBar {session} />
  <ProjectBanner {session} />
  {#if toolRailVisible}
    <ToolRail {session} onFocusViewport={focusViewport} />
  {/if}
  {#if !session.snapshot.paneMaximized}
    {#key paneEpoch}
      <Inspector {session} />
    {/key}
  {/if}
  <StatusBar {session} />
  <JobProgress {session} />
  <ToastStack {session} />
  {#if session.snapshot.bakeAtlasPrompt}
    <BakeAtlasDialog {session} />
  {/if}

  {#if session.newProjectConfirmOpen}
    <NewProjectDialog {session} />
  {/if}
  <TooltipLayer />
</div>

<style>
  .app-shell {
    position: relative;
    width: 100vw;
    height: 100vh;
    height: 100dvh;
    overflow: hidden;
    background: var(--bg-canvas);
    color: var(--text-primary);
  }

  .viewport {
    position: absolute;
    inset: 0;
    display: flex;
    overflow: hidden;
    background: var(--bg-canvas);
  }

  .viewport.pane-open {
    right: var(--app-inset-right);
  }

  .viewport.pane-maximized {
    right: var(--app-inset-right);
  }

  .viewport.pane-maximized .viewport-stage {
    display: none;
  }

  .app-shell[data-sidebar-open='true'] .viewport.pane-maximized {
    right: var(--app-inset-right);
  }

  .surface-paint-cursor {
    position: fixed;
    z-index: var(--z-chrome);
    border: var(--hairline) solid var(--accent-primary);
    border-radius: 50%;
    box-shadow:
      0 0 0 1px rgba(0, 0, 0, 0.65),
      inset 0 0 0 1px rgba(0, 0, 0, 0.35);
    pointer-events: none;
    transform: translate(-50%, -50%);
  }

  .viewport-stage {
    position: relative;
    flex: 1 1 auto;
    min-width: 0;
    height: 100%;
    overflow: hidden;
    background: var(--bg-canvas);
  }

  .app-shell.animation-timeline-docked .viewport-stage {
    padding-bottom: calc(
      var(--animation-timeline-height, 0px) + 38px +
        env(safe-area-inset-bottom) + var(--space-2)
    );
  }

  @media (min-width: 900px) {
    .app-shell[data-sidebar-open='true'] .viewport {
      right: calc(
        var(--safe-right) + var(--inspector-w) +
          var(--space-3) + var(--space-1)
      );
    }
  }

  canvas {
    width: 100%;
    height: 100%;
    display: block;
    touch-action: none;
    cursor: crosshair;
    outline: none;
  }

  .lasso-overlay {
    position: absolute;
    z-index: var(--z-hud);
    inset: 0;
    width: 100%;
    height: 100%;
    pointer-events: none;
  }

  .lasso-overlay line {
    stroke: var(--accent-primary);
    stroke-width: 1.5;
    stroke-dasharray: 6 4;
    vector-effect: non-scaling-stroke;
  }

  .lasso-overlay polygon {
    fill: rgba(201, 244, 92, 0.08);
    stroke: var(--accent-primary);
    stroke-width: 1.5;
    stroke-dasharray: 5 4;
    vector-effect: non-scaling-stroke;
  }

  canvas:focus-visible {
    outline: none;
    box-shadow: inset 0 2px 0 var(--accent-primary);
  }

  .viewport-context {
    position: absolute;
    z-index: var(--z-hud);
    top: calc(var(--safe-top) + var(--topbar-h) + var(--space-3) * 2);
    left: calc(
      var(--safe-left) + var(--toolrail-w) + var(--space-3) * 2 + 4px
    );
    display: flex;
    align-items: center;
    gap: 7px;
    color: var(--text-tertiary);
    font-family: var(--font-mono);
    font-size: var(--text-2xs);
    line-height: 1;
    pointer-events: none;
  }

  .viewport-context.no-toolrail {
    left: var(--app-inset-left);
  }

  .context-editor {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    color: var(--text-tertiary);
  }

  .context-editor.active {
    color: var(--text-primary);
  }

  .context-dot {
    width: 5px;
    height: 5px;
    border-radius: 50%;
    background: var(--accent-primary);
    opacity: 0;
  }

  .context-editor.active .context-dot {
    opacity: 1;
  }

  .context-object {
    color: var(--text-secondary);
  }

  .context-separator {
    color: var(--text-disabled);
  }

  .selection-badge {
    margin-left: 4px;
    padding: 3px 6px;
    border: var(--hairline) solid var(--border-subtle);
    border-radius: var(--radius-xs);
    background: var(--bg-panel);
    color: var(--text-secondary);
    font-size: 10px;
    letter-spacing: 0.04em;
    -webkit-backdrop-filter: blur(var(--blur-panel));
    backdrop-filter: blur(var(--blur-panel));
  }

  .domain-badge {
    margin-left: 4px;
    padding: 3px 6px;
    border: var(--hairline) solid
      color-mix(in srgb, var(--accent-primary) 45%, var(--border-subtle));
    border-radius: var(--radius-xs);
    background: color-mix(in srgb, var(--accent-primary) 8%, var(--bg-panel));
    color: var(--accent-primary);
    font-size: 10px;
    letter-spacing: 0.04em;
    pointer-events: auto;
    -webkit-backdrop-filter: blur(var(--blur-panel));
    backdrop-filter: blur(var(--blur-panel));
  }

  .selection-mode-wrap {
    position: absolute;
    z-index: var(--z-hud);
    top: calc(
      var(--safe-top) + var(--topbar-h) + var(--space-3) * 2 + 25px
    );
    left: calc(
      var(--safe-left) + var(--toolrail-w) + var(--space-3) * 2 + 4px
    );
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--space-2);
    pointer-events: none;
  }

  .selection-mode-wrap.no-selection-mode {
    left: var(--app-inset-left);
  }

  .selection-mode-wrap :global(.selection-mode),
  .selection-mode-wrap :global(.shading-control) {
    pointer-events: auto;
  }

  .viewport-hud {
    position: absolute;
    z-index: var(--z-hud);
    right: var(--space-3);
    bottom: calc(var(--safe-bottom) + var(--status-h) + var(--space-3));
    display: flex;
    flex-direction: row;
    align-items: center;
    gap: var(--space-2);
    pointer-events: none;
  }

  .view-actions {
    display: flex;
    flex-direction: column;
    gap: 2px;
    pointer-events: auto;
  }

  .viewport-hud > :global(*) {
    pointer-events: auto;
  }

  .annotation-hud {
    position: absolute;
    z-index: var(--z-hud);
    bottom: calc(var(--safe-bottom) + var(--status-h) + var(--space-3));
    left: var(--app-inset-left);
    display: flex;
    align-items: center;
    gap: var(--space-2);
    padding: var(--space-1) var(--space-2);
    border-radius: var(--radius-lg);
    pointer-events: auto;
  }

  .annotation-title {
    color: var(--accent-primary);
    font-family: var(--font-mono);
    font-size: var(--text-2xs);
    font-weight: var(--weight-medium);
    letter-spacing: var(--tracking-label);
    text-transform: uppercase;
  }

  .annotation-hint {
    color: var(--text-tertiary);
    font-size: var(--text-2xs);
  }

  .startup-error {
    position: absolute;
    top: 50%;
    left: 50%;
    width: min(460px, calc(100vw - 32px));
    padding: var(--space-6);
    border-radius: var(--radius-lg);
    transform: translate(-50%, -50%);
  }

  .error-kicker {
    margin: 0 0 var(--space-2);
    color: var(--accent-warning);
    font-family: var(--font-mono);
    font-size: var(--text-2xs);
    font-weight: var(--weight-medium);
    letter-spacing: var(--tracking-label);
    text-transform: uppercase;
  }

  .startup-error h1 {
    margin: 0 0 var(--space-3);
    color: var(--text-primary);
    font-family: var(--font-display);
    font-size: var(--text-xl);
    font-weight: var(--weight-medium);
    letter-spacing: -0.02em;
  }

  .startup-error p {
    margin: 0 0 var(--space-3);
    color: var(--text-secondary);
    font-size: var(--text-xs);
    line-height: var(--leading-body);
  }

  .startup-error .error-hint {
    margin-bottom: 0;
    color: var(--text-tertiary);
  }

  @media (max-width: 899px) {
    .viewport-context {
      top: calc(var(--safe-top) + var(--topbar-h) + var(--space-3) * 2);
      left: var(--app-inset-left);
    }

    .selection-mode-wrap {
      top: calc(var(--safe-top) + var(--topbar-h) + var(--space-3) * 2 + 25px);
      left: var(--app-inset-left);
    }
  }

  /* On compact landscape widths the docked inspector and side-mounted HUD
     leave less vertical breathing room for a taller gizmo/shading stack. Lay
     them side-by-side so they sit above the framed object rather than on it. */
  @media (min-width: 1000px) and (max-width: 1199px) {
    .viewport-hud {
      align-items: flex-start;
    }
  }

  @media (max-width: 640px) {
    .viewport-context {
      display: none;
    }
  }
</style>
