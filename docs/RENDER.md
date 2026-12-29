# Render workspace and camera

**Status:** Camera and render foundation implemented. Scene cameras, camera-driven preview, virtual/output resolution, nearest/smooth upscaling, color-managed PNG stills, deterministic PNG frame sequences, and native AVFoundation MP4 on Apple platforms plus WebM/MP4 WebView recording fallback elsewhere are implemented.

## Contents

1. [Camera](#1-camera)
2. [Render workspace](#2-render-workspace)
3. [Virtual resolution](#3-virtual-resolution)
4. [Still output](#4-still-output)
5. [Camera animation](#5-camera-animation)
6. [Render effects](#6-render-effects)
7. [Video and sequences](#7-video-and-sequences)
8. [Next](#8-next)

## 1. Camera

Cameras are document objects, not session state:

```ts
interface CameraSnapshot {
  id: string;
  name: string;
  position: [number, number, number];
  target: [number, number, number];
  fov: number;
}
```

- Cameras are saved in `.lpoli`.
- The Camera Inspector uses the shared outliner list, with editable camera names, position, target, and a field-of-view slider.
- **Add from view** captures the current navigation camera.
- Editing the camera does not force the viewport back to the camera view. The Render workspace is a free camera-editing view with orbit, pan, zoom, the orientation gizmo, a camera marker/frustum, a camera list with editable names/FOV, and an always-open live render preview pane. **Through** is a toggle: it enters the camera view and hides camera handles; orbiting, panning, or zooming leaves it, shows the handles again, and returns to free editing. **Frame camera** frames the camera for free editing. Drag the camera body to move it, drag the target/arrow handle to re-aim it, or use the compact Camera Inspector action row: **Frame**, **From view**, and **Through/Exit**, with **Delete camera** isolated last/right.
- The camera frustum marker uses the virtual-resolution aspect, so changing the virtual width or height reshapes the camera rectangle immediately. The output dimensions do not reshape the camera: output is a delivery canvas for the same composition.
- Virtual and output aspect ratios can differ. Output preserves the virtual aspect and letterboxes or pillarboxes the remainder, using a representative Environment background colour or transparent pixels; it never stretches the frame. The live preview uses the same output-frame fitting.
- The render preview pane is always present in Render. It uses the shared PaneHost/PaneFrame, displays the live virtual-resolution frame through the active camera, and refreshes whenever the camera, scene, lighting, or animation pose changes. Its header shows virtual → output size and the current frame. The play/pause button runs the existing animation playback; the width is remembered separately from the UV split. It has the same maximize/restore control as UV and Paint; maximize hides the 3D viewport, Inspector, and timeline while keeping the Application Bar and Status Bar. There is no separate Preview action or floating portal.
- Camera and light animation tracks use the shared clip timeline. Camera-targeted modulators are edited in the Camera animation section, not in Animate.

## 2. Render workspace

`Render` is a dedicated workspace after Light. It removes modeling chrome, keeping the grid only as a navigation aid in free camera editing; captures remain clean.

Inspector sections:

- **Scene**
- **Environment**
- **Camera**
- **Camera animation**
- **Render effects**
- **Render**

The render path is separate from the interactive viewport state:

- Clean scene: no grid, gizmos, selection overlays, handles, or light markers
- Explicit `PerspectiveCamera` built from the document camera
- Offscreen sRGB WebGL render target with camera/light/object helpers excluded
- Still render through the active camera
- The viewport is restored after rendering

## 3. Virtual resolution

Virtual resolution is the internal render size; output resolution is the saved image size.

```text
render target: 320 × 180
output:       1280 × 720
upscale:      4× nearest
```

- Explicit virtual width/height and output width/height
- Nearest-neighbor or smooth upscaling
- Render size is independent of viewport CSS size and device pixel ratio
- Output can equal virtual resolution
- Transparent PNG background, or the document Environment background (solid, gradient, or procedural skybox)
- Shading: Lit with realtime shadows, Texture/baked, or Solid

The background is part of the document Environment and is shared by the Light
and Render workspaces. Solid and gradient backgrounds are screen-space; the
skybox is a world-space, linear-filtered 512×256 equirect map with mipmaps and
procedural clouds. Sky style presets supply Clear day, Golden hour, Dusk, Night,
and Overcast palettes; editing any sky color or Clouds shows Custom. Retro color
depth and dithering are available through Render effects. The viewport, render preview, ordinary clean renders, and ray-traced
finals all use the same generated sky map. The ray-traced compositor samples
that map per camera ray. The Transparent background render option still
overrides the Environment for clean output.

## 4. Still output

The still path:

1. Capture the active camera.
2. Render a clean frame at virtual resolution.
3. Flip readback into `ImageData` order.
4. Upscale into the output canvas.
5. Encode PNG.
6. Save through the native dialog or browser download.

Rendered focus shadows are baked by the renderer's current light state; baked lighting remains a static-texture result. The offscreen target is sRGB so PNG, sequence, and video colors match the editor preview path.

### Render camera metadata

Every clean still PNG is accompanied by a JSON sidecar named `<image>.camera.json` (for example `Scene-render.png` and `Scene-render.camera.json`). The PNG also embeds the identical UTF-8 JSON in an `iTXt` chunk keyed `loupoli.camera`, plus a readable `Comment` chunk. The schema is `loupoli.render-camera.v1`.

The metadata records:

- World convention: **Z-up**, right-handed, **1 unit = 1 meter**, camera up `[0,0,1]`
- The evaluated camera actually rendered: name/id, position, target, perspective/orthographic, vertical FOV, orthographic height, and perspective or orthographic near/far planes
- Virtual and output dimensions, **aspect = virtualWidth / virtualHeight**, upscale mode, shading, shadow mode, and transparency
- Active clip name/id plus frame, FPS, and time in seconds
- A plain-language comment explaining the axes, vertical FOV, orthographic height, aspect, and clip planes

The comment is duplicated in the PNG's standard `Comment` text and in the JSON `comment` field. This makes the projection reproducible in another engine: match position/target/up, use the **virtual** aspect, set a vertical FOV in perspective or the full view height in orthographic mode, and use matching near/far clipping. `Render view` output uses the viewport framing and records camera name `Viewport` with a null id. Browser still export downloads the PNG and JSON separately; native export writes the sidecar beside the chosen PNG.

PNG text chunks are ancillary data: some image editors may drop them when re-saving. Keep the JSON sidecar as the durable copy; the embedded payload is there so a single PNG is still self-describing.

Frame-sequence export embeds the same per-frame metadata in every PNG and also writes `render-manifest.json` (schema `loupoli.render-manifest.v1`) inside the browser ZIP or native output folder. The manifest's `frames` array is in frame order and matches the embedded payloads. An engine can use the manifest for camera animation without opening every PNG. PNG stills and frame metadata are deterministic and do not themselves create undo steps.

### Animated GIF

Choose **Animated GIF** as the Render output kind and press **Render GIF**. It uses the same start/end frame range, clean-render path, shading, post effects, virtual aspect, upscale, and output dimensions as other animated exports, and saves `<project>.gif` plus `<project>.camera.json` (schema `loupoli.render-manifest.v1`, with one camera entry per GIF frame).

- GIF89a, looping forever
- Up to 1200 source frames (the existing 1200-frame source cap)
- 256-color palette converted per frame; earlier render effects (including dither) run before indexing
- One-bit transparency when Transparent background is enabled; partial alpha becomes transparent or opaque
- No audio
- Frame delays rounded through cumulative centiseconds to avoid drift
- One shared clean-render job with Cancel support and one undo-free export action

The `gifenc` encoder is a small MIT-licensed runtime dependency. The GIF's loop count is fixed; the **Loop repeats** field is a video-only control. Animated WebP and APNG are not export kinds.

## 5. Camera animation

Camera-targeted modulators are authored in Render:

- LFO, Noise, Audio envelope, and Camera orbit targeting a camera
- Orbit pivot as a Vector3, radius, height, angular rate, and phase
- The active camera's frustum and the Render preview provide framing feedback
- An orbit ring, pivot marker, and radial stem show the path in free camera editing
- **Show timeline** reveals the shared clip timeline only for the current Render/Light visit. Every entry resets it to hidden; entering Render, adding camera animation, or adding an orbit modulator does not reveal it automatically

Camera orbit moves the camera around the pivot and keeps it aimed at the pivot. Object-targeted modulators remain in Animate, while the timeline is shared.

## 6. Render effects

Render effects are a project-wide, ordered stack. They are optional and are off by default.

```text
Material stage
  Vertex snap      320 × 240
  Affine texture

Post stage
  Color grade      exposure, contrast, gamma, saturation, mono / sepia / invert
  Posterize
  Pixelate
  Scanlines
  Vignette
  Grain
  Chroma bleed
  Chromatic aberration
  VHS tracking
  CRT curvature
  Bloom
  Aperture grille
  Interlace
  Dropout bands
  Ghost trails
  Motion blur
  Compression
  Film damage
  Head switching
  Rain             density, speed, wind, streak length
  Snow             density, speed, drift, flake size
  Color depth      RGB555 / RGB332 / 1-bit
  Dither           Bayer 2×2 / 4×4 / 8×8 or error diffusion; monochrome
```

- **Material effects** feed the PS1 unlit shader. Vertex snap changes the projected vertices; affine texture changes UV interpolation. They require Texture shading and switch the viewport/render shading to Texture when enabled.
- **Post effects** run on the virtual-resolution image after the scene is rendered and before it is upscaled to the output size. This keeps dither cells tied to virtual pixels instead of being enlarged or lost in the output scale.
- **Color grade** applies exposure (in stops) and gamma first, then mode, saturation, and contrast.
- **Dither** quantizes to the selected color depth. Method selects ordered Bayer 2×2/4×4/8×8 or serpentine Floyd–Steinberg error diffusion; Strength scales the threshold or error spread. Monochrome converts to luminance before dithering.
- **Rain** and **Snow** are deterministic 2D weather overlays in the post stage. Their positions depend only on the layer parameters and animation frame, so repeated animation loops produce identical weather and video exports do not need particles.
- Post effects apply to the live render preview, PNG stills, frame sequences, and video. They do not alter the interactive 3D viewport.
- Presets are starting points, not hard modes:
  - **Clean** clears the stack.
  - **PS1** adds vertex snap, affine texture, and RGB555 Bayer dithering.
  - **Dither** adds just the dither effect.
  - **VHS** adds tracking, chromatic aberration, chroma bleed, color grade, scanlines, grain, and vignette.
  - **CRT** adds scanlines, aperture grille, bloom, and vignette.
  - **Film** adds color grade, grain, film damage, and vignette.
- Editing presets leaves a Custom stack.
- Temporal effects use the current animation frame. Ghost trails blend the previous rendered frame; export sequences and video reset trail history at their first frame. Animated grain, tracking, dropout, film damage, and head switching are deterministic by frame.
- Color depth and dither are separate effects. Dither performs its own quantized pass; Color depth is useful for comparing quantization without a dither pattern.
- The stack is part of the project file and autosave checkpoint. Add, remove, reorder, enable, and parameter edits are undoable.

## 7. Video and sequences

- **PNG frame sequence:** renders each frame at the exact animation time, upscales it, and saves a folder on native platforms or a ZIP in the browser. Verified with a 64×36 sequence and valid PNG entries.
- **WebM:** uses `MediaRecorder` on a canvas capture and is enabled only when the WebView reports support.
- **MP4:** macOS and iPad stream JPEG frames through Tauri raw IPC into an AVFoundation `AVAssetWriter` H.264 MP4. Windows and Linux use `MediaRecorder` when the WebView supports an MP4 codec; otherwise MP4 is omitted and WebM or PNG frames remain available.
- Video rendering is real-time driven by the animation FPS; it is not a production-grade offline encoder yet.
- PNG stills, sequences, WebM, and MP4 all use the same color-managed frame canvas. Frame-sequence, video, bake-atlas, and lighting-bake operations report progress in the global job strip; Cancel aborts the loop, restores the animation frame, discards partial output, and leaves the texture/document unchanged for bakes.
- The Frame range is explicit and separate from the animation range.
- **Loop repeats:** video exports repeat the source frame range 1–20 times, limited to 1200 output frames. The source range is rendered once; browser video reuses the cached frame blobs for the repeated frame plan, while native Apple MP4 repeats the finished video track directly. Clip audio repeats with each visual loop. PNG frame sequences remain single-pass.
- The render preview, stills, frame sequences, and video evaluate the Environment background and fog. Ray traced finals sample the generated sky for background pixels and apply fog once after per-light compositing from camera depth; the interactive viewport uses the same background and fog settings.

## 8. Next

- Render progress/cancel UI and progress reporting

AO is previewable in Lit as per-corner visibility and bakeable into the lighting layer at texel resolution. Bake memory is bounded by streaming crack repair, reusing one blur scratch buffer, and deriving coverage directly from the raster loop. Shadow and AO rays use a parity-tested flat BVH. MP4/WebM exports include the active clip audio when present; repeated video loops repeat the audio with the frame plan.
