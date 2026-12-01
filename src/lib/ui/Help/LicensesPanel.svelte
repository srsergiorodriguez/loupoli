<script lang="ts">
  import Icon from '../Icons/Icon.svelte';
  import DependencyDetailsModal from './DependencyDetailsModal.svelte';
  import LicenseDetailsModal, { type LicenseKind } from './LicenseDetailsModal.svelte';
  import type { AboutLibrary } from '../../help/about';
  import { APP_ABOUT } from '../../help/about';

  /** Source, sample-asset, and dependency licenses shown inside Settings & information. */
  let licenseView = $state<LicenseKind | null>(null);
  let selectedLibrary = $state<AboutLibrary | null>(null);

  const groups = [
    { title: 'Runtime libraries', items: APP_ABOUT.runtimeLibraries },
    { title: 'Build tools', items: APP_ABOUT.buildLibraries }
  ] as const;
</script>

<div class="licenses-panel">
  <header class="panel-head">
    <div>
      <p class="eyebrow">Licenses</p>
      <h3>Source and dependency terms</h3>
    </div>
    <p class="summary">
      The application source, sample assets, and direct libraries carry separate licenses.
    </p>
  </header>

  <section class="license-grid" aria-label="Application licenses">
    <article class="license-card">
      <h4>Source code</h4>
      <p class="license-name">{APP_ABOUT.licenseName}</p>
      <p>Personal, educational, research, and other noncommercial use is permitted. Commercial use and commercial derivatives require a separate written license.</p>
      <p class="license-links">
        <button type="button" class="license-link" onclick={() => (licenseView = 'source')}>License text</button>
        <button type="button" class="license-link" onclick={() => (licenseView = 'commercial')}>Commercial licensing</button>
      </p>
    </article>
    <article class="license-card">
      <h4>Sample assets</h4>
      <p class="license-name">{APP_ABOUT.sampleLicenseName}</p>
      <p>The sample model and texture used in the documentation screenshots are by {APP_ABOUT.author}. Credit the author when reusing them.</p>
      <p class="license-links">
        <button type="button" class="license-link" onclick={() => (licenseView = 'sample')}>Creative Commons license</button>
      </p>
    </article>
  </section>

  <section class="software" aria-labelledby="open-source-heading">
    <div class="section-heading">
      <h4 id="open-source-heading">Open-source software</h4>
      <p>Direct libraries used to build and run this version.</p>
    </div>
    <div class="groups">
      {#each groups as group (group.title)}
        <div class="library-group">
          <h5>{group.title}</h5>
          <ul>
            {#each group.items as library (library.name)}
              <li>
                <button
                  type="button"
                  class="library-button"
                  title={library.url}
                  onclick={() => (selectedLibrary = library)}
                >
                  <span>{library.name}</span>
                  <span class="library-meta">
                    <span class="license">{library.version} · {library.license}</span>
                    <Icon name="info" size={14} />
                  </span>
                </button>
              </li>
            {/each}
          </ul>
        </div>
      {/each}
    </div>
    <p class="fine-print">Select a library to read its license terms. Project URLs are shown in each detail view.</p>
  </section>
</div>

{#if licenseView}
  <LicenseDetailsModal kind={licenseView} onClose={() => (licenseView = null)} />
{/if}
{#if selectedLibrary}
  <DependencyDetailsModal
    library={selectedLibrary}
    onClose={() => (selectedLibrary = null)}
  />
{/if}

<style>
  .licenses-panel {
    display: flex;
    flex-direction: column;
    gap: var(--space-5);
    width: 100%;
    padding-bottom: var(--space-4);
  }

  .panel-head {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: var(--space-5);
    padding-bottom: var(--space-3);
    border-bottom: var(--hairline) solid var(--border-subtle);
  }

  .eyebrow {
    margin: 0 0 var(--space-1);
    color: var(--text-tertiary);
    font-family: var(--font-mono);
    font-size: var(--text-md);
  }

  h3 {
    margin: 0;
    color: var(--text-primary);
    font-family: var(--font-ui);
    font-size: var(--text-2xl);
    font-weight: var(--weight-medium);
    line-height: var(--leading-tight);
  }

  .summary {
    max-width: 58ch;
    margin: 0;
    color: var(--text-secondary);
    font-size: var(--text-lg);
    line-height: var(--leading-body);
    text-align: right;
  }

  h4 {
    margin: 0;
    color: var(--text-primary);
    font-family: var(--font-ui);
    font-size: var(--text-md);
    font-weight: var(--weight-semibold);
  }

  h5 {
    margin: 0 0 var(--space-2);
    color: var(--text-tertiary);
    font-family: var(--font-mono);
    font-size: var(--text-md);
    font-weight: var(--weight-regular);
    letter-spacing: var(--tracking-label);
    text-transform: uppercase;
  }

  .license-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--space-3);
  }

  .license-card {
    padding: var(--space-3);
    border: var(--hairline) solid var(--border-subtle);
    border-radius: var(--radius-md);
    background: var(--bg-input);
  }

  .license-card h4 {
    color: var(--text-tertiary);
    font-family: var(--font-mono);
    font-size: var(--text-md);
    font-weight: var(--weight-regular);
  }

  .license-card .license-name {
    margin-top: var(--space-1);
    color: var(--accent-primary);
    font-family: var(--font-mono);
    font-size: var(--text-md);
  }

  .license-card p:not(.license-name):not(.license-links) {
    margin-top: var(--space-1);
    color: var(--text-secondary);
    font-size: var(--text-lg);
    line-height: var(--leading-body);
  }

  .license-links {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
    margin-top: var(--space-2);
  }

  .license-link {
    display: inline-flex;
    align-items: center;
    min-height: var(--control-h);
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--accent-primary);
    font-family: var(--font-ui);
    font-size: var(--text-md);
    text-decoration: underline;
    text-underline-offset: 3px;
    cursor: pointer;
  }

  .license-link:focus-visible {
    outline: var(--focus-ring-width) solid var(--border-focus);
    outline-offset: 2px;
  }

  .software {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }

  .section-heading {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: var(--space-3);
  }

  .section-heading p,
  .software .fine-print {
    margin: 0;
    color: var(--text-tertiary);
    font-size: var(--text-md);
  }

  .groups {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--space-3);
  }

  .library-group {
    padding: var(--space-3);
    border: var(--hairline) solid var(--border-subtle);
    border-radius: var(--radius-md);
    background: var(--bg-input);
  }

  ul {
    display: flex;
    flex-direction: column;
    gap: 2px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .library-button {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
    width: 100%;
    min-height: var(--control-h);
    padding: 0 var(--space-2);
    border: 0;
    border-top: var(--hairline) solid var(--border-subtle);
    background: transparent;
    color: var(--text-secondary);
    font-family: var(--font-ui);
    font-size: var(--text-md);
    text-align: left;
    cursor: pointer;
  }

  .library-button:hover {
    background: var(--bg-hover);
    color: var(--text-primary);
  }

  .library-meta {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    color: var(--text-tertiary);
    font-family: var(--font-mono);
    font-size: var(--text-sm);
  }

  .fine-print {
    margin-top: var(--space-1) !important;
    color: var(--text-tertiary);
    font-size: var(--text-md);
  }

  @media (max-width: 760px) {
    .panel-head {
      align-items: flex-start;
      flex-direction: column;
      gap: var(--space-2);
    }

    .summary {
      text-align: left;
    }

    .license-grid,
    .groups {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
