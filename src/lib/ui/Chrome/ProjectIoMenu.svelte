<script lang="ts">
  import ActionMenu from '../Primitives/ActionMenu.svelte';
  import ExportModelDialog from '../Panels/ExportModelDialog.svelte';
  import ExportObjFramesDialog from '../Panels/ExportObjFramesDialog.svelte';
  import ObjImportDialog from '../Panels/ObjImportDialog.svelte';
  import RecipeImportDialog from '../Panels/RecipeImportDialog.svelte';
  import type { EditorSession } from '../../editor/EditorSession.svelte';
  import type { ModelExportFormat } from '../../io/exportOptions';
  import type { ObjExportScope } from '../../io/obj';
  import type { LengthUnit } from '../../units/units';
  import type { TextureAtlasSize } from '../../io/exportOptions';

  /** Document import/export entry point for the Application Bar. */
  interface Props {
    session: EditorSession;
  }

  let { session }: Props = $props();

  const nodes = $derived(session.snapshot.nodes);
  const clips = $derived(session.snapshot.animationClips);
  const activeNode = $derived(
    nodes.find((node) => node.id === session.snapshot.activeNodeId) ?? null
  );
  const selectedCount = $derived(session.snapshot.selectedNodeIds.length);
  const hasTexture = $derived(nodes.some((node) => node.textureId != null));

  let exportFormat = $state<ModelExportFormat | null>(null);
  let objFramesOpen = $state(false);
  let objFramesScope = $state<ObjExportScope>('scene');
  let objFramesClipId = $state('');
  let objFramesMode = $state<'step' | 'keyed'>('step');
  let objFramesStart = $state(0);
  let objFramesEnd = $state(48);
  let objFramesStep = $state(1);
  let objFramesIncludeTexture = $state(true);
  let objFramesUnifyTextures = $state(false);
  let objFramesAtlasSize = $state<TextureAtlasSize>('auto');
  let objFramesObjUnit = $state<LengthUnit>('m');
  let recipeInput: HTMLInputElement;
  let pendingRecipeReplacement = $state<File | null>(null);

  const objFramesHasTexture = $derived(
    objFramesScope === 'active'
      ? activeNode?.textureId != null
      : hasTexture
  );
  const objFramesCount = $derived.by(() => {
    if (objFramesMode === 'keyed') {
      return -1;
    }
    if (objFramesEnd < objFramesStart) {
      return 0;
    }
    return (
      Math.floor(
        (objFramesEnd - objFramesStart) / Math.max(1, objFramesStep)
      ) + 1
    );
  });

  function openObjFramesExport(): void {
    const clip =
      clips.find((item) => item.id === session.snapshot.animationClipId) ??
      clips[0];
    if (!clip) {
      return;
    }
    objFramesScope = activeNode ? 'active' : 'scene';
    objFramesClipId = clip.id;
    objFramesStart = clip.startFrame;
    objFramesEnd = clip.endFrame;
    objFramesMode = 'step';
    objFramesStep = 1;
    objFramesIncludeTexture = true;
    objFramesUnifyTextures = false;
    objFramesAtlasSize = 'auto';
    objFramesObjUnit = 'm';
    objFramesOpen = true;
  }

  function changeObjFramesClip(clipId: string): void {
    objFramesClipId = clipId;
    const clip = clips.find((item) => item.id === clipId);
    if (clip) {
      objFramesStart = clip.startFrame;
      objFramesEnd = clip.endFrame;
    }
  }

  async function submitObjFramesExport(): Promise<void> {
    await session.exportObjFrames({
      clipId: objFramesClipId,
      scope: objFramesScope,
      startFrame: objFramesStart,
      endFrame: objFramesEnd,
      step: objFramesStep,
      keyedOnly: objFramesMode === 'keyed',
      includeTextures: objFramesIncludeTexture,
      unifyTextures: objFramesUnifyTextures,
      atlasSize: objFramesAtlasSize,
      objUnit: objFramesObjUnit
    });
    objFramesOpen = false;
  }

  async function chooseRecipeFile(event: Event): Promise<void> {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    input.value = '';
    if (!file) {
      return;
    }
    if (file.size <= 25_000_000) {
      try {
        const parsed = JSON.parse(await file.text()) as {
          version?: unknown;
        };
        if (parsed.version === 2) {
          pendingRecipeReplacement = file;
          return;
        }
      } catch {
        // The runtime reports malformed JSON with the same project error path.
      }
    }
    await session.importSceneRecipeFile(file);
  }

  async function replaceSceneFromRecipe(): Promise<void> {
    const file = pendingRecipeReplacement;
    pendingRecipeReplacement = null;
    if (file) {
      await session.importSceneRecipeFile(file);
    }
  }

  const options = $derived([
    {
      label: 'Import OBJ…',
      icon: 'open' as const,
      disabled: session.snapshot.fileBusy,
      onSelect: () => void session.importObj()
    },
    {
      label: 'Import GLB…',
      icon: 'open' as const,
      disabled: session.snapshot.fileBusy,
      onSelect: () => void session.importGlb()
    },
    {
      label: 'Import rigged GLB…',
      icon: 'open' as const,
      disabled: session.snapshot.fileBusy,
      onSelect: () => void session.importRiggedGlb()
    },
    {
      label: 'Import scene recipe…',
      icon: 'open' as const,
      disabled: session.snapshot.fileBusy,
      onSelect: () => recipeInput.click()
    },
    {
      label: 'Export OBJ…',
      icon: 'save' as const,
      separatorBefore: true,
      disabled: session.snapshot.fileBusy || nodes.length === 0,
      onSelect: () => (exportFormat = 'obj')
    },
    {
      label: 'Export OBJ frames…',
      icon: 'save' as const,
      disabled:
        session.snapshot.fileBusy || nodes.length === 0 || clips.length === 0,
      onSelect: openObjFramesExport
    },
    {
      label: 'Export GLB…',
      icon: 'save' as const,
      disabled: session.snapshot.fileBusy || nodes.length === 0,
      onSelect: () => (exportFormat = 'glb')
    },
    {
      label: 'Export scene recipe…',
      icon: 'save' as const,
      disabled: session.snapshot.fileBusy,
      onSelect: () => void session.exportSceneRecipe()
    }
  ]);
