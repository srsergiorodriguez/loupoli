# Scene recipes and scripting

Scene recipes are a versioned JSON format for creating native loupoli objects
from a deterministic description. They are designed for scripts, generators,
and language-model workflows that should produce editable geometry rather than
import a baked triangle mesh.

## Contents

- [Model](#model)
- [Recipe schema](#recipe-schema)
- [Primitive catalog](#primitive-catalog)
- [Modifiers and materials](#modifiers-and-materials)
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
- Applying a recipe appends objects to the open scene in one undoable
  transaction. Start a new project first when the recipe should define the
  entire scene.
- Recipe-created objects do not create texture assets. Use `color` or `palette`
  for material color; assign or paint a texture afterward if needed.

## Recipe schema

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
3. The recipe appends its objects to the current scene and selects the last
   object.
4. The entire append is one undo step. A failed parse or validation leaves the
   scene unchanged.

The import uses native browser/Tauri file input and does not read arbitrary
paths. The current scene is not cleared automatically.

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

const result = window.__LOUPOLI_AUTOMATION__.applyRecipe({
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
- `applyRecipe(input)` — validate and append a recipe; returns the same object
  list as the UI.
- `scene()` — compact project name, active node, selection IDs, and node
  summaries.

The API is exposed only in development builds. The JSON file import and
`EditorSession.applySceneRecipe()` are the stable runtime paths for scripts and
automation.

## Limits and compatibility

- Version `1` has no textures, lights, cameras, groups, shape keys, or animation
  clips. Those remain native editing workflows; recipes can be used to build
  their base geometry.
- A recipe holds at most 256 objects and 100,000 primitive faces before
  modifiers. This bounds import memory on iPad.
- Imported recipe files are capped at 5 MB.
- Recipe objects do not get automatically generated textures; use palette
  colors or assign textures after import.
- Recipes are additive. There is no implicit scene replacement.
- Future schema additions require a version change; version `1` rejects unknown
  fields.
- Imported `.lpoli` files from older loupoli versions still load. New primitive
  kinds are written as ordinary mesh topology and need a current build to show
  their original primitive labels.
- The Torus primitive keeps its authored rectangular UV grid and wrap seams at
  creation. LSCM Unwrap of the closed torus may require additional manual cut
  seams; the initial UVs are still finite and packed into 0–1.
