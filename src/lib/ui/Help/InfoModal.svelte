<script lang="ts">
  import { onMount } from 'svelte';
  import ModalDialog from '../Primitives/ModalDialog.svelte';
  import TabBar, { type TabItem } from '../Primitives/TabBar.svelte';
  import GeneralSettingsPanel from './GeneralSettingsPanel.svelte';
  import DocumentationPanel from './DocumentationPanel.svelte';
  import LicensesPanel from './LicensesPanel.svelte';
  import AboutPanel from './AboutPanel.svelte';
  import type { EditorSession } from '../../editor/EditorSession.svelte';

  /** Unified settings, guide, licenses, and application information. */
  interface Props {
    session: EditorSession;
    onClose: () => void;
  }

  let { session, onClose }: Props = $props();
  const tabs: readonly TabItem[] = [
    { id: 'general', label: 'General', icon: 'sliders' },
    { id: 'guide', label: 'Guide', icon: 'book' },
    { id: 'licenses', label: 'Licenses', icon: 'lock' },
    { id: 'about', label: 'About', icon: 'info' }
  ];
  let activeId = $state('general');

  onMount(() => {
    // Move initial focus off the close control so the active tab is the
    // keyboard starting point. Native <dialog> focus trapping still applies.
    requestAnimationFrame(() => {
      document.getElementById(`info-tab-${activeId}`)?.focus();
    });
  });
</script>

<ModalDialog
  title="Settings & information"
  kicker="loupoli"
  size="full"
  onClose={onClose}
>
  <div class="info-panel">
    <TabBar
      {tabs}
      {activeId}
      ariaLabel="Settings and information"
      idPrefix="info"
      onSelect={(id) => (activeId = id)}
    />

    <div class="info-body">
      {#if activeId === 'general'}
        <div
          class="scroll-panel"
          id="info-panel-general"
          role="tabpanel"
          aria-labelledby="info-tab-general"
        >
          <GeneralSettingsPanel {session} />
        </div>
      {:else if activeId === 'guide'}
        <div
          class="doc-panel"
          id="info-panel-guide"
          role="tabpanel"
          aria-labelledby="info-tab-guide"
        >
          <DocumentationPanel />
        </div>
      {:else if activeId === 'licenses'}
        <div
          class="scroll-panel"
          id="info-panel-licenses"
          role="tabpanel"
          aria-labelledby="info-tab-licenses"
        >
          <LicensesPanel />
        </div>
      {:else}
        <div
          class="scroll-panel"
          id="info-panel-about"
          role="tabpanel"
          aria-labelledby="info-tab-about"
        >
          <AboutPanel />
        </div>
      {/if}
    </div>
  </div>
</ModalDialog>

<style>
  .info-panel {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: var(--space-3);
    width: 100%;
    max-width: 1040px;
    margin: 0 auto;
    min-height: 0;
    align-self: center;
  }

  .info-body {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-height: 0;
    overflow: hidden;
  }

  .scroll-panel {
    flex: 1;
    min-height: 0;
    overflow: auto;
  }

  .doc-panel {
    display: flex;
    flex: 1;
    min-height: 0;
    overflow: hidden;
  }
</style>
