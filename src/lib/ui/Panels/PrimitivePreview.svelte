<script lang="ts">
  import { onMount } from 'svelte';
  import * as THREE from 'three';
  import {
    createPrimitiveMesh,
    type PrimitiveKind,
    type PrimitiveParameters
  } from '../../geometry/primitives';
  import {
    formatLength,
    LENGTH_UNIT_LABELS,
    type LengthUnit
  } from '../../units/units';

  /** Live shaded preview for the primitive initialization dialog. */
  interface Props {
    kind: PrimitiveKind;
    parameters: PrimitiveParameters;
    lengthUnit: LengthUnit;
  }

  let { kind, parameters, lengthUnit }: Props = $props();

  const viewDirection = new THREE.Vector3(1, -1, 0.95).normalize();
  const fitCenter = new THREE.Vector3(0, 0, 0);
  let fitRadius = 1;
  let container: HTMLDivElement;
  let canvas: HTMLCanvasElement;
  let ready = $state(false);
  let summary = $state('Preparing preview…');
  let pendingFrame = 0;

  let renderer: THREE.WebGLRenderer | null = null;
  let scene: THREE.Scene | null = null;
  let camera: THREE.OrthographicCamera | null = null;
  let content: THREE.Group | null = null;
  let surfaceMaterial: THREE.MeshStandardMaterial | null = null;
  let edgeMaterial: THREE.LineBasicMaterial | null = null;
  let resizeObserver: ResizeObserver | null = null;

  function token(name: string): string {
    return getComputedStyle(document.documentElement)
      .getPropertyValue(name)
      .trim();
  }

  function clearPreviewGeometry(): void {
    if (!content) {
      return;
    }
    for (const child of content.children) {
      if ('geometry' in child) {
        (child as THREE.Mesh).geometry.dispose();
      }
    }
    content.clear();
  }

  function resize(): void {
    if (!renderer || !camera || !container) {
      return;
    }
    const width = Math.max(1, Math.round(container.clientWidth));
    const height = Math.max(1, Math.round(container.clientHeight));
    renderer.setSize(width, height, false);
    const aspect = width / height;
    const halfHeight = aspect >= 1 ? fitRadius : fitRadius / aspect;
    camera.left = -halfHeight * aspect;
    camera.right = halfHeight * aspect;
    camera.top = halfHeight;
    camera.bottom = -halfHeight;
    const distance = Math.max(10, fitRadius * 4);
    camera.position
      .copy(fitCenter)
      .addScaledVector(viewDirection, distance);
    camera.near = 0.01;
    camera.far = distance + fitRadius * 4 + 10;
    camera.updateProjectionMatrix();
    camera.lookAt(fitCenter);
    render();
  }

  function render(): void {
    if (renderer && scene && camera) {
      renderer.render(scene, camera);
    }
  }

  function rebuild(
    nextKind: PrimitiveKind,
    nextParameters: PrimitiveParameters,
    nextUnit: LengthUnit
  ): void {
    if (!content || !surfaceMaterial || !edgeMaterial) {
      return;
    }
    clearPreviewGeometry();
    let mesh;
    try {
      mesh = createPrimitiveMesh(nextKind, nextParameters);
    } catch {
      summary = 'Preview unavailable.';
      render();
      return;
    }

    const positions = new Float32Array(mesh.triangleVertexCount * 3);
    const normals = new Float32Array(mesh.triangleVertexCount * 3);
    const uvs = new Float32Array(mesh.triangleVertexCount * 2);
    mesh.writeTriangleData(positions, normals, uvs);
    const triangles = new THREE.BufferGeometry();
    triangles.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    triangles.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    content.add(new THREE.Mesh(triangles, surfaceMaterial));

    const edges = new Float32Array(mesh.edgeCount * 6);
    mesh.writeEdgePositions(edges);
    const edgeGeometry = new THREE.BufferGeometry();
    edgeGeometry.setAttribute('position', new THREE.BufferAttribute(edges, 3));
    content.add(new THREE.LineSegments(edgeGeometry, edgeMaterial));

    const bounds = mesh.getBounds();
    fitCenter.set(
      (bounds.min[0] + bounds.max[0]) / 2,
      (bounds.min[1] + bounds.max[1]) / 2,
      (bounds.min[2] + bounds.max[2]) / 2
    );
    const width = bounds.max[0] - bounds.min[0];
    const depth = bounds.max[1] - bounds.min[1];
    const height = bounds.max[2] - bounds.min[2];
    fitRadius = Math.max(0.1, Math.hypot(width, depth, height) / 2 * 1.12);
    summary = `${mesh.faceCount} face${mesh.faceCount === 1 ? '' : 's'} · ${formatLength(width, nextUnit)} × ${formatLength(depth, nextUnit)} × ${formatLength(height, nextUnit)} ${LENGTH_UNIT_LABELS[nextUnit]}`;
    resize();
  }

  onMount(() => {
    let nextRenderer: THREE.WebGLRenderer;
    try {
      nextRenderer = new THREE.WebGLRenderer({
        canvas,
        antialias: true,
        alpha: true
      });
    } catch {
      summary = 'Preview unavailable on this device.';
      return;
    }
    renderer = nextRenderer;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    scene = new THREE.Scene();
    camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 1000);
    camera.up.set(0, 0, 1);

    const ambient = new THREE.AmbientLight(token('--text-primary'), 0.85);
    const key = new THREE.DirectionalLight(token('--viewport-key-light'), 2.4);
    key.position.set(3, -4, 6);
    const fill = new THREE.DirectionalLight(token('--viewport-fill-light'), 0.8);
    fill.position.set(-4, 2, -2);
    content = new THREE.Group();
    scene.add(ambient, key, fill, content);
    surfaceMaterial = new THREE.MeshStandardMaterial({
      color: token('--material-solid'),
      roughness: 0.92,
      metalness: 0,
      flatShading: true,
      side: THREE.DoubleSide
    });
    edgeMaterial = new THREE.LineBasicMaterial({
      color: token('--text-tertiary'),
      transparent: true,
      opacity: 0.7
    });
    resizeObserver = new ResizeObserver(() => resize());
    resizeObserver.observe(container);
    ready = true;
    resize();

    return () => {
      cancelAnimationFrame(pendingFrame);
      resizeObserver?.disconnect();
      clearPreviewGeometry();
      surfaceMaterial?.dispose();
      edgeMaterial?.dispose();
      renderer?.dispose();
      renderer?.forceContextLoss();
      scene?.clear();
      renderer = null;
      scene = null;
      camera = null;
      content = null;
    };
  });

  $effect(() => {
    if (!ready) {
      return;
    }
    const nextKind = kind;
    const nextUnit = lengthUnit;
    const nextParameters = { ...parameters };
    cancelAnimationFrame(pendingFrame);
    pendingFrame = requestAnimationFrame(() => {
      pendingFrame = 0;
      rebuild(nextKind, nextParameters, nextUnit);
    });
  });
</script>

<div class="preview-frame" bind:this={container}>
  <canvas bind:this={canvas} aria-label={`${kind} live preview`}></canvas>
</div>
<p class="preview-summary">{summary}</p>

<style>
  .preview-frame {
    position: relative;
    height: 180px;
    overflow: hidden;
    border: var(--hairline) solid var(--border-subtle);
    border-radius: var(--radius-sm);
    background: var(--bg-input);
  }

  canvas {
    display: block;
    width: 100%;
    height: 100%;
  }

  .preview-summary {
    margin: 0;
    color: var(--text-tertiary);
    font-family: var(--font-mono);
    font-size: var(--text-2xs);
    font-variant-numeric: tabular-nums;
    line-height: var(--leading-ui);
  }
</style>
