<script lang="ts">
  import type { IconName } from './types';

  /** Props for one inline SVG glyph from the local registry. */
  interface Props {
    name: IconName;
    size?: number;
    strokeWidth?: number;
  }

  let { name, size = 18, strokeWidth = 1.6 }: Props = $props();
</script>

<svg
  width={size}
  height={size}
  viewBox="0 0 24 24"
  fill="none"
  stroke="currentColor"
  stroke-width={strokeWidth}
  stroke-linecap="round"
  stroke-linejoin="round"
  aria-hidden="true"
  focusable="false"
>
  {#if name === 'cursor'}
    <path d="M5 3.5 18.5 11l-5.8 1.4L9.3 18 5 3.5Z" />
    <path d="M12.8 13.4 17 19.5" />
  {:else if name === 'frame'}
    <path d="M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4" />
    <circle cx="12" cy="12" r="2.6" />
  {:else if name === 'undo'}
    <path d="M9 7 5 11l4 4" />
    <path d="M5 11h8.2a5 5 0 0 1 5 5v1" />
  {:else if name === 'redo'}
    <path d="m15 7 4 4-4 4" />
    <path d="M19 11h-8.2a5 5 0 0 0-5 5v1" />
  {:else if name === 'sliders'}
    <path d="M4 7h8M16 7h4M4 12h3M11 12h9M4 17h10M18 17h2" />
    <circle cx="14" cy="7" r="2" />
    <circle cx="9" cy="12" r="2" />
    <circle cx="16" cy="17" r="2" />
  {:else if name === 'wire'}
    <path d="M12 3 21 8.3 18.3 18H5.7L3 8.3 12 3Z" />
    <path d="M3 8.3h18M12 3v15M5.7 18 12 8.3 18.3 18" />
  {:else if name === 'solid'}
    <path
      d="M12 3 21 8.3 18.3 18H5.7L3 8.3 12 3Z"
      fill="currentColor"
      stroke="none"
    />
    <path d="M12 3v15M3 8.3l9 4.7 9-4.7" stroke="rgba(0,0,0,.32)" />
  {:else if name === 'unlit'}
    <rect x="4" y="4" width="16" height="16" rx="2" />
    <path
      d="M4 12h8V4H4v8ZM12 12h8v8h-8v-8Z"
      fill="currentColor"
      stroke="none"
      opacity=".8"
    />
  {:else if name === 'texture-wire'}
    <rect x="4" y="4" width="16" height="16" rx="2" />
    <path d="M4 12h8V4H4v8ZM12 12h8v8h-8v-8Z" fill="currentColor" stroke="none" opacity=".45" />
    <path d="M4 20 20 4M4 4l16 16" />
  {:else if name === 'lit'}
    <circle cx="12" cy="12" r="3.7" />
    <path
      d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.2 5.2l1.5 1.5M17.3 17.3l1.5 1.5M18.8 5.2l-1.5 1.5M6.7 17.3l-1.5 1.5"
    />

  {:else if name === 'camera'}
    <path d="M4 7.5h3l1.4-2h7.2L17 7.5h3v10H4z" />
    <circle cx="12" cy="12.5" r="3.2" />
  {:else if name === 'projection-orthographic'}
    <path d="M12 2.5 21 7.6v8.8L12 21.5 3 16.4V7.6L12 2.5Z" fill="currentColor" fill-opacity=".16" />
    <path d="M3 7.6 12 12l9-4.4M12 12v9.5" />
  {:else if name === 'sun'}
    <circle cx="12" cy="12" r="3.2" />
    <path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M18.7 5.3l-1.6 1.6M6.9 17.1l-1.6 1.6" />
  {:else if name === 'lamp'}
    <path d="M8 4h8l3 8H5L8 4Z" />
    <path d="M12 12v7M8 21h8" />
  {:else if name === 'info'}
    <circle cx="12" cy="12" r="8.5" />
    <path d="M12 10.5v6M12 7.5h.01" />
  {:else if name === 'book'}
    <path d="M4 5.5c2.8-1 6.8-1 8 1v13c-1.2-2-5.2-2-8-1v-13ZM20 5.5c-2.8-1-6.8-1-8 1v13c1.2-2 5.2-2 8-1v-13Z" />
  {:else if name === 'close'}
    <path d="m6 6 12 12M18 6 6 18" />
  {:else if name === 'plus'}
    <path d="M12 5v14M5 12h14" />
  {:else if name === 'minus'}
    <path d="M5 12h14" />
  {:else if name === 'trash'}
    <path d="M4 7h16M9 7V4h6v3M7 7l1 13h8l1-13M10 11v6M14 11v6" />
  {:else if name === 'new-file'}
    <path d="M5 3.5h9l4 4V20H5V3.5Z" />
    <path d="M14 3.5V8h4M9 13h5M11.5 10.5v5" />
  {:else if name === 'open'}
    <path d="M3 7.5V6a1.5 1.5 0 0 1 1.5-1.5H9l2 2h7.5A1.5 1.5 0 0 1 20 8v1.5" />
    <path d="M3 9h18l-2.3 9H5.3L3 9Z" />
  {:else if name === 'transfer'}
    <path d="M4 8h14M14 4l4 4-4 4M20 16H6M10 12l-4 4 4 4" />
  {:else if name === 'save'}
    <path d="M5 4h12l2 2v14H5V4Z" />
    <path d="M8 4v6h8V4M8 20v-6h8v6" />
  {:else if name === 'copy'}
    <rect x="8" y="8" width="11" height="11" rx="1" />
    <path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3" />
  {:else if name === 'paste'}
    <path d="M9 5H6a1 1 0 0 0-1 1v14h14V6a1 1 0 0 0-1-1h-3" />
    <rect x="9" y="3" width="6" height="4" rx="1" />
    <path d="M8 12h8M8 16h5" />
  {:else if name === 'move'}
    <path d="M12 3v18M3 12h18M12 3 9.5 5.5M12 3l2.5 2.5M12 21l-2.5-2.5M12 21l2.5-2.5M3 12l2.5-2.5M3 12l2.5 2.5M21 12l-2.5-2.5M21 12l-2.5 2.5" />
  {:else if name === 'rotate'}
    <path d="M20 8.5A8.5 8.5 0 1 0 20.5 14" />
    <path d="M20 3v5.5h-5.5" />
  {:else if name === 'scale'}
    <path d="M4 20 20 4M14 4h6v6M4 14v6h6" />
    <path d="M9 15 4 20" />
  {:else if name === 'merge'}
    <path d="M4 6h5l3 6 3-6h5M4 18h5l3-6 3 6h5" />
    <circle cx="12" cy="12" r="1.4" fill="currentColor" />
  {:else if name === 'dissolve'}
    <path d="M4 5h6v14H4zM14 5h6v14h-6z" />
    <path d="M11 6v12" stroke-dasharray="2 2" />
  {:else if name === 'bridge'}
    <path d="M5 6v12M19 6v12M5 9h3c2 0 3 6 6 6s4-6 6-6h-1" />
  {:else if name === 'face-fill'}
    <path d="M4 8.5 9 4h7l4 5v7l-6 4H8l-4-4V8.5Z" />
    <path d="M8 12h8M8 15h5" opacity=".45" />
  {:else if name === 'folder'}
    <path d="M3 6h7l2 2h9v11H3V6Z" />
  {:else if name === 'chevron-up'}
    <path d="m6 14 6-6 6 6" />
  {:else if name === 'chevron-down'}
    <path d="m6 10 6 6 6-6" />
  {:else if name === 'extrude'}
    <path d="M4 14 12 9l8 5-8 5-8-5Z" />
    <path d="M4 14v3l8 5 8-5v-3" />
    <path d="M12 9V2M9 5l3-3 3 3" />
  {:else if name === 'inset'}
    <path d="M3 3h18v18H3V3ZM8 8h8v8H8V8Z" />
  {:else if name === 'loop-cut'}
    <path d="M12 3 20 7.5v9L12 21 4 16.5v-9L12 3Z" fill="currentColor" fill-opacity=".08" />
    <path d="m4 7.5 8 4.5 8-4.5M12 12v9" />
    <path d="M4 12 12 16.5 20 12" stroke-width="2.8" />
  {:else if name === 'loop-slide'}
    <path d="M12 3 20 7.5v9L12 21 4 16.5v-9L12 3Z" fill="currentColor" fill-opacity=".08" />
    <path d="m4 7.5 8 4.5 8-4.5M12 12v9" />
    <path d="M4 12 12 16.5 20 12" stroke-width="2.5" />
    <path d="M5.5 14.5 3 12M3 12l3-.6M18.5 14.5 21 12M21 12l-3-.6" />
  {:else if name === 'subdivide'}
    <rect x="4" y="4" width="16" height="16" rx="1.5" />
    <path d="M12 4v16M4 12h16M8 8h8v8H8z" stroke-dasharray="2 1.5" />
  {:else if name === 'selection-vertex'}
    <path d="M5 5h8.6L19 10.4V19H5V5Z" />
    <rect x="7.2" y="7.2" width="4.2" height="4.2" rx=".6" fill="currentColor" stroke="none" />
  {:else if name === 'selection-edge'}
    <path d="M5 5h8.6L19 10.4V19H5V5Z" />
    <rect x="10.7" y="6.9" width="2.6" height="10.2" rx=".6" fill="currentColor" stroke="none" />
  {:else if name === 'selection-face'}
    <path d="M5 5h8.6L19 10.4V19H5V5Z" />
    <rect x="7.8" y="7.8" width="8.4" height="8.4" rx=".7" fill="currentColor" stroke="none" />
  {:else if name === 'selection-island'}
    <rect x="4.5" y="5.5" width="8" height="8" rx="1" fill="currentColor" stroke="none" opacity=".62" />
    <rect x="4.5" y="5.5" width="8" height="8" rx="1" />
    <rect x="12.5" y="10.5" width="7" height="8" rx="1" fill="currentColor" stroke="none" opacity=".25" />
    <rect x="12.5" y="10.5" width="7" height="8" rx="1" />
  {:else if name === 'selection-rectangle'}
    <rect x="4.5" y="6.5" width="15" height="11" rx="1" stroke-dasharray="3 2.4" />
    <path d="M4.5 9V6.5H7M17 6.5h2.5V9M19.5 15v2.5H17M7 17.5H4.5V15" />
  {:else if name === 'cube'}
    <path d="M12 3.5 20 8v8l-8 4.5L4 16V8l8-4.5Z" />
    <path d="M4 8l8 4.5L20 8M12 12.5v8" />
  {:else if name === 'sphere'}
    <circle cx="12" cy="12" r="8" />
    <path d="M4 12h16M12 4c3 2.5 3 13.5 0 16M12 4c-3 2.5-3 13.5 0 16" />
  {:else if name === 'cylinder'}
    <ellipse cx="12" cy="6.5" rx="6.5" ry="2.6" />
    <path d="M5.5 6.5v11c0 1.5 2.9 2.7 6.5 2.7s6.5-1.2 6.5-2.7v-11" />
    <path d="M5.5 17.5c0 1.5 2.9 2.7 6.5 2.7s6.5-1.2 6.5-2.7" />
  {:else if name === 'grid'}
    <rect x="3.5" y="3.5" width="17" height="17" rx="1" />
    <path d="M3.5 9.2h17M3.5 14.8h17M9.2 3.5v17M14.8 3.5v17" />
  {:else if name === 'triangulate'}
    <path d="M4 6.5 12 3.5l8 4.5v8L12 20l-8-3.5v-10Z" />
    <path d="M4 6.5 12 11l8-3M12 11v9M12 11 5.5 16" />
  {:else if name === 'pixel-grid'}
    <rect x="4" y="4" width="4" height="4" rx=".5" />
    <rect x="10" y="4" width="4" height="4" rx=".5" />
    <rect x="16" y="4" width="4" height="4" rx=".5" />
    <rect x="4" y="10" width="4" height="4" rx=".5" />
    <rect x="10" y="10" width="4" height="4" rx=".5" />
    <rect x="16" y="10" width="4" height="4" rx=".5" />
    <rect x="4" y="16" width="4" height="4" rx=".5" />
    <rect x="10" y="16" width="4" height="4" rx=".5" />
    <rect x="16" y="16" width="4" height="4" rx=".5" />
  {:else if name === 'pack'}
    <rect x="3.5" y="3.5" width="17" height="17" rx="1.2" />
    <rect x="6" y="6" width="5" height="5" rx=".6" />
    <rect x="13" y="6" width="5" height="8" rx=".6" />
    <rect x="6" y="13" width="5" height="5" rx=".6" />
  {:else if name === 'mesh'}
    <path d="M12 3 21 19H3L12 3Z" />
    <path d="M12 3v16M6.5 11h11M3 19l9-6 9 6" opacity=".55" />
  {:else if name === 'shading-wire'}
    <path d="M12 3.5 20 8v8l-8 4.5L4 16V8l8-4.5Z" />
    <path d="M4 8l8 4.5L20 8M12 12.5V20.5M8 5.3l8 4.5M16 5.3l-8 4.5" opacity=".45" />
  {:else if name === 'shading-solid'}
    <path d="M12 3.5 20 8v8l-8 4.5L4 16V8l8-4.5Z" fill="currentColor" opacity=".22" stroke="none" />
    <path d="M12 3.5 20 8l-8 4.5L4 8l8-4.5Z" fill="currentColor" opacity=".8" stroke="none" />
    <path d="M12 12.5 20 8v8l-8 4.5v-8Z" fill="currentColor" opacity=".45" stroke="none" />
    <path d="M12 3.5 20 8v8l-8 4.5L4 16V8l8-4.5Z" />
    <path d="M4 8l8 4.5L20 8M12 12.5v8" />
  {:else if name === 'shading-texture'}
    <rect x="3.5" y="3.5" width="17" height="17" rx="2" />
    <path d="M3.5 12h8.5V3.5H3.5V12ZM12 12h8.5v8.5H12V12Z" fill="currentColor" stroke="none" opacity=".75" />
  {:else if name === 'shading-texture-wire'}
    <rect x="3.5" y="3.5" width="17" height="17" rx="2" />
    <path d="M3.5 12h8.5V3.5H3.5V12ZM12 12h8.5v8.5H12V12Z" fill="currentColor" stroke="none" opacity=".42" />
    <path d="M3.5 8.4h17M8.4 3.5v17" opacity=".9" />
  {:else if name === 'shading-lit'}
    <circle cx="12" cy="12" r="7.5" />
    <path d="M12 4.5a7.5 7.5 0 0 0 0 15 5.5 5.5 0 0 1 0-15Z" fill="currentColor" stroke="none" opacity=".3" />
    <circle cx="9.4" cy="9.4" r="2.1" fill="currentColor" stroke="none" opacity=".8" />
  {:else if name === 'seam'}
    <path d="M4 8h4M16 8h4M4 16h4M16 16h4" />
    <path d="M12 3v18" stroke-dasharray="2.5 3" />
  {:else if name === 'seam-boundary'}
    <rect x="5" y="5" width="14" height="14" rx="1.5" stroke-dasharray="2.5 2.5" />
    <rect x="9" y="9" width="6" height="6" rx=".5" fill="currentColor" stroke="none" opacity=".55" />
  {:else if name === 'seam-angle'}
    <path d="M4.5 19 19.5 5M4.5 19h15" />
    <path d="M12.5 19a8 8 0 0 0-2.3-5.5" />
  {:else if name === 'seam-clear'}
    <path d="M4 8h4M16 8h4M4 16h4M16 16h4" />
    <path d="M12 3v18" stroke-dasharray="2.5 3" opacity=".55" />
    <path d="m5.5 5.5 13 13" />
  {:else if name === 'eye'}
    <path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z" />
    <circle cx="12" cy="12" r="2.7" />
  {:else if name === 'volume'}
    <path d="M4 9h4l5-4v14l-5-4H4V9Z" />
    <path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" />
  {:else if name === 'volume-off'}
    <path d="M4 9h4l5-4v14l-5-4H4V9Z" />
    <path d="m16 9 5 6M21 9l-5 6" />
  {:else if name === 'columns'}
    <rect x="3.5" y="4.5" width="17" height="15" rx="1.5" />
    <path d="M12 4.5v15" />
  {:else if name === 'rows'}
    <rect x="3.5" y="4.5" width="17" height="15" rx="1.5" />
    <path d="M3.5 12h17" />
  {:else if name === 'home'}
    <path d="m3.5 11 8.5-7 8.5 7" />
    <path d="M5.5 9.5V20h5v-5.5h3V20h5V9.5" />
  {:else if name === 'lasso'}
    <path d="M19.2 12.8c1.1 1.5.3 3.4-1.7 4.4-2.8 1.4-7.5 1.2-10.4-.5-2.2-1.3-2.6-3.5-.9-5.1 1.8-1.7 5.5-2.2 8.4-1.2 2.3.8 3.6 2.3 3.2 3.8-.3 1.2-1.8 2.1-3.6 2.1-1.8 0-3.3-.9-3.6-2.1" stroke-dasharray="2.5 2.5" />
    <path d="m14.5 15.8 4.8 4.7" />
  {:else if name === 'brush'}
    <path d="M5 19c2.6-.3 3.8-2.1 5.4-3.7L20 5.7a1.4 1.4 0 0 0-2-2l-9.6 9.6C6.8 14.9 5 16.1 5 19Z" />
    <path d="M5 19c2.6.2 4.2-1.4 5.4-3.7" />
  {:else if name === 'eraser'}
    <path d="m4 15 6.5-6.5a2 2 0 0 1 2.8 0l3.2 3.2a2 2 0 0 1 0 2.8L12 19H7l-3-3.2a1.5 1.5 0 0 1 0-1.8Z" />
    <path d="m10 9 6 6M12 19h8" />
  {:else if name === 'stamp'}
    <path d="M7.5 13h9l-1.3-4.1A2.2 2.2 0 0 0 13 7.4h-2a2.2 2.2 0 0 0-2.1 1.5L7.5 13Z" />
    <rect x="6" y="13" width="12" height="3.5" rx=".8" />
    <path d="M4.5 19.5h15" />
  {:else if name === 'line'}
    <path d="M5 19 19 5" />
    <circle cx="5" cy="19" r="1.4" fill="currentColor" />
    <circle cx="19" cy="5" r="1.4" fill="currentColor" />
  {:else if name === 'rectangle'}
    <rect x="4.5" y="6.5" width="15" height="11" rx="1" />
  {:else if name === 'ellipse'}
    <ellipse cx="12" cy="12" rx="7.5" ry="5.5" />
  {:else if name === 'gradient'}
    <rect x="4.5" y="5.5" width="15" height="13" rx="1" />
    <path d="M4.5 16.5h15M4.5 12h15M4.5 7.5h15" opacity=".35" />
    <path d="M4.5 18.5h5M17.5 5.5h-5" />
  {:else if name === 'fill'}
    <path d="M4.6 10.2 11 3.8l7.2 7.2-6.4 6.4a2.1 2.1 0 0 1-3 0l-4.2-4.2a2.1 2.1 0 0 1 0-3Z" />
    <path d="m8.7 6.1 7.2 7.2" />
    <path d="M18.7 14.3c1.2 1.7 2.1 3.1 2.1 4.5a2.1 2.1 0 0 1-4.2 0c0-1.4.9-2.8 2.1-4.5Z" />
  {:else if name === 'eyedropper'}
    <path d="m14.5 4.5 5 5M13 6l5 5M4 20l3.2-.8 8.3-8.3-2.4-2.4L4.8 16.8 4 20Z" />
    <path d="m11.1 7.5 5.4 5.4" />
  {:else if name === 'bevel'}
    <path d="M9 4h11v11l-5 5H4V9l5-5Z" fill="currentColor" fill-opacity=".32" />
    <path d="M9 4 4 9M20 15l-5 5" opacity=".55" />
  {:else if name === 'link'}
    <path d="M9.5 14.5 14.5 9.5" />
    <path d="M7.5 16.5 5.8 18.2a3.6 3.6 0 0 1-5.1-5.1L3.4 10a3.6 3.6 0 0 1 5.1 0" />
    <path d="m16.5 7.5 1.7-1.7a3.6 3.6 0 0 1 5.1 5.1L20.6 14a3.6 3.6 0 0 1-5.1 0" />
  {:else if name === 'link-off'}
    <path d="M9.5 14.5 14.5 9.5M4 4l16 16" />
    <path d="M7.5 16.5 5.8 18.2a3.6 3.6 0 0 1-5.1-5.1L3.4 10a3.6 3.6 0 0 1 5.1 0" />
    <path d="m16.5 7.5 1.7-1.7a3.6 3.6 0 0 1 5.1 5.1L20.6 14a3.6 3.6 0 0 1-5.1 0" />
  {:else if name === 'stack-edit'}
    <path d="m12 3 8 4.5-8 4.5-8-4.5L12 3Z" />
    <path d="m4 12 8 4.5 4-2.2M4 16.5 12 21l3-1.7" />
    <path d="m18.5 14.5 2.5 2.5-4.5 4.5H14v-2.5l4.5-4.5Z" />
  {:else if name === 'ungroup'}
    <path d="M3.5 6.5h6l1.6 2H20.5v11H3.5v-13Z" />
    <path d="M12 12h6M15.5 9.5 18 12l-2.5 2.5" />
  {:else if name === 'folder-plus'}
    <path d="M3.5 6.5h6l1.6 2H20.5v11H3.5v-13Z" />
    <path d="M12 12v4M10 14h4" />
  {:else if name === 'layers'}
    <path d="m12 4 8 4-8 4-8-4 8-4Z" />
    <path d="m4 12 8 4 8-4M4 16l8 4 8-4" />
  {:else if name === 'scatter'}
    <circle cx="6" cy="7" r="1.4" fill="currentColor" stroke="none" />
    <circle cx="12" cy="5.5" r="1.4" fill="currentColor" stroke="none" />
    <circle cx="18" cy="8" r="1.4" fill="currentColor" stroke="none" />
    <circle cx="8" cy="13" r="1.4" fill="currentColor" stroke="none" />
    <circle cx="15" cy="12" r="1.4" fill="currentColor" stroke="none" />
    <circle cx="5.5" cy="18.5" r="1.4" fill="currentColor" stroke="none" />
    <circle cx="12.5" cy="18" r="1.4" fill="currentColor" stroke="none" />
    <circle cx="18.5" cy="17" r="1.4" fill="currentColor" stroke="none" />
  {:else if name === 'multi-object'}
    <rect x="4" y="4" width="11" height="11" rx="1.2" />
    <rect x="9" y="9" width="11" height="11" rx="1.2" />
  {:else if name === 'more'}
    <circle cx="5" cy="12" r="1.6" fill="currentColor" />
    <circle cx="12" cy="12" r="1.6" fill="currentColor" />
    <circle cx="19" cy="12" r="1.6" fill="currentColor" />
  {:else if name === 'pin'}
    <path d="M12 17v5" />
    <path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z" />
  {:else if name === 'unwrap'}
    <rect x="3.5" y="4.5" width="7" height="6" rx=".8" />
    <rect x="13.5" y="4.5" width="7" height="6" rx=".8" />
    <rect x="8.5" y="13.5" width="7" height="6" rx=".8" />
    <path d="M10.5 10.5v3M13.5 13.5l-2-2M17 10.5v3" />
  {:else if name === 'stack'}
    <path d="m12 3 9 5-9 5-9-5 9-5Z" />
    <path d="m3 12 9 5 9-5M3 16l9 5 9-5" />
  {:else if name === 'checker'}
    <rect x="4" y="4" width="16" height="16" rx="1" />
    <path d="M4 12h8V4M12 12h8v8M12 12v8H4" />
  {:else if name === 'transparent'}
    <rect x="4" y="4" width="16" height="16" rx="1" stroke-dasharray="3 3" />
    <path d="m7 17 10-10M7 8h3v3M14 16h3v-3" />
  {:else if name === 'image'}
    <rect x="3.5" y="4.5" width="17" height="15" rx="1.5" />
    <circle cx="9" cy="9" r="1.5" />
    <path d="m5 17 5-5 3 3 2-2 4 4" />
  {:else if name === 'mirror'}
    <path d="M12 3v18" stroke-dasharray="2 2" />
    <path d="M9 6 3 12l6 6M15 6l6 6-6 6" />
  {:else if name === 'sync'}
    <path d="M20 7v5h-5M4 17v-5h5" />
    <path d="M6.2 8a7 7 0 0 1 11.5-1.5L20 9M4 15l2.3 2.5A7 7 0 0 0 17.8 16" />
  {:else if name === 'autosave'}
    <path d="M20 12a8 8 0 1 1-2.3-5.7" />
    <path d="M20 3v5h-5" />
    <path d="M12 8v4l2.5 1.8" />
  {:else if name === 'check'}
    <path d="m4.5 12.5 4.5 4.5L19.5 6.5" />
  {:else if name === 'key'}
    <path d="M12 3.2 20.8 12 12 20.8 3.2 12 12 3.2Z" />
    <path d="M12 8.4 15.6 12 12 15.6 8.4 12 12 8.4Z" fill="currentColor" stroke="none" />
  {:else if name === 'step-back'}
    <path d="M6 5v14M18 6l-7 6 7 6V6Z" />
  {:else if name === 'step-forward'}
    <path d="M18 5v14M6 6l7 6-7 6V6Z" />
  {:else if name === 'prev-key'}
    <path d="M4 12h8M8 8l-4 4 4 4" />
    <path d="M18 6.5 22 12l-4 5.5L14 12l4-5.5Z" />
  {:else if name === 'next-key'}
    <path d="M20 12h-8M16 8l4 4-4 4" />
    <path d="M6 6.5 2 12l4 5.5L10 12 6 6.5Z" />
  {:else if name === 'play'}
    <path d="M8 5l10 7-10 7z" fill="currentColor" stroke="none" />
  {:else if name === 'pause'}
    <path d="M8 5v14M16 5v14" />
  {:else if name === 'rewind'}
    <path d="M6 5v14" />
    <path d="M18 5 9 12l9 7V5Z" />
  {:else if name === 'maximize'}
    <path d="M9 4H4v5M15 4h5v5M20 15v5h-5M4 15v5h5" />
  {:else if name === 'minimize'}
    <path d="M9 4v5H4M15 4v5h5M15 20v-5h5M9 20v-5H4" />
  {:else if name === 'lock'}
    <rect x="5" y="10" width="14" height="10" rx="2" />
    <path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3" />
  {:else if name === 'eye-off'}
    <path d="M3 3l18 18M10.6 6.2A10.7 10.7 0 0 1 12 6c6 0 9.5 6 9.5 6a17 17 0 0 1-2.4 2.9M6.2 7.1C4 8.8 2.5 12 2.5 12s3.5 6 9.5 6c1.5 0 2.8-.4 4-1" />
    <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
  {/if}
</svg>
