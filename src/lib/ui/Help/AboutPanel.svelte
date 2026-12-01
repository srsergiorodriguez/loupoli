<script lang="ts">
  import BrandMark from '../Brand/BrandMark.svelte';
  import { APP_ABOUT } from '../../help/about';

  /** Application identity and version shown inside Settings & information. */
</script>

<div class="about-panel">
  <header class="hero">
    <div class="hero-mark"><BrandMark size={44} /></div>
    <div>
      <p class="eyebrow">loupoli</p>
      <h3>{APP_ABOUT.tagline}</h3>
      <p class="version">Version {APP_ABOUT.version}</p>
    </div>
  </header>

  <div class="facts">
    <section>
      <h4>Author</h4>
      <p>{APP_ABOUT.author}</p>
    </section>
    <section>
      <h4>License</h4>
      <p class="license-state">{APP_ABOUT.licenseName}</p>
      <p class="supporting">{APP_ABOUT.licenseStatus} for noncommercial use. Commercial use requires a separate license.</p>
    </section>
    <section>
      <h4>Built with</h4>
      <p>Svelte, Tauri, Three.js, and TypeScript.</p>
      <p class="supporting">These libraries remain under their own licenses. See the Licenses tab for details.</p>
    </section>
  </div>

  <section class="about-copy">
    <h4>About this build</h4>
    <p>
      loupoli is a pen-first low-poly modeler built around a real half-edge mesh, direct topology editing, a local-first project format, and an on-demand WebGL2 renderer.
    </p>
    <p>
      The application stores document data in the project file. Camera framing, active object, selection, and workspace layout remain session state.
    </p>
  </section>

  <footer class="about-footer">
    <p>Made by {APP_ABOUT.author}.</p>
  </footer>
</div>

<style>
  .about-panel {
    display: flex;
    flex-direction: column;
    gap: var(--space-5);
    max-width: 980px;
    margin: 0 auto;
    padding-bottom: var(--space-4);
  }

  .hero {
    display: flex;
    align-items: center;
    gap: var(--space-4);
    padding-bottom: var(--space-4);
    border-bottom: var(--hairline) solid var(--border-subtle);
  }

  .hero-mark {
    display: grid;
    place-items: center;
    width: 72px;
    height: 72px;
    border: var(--hairline) solid var(--accent-primary);
    border-radius: var(--radius-lg);
    background: var(--accent-primary-muted);
  }

  .eyebrow {
    margin: 0;
    color: var(--accent-primary);
    font-family: var(--font-display);
    font-size: var(--text-lg);
    line-height: var(--leading-tight);
  }

  h3 {
    margin: 0;
    color: var(--text-primary);
    font-family: var(--font-ui);
    font-size: var(--text-lg);
    font-weight: var(--weight-medium);
    line-height: var(--leading-ui);
  }

  h4 {
    margin: 0;
    color: var(--text-primary);
    font-family: var(--font-ui);
    font-size: var(--text-xs);
    font-weight: var(--weight-medium);
  }

  .version {
    margin: var(--space-1) 0 0;
    color: var(--text-tertiary);
    font-family: var(--font-mono);
    font-size: var(--text-2xs);
  }

  .facts {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: var(--space-3);
  }

  .facts section,
  .about-copy {
    padding: var(--space-3);
    border: var(--hairline) solid var(--border-subtle);
    border-radius: var(--radius-md);
    background: var(--bg-input);
  }

  .facts p,
  .about-copy p {
    margin: var(--space-1) 0 0;
    color: var(--text-secondary);
    font-size: var(--text-xs);
    line-height: var(--leading-body);
  }

  .supporting {
    color: var(--text-tertiary) !important;
    font-size: var(--text-2xs) !important;
  }

  .license-state {
    color: var(--accent-primary) !important;
    font-family: var(--font-mono);
  }

  .about-footer {
    padding-top: var(--space-2);
    border-top: var(--hairline) solid var(--border-subtle);
    color: var(--text-tertiary);
    font-size: var(--text-xs);
  }

  .about-footer p {
    margin: 0;
  }

  @media (max-width: 760px) {
    .facts {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