</script>

<ActionMenu
  ariaLabel="Import / Export"
  icon="transfer"
  menuTitle="Interchange"
  align="end"
  disabled={session.snapshot.fileBusy}
  {options}
/>

{#if session.snapshot.pendingObjImport}
  <ObjImportDialog
    fileName={session.snapshot.pendingObjImport.name}
    busy={session.snapshot.fileBusy}
    onCancel={() => session.cancelObjImport()}
    onImport={(unit) => void session.confirmObjImport(unit)}
  />
{/if}

<input
  bind:this={recipeInput}
  class="visually-hidden"
  type="file"
  accept=".json,application/json"
  aria-label="Import scene recipe"
  onchange={chooseRecipeFile}
/>

{#if exportFormat !== null}
  <ExportModelDialog
    initialFormat={exportFormat}
    hasActive={activeNode !== null && activeNode.reference === null}
    selectedCount={selectedCount}
    hasTexture={hasTexture}
    clips={clips}
    activeClipId={session.snapshot.animationClipId}
    projectFps={session.snapshot.animationFps}
    busy={session.snapshot.fileBusy}
    onClose={() => (exportFormat = null)}
    onExport={(settings) => {
      exportFormat = null;
      void session.exportModel(settings);
    }}
  />
{/if}

{#if objFramesOpen}
  <ExportObjFramesDialog
    scope={objFramesScope}
    clipId={objFramesClipId}
    clips={clips}
    mode={objFramesMode}
    startFrame={objFramesStart}
    endFrame={objFramesEnd}
    step={objFramesStep}
    frameCount={objFramesCount}
    includeTexture={objFramesIncludeTexture}
    unifyTextures={objFramesUnifyTextures}
    atlasSize={objFramesAtlasSize}
    objUnit={objFramesObjUnit}
    hasTexture={objFramesHasTexture}
    hasActive={activeNode !== null && activeNode.reference === null}
    hasSelected={selectedCount > 0}
    busy={session.snapshot.fileBusy}
    onScopeChange={(scope) => (objFramesScope = scope)}
    onClipChange={changeObjFramesClip}
    onModeChange={(mode) => (objFramesMode = mode)}
    onStartFrameChange={(frame) => (objFramesStart = frame)}
    onEndFrameChange={(frame) => (objFramesEnd = frame)}
    onStepChange={(step) => (objFramesStep = step)}
    onIncludeTextureChange={(value) => (objFramesIncludeTexture = value)}
    onUnifyTexturesChange={(value) => (objFramesUnifyTextures = value)}
    onAtlasSizeChange={(value) => (objFramesAtlasSize = value)}
    onObjUnitChange={(unit) => (objFramesObjUnit = unit)}
    onCancel={() => (objFramesOpen = false)}
    onExport={() => void submitObjFramesExport()}
  />
{/if}

{#if pendingRecipeReplacement}
  <RecipeImportDialog
    fileName={pendingRecipeReplacement.name}
    onCancel={() => (pendingRecipeReplacement = null)}
    onConfirm={() => void replaceSceneFromRecipe()}
  />
{/if}
