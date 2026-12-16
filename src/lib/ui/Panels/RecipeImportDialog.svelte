<script lang="ts">
  import ModalDialog from '../Primitives/ModalDialog.svelte';
  import ActionButton from '../Primitives/ActionButton.svelte';

  /** Confirmation for a v2 scene recipe that replaces the whole document. */
  interface Props {
    fileName: string;
    onCancel: () => void;
    onConfirm: () => void;
  }

  let { fileName, onCancel, onConfirm }: Props = $props();
</script>

{#snippet actions()}
  <ActionButton label="Cancel" onActivate={onCancel} />
  <ActionButton
    label="Replace scene"
    icon="open"
    variant="primary"
    onActivate={onConfirm}
  />
{/snippet}

<ModalDialog
  title="Replace the scene with this recipe?"
  kicker="Scene recipe"
  width="440px"
  onClose={onCancel}
  {actions}
>
  <p>
    <strong>{fileName}</strong> is a full-scene version 2 recipe. Importing it
    replaces the current document, texture library, history, cameras, lights,
    and Environment. The new scene starts a fresh autosave baseline.
  </p>
  <p class="hint">Save a project copy first if you need to keep the current scene.</p>
</ModalDialog>

<style>
  p {
    margin: 0;
    color: var(--text-secondary);
    font-family: var(--font-ui);
    font-size: var(--text-sm);
    line-height: 1.5;
  }

  strong {
    color: var(--text-primary);
    font-weight: var(--weight-medium);
  }

  .hint {
    color: var(--text-tertiary);
    font-size: var(--text-xs);
  }
</style>
