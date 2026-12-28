# OBJ and GLB interchange

**Status:** OBJ and GLB import/export are implemented with simple per-face material colors. Both imports are one undoable scene transaction. OBJ preserves quads/n-gons and UVs; GLB is triangulated by definition. A shared **Export model** dialog exports the active object, selected objects, or the whole scene, with optional texture inclusion, export-time atlas unification, and format-specific options. Both OBJ and GLB export the evaluated modifier result; GLB embeds textures and is validated in Blender with indexed primitives and node TRS transforms.

## Contents

- [Coordinate boundary](#coordinate-boundary)
- [OBJ](#obj)
- [GLB](#glb)
- [Materials](#materials)
- [Import safety](#import-safety)

## Coordinate boundary

- File formats use Y-up.
- loupoli uses Z-up.
- Import converts Y-up to app Z-up.
- Export converts app Z-up to Y-up.
- Imported objects are world-baked; glTF node transforms are flattened.
- loupoli stores geometry in meters. OBJ is unitless, so import asks for source units and export offers a target unit. GLB is always meters, per glTF.

## OBJ

Implemented:

- `v`, `vt`, `f`, `o`/`g`, and `usemtl`
- Negative indices
- Quads and n-gons
- Per-corner UVs
- Simple `Kd` MTL diffuse colors
- Malformed-index validation
- Export with global OBJ vertex/UV indices
- Export of an `.obj` and `.mtl` bundle
- Source choice: active object, selected objects, or whole scene
- Optional composite texture export as a PNG referenced by `map_Kd`
- Export-time texture atlas with per-object UV remapping
- Up-axis and export-scale options
- Browser ZIP or native folder bundle
- Evaluated modifier geometry at the current shape weights
- OBJ frame sequences share the same MTL and optional texture atlas across frames

Limitations:

- A browser import selects the OBJ file only; external MTL is not read automatically.
- OBJ carries no unit metadata. The import dialog defaults to the project display unit and must be set to the source file's unit (meters, centimeters, or millimeters). A wrong choice scales the imported mesh.
- External texture maps are not read on import; OBJ export writes the assigned composite texture only.
- Normal maps are not exported.
- Shape weights are baked when they are active in the evaluated result; OBJ does not retain morph targets.

## GLB

Implemented with Three's GLTF loader/exporter:

- Binary GLB import, including scene cameras and punctual lights
- Triangles converted to validated DCEL topology
- Per-corner UVs and split seams preserved
- Material base colors become the node palette
- Multiple meshes import as separate nodes
- Shared Export model dialog with active/selected/scene scope
- Binary GLB export with triangulated, indexed evaluated geometry and simple materials
- Embedded assigned composite textures as PNG bufferViews
- Export-time texture atlas with per-node UV remapping
- Two-sided scene materials export with `doubleSided`
- Clip selection: all clips or active clip
- Clip range override and export sample FPS
- Procedural modulators baked into sampled transform/camera/light tracks
- Optional cameras, punctual lights, and animation inclusion
- Y-up conversion at both boundaries
- Meter output and import, matching the glTF specification
- Node TRS output and material names for broad DCC compatibility
- Scene cameras export as glTF perspective cameras
- Directional and point lights export with `KHR_lights_punctual`
- Camera/light animation imports and exports as node position/rotation channels
- Object/group transform, shape-weight, and Mesh Motion animation export
- Exported evaluated, textured GLB opened successfully in Blender 5.1.
- **Watertight topology** export option for GLB: triangulates the editable DCEL surface instead of adaptive render patches, so shared edges do not become T-junction cracks during skinning. It preserves UV and normal splits; non-planar quads may show a slightly different triangulation. Export shares identical triangle vertices, preserves flat/smooth normals, nearest/linear filtering, alpha modes, and crops atlas cells to the UV range actually used by each object.
- Render-only rigged GLB import through **Import rigged GLB…**: GLTF skin, skeleton, embedded textures, and animation clips remain outside the DCEL domain. The source bytes are stored once in `.lpoli` v14 and a proxy node provides scene bounds, transforms, grouping, picking, and status. Clips bind per project animation clip; rendering supports Lit, Solid, PS1/Texture, Texture + Wire, source/loupoli material modes, optional project texture override, PCF shadows, and ray-traced shadow casters. Rigged assets are excluded from topology, UV, Paint, joins, atlas merges, and OBJ/GLB model exports. A normal GLB import rejects skinned files and points to this path.

Limitations:

- PBR material complexity is reduced to base color plus the assigned composite texture; roughness/metalness remain defaults.
- The skinned PS1/Texture path currently evaluates skeletal animation but not morph-target facial animation; Lit still evaluates morph targets through the imported material path.
- Static bake and AO passes do not rasterize a deforming imported rig. Use Lit or ray-traced finals for animated characters; the rig still participates in PCF and ray-traced shadow casting.
- GLTF textures are not imported into the editable texture library. Skinned files use the render-only rig path; object, morph, camera, and light animations are imported for DCEL objects. Morph targets import into shape keys and export as relative GLB morph targets with influences when exporting the unmodified base mesh.
- Camera FOV and light intensity are fixed in the GLB because glTF node animation cannot animate camera/light properties; the project file retains their full animation.
- Procedural texture animation is project-only; glTF has no standard texture-binding animation channel.
- Audio, annotations, reference planes, render-only Outline effects, and render-only rigged assets are not part of OBJ/GLB model export.
- glTF stores camera orientation but not the original target distance, so imported camera targets are placed five meters ahead along the view direction.
- Non-manifold GLB triangle soup is rejected with a clear error.
- Export uses the evaluated modifier mesh and simple per-face colors.
- GLB embeds the assigned composite texture; it does not yet export normal maps or a full material graph.
- Shape-key morph targets are preserved only when exporting the unmodified base mesh. With evaluated modifiers or active weights, GLB exports the current evaluated surface instead.

## Materials

The current simple material model is:

- A node owns a palette of hex colors.
- Every face references a palette index.
- Renderer geometry receives vertex colors from the face material.
- OBJ `Kd` and GLB base colors map into that palette.
- No material graph, roughness/metalness editor, or per-material texture is exposed yet.

## Import safety

- OBJ parser validates indices and requires polygon faces.
- GLB conversion catches DCEL validation failures and reports the source mesh.
- Imports use one `CompositeCommand`, so undo removes the entire imported batch.
- File picker/native import/export errors surface through both a toast and the persistent project error banner.
