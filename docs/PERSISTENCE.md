# loupoli — Persistence and iOS Memory Safety

**Status:** Current persistence format (`.lpoli` v14), including linked object copies, source-linked group instances, texture, lighting, animation, audio, shape-key, reference, and annotation data. New projects use the `.lpoli` extension; existing `.lpoly` files remain readable and migrate to `.lpoli` on the next save. The binary magic and internal format identifier remain `lpoly` for compatibility. Autosave, `.lpoli` v14, browser fallbacks, and Tauri byte I/O are implemented; groups, transforms, modifier stacks, seam flags, texture assets, node texture bindings, lights, ambient settings, and render cameras round-trip. The manifest may contain up to 32 cameras; older files without cameras receive a default camera. v14 stores linked-copy group ids, shared mesh references, group-instance source ids, the texture asset library, project audio assets and clip audio placements, lighting metadata, the optional metric display unit, named animation clips, Mesh Motion pose tracks, keyed deformation tracks, texture-swap tracks, camera/light tracks, reference planes, annotations, and AO settings. Reference images use a dedicated reference texture role and stay out of model-texture pickers and exports. v14 also stores imported render-only rigged GLB sources once per asset, with per-node project-clip bindings, material policy, and bounds; source bytes are bounded by per-asset and total limits. v3–v14 files remain readable; legacy v1/v2 compatibility is deferred. Minimal shape keys, visibility/order metadata, and shape-weight animation tracks round-trip as binary payload. See [Lighting and bake](./LIGHTING.md).
**Related:** [Docs index](./README.md) · [Roadmap](./ROADMAP.md) · [Architecture](./ARCHITECTURE.md) · [Design System](./DESIGN_SYSTEM.md) · [README](../README.md)

## Extension compatibility

New projects are saved as `.lpoli`. The original `.lpoly` extension remains accepted by both the native and browser open flows, so existing files continue to work. Opening a legacy file and saving it writes `.lpoli`; the file contents and format version are unchanged. The binary magic and manifest format identifier remain `lpoly` because they are part of the persisted container, not the filename.

`loupoli` must survive an aggressive WKWebView process kill. Persistence is split into two independent layers:

1. **Autosave cache** — IndexedDB recovery data written as a checkpoint plus localized command deltas.
2. **`.lpoli` project file** — the authoritative, portable user artifact saved through a native dialog or browser download.

Autosave is never presented as a manual save, and a manual save is never implied by autosave.

## Contents

