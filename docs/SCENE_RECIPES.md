# Scene recipes and scripting

Scene recipes are a versioned JSON format for creating native loupoli objects
from a deterministic description. They are designed for scripts, generators,
and language-model workflows that should produce editable geometry rather than
import a baked triangle mesh.

Version 1 is the compact primitive recipe format: it appends editable objects
as one undoable transaction. Version 2 is a full scene format that captures
edited mesh topology, embedded texture layers, per-face materials, groups,
cameras, lights, and the document environment. Version 2 recipes replace the
open scene; version 1 import remains supported.

## Contents

- [Model](#model)
- [Version 1 schema](#version-1-schema)
- [Primitive catalog](#primitive-catalog)
- [Modifiers and materials](#modifiers-and-materials)
- [Version 2 full-scene recipes](#version-2-full-scene-recipes)
- [Example](#example)
- [Applying a recipe](#applying-a-recipe)
- [Development automation API](#development-automation-api)
- [Limits and compatibility](#limits-and-compatibility)

## Model

- Coordinates are Z-up. X is right, Y is forward, and Z is up.
- All lengths are scene units (metres). The UI display unit only affects fields.
- Recipe rotations are XYZ Euler angles in **degrees**. The runtime converts
  them to radians when it creates the node.
- A recipe object becomes an ordinary editable `MeshNode` with generated DCEL
  topology, default seams, an initial UV unwrap, a material palette, modifiers,
  and a local transform. It is not an imported mesh and does not require a
  conversion pass.
- A version 1 recipe appends its objects to the open scene as one undoable
  transaction. Start a new project first when the recipe should define the
  entire scene.
- Version 1 objects do not create texture assets. Use `color` or `palette`
  for material color; assign or paint a texture afterward if needed.
- A version 2 recipe is a complete static scene snapshot: it replaces the
  current document, history, texture library, environment, cameras, and lights.
  Unsupported project-only data is rejected during export rather than dropped.

## Version 1 schema

Top level:

| Field | Type | Required | Meaning |
|---|---|---:|---|
| `version` | number | yes | Must be `1`. |
| `name` | string | no | Recipe/undo name, 1–64 characters. Defaults to `Scene recipe`. |
| `objects` | array | yes | 1–256 object definitions. |

Object:

| Field | Type | Required | Meaning |
|---|---|---:|---|
| `name` | string | no | Object name. Duplicate names are made unique with numeric suffixes. |
| `primitive` | string | yes | A primitive catalog kind below. |
| `parameters` | object | no | Initialization values; omitted parameters use catalog defaults. |
| `position` | `[x,y,z]` | no | Metres. Default `[0,0,0]`. |
| `rotation` | `[x,y,z]` | no | XYZ degrees. Default `[0,0,0]`. |
| `scale` | `[x,y,z]` | no | Positive scale factors. Default `[1,1,1]`. |
| `color` | hex string | no | Shorthand for one palette color. |
| `palette` | array of hex strings | no | 1–64 per-face material colors. Mutually exclusive with `color`. |
| `shading` | `"flat"` or `"smooth"` | no | Default `"flat"`. |
| `doubleSided` | boolean | no | Default `false`. |
| `visible` | boolean | no | Default `true`. |
| `modifiers` | array | no | Up to 12 modifier descriptions, applied before insertion. |

Unknown fields, wrong versions, unknown primitives, invalid parameters, and
invalid modifiers are rejected with a path-specific error. Nothing is inserted
if validation fails.

## Primitive catalog

The same catalog drives the **Add primitive** dialog, the UI defaults, and
scripts.

| Kind | Parameters and defaults |
|---|---|
| `quadsphere` | `radius: 1.25`; `subdivisions: 2` |
| `cube` | `width: 2`; `depth: 2`; `height: 2` |
| `cylinder` | `radius: 1`; `height: 2`; `segments: 12` |
| `grid` | `width: 4`; `depth: 4`; `columns: 4`; `rows: 4` |
| `cone` | `radius: 1`; `topRadius: 0`; `height: 2`; `segments: 12` |
| `torus` | `majorRadius: 1`; `minorRadius: 0.35`; `majorSegments: 16`; `minorSegments: 8` |
| `disc` | `radius: 1`; `segments: 12` |
| `wedge` | `width: 2`; `depth: 2`; `height: 2` |
| `pyramid` | `width: 2`; `depth: 2`; `height: 2` |

Length parameters are metres and must be between `0.001` and `1000`, except
`cone.topRadius`, which may be `0`. Segment/subdivision counts are integers:

- `quadsphere.subdivisions`: 1–8
- `cylinder.segments`, `cone.segments`, `disc.segments`: 3–128
- `grid.columns`, `grid.rows`: 1–128
- `torus.majorSegments`: 3–128
- `torus.minorSegments`: 3–64

Primitive shapes:

- **QuadSphere** — closed all-quad sphere from six subdivided cube patches.
- **Cube** — closed six-face box with independent dimensions.
- **Cylinder** — quad side strip with two n-gon caps.
- **Grid** — open XY plane with independent columns and rows.
- **Cone** — apex cone when `topRadius` is zero, or a closed quad-sided frustum
  with two caps.
- **Torus** — closed all-quad torus around Z.
- **Disc** — flat single-face n-gon facing +Z.
- **Wedge** — triangular prism with a full-width base and centered ridge along
  Y.
- **Pyramid** — square-base pyramid with a centered apex.

Parameters initialize topology and cannot be replayed later. Created dimensions
remain editable through Transform, Mesh, and ordinary topology tools.

The Add primitive panel is a non-modal floating panel. While it is open, the
viewport remains interactive and shows a transient preview object at the
world origin, where creation will place it. The ghost updates while typing
or dragging through the temporary value callback, before a field commits. Its
shaded fill is depth-tested against the scene, while a faint accent x-ray tint
and edges remain visible through existing geometry. Frame preview moves the camera on request;
opening the panel does not move it. The preview is renderer-only: it is not in
the outliner, history, autosave, or exports. Cancel removes it; Add replaces it
with the committed primitive.

## Modifiers and materials

Modifier descriptions use the same `type` names and properties as the modifier
stack:

- `mirror`
- `grid-array`
- `radial-array`
- `deform`
- `noise-displace`
- `wave`
- `weld`
- `subdivision`
- `outline`
- `solidify`

For example, `{ "type": "mirror", "axis": "x" }` creates a mirror with the
normal default clip/merge settings. Unknown types and malformed values fail the
whole recipe.

Primitive faces initially use material slot 0, so a single `color` is the
simplest material choice. A `palette` is stored on the node for subsequent
per-face material assignment.

## Version 2 full-scene recipes

Version 2 is a self-contained scene snapshot. It captures all static document
data in the supported scope, replaces the open scene, resets history, and
starts a new autosave baseline. Resolve an available autosave recovery before
importing; otherwise the import is blocked.

Captured scene data:

- Native mesh nodes, including exact half-edge topology, per-corner UVs, seam
  flags, per-face material slots, transformations, modifiers, shading,
  visibility, two-sided state, and primitive labels.
- Linked copies. Nodes that share one mesh in the source scene export as one
  embedded mesh plus `meshRef` entries; importing recreates the shared editable
  mesh and linked-copy relationship.
- Embedded texture assets with their complete layer stack, PNG pixels, filter,
  alpha mode, role, and active layer.
- Authored groups and source-linked group instances, parent assignments, and
  transforms.
- Render cameras and document lights.
- Environment: background, fog, ambient light, and ambient occlusion.
- Reference-image presentation settings through each object's `reference`
  field and reference texture assets.
- Scatter batch identity and instance tint metadata where present.

Project-only data is not in a v2 recipe. Export refuses scenes containing
animation clips, shape keys, Mesh Motion, rigged GLB assets, audio, or
annotations instead of silently dropping them. Save those scenes as `.lpoli`.
The recipe format is intentionally static: no sculpting or animation authoring
is implied. Viewport shading, PS1/render-effects settings, the display unit,
and the active selection are session/project presentation state and stay with
the current session rather than entering the recipe.

### Top level

| Field | Type | Required | Meaning |
|---|---|---:|---|
| `version` | number | yes | Must be `2`. |
| `name` | string | no | Recipe and project name. 1–64 characters; defaults to `Scene recipe`. |
| `objects` | array | yes | 0–256 objects. |
| `textures` | array | no | 0–32 embedded texture assets. |
| `groups` | array | no | 0–512 groups. |
| `cameras` | array | no | 0–32 cameras. |
| `lights` | array | no | 0–64 lights. |
| `environment` | object | no | Background, fog, ambient light, and AO. Missing fields use defaults. |

Objects, textures, and groups use local ids so references stay stable. Object
names are made unique on load; texture, group, camera, and light names are
preserved. Group ids are remapped on load. Object ids are not written onto
imported nodes; they only resolve `meshRef` references. Texture ids become the
imported asset ids.

### Object fields

| Field | Type | Required | Meaning |
|---|---|---:|---|
| `id` | string | no | Local object id. Auto-assigned (`object-N`) when omitted; referenced by `meshRef`. |
| `name` | string | no | Object name. Duplicate names receive numeric suffixes. |
| `primitive` | string | conditional | Any primitive label for mesh objects; required for parametric objects. Defaults to `imported` for mesh objects. |
| `parameters` | object | no | Primitive initialization values. Only for parametric objects; mesh objects omit it. |
| `mesh` | object | conditional | Exact DCEL snapshot. Required for `imported`/`reference` objects unless `meshRef` is used. |
| `meshRef` | string | conditional | Local id of another object with an embedded mesh. Shares that mesh as a linked copy. |
| `position` | `[x,y,z]` | no | Local translation, metres. |
| `rotation` | `[x,y,z]` | no | XYZ degrees. |
| `scale` | `[x,y,z]` | no | Positive scale factors. |
| `color` | hex string | no | Shorthand for a one-color palette. |
| `palette` | array | no | 0–64 per-face material colors. Mutually exclusive with `color`. |
| `shading` | `"flat"` or `"smooth"` | no | Default `flat`. |
| `doubleSided` | boolean | no | Default `false`. |
| `visible` | boolean | no | Default `true`. |
| `modifiers` | array | no | Up to 12 modifier descriptions. |
| `texture` | string or null | no | Local texture id. |
| `textureOwned` | boolean | no | Preserve the node's auto-delete-on-removal ownership. Requires `texture`. |
| `parent` | string or null | no | Local authored group id. Parents must be authored groups, not group instances. |
| `reference` | object or null | no | Reference-image presentation: `opacity` (0–1) and `inFront`. |
| `scatterBatchId` | string or null | no | Scatter batching identity. |
| `instanceColor` | string or null | no | Scatter instance tint. |

A parametric object with no `mesh`/`meshRef` must use a buildable primitive
from the v1 catalog. `imported` and `reference` objects require an exact mesh
snapshot. `mesh` and `meshRef` are mutually exclusive.

### Mesh snapshots

`mesh` objects use `encoding: "dcelsnapshot-v1"` and carry the full editable
half-edge columns:

| Field | Encoding |
|---|---|
| `positions` | base64 little-endian Float32 vertex positions |
| `vertexOut` | base64 little-endian Int32 |
| `heOrigin`, `heTwin`, `heNext`, `heEdge` | base64 little-endian Uint32 |
| `heFace` | base64 little-endian Int32 |
| `heUv` | base64 little-endian Float32 per-corner UVs |
| `edgeHalfEdge` | base64 little-endian Uint32 |
| `edgeFlags` | base64 seam/feature bits |
| `faceHalfEdge` | base64 little-endian Uint32 |
| `faceMaterial` | base64 little-endian Int32 |

Counts (`vertexCount`, `halfEdgeCount`, `edgeCount`, `faceCount`) must match the
columns and pass the same structural validator used by project loading. The
exporter writes these snapshots; hand-authored recipes should normally use
parametric primitives instead. Snapshots are bounded by the same object and
face limits as v1.

### Embedded textures

Each texture is one entry in `textures`:

| Field | Type | Meaning |
|---|---|---|
| `id` | string | Required local texture id; becomes the imported asset id. |
| `name` | string | Asset name, 1–64 characters. |
| `width`, `height` | integers | Texture dimensions within the project texture limits. |
| `filter` | `"nearest"` or `"linear"` | Sampling filter. |
| `alphaMode` | `"opaque"`, `"cutout"`, or `"blend"` | Alpha interpretation. |
| `role` | `"model"` or `"reference"` | Model atlas or reference image. |
| `active` | string or null | Active local layer id. Defaults to the last layer. |
| `layers` | array | 1–8 layers. |

Layer fields mirror the native texture stack: `id`, `name`, `visible`,
`opacity`, `color`, `pattern` (`solid`, `checker`, `transparent`), `blendMode`
(`normal`, `multiply`, `screen`), `kind` (`fill`, `raster`), `role`
(`color`, `detail`, `lighting`), and `png` with base64 PNG bytes. Every layer stores a PNG payload, so
embedded textures round-trip their editable layer stack rather than only a
flattened image.

Texture effect layers from earlier builds are not accepted; recipes containing them fail import.

### Groups, cameras, and lights

Group `id` is required. Other group fields are `name`, `visible`, `position`,
`rotation`, `scale`, and `source`. `source` is another local group id; the
referenced group must be an authored group (not another instance). Group source
transforms are preserved and instantiated groups render derived children.

Camera fields: `name`, `position`, `target`, `fov`, `projection`
(`perspective` or `orthographic`), and `orthoScale`. Camera ids are generated
on load.

Light fields: `name`, `kind` (`directional` or `point`), `color`, `intensity`,
`enabled`, `castShadows`, `shadowSoftness`, `position`, and `direction`.
Directions are normalized on load.

### Environment

`environment` may contain:

| Field | Shape |
|---|---|
| `background` | Background object described below. |
| `fog` | `enabled`, `color`, `mode` (`linear`/`exp2`), `near`, `far`, `density`. |
| `ambient` | `color` and `intensity`. |
| `ambientOcclusion` | `enabled`, `strength`, `distance`, `bias`, `samples`. |

Background fields:

| Field | Type | Meaning |
|---|---|---|
| `mode` | `"solid"`, `"gradient"`, or `"skybox"` | Default `"solid"`. |
| `solid` | hex | Solid-mode colour. |
| `gradientTop`, `gradientBottom` | hex | Screen-space gradient colours. |
| `skyTop`, `skyHorizon`, `skyGround` | hex | World-space sky colours at the zenith, horizon, and nadir. |
| `cloudCoverage` | number | 0–1 cloud density for the procedural sky. |

The skybox is generated at runtime with no image assets. It is a 512×256
equirectangular map with procedural cloud blobs in the upper hemisphere,
sampled with linear filtering and mipmaps. The UI's sky style presets only fill
the four sky fields above; no style name is stored in the file. The same
generated map feeds the interactive viewport, clean raster renders, render
previews, and the ray-traced final compositor.

### Version 2 example

```json
{
  "version": 2,
  "name": "Lantern diorama",
  "objects": [
    {
      "name": "Crate",
      "primitive": "cube",
      "parameters": { "width": 1.2, "depth": 0.9, "height": 0.8 },
      "position": [0, 0, 0.4],
      "palette": ["#8b5a2b", "#4b3a25"]
    }
  ],
  "environment": {
    "background": {
      "mode": "skybox",
      "solid": "#121214",
      "gradientTop": "#304b67",
      "gradientBottom": "#121214",
      "skyTop": "#6ba8df",
      "skyHorizon": "#e8f0ee",
      "skyGround": "#9fc2a5",
      "cloudCoverage": 0.35
    }
  }
}
```

The full-fidelity form is normally produced by **Export scene recipe…** in the
Application Bar rather than typed by hand. It includes base64 mesh columns and
texture PNGs.

## Example

```json
{
  "version": 1,
  "name": "Lantern",
  "objects": [
    {
      "name": "Base",
      "primitive": "cube",
      "parameters": { "width": 2, "depth": 2, "height": 0.3 },
      "position": [0, 0, 0.15],
      "color": "#6b5a45"
    },
    {
      "name": "Column",
      "primitive": "cylinder",
      "parameters": { "radius": 0.2, "height": 1.4, "segments": 8 },
      "position": [0, 0, 1],
      "color": "#c9b28b"
    },
    {
      "name": "Cap",
      "primitive": "cone",
      "parameters": { "radius": 0.6, "height": 0.6, "segments": 8 },
      "position": [0, 0, 2],
      "rotation": [0, 0, 0],
      "color": "#e2a65b"
    },
    {
      "name": "Ring",
      "primitive": "torus",
      "parameters": {
        "majorRadius": 0.7,
        "minorRadius": 0.08,
        "majorSegments": 16,
        "minorSegments": 6
      },
      "position": [0, 0, 2.8],
      "modifiers": [{ "type": "mirror", "axis": "x" }],
      "color": "#c9f45c"
    }
  ]
}
```

With a Z-up modelling script, generate the same structure with a JSON library,
write `.json`, and import it. Coordinates and dimensions are transformed into
the scene exactly as authored.

## Applying a recipe

1. Open **Import / Export** in the Application Bar.
2. Choose **Import scene recipe…**. File input accepts `.json`.
3. A version 1 recipe appends its objects to the current scene and selects the
   last object. The append is one undo step.
4. A version 2 recipe first asks for confirmation, then replaces the entire
   scene with the captured document, textures, environment, cameras, and
   lights. History is cleared and the new scene becomes the autosave baseline.
5. A failed parse or validation leaves the current scene unchanged. Resolve an
   available autosave recovery before replacing the scene.

The import uses native browser/Tauri file input and does not read arbitrary
paths. Version 1 never clears the scene; version 2 intentionally does.

Use **Import / Export → Export scene recipe…** to write the current document as
a version 2 recipe. Texture assets are exported with their complete layer
stacks and embedded PNGs; linked objects share one mesh snapshot. Export fails
with a clear message when the scene contains data that recipes do not capture
(animation, shape keys, Mesh Motion, rigged GLB assets, audio, or annotations).

## Development automation API

Development builds expose a small stable interface at
`window.__LOUPOLI_AUTOMATION__`:

```js
const catalog = window.__LOUPOLI_AUTOMATION__.primitives();

const created = window.__LOUPOLI_AUTOMATION__.createPrimitive('cone', {
  radius: 0.5,
  topRadius: 0.25,
  height: 1,
  segments: 8
});

const result = await window.__LOUPOLI_AUTOMATION__.applyRecipe({
  version: 1,
  name: 'Test box',
  objects: [{ primitive: 'cube', parameters: { width: 1, depth: 1, height: 1 } }]
});

window.__LOUPOLI_AUTOMATION__.scene();
```

Methods:

- `version` — `1`.
- `primitives()` — serializable catalog with kind, label, description, and
  parameter metadata.
- `createPrimitive(kind, parameters?)` — create and select one primitive.
- `applyRecipe(input)` — validate and apply a recipe. Version 1 returns the
  same object list as the UI synchronously, preserving the original automation
  contract; version 2 returns a promise because embedded textures decode
  asynchronously. `await` accepts both forms. Version 1 appends undoably;
  version 2 replaces the scene.
- `scene()` — compact project name, active node, selection IDs, and node
  summaries.

The API is exposed only in development builds. The JSON file import and
`EditorSession.applySceneRecipe()` are the stable runtime paths for scripts and
automation.

## Limits and compatibility

- Version `1` has no textures, lights, cameras, groups, shape keys, or animation
  clips. Those remain native editing workflows; v1 recipes can be used to build
  their base geometry.
- Version `2` captures edited topology, texture layers, groups, cameras, lights,
  references, scatter metadata, and the environment. It deliberately excludes
  animation, shape keys, Mesh Motion, rigs, audio, and annotations.
- A recipe holds at most 256 objects and 100,000 primitive faces before
  modifiers. Version 2 also limits textures to 32 assets and eight layers each,
  groups to 512, cameras to 32, and lights to 64. This bounds import memory on
  iPad.
- Imported recipe files are capped at 25 MB. Embedded texture payloads are
  additionally bounded in total.
- Version 1 objects do not get automatically generated textures; use palette
  colors or assign textures after import. Version 2 textures are explicit
  embedded assets.
- Version 1 recipes are additive. Version 2 recipes replace the scene and are
  not undoable; the new scene starts a fresh autosave baseline.
- Future schema additions require a version change; versions `1` and `2` reject
  unknown fields. Export refuses unsupported project data rather than dropping
  it.
- Imported `.lpoli` files from older loupoli versions still load. New primitive
  kinds are written as ordinary mesh topology and need a current build to show
  their original primitive labels.
- The Torus primitive keeps its authored rectangular UV grid and wrap seams at
  creation. LSCM Unwrap of the closed torus may require additional manual cut
  seams; the initial UVs are still finite and packed into 0–1.
