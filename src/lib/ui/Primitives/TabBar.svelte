<script lang="ts">
  import Icon from '../Icons/Icon.svelte';
  import type { IconName } from '../Icons/types';

  /** One selectable tab in a shared accessible tab bar. */
  export interface TabItem {
    readonly id: string;
    readonly label: string;
    readonly icon?: IconName;
  }

  /** Shared accessible horizontal tab bar with roving focus. */
  interface Props {
    tabs: readonly TabItem[];
    activeId: string;
    ariaLabel: string;
    idPrefix: string;
    variant?: 'primary' | 'secondary';
    onSelect: (id: string) => void;
  }

  let {
    tabs,
    activeId,
    ariaLabel,
    idPrefix,
    variant = 'primary',
    onSelect
  }: Props = $props();
  let bar: HTMLDivElement;

  const tabId = (id: string): string => `${idPrefix}-tab-${id}`;

  function moveFocus(event: KeyboardEvent): void {
    const keys = ['ArrowLeft', 'ArrowRight', 'Home', 'End'];
    if (!keys.includes(event.key)) {
      return;
    }
    event.preventDefault();
    const index = tabs.findIndex((tab) => tab.id === activeId);
    if (index < 0) {
      return;
    }
    let next = index;
    if (event.key === 'ArrowLeft') {
      next = (index - 1 + tabs.length) % tabs.length;
    } else if (event.key === 'ArrowRight') {
      next = (index + 1) % tabs.length;
    } else if (event.key === 'Home') {
      next = 0;
    } else {
      next = tabs.length - 1;
    }
    onSelect(tabs[next].id);
    bar
      .querySelector<HTMLButtonElement>(`[data-tab-id="${tabs[next].id}"]`)
      ?.focus();
  }
</script>

<div
  class="tab-bar"
  class:secondary={variant === 'secondary'}
  role="tablist"
  aria-label={ariaLabel}
  tabindex="-1"
  bind:this={bar}
  onkeydown={moveFocus}
>
  {#each tabs as tab (tab.id)}
    <button
      type="button"
      role="tab"
      id={tabId(tab.id)}
      aria-selected={tab.id === activeId}
      aria-controls={`${idPrefix}-panel-${tab.id}`}
      tabindex={tab.id === activeId ? 0 : -1}
      data-tab-id={tab.id}
      class:active={tab.id === activeId}
      onclick={() => onSelect(tab.id)}
    >
      {#if tab.icon}<Icon name={tab.icon} size={15} />{/if}
      <span>{tab.label}</span>
    </button>
  {/each}
</div>

<style>
  .tab-bar {
    display: flex;
    flex: 0 0 auto;
    gap: 2px;
    overflow-x: auto;
    padding-bottom: var(--space-1);
    border-bottom: var(--hairline) solid var(--border-subtle);
    scrollbar-width: thin;
  }

  button {
    display: flex;
    flex: 0 0 auto;
    align-items: center;
    gap: var(--space-1);
    min-height: var(--control-h);
    padding: 0 var(--space-3);
    border: 0;
    border-bottom: 2px solid transparent;
    background: transparent;
    color: var(--text-tertiary);
    font-family: var(--font-ui);
    font-size: var(--text-md);
    white-space: nowrap;
    cursor: pointer;
  }

  button:hover {
    color: var(--text-primary);
  }

  button.active {
    border-bottom-color: var(--accent-primary);
    color: var(--accent-primary);
  }

  button:focus-visible {
    outline: var(--focus-ring-width) solid var(--border-focus);
    outline-offset: -2px;
  }

  .tab-bar.secondary {
    gap: 2px;
    padding: var(--space-1) 0 0;
    border-bottom: var(--hairline) solid var(--border-subtle);
  }

  .tab-bar.secondary button {
    min-height: var(--control-h);
    padding: 0 var(--space-2);
    border: var(--hairline) solid transparent;
    border-radius: var(--radius-xs);
    font-size: var(--text-md);
  }

  .tab-bar.secondary button.active {
    border-color: var(--border-subtle);
    background: var(--bg-selected);
    color: var(--accent-primary);
  }
</style>