- [Extension compatibility](#extension-compatibility)
1. [Durability model](#1-durability-model)
2. [Autosave engine](#2-autosave-engine)
3. [`.lpoli` project format v14](#3-lpoli-project-format-v14)
4. [Tauri / Rust filesystem boundary](#4-tauri-rust-filesystem-boundary)
5. [iOS lifecycle and memory](#5-ios-lifecycle-and-memory)
6. [Testing](#6-testing)


## 1. Durability model

| Layer | Storage | Frequency | Scope | Guaranteed? |
|---|---|---|---|---|
| Autosave checkpoint | IndexedDB | Session baseline; refreshed on compaction | Scene needed to reconstruct the current document | Best effort; OS may evict |
| Autosave deltas | IndexedDB | Every 30 s while dirty, plus visibility/pagehide | Localized transitions since checkpoint | Best effort; at most ~30 s lost on crash |
| Manual `.lpoli` | User-chosen path | User/Cmd+S | Complete project | Durable, user-owned |
| In-memory history | Bounded RAM | Immediate | Recent edits | Not durable |

UI states are distinct: `Unsaved`, `Saving…`, `Autosaved`, `Recovery available`, `Recovered`, `Autosave error`, and `Autosave off`. The top bar labels recovered work until a manual save or explicit discard. Its pause/resume control stops background autosave without affecting manual save; the preference is stored locally, not in the project file. Paint edge bleed is likewise a device preference: it affects future paint gestures, never existing pixels or `.lpoli` data.

---

## 2. Autosave engine

Implementation: `src/lib/project/AutosaveService.ts`, integrated by `EditorRuntime`.

### 2.1 Unit of capture

Each committed command produces a serializable `JournalPatch`:

- `move-vertex` — node id, vertex index, committed position.
- `insert-node` — scene index plus a detached `NodeSnapshot` (metadata, transform, mesh columns).
- `remove-node` — node id.
- `transform-node` — node id plus position, rotation, and scale.
- `replace-mesh` — node id plus a complete localized mesh snapshot after destructive topology.
- `replace-base-mesh` — node id plus a localized base-mesh snapshot that must bypass shape-key topology guards, used by origin edits.
- `insert-group` / `remove-group` — group snapshot with transform, or a group id.
- `parent-node` — node id plus the new group id or null.
- `transform-group` — group id and position/rotation/scale.
- `set-modifiers` — node id plus the complete ordered modifier stack.
- A command may emit an ordered array of patches. Joining objects records `replace-mesh` for the target followed by `remove-node` patches; undoing records the reverse insertions.

Undo and redo append the inverse/forward transitions, so replay reconstructs the current document without replaying command history semantics. Add/delete nodes store only the affected node, never the whole scene. Vertex edits store numeric deltas.

`NodeSnapshot` copies typed arrays before they can mutate; IndexedDB's structured clone stores the arrays directly. No base64 is used.

Texture edits and paint/bake strokes are not represented as autosave pixel deltas; they mark the autosave dirty and force a fresh v14 checkpoint with PNG/audio chunks on the next flush. Paint history stores only the localized before/after dirty rectangle. Topology, material, and light commands use localized journal patches.

### 2.2 Schedule

- `AutosaveService` owns one `setInterval(30_000)`; no animation-frame or Svelte timer writes state.
- While clean, the interval is a no-op.
- On the first dirty transition, the current in-memory checkpoint is retained; the first flush persists checkpoint + pending deltas.
- A flush serializes the checkpoint and delta snapshots before async I/O; it never holds live mutable arrays while the transaction is in flight.
- `visibilitychange → hidden` and `pagehide` trigger a best-effort flush.
- A failed write leaves the dirty flag set and surfaces `Autosave error`; the next tick retries. Quota failures delete the stale record and retry the write once. The top-bar pause control stops retries and clears the error state until autosave is resumed.

### 2.3 Checkpoints and compaction

- The session checkpoint is captured at autosave initialization (or immediately after a recovered document is accepted).
- A checkpoint is encoded from the current scene when the delta journal exceeds **512 deltas** or **4 MB**, or when texture pixels change; that checkpoint replaces the in-memory baseline and deltas are cleared.
- When a manual save or open resets persistence, a fresh baseline is captured; it is not written until the first dirty flush.
- Checkpoint generation can copy the current mesh columns and should not run during a pen stroke. The current implementation only compacts on a 30 s flush when the caps are exceeded.

### 2.4 Limits

| Limit | Current value |
|---|---|
| Autosave delta count before checkpoint | 512 |
| Autosave delta bytes before checkpoint | 4 MB |
| `.lpoli` file size | 128 MB |
| Scene nodes per project | 1,024 |
| Vertices per mesh | 1,000,000 |
| Half-edges per mesh | 4,000,000 |
| Edges per mesh | 2,000,000 |
| Faces per mesh | 2,000,000 |
| History | 100 commands / 32 MB retained |

Texture budget: 512² default per asset, 4096 px / 16.7 MP format limits, arbitrary custom sizes, 64–4096 presets, eight-layer stack cap, per-asset storage. Texture autosave stores full PNGs in the checkpoint, so texture-heavy projects increase the checkpoint size.

### 2.5 IndexedDB schema

Database: **`loupoli-autosave`** (version 1)
Object store: **`state`**
Record key: **`current`**

```ts
{
  version: 1,
  checkpoint: Uint8Array,      // complete .lpoli v14 bytes (texture asset and bake PNG chunks included)
  settings: ProjectSettings,   // shading + PS1 flags + render effects + display unit
  deltas: JournalPatch[],      // transitions since checkpoint
  updatedAt: number
}
```

Only one recovery lineage is current. There is no per-project ID or sequence table yet; naming and multi-document recovery come with project management. This is deliberately one latest autosave, not a per-edit scene clone log.

### 2.6 Restore flow

1. Runtime initialization reads the one autosave record.
2. If present, it sets `recoveryAvailable` and does not start a new autosave or overwrite the record.
3. The recovery banner offers **Recover** or **Discard**.
4. **Recover** decodes the `.lpoli` v14 checkpoint, applies deltas in order, then validates/replaces the scene and imports texture PNGs. It resets history, applies saved viewport settings, and starts a new autosave baseline immediately.
5. **Discard** deletes the record and starts a new baseline from the current scene.
6. Save/Open are disabled until recovery is resolved.
7. Any decode/replay error is reported; the invalid record is not partly applied.

This is explicit recovery, never a silent replacement of the user's current scene or a newer file.

### 2.7 Cleared by manual save/open

- A successful manual save or file open clears the old recovery lineage.
- Autosave restarts with the current document as a clean baseline.
- Recovered work remains labelled until a manual save completes.

---

## 3. `.lpoli` project format v14

Implementation: `src/lib/project/lpoly.ts`. Rust validates the envelope and checksum but never parses document semantics.

`.lpoli` is a single-file, little-endian binary container around a UTF-8 JSON manifest and aligned typed-array payload columns.

### 3.1 File header

The header is **28 bytes**:

| Offset | Size | Type | Field |
|---:|---:|---|---|
| 0 | 8 | bytes | Magic `4C 50 4F 4C 59 00 00 00` (`LPOLY\0\0\0`) |
| 8 | 2 | u16 | Container version (`3`–`14`) |
| 10 | 2 | u16 | Flags (reserved, `0`) |
| 12 | 4 | u32 | Manifest JSON byte length |
| 16 | 4 | u32 | Payload byte length |
| 20 | 4 | u32 | CRC-32 (IEEE) over bytes from offset 28 to EOF |
| 24 | 4 | u32 | Reserved (`0`) |
| 28 | … | bytes | Manifest JSON |
| pad | … | bytes | Zero padding to a 4-byte payload start |
| … | … | bytes | Fixed-order typed-array columns |

`payloadStart = align4(28 + manifestLength)`, and the file must end exactly at `payloadStart + payloadLength`. v14 appends aligned texture PNG chunks after the mesh columns, followed by aligned audio source-byte chunks; the file is aligned to four bytes.

Validation occurs before geometry allocation:

- Exact magic and supported version.
- Lengths match the actual file.
- CRC-32 matches.
- Manifest is valid JSON with the expected format/version/settings shape.
- Counts are within caps and match column lengths.
- Each node/index pair is unique and in range.
- `HalfEdgeMesh.fromColumns` validates the full DCEL after columns are rebuilt.

Rust also validates magic, version, header lengths, file length, and CRC before reading/writing, but does not parse JSON/topology.

### 3.2 Manifest shape

```json
{
  "format": "lpoly",
  "version": 14,
  "settings": {
    "shading": "unlit",
    "ps1Snap": false,
    "ps1Affine": false,
    "renderEffects": [],
    "lengthUnit": "m"
  },
  "textures": {
    "assets": [
      {
        "id": "texasset-1",
        "name": "Texture 1",
        "width": 512,
        "height": 512,
        "filter": "nearest",
        "alphaMode": "opaque",
        "activeId": "texlayer-1",
        "layers": [
          {
            "id": "texlayer-1",
            "name": "Base",
            "visible": true,
            "opacity": 1,
            "color": "#c8c2ad",
            "pattern": "solid",
            "blendMode": "normal",
            "kind": "fill",
            "role": "color",
            "pngLength": 24692
          }
        ]
      }
    ]
  },
  "lighting": {
    "ambientColor": "#ffffff",
    "ambientIntensity": 0.22,
    "background": {
      "mode": "solid",
      "solid": "#121214",
      "gradientTop": "#304b67",
      "gradientBottom": "#121214",
      "skyTop": "#6ba8df",
      "skyHorizon": "#e8f0ee",
      "skyGround": "#9fc2a5",
      "cloudCoverage": 0.35
    },
    "fog": {
      "enabled": false,
      "color": "#20242a",
      "mode": "linear",
      "near": 4,
      "far": 28,
      "density": 0.08
    },
    "lights": [
      {
        "id": "light-1",
        "name": "Sun",
        "kind": "directional",
        "color": "#fff4e0",
        "intensity": 2.4,
        "enabled": true,
        "castShadows": true,
        "shadowSoftness": 0.35,
        "position": [2, 2, 4],
        "direction": [-0.32, 0.23, -0.92]
      }
    ]
  },
  "cameras": [
    {
      "id": "camera-1",
      "name": "Camera",
      "projection": "perspective",
      "orthoScale": 5,
      "position": [4, -6, 4],
      "target": [0, 0, 0],
      "fov": 42
    }
  ],
  "nodes": [
    {
      "id": "uuid",
      "name": "QuadSphere",
      "primitive": "quadsphere",
      "visible": true,
      "textureId": "texasset-1",
      "materialPalette": ["#c8c2ad"],
      "surfaceShading": "flat",
      "scatterBatchId": null,
      "instanceColor": null,
      "linkGroupId": null,
      "transform": {
        "position": [0, 0, 0],
        "rotation": [0, 0, 0],
        "scale": [1, 1, 1]
      },
      "mesh": {
        "vertexCount": 26,
        "halfEdgeCount": 96,
        "edgeCount": 48,
        "faceCount": 24
      },
      "meshShared": false
    }
  ]
}
```

No array offsets are stored. Columns are written in the fixed order below and 4-byte aligned; the decoder reads them sequentially using the counts. This is deterministic and keeps the manifest small.

Each node stores optional scatter batch metadata and its per-instance tint. Instanced scatter rendering is derived from these fields; topology is still stored per linked node. Each node stores its flat/smooth surface shading as optional manifest metadata; older files default to flat. Linked-copy groups share one editable mesh. The first node in each `linkGroupId` group stores the mesh columns; later members set `meshShared: true` and omit the mesh columns while still storing their own transform, modifiers, texture binding, and shape-key payloads. The decoder reuses the first member's mesh object, so linked copies do not duplicate topology bytes in `.lpoli`.

A group manifest may set `sourceGroupId` to a different authored group id. That group is a **group instance**: it has no child nodes of its own, and the renderer derives its children live from the source group's current children. Source ids are validated on decode; self-references and nested source instances are rejected. The source group's nodes and geometry are stored normally and only once.

### 3.3 Payload layout per node

For each node, in order:

1. `positions` — `f32`, `vertexCount × 3`
2. `vertexOut` — `i32`, `vertexCount`
3. `heOrigin` — `u32`, `halfEdgeCount`
4. `heTwin` — `u32`, `halfEdgeCount`
5. `heNext` — `u32`, `halfEdgeCount`
6. `heFace` — `i32`, `halfEdgeCount`
7. `heEdge` — `u32`, `halfEdgeCount`
8. `heUv` — `f32`, `halfEdgeCount × 2`
9. `edgeHalfEdge` — `u32`, `edgeCount`
10. `edgeFlags` — `u8`, `edgeCount`. Bit 0 is the UV seam flag; other bits remain reserved.

11. `faceHalfEdge` — `u32`, `faceCount`
12. `faceMaterial` — `i32`, `faceCount`

UV moves use a localized `move-uv` autosave patch per corner; unwrap uses one `replace-uv` patch containing the full per-corner UV column. UV coordinates remain in the existing `heUv` column. Texture assets, project audio assets, clip audio placements, node bindings, simple material palettes, shape-key payloads, lights, ambient settings, the Environment background/fog, render cameras, and animation are part of `.lpoli` v14 and the v14 autosave checkpoint. The animation manifest stores named clips with independent ranges, transform/shape-weight tracks, texture-swap tracks, sparse Mesh Motion tracks, keyed deformation tracks, and camera/light tracks; node manifests carry reference-plane presentation, and the top-level manifest stores world-space annotation strokes; v4 flat animation is migrated into an “Animation 1” clip on read.

Every array starts on a 4-byte boundary. `heFace = -1` marks a boundary half-edge. Boundary loops are serialized as ordinary half-edge cycles. UVs are per-corner (per half-edge). Seam flags round-trip and are authorable through the Edge-mode Seam action; face materials also round-trip.

### 3.4 v14 binary asset chunks

After all mesh columns, v14 writes each texture asset layer's binary PNG in manifest order, then each project audio asset's compressed source bytes in manifest order. Raster layers are authoritative; fill layers retain their deterministic color/pattern metadata. Each chunk is 4-byte aligned; `pngLength` comes from the manifest and is bounded before allocation. The container CRC covers the manifest, PNG chunks, audio chunks, and rig chunks. Audio chunks carry `bytesLength` in the manifest and are bounded before allocation. Rig chunks then store each imported GLB source exactly once in manifest order; node manifests reference those assets and store per-project-clip bindings plus the material policy. Rig chunks are bounded individually and in total before allocation.

Texture effect layers (Tone, Posterize, Dither) are no longer part of the texture stack. Project files containing a layer with `kind: "effect"` are rejected on decode rather than silently converted or dropped.

Each audio manifest record stores `id`, `name`, `mime`, `duration`, `bytesLength`, and 512 normalized waveform peaks. Each clip in the animation manifest may carry one `audio` placement (`assetId`, `startFrame`, `trimStart`, `trimEnd`, `gain`, `muted`); referenced assets must exist. The engine decodes only the active playback asset into an AudioBuffer; compressed source bytes remain authoritative.

- v3 files read with default lighting; v4–v14 files restore lights and ambient. v5–v14 also restore animation clips.
- v14 files restore texture assets, project audio assets, node bindings, lights, ambient settings, the Environment background/fog, AO settings, the optional display unit, animation clips (with clip audio placements), Mesh Motion, keyed deformation, texture swaps, camera/light tracks, reference planes, and annotations on open; v4–v14 remain readable; a project without textures resets to one default asset. Files written before the background field open with the default solid `#121214` background. Files written before the unit setting open as meters without rescaling their stored geometry.
- Texture/bake/audio edits mark autosave dirty and force a fresh v14 checkpoint; recovery restores texture PNGs and audio source bytes.
- Layer PNGs are never base64 or JSON strings.

### 3.5 Session-only state

The project file does not store the active object, element or UV selection, selection mode, active workspace/editor, undo history, navigation camera, render output settings, camera-view mode, paint selection, clone source, unwrap pins, snap state, or pane/timeline UI state. These are session state and reset on reload.

Nested object groups and group reparenting beyond the current one-level groups remain unsupported.

v3–v14 are accepted during development; v14 adds project-level render-only rig assets. Unknown/newer container versions are rejected with a clear message. Texture and lighting fields are validated before allocation.

### 3.6 Save protocol

1. TypeScript encodes and validates the current scene, texture assets, node bindings, lights, and ambient settings into a v14 `.lpoli` byte array.
2. Tauri save dialog chooses a path; browser mode triggers a download.
3. For Tauri, Rust re-checks size, magic, header lengths, and CRC.
4. Rust writes a same-directory temporary file with `create_new`, `write_all`, and `sync_all`.
5. It renames over the destination. Unix replacement is atomic; Windows may remove the old destination first because `rename` does not replace it.
6. Failure leaves the old destination intact and removes the temporary file.
7. Browser fallback creates a `Blob` download; it does not claim native durability.

### 3.7 Open protocol

1. Native dialog selects a path; browser uses a file input.
2. Rust enforces 128 MB and validates the envelope/CRC before returning bytes.
3. TypeScript decodes manifest and columns and rebuilds/validates every DCEL.
4. Only after success does the runtime replace the document, import v14 texture PNGs, audio assets, and rigged GLB payloads, and reset history/autosave.
5. Errors are shown as project errors without mutating the current scene.

---

## 4. Tauri / Rust filesystem boundary

Implementation: `src-tauri/src/lib.rs`, `src-tauri/capabilities/default.json`, `src/lib/platform/projectFiles.ts`.

### 4.1 Commands

```text
read_project_file(path) -> Vec<u8>
write_project_file(path, Vec<u8>) -> ()
```

- Native open/save dialogs come from `tauri-plugin-dialog`.
- Capability permission: `dialog:default`.
- Paths originate from native dialogs, never remote content.
- Maximum read/write size: 128 MB.
- `.lpoli` extension is enforced by the dialog filter and suggested name; arbitrary chosen paths still receive byte validation.
- Rust does not parse document semantics; TypeScript owns schema/topology.
- Temp filename includes `.filename.tmp-<pid>-<timestamp>` in the same directory.
- A failed save removes the temp file and leaves the destination in place.

### 4.2 Browser fallback

- Save: `Blob` + object URL + temporary download link named `<project>.lpoli`.
- Open: hidden file input accepting `.lpoli`; `cancel` and a window-focus fallback handle cancellation.
- The platform adapter dynamically imports Tauri plugins only when `__TAURI_INTERNALS__` exists, so browser mode has no native dependency at runtime.

---

## 5. iOS lifecycle and memory

- No Svelte proxy wraps typed arrays, DCEL columns, or Three.js objects.
- Autosave stores one checkpoint and bounded deltas, not a snapshot per edit.
- History has command and byte caps; file/node/mesh caps are enforced before allocation.
- All derived geometries and materials are disposed with node views.
- Checkpoints/deltas use typed arrays and structured clone; no base64.
- A best-effort flush runs on visibility loss and pagehide.
- Recovery is explicit; manual save and autosave states are distinct.

The iOS project is still uninitialized. WKWebView background suspension, native file dialogs, security-scoped document providers, and physical-iPad memory behavior remain to be validated after iOS packaging.

---

## 6. Testing

Implemented automated coverage:

- `.lpoli` round-trips a scene containing QuadSphere, Cylinder (n-gon caps), and Grid (open boundary loops), including seam flags, materials, transforms, IDs, and byte-for-byte re-encoding.
- Corrupt checksum and foreign magic are rejected.
- Empty scenes round-trip.
- Node snapshots preserve mesh columns and boundary counts.
- Journal patches replay a checkpoint into the current document (primitive addition, vertex move, deletion).
- A 100-edit history session restores the exact initial `.lpoli` bytes and stays within the history budget.
- Rust tests cover envelope/CRC validation, atomic write/read, and missing-directory rejection.

Manual/browser verification:

- Autosave flush and reload shows the explicit recovery banner.
- Recover restores a moved vertex and structural node additions.
- Browser save produces a readable `.lpoli`; browser open restores the saved scene via a file input.
- No app console warnings/errors during the flows.

Still required before production: iOS native dialog/file tests, quota-eviction behavior, large-project profiling, and camera/project-name persistence.
