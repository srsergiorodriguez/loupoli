/** One documentation tab, with prose and a reference list of controls. */
export interface DocumentationPage {
  readonly id: string;
  readonly label: string;
  readonly title: string;
  readonly summary: string;
  readonly sections: readonly {
    readonly heading: string;
    readonly paragraphs: readonly string[];
    readonly controls?: readonly string[];
  }[];
}

/** Workspace documentation used by the application-bar reference dialog. */
export const DOCUMENTATION: readonly DocumentationPage[] = [
  {
    id: 'model',
    label: 'Model',
    title: 'Modeling',
    summary:
      'Model is the direct-edit workspace. Selection, transforms, one-shot topology tools, modifiers, and shape keys all act on the active editable mesh.',
    sections: [
      {
        heading: 'Selection',
        paragraphs: [
          'The vertex, edge, and face buttons choose selection granularity. A plain click replaces the element selection. Multi, Shift, Cmd, or Ctrl toggles subsequent picks; clicking a selected element removes it, and clicking an empty area clears the set even while Multi is active. None or Alt+A clears the selection directly. Changing mode clears the element set, while object selection remains in the Scene outliner.',
          'The Loop toggle is available in Edge mode. Enabling it expands the current edge selection; it walks through connected quad edges, follows an open boundary, and stops at a pole or a non-quad junction. The same Edge mode supports selecting seams; UV mode exposes seam actions in the viewport Action Dock.'
        ],
        controls: [
          'Vertex / Edge / Face icons: choose selection granularity',
          '1 / 2 / 3: keyboard selection-mode shortcuts',
          'Multi, Shift, Cmd, Ctrl: toggle selection; an empty click clears, and None / Alt+A deselects all',
          'Shift+Tab: toggle snapping; the status bar chooses grid and geometry targets',
          'X / Y / Z: lock a transform to a world axis',
          'O: toggle orthographic viewport projection',
          'Transform → Set origin: Bottom, Center, or Selection'
        ]
      },
      {
        heading: 'Transforms and topology',
        paragraphs: [
          'The Move, Rotate, and Scale tools use the object transform when the element set is empty. With elements selected, the gizmo sits at the active Transform pivot and moves only those vertices. Pivot can be Median, Object origin, or a session Custom point; select a vertex and use From selection (or edit its X/Y/Z values) to place Custom. A lime crosshair marks the point in the viewport. The custom point is node-local, works while editing Shape keys and Mesh motion poses, and is not saved in `.lpoli`; changing the object origin or applying transforms clears session pivots, and Mirror always uses the object origin rather than the Transform pivot. In the Scale tool, the screen-facing double circle at the gizmo center scales all three axes uniformly for either an object/group or an element selection; drag outward to grow and inward to shrink. The translation center handle remains available only for element selections. Shift+Tab enables snapping for translation, rotation, and pointer-driven scale factors; typed values in Transform stay exact. Enter confirms and Escape cancels a modal transform. Transform includes Apply transforms, which bakes the object position, rotation, and scale into rest geometry and shape keys while preserving group transforms.',
          'Proportional editing lives in Transform when elements are selected. With it on, selected vertices keep full weight and unselected vertices inside the radius follow the same move, rotate, or scale transform using a weighted influence. Smooth, Linear, and Sharp falloff curves are available. Connected only measures distance along mesh edges so nearby disconnected parts stay still. The radius is a scene-unit distance, affected vertices are not added to the selection, and a thick ring shows the radius whenever proportional editing is on for the current selection. Drag the viewport’s Radius chip horizontally (Shift for fine control), use [ and ] to scale the radius, or use the wheel during G/R/S; falloff recalculates live from the gesture’s original positions. With an Apple Pencil hovering over the viewport, a two-finger pinch adjusts the radius instead of zooming. It works for Vertex, Edge, and Face selections and in Shape key and Mesh motion pose editing; one gesture is one undo step. Sparse meshes may need a larger radius because only existing vertices can move.',
          'The 2×2 view-actions cluster beside the orientation gizmo includes a perspective/orthographic toggle, also bound to O. Orthographic mode uses a true parallel projection for front, side, top, and free views, with frame, pan, and zoom keeping their physical scale. Transform → Set origin moves the local origin to the evaluated bounds bottom, evaluated bounds center, or the selected elements without moving the visible geometry. Linked copies share the new origin and adjust their transforms so every copy stays fixed.',
          'Snapping is controlled from the status-bar Snap popover and Shift+Tab. Enable Snapping and Geometry to target a visible vertex, edge, midpoint, or face center within 16 CSS px; Auto prefers vertices, then midpoints, edges, and face centers. Geometry targets take priority over grid rounding and show a lime marker. Object, group, element, camera, light, and direct vertex moves participate, as do Action Dock drags. UV position uses the UV step, rotation uses the rotation step, and UV scale uses the scale step. Image placement snaps to whole texels with rotation and scale steps. Typed numeric values stay exact. The object being transformed is excluded so it cannot snap to itself.',
          'Extrude treats multiple selected faces as one region: interior selected edges stay unwalled and only the region boundary gets side walls, matching Blender\'s Extrude Region. The new cap stays selected after commit so it can be unwrapped or moved in the UV pane immediately. Type a negative amount, or drag down/left, to extrude inward. Edge extrusion is available for boundary edges; interior edges are rejected because they would become non-manifold. Inset is a face operation available from the ActionDock. Bevel works on any number of selected interior manifold edges, or on selected faces. Face mode treats every unique edge included in the selected faces as selected, matching Blender\'s face-mode bevel behavior. Drag or type its world-space width. The generalized one-segment chamfer handles connected edges, loops, and arbitrary vertex valence, adding edge chamfers and vertex-cap polygons. Bevel preserves seams on surviving shortened edges and propagates a seam on the beveled edge to both long chamfer boundaries, following Blender\'s Mark Seams behavior; a single selected edge supports Segments and Profile in Inspector → Topology; Clamp Overlap and Loop Slide options are not implemented. Loop Cut uses the first selected edge (or a selected edge loop) and splits the surrounding quad ring. Loop Slide moves the selected edge loop. Subdivide opens a cuts/smoothness dialog. Face mode splits every edge of the selected faces, Edge mode splits the selected edges, Vertex mode splits edges incident to selected vertices, and no selection splits every edge. Selected quads receive a full grid; triangles and n-gons use quad-based radial rings. A face with only some selected boundary edges inserts the new cut points into its boundary and remains one n-gon, avoiding triangle fans and T-junctions. Per-face UVs, materials, and seams are preserved, and the child faces of a face selection stay selected. The Subdivide dialog sets Number of Cuts from 1 to 10 and Smoothness from 0 to 100%; smoothness bends new points outward along local curvature while original corners remain fixed. Quads receive full grids; triangles and n-gons use quad-based rings; partially affected neighbors remain n-gons. Original corners stay fixed, open boundaries stay straight, and generated faces are capped at 100,000. These operations commit one validated mesh replacement and remain editable through undo.',
          'With modifiers active, direct vertex edits and topology operations target the base mesh. The stack re-evaluates after each commit, so the displayed surface and the editable base can differ. Each geometry modifier card has Apply modifier, which bakes that modifier into the base mesh. If enabled geometry modifiers sit above it, Apply through also bakes those so the remaining stack evaluates identically. Apply all bakes the whole enabled geometry stack. Render effects such as Outline stay live and are never baked. Shape keys and Mesh Motion block Apply because their indices depend on the current vertex count.',
          'Wave adds a traveling local-space deformation. Along axis is the direction the phase travels, Displace axis is the direction vertices move, and amplitude, wavelength, speed in Hz, phase in cycles, seed, and root falloff are editable. Speed is driven by animation time, so scrubbing or playback moves the wave without keyframes; outside animated evaluation it uses time zero. Root falloff 0 is uniform and 1 pins the negative end of the travel axis. Noise Displace also has an Evolution coordinate that smoothly shifts its sampled noise. Modulator scalar targets can drive Noise Displace Strength, Frequency, and Evolution; Deform Amount; Solidify and Outline thickness; and all Wave numeric fields. Applying a modifier is blocked while a geometry-field modulator targets the active node.',
          'Subdivision is a simplified Catmull-Clark surface with Levels 1–2. While it is active in Model, the editable cage is the geometry-modifier stack up to the first enabled Subdivision: Mirror and Array copies preceding Subdivision stay visible and selectable, and picking or dragging a generated copy edits its source base elements through provenance, so mirrored copies move together. A non-pickable x-ray wireframe with a subtle camera-facing silhouette previews the final smooth result; subdivided vertices are not editable. Show shaded result swaps the viewport to the final evaluated surface. A viewport badge names the active domain: Cage or Result in Model, Cage UVs in UV, Result paint in Paint, Cage anim in Animate, and Result in Light/Render. Painting uses evaluated-surface UVs while paint-selection faces and animation keys target the base cage. Open boundaries stay fixed, UVs subdivide linearly per face, materials inherit from the source face, and authored seams remain split. Applying the modifier bakes the result into the editable mesh. The object’s Flat/Smooth shading setting still controls result shading.',
          'Fill closes open boundary loops. Select any edge on a hole rim in Edge mode, then use Selection → Edges → Fill or Shift+F. The whole touched loop is filled with one n-gon, matching the standard Fill/Fill Hole behavior in Blender and Maya; selecting several loops fills each hole. The cap uses the adjacent face material and receives planar per-corner UVs, then becomes the face selection. Grid Fill uses the same rim selection on a four-sided boundary with equal edge counts on opposite sides; it builds a Coons-patch quad grid with new interior vertices and selects the resulting faces. This is intended for planar or gently curved rectangular rims. Tri Fill ear-clips a simple boundary into triangles using the existing rim vertices; it handles concave shallow loops but does not yet support nested hole rings. Bridge is the separate two-loop operation for building a quad strip between rims. Fill follows Blender’s single-polygon Fill, Maya’s Fill Hole, Houdini’s PolyFill, and 3ds Max’s Cap Holes; Grid Fill follows the deterministic four-sided case of Blender’s Grid Fill rather than guessing an ambiguous Span/Offset layout.',
          'Dissolve merges geometry without leaving a hole. In Edge mode, interior selected edges merge their adjacent faces into n-gons; in Vertex mode, each closed face fan merges into one n-gon and the vertex is removed; in Face mode, connected selected faces merge into one n-gon per region. The Selection Inspector exposes the matching Dissolve action in each mode. Boundary selections, mixed-material regions, and regions that would create a face with a hole are rejected. Boundary UVs and surviving seams are retained; the operation commits one undoable mesh replacement and selects the merged faces.'
        ],
        controls: [
          'G / R / S: move, rotate, or scale',
          'Pivot: Median, Object origin, or Custom (shown with an element selection)',
          'Custom pivot: select one vertex and use From selection, or edit its X/Y/Z values',
          'Proportional: toggle falloff for element transforms and set Radius, Falloff, and Connected only; [ and ] scale radius, the wheel does during G/R/S, and its chip scrubs horizontally',
          'Shift+Tab: toggle grid snapping',
          'E / I / L: extrude, inset, or loop cut; E works on faces or boundary edges',
          'Action Dock: Extrude, Inset, Bevel, Loop Cut',
          'Inspector → Topology: Fill, Grid Fill, Tri Fill, Bridge, Loop Slide, Subdivide, Dissolve, Merge, Bevel Segments/Profile, Delete elements',
          'Scale center circle: drag outward/inward to scale all axes uniformly',
          'Shift+F: fill the open boundary loop touched by the selected edge',
          'Grid Fill: build a quad grid inside a four-sided boundary with equal opposite sides',
          'Tri Fill: triangulate a simple boundary loop without adding rim vertices',
          'Shift+L: loop slide\n          Deform: twist, bend, or taper the active mesh\n          Noise Displace: deterministic seeded normal displacement with an Evolution coordinate\n          Wave: along-axis and displacement-axis wave with amplitude, wavelength, speed, phase, seed, and root falloff\n          Weld: merge vertices within a distance threshold\n          Subdivision: Levels 1–2 Catmull-Clark cage preview; Show shaded result',
          'F: frame the selection; Home: reset the view',
          'Transform → Apply transforms: bake the object transform into the mesh'
        ]
      },
      {
        heading: 'Group instances',
        paragraphs: [
          'Select a group and use Object → Object… → Group instance to create a source-linked assembly instance. The instance group owns only its transform; its children are read live from the source group. Editing source child geometry, modifiers, materials, visibility, transforms, or group membership updates every instance. The source group is hidden automatically when the first instance is created and is treated as a template; Edit source reveals and selects it.',
          'Group instances intentionally do not expose child rows in the outliner. Select the instance group to transform it, or Edit source to change the assembly. A source group cannot be ungrouped while instances reference it. Nested group instances and per-instance child overrides are not implemented yet.'
        ],
        controls: [
          'Object → Object… → Group instance: create a source-linked group instance from the selected group',
          'Object → Object… → Edit source: select and reveal the authored source group',
          'Object → Object… → Ungroup: remove an instance group; source ungroup is blocked while instances exist',
          'Group instance transform: move, rotate, or scale the whole assembly',
          'OBJ/GLB scene export expands instance children using the source geometry'
        ]
      },
      {
        heading: 'Linked copies and scatter',
        paragraphs: [
          'A linked copy shares its editable base mesh with the other members of its link group. Editing vertices, UVs, seams, or topology on any member updates the others, while object transforms, names, modifiers, and texture bindings remain independent. Use Object → Object… → Linked copy to add one; use Make unique when a copy should diverge. Deleting any copy keeps the remaining group intact, and undo restores the link.',
          'Scatter places linked copies of one or more prototype objects on the evaluated vertices of an emitter. A displaced Grid is therefore a valid scattering surface. The dialog controls maximum instances, seed, jitter, uniform scale range, surface alignment, and random yaw. If the emitter has fewer vertices than the maximum, every vertex receives one copy; otherwise the seed selects a deterministic subset. Up to 64 copies are created per operation. Editing a prototype updates all of its scattered copies; each copy still has its own transform and can be made unique. Scatter uses the prototype mesh in its local coordinates, so its source object transform is not baked into each copy; remove shape keys and Mesh Motion from prototypes before scattering. Compatible surfaces render as GPU instances with per-instance tint; group prototypes and arbitrary per-instance material overrides are not implemented yet.'
        ],
        controls: [
          'Object → Object… → Linked copy: add a copy sharing the active mesh topology',
          'Object → Object… → Make unique: detach the active linked copy with a cloned mesh',
          'Object → Object… → Scatter…: choose an emitter, one or more prototypes, placement count, seed, jitter, scale range, alignment, yaw variation, tint, and color variation',
          'Linked outliner objects show a stack glyph and Linked · count; transforms remain independent',
          'Scatter uses evaluated vertices, so Noise Displace and other geometry modifiers affect placement',
          'Scatter → Tint / Color variation: set the per-instance tint range; compatible surfaces use GPU instances'
        ]
      },
      {
        heading: 'Surface shading',
        paragraphs: [
          'Each mesh object has an independent Flat/Smooth shading setting in the Mesh Inspector. Flat preserves hard facets using face normals; Smooth computes area-weighted shared-vertex normals and interpolates them across faces, including non-planar quad patches. Switch shading without changing topology, UVs, or materials. The setting is undoable, autosaved, and persisted per object.'
        ],
        controls: [
          'Mesh → Smooth shading: off for faceted flat shading, on for interpolated vertex normals',
          'Linked copies and group-instance children inherit the source object’s shading'
        ]
      },
      {
        heading: 'Project units and interchange',
        paragraphs: [
          'The internal unit standard is one scene unit = one meter. The default cube is therefore a 2 m cube, and a 10 cm object is 0.1 units. Settings & information → General → Display units changes only how lengths are shown and edited: meters, centimeters, or millimeters. Position fields, dimensions, fog/AO distances, modifier lengths, modulator lengths, snap labels, and action readouts convert at the UI boundary; geometry values do not change. Import and export units are explicit and default to meters.',
          'Transform shows read-only local Dimensions in the selected unit. They include the object scale and evaluated modifiers. A rotation does not rotate the reported axis extents; the readout is the object’s local bounding size, not a world-axis bounding box. The 1 m grid and Dimensions are the current physical references; a ruler/measure tool and print-DPI calibration are not implemented yet.',
          'OBJ files do not declare units. Import / Export → Import OBJ opens a source-unit confirmation (default meters) and converts coordinates to meters before creating the mesh; choosing the wrong source unit scales the object. OBJ export defaults to meters and offers meters, centimeters, or millimeters plus an additional scale multiplier. GLB always uses meters, matching glTF, Blender, and Unity defaults. In Blender the default cube is also 2 m; Unreal works in centimeters and needs the centimeter OBJ option or the equivalent import conversion.'
        ],
        controls: [
          'Settings & information → General → Display units: m / cm / mm; one internal unit is always 1 m',
          'Transform → Dimensions: read-only local XYZ size in the selected unit',
          'Import OBJ: choose the source unit before import',
          'Export OBJ: choose the target unit; Scale multiplies the converted coordinates',
          'GLB: linear distances are always meters',
          'GLB → Watertight topology: triangulate the editable surface for external rigging instead of adaptive render patches'
        ]
      },
      {
        heading: 'Rigged assets',
        paragraphs: [
          'Export a model as GLB, rig and animate it in Blender, Mixamo, or another DCC, then use Import / Export → Import rigged GLB. The result is a render-only object: it can be selected, grouped, moved, rotated, scaled, hidden, duplicated, and deleted as a whole, but its bones and skin cannot be edited. It is excluded from topology, UV, Paint, mesh joins, atlas merges, and OBJ/GLB model exports. A regular GLB import refuses skinned files and points to this path.',
          'In Object → Rigged asset, bind one imported glTF clip per project animation clip. Clip time follows the project timeline; the timeline play button works even when the imported rig is the only animated content. Materials can use the loupoli-compatible Lambert/PS1 path or the source glTF materials in Lit. An optional project texture replaces the imported base map. Lit lighting, fog, PCF shadows, post effects, stills, frames, video, and ray-traced finals include the rig. Static baked lighting and AO baking do not evaluate a deforming rig; use Lit or ray-traced finals for characters.',
          'The imported GLB bytes are stored in the project, so reopening does not need the original file. Undo and redo cover import and object transforms; rig settings are document changes. A new export from the DCC must be imported as a new asset; there is no live Blender link.'
        ],
        controls: [
          'Import / Export → Import rigged GLB…: store a skinned GLB as a render-only asset',
          'Object → Rigged asset → Clip: bind the imported clip to the active project clip',
          'Object → Rigged asset → Materials: loupoli-compatible or source glTF',
          'Object → Rigged asset → Texture: optional repeated project texture override',
          'Project save: embedded GLB source and bindings round-trip in .lpoli v14'
        ]
      },
      {
        heading: 'Primitive creation and scene recipes',
        paragraphs: [
          'Choose a primitive kind in Scene and press Add to open a non-modal floating builder. QuadSphere, Cube, Cylinder, Grid, Cone, Torus, Disc, Wedge, and Pyramid each expose their catalog parameters: dimensions, radii, segments, and subdivisions. While you type or drag a value, before the field commits, a preview object updates in the live viewport at the origin where the object will be created. The viewport stays interactive, so you can orbit and inspect the preview against the existing project; its faint x-ray tint and accent edges show through existing geometry and Frame preview reframes it on request. The preview is not part of the scene, history, or autosave. Cancel removes it; Add primitive commits an ordinary editable object with default seams and an initial UV layout, and dimensions and topology remain normal editing state afterward.',
          'Import / Export → Import scene recipe reads a versioned JSON description. Version 1 appends native mesh objects as one undoable transaction; it includes primitive parameters, transforms, material colors, shading, visibility, and modifiers, but no textures, lights, cameras, groups, or animation. Version 2 is a complete static scene snapshot: after confirmation it replaces the current scene with exact mesh topology, embedded texture layers, groups, cameras, lights, and the Environment, and starts a new autosave baseline. Export scene recipe writes the current document as version 2. Export refuses animation, shape keys, Mesh Motion, rigged assets, audio, or annotations instead of dropping them. See docs/SCENE_RECIPES.md for both schemas, limits, and the development automation API.'
        ],
        controls: [
          'Scene primitive selector → Add…: open the floating builder and update the viewport preview',
          'Floating builder → Frame preview: frame the transient preview without committing',
          'Import / Export → Import scene recipe…: append v1 recipes or replace with a v2 scene recipe',
          'Import / Export → Export scene recipe…: write the complete supported scene as v2 JSON',
          'Scene recipe rotation values are XYZ degrees; lengths are metres'
        ]
      }
    ]
  },
  {
    id: 'uv',
    label: 'UV',
    title: 'UV editing',
    summary:
      'UV holds per-corner texture coordinates. The UV pane edits the same object selection shown in the 3D viewport, so chart work stays linked to the mesh.',
    sections: [
      {
        heading: 'Seams and charts',
        paragraphs: [
          'UVs are stored per face corner. A seam cuts the corner fan along one edge, allowing the two sides of the surface to use separate coordinates. Seams define chart boundaries; Unwrap uses the selected faces and their marked cuts. Loop Cut, Extrude, Inset, Edge Extrude, and Subdivide carry compatible seams through their rebuild; destructive merges and deletes can drop a seam when its edge no longer has a coherent counterpart.',
          'The UV Action Dock stays visible while an editable mesh is active. Seam toggles selected 3D or UV edges. Boundary marks the new edges between a selected UV face region and the rest of the mesh; use a face or island selection. By angle opens the angle limit and scope, previews how many seams will be added, and marks edges whose adjacent faces bend by at least that angle while preserving existing seams. Selected faces uses only edges between the selected faces, so use Boundary for their perimeter. Unseam all clears every seam on the active mesh in one undo step without changing UVs.',
          'The 3D and UV selections are linked. Selecting a face in the viewport highlights its UV corners, and selecting UV corners updates the viewport selection. Switch to Island mode to work with one connected chart at a time. Unwrap acts only on the selected faces when there is a face selection, preserving every unselected UV; with no face selection it unwraps all charts. Project from view fits the selected faces\' current screen bounds into 0–1, which is the quickest way to give an extruded window, door, or button its own atlas island.',
          'Unwrap uses seam charts and LSCM. If LSCM folds a branch chart, it retries a shape-preserving planar projection and then a rigid face net, so the UV layout keeps the cut and hole shape instead of collapsing it to a circle. Charts with holes can remain uncut when the planar fallback is valid; strongly curved holes may still need a seam cut. If a chart cannot be flattened, the error names its face range and highlights those faces in the 3D viewport.',
          'The Pixel grid toggle is shared by the UV and Paint panes and adds a fixed 1 px texel grid. Pixel art mode also adds 2 px island gaps to the UV Inspector. Pack islands shelf-packs seam islands at integer texel dimensions using one shared scale, preserving relative texel density without independently rotating or stretching islands. Relax smooths interior UVs first. Pack expects a non-overlapping unwrap. New primitives arrive already unwrapped from their default seams. The normal unwrap and free UV editing workflow remains unchanged.'
        ],
        controls: [
          'Vertex / Edge / Face / Island icons: UV selection mode; 1 / 2 / 3 are the keyboard shortcuts',
          'Seam: toggle seams on selected 3D or UV edges from the Action Dock',
          'Boundary: mark the boundary of selected UV faces as seams',
          'By angle…: set the angle limit and scope, preview the seam count, then mark seams',
          'Unseam all: clear every seam on the active object without changing UVs',
          'Unwrap: build charts from selected faces, or all charts when no face is selected',
          'Project from view: project selected faces through the current 3D camera into 0–1',
          'Pin / Unpin: hold one or two UV corners during unwrap',
          'UV gizmo: U/V scale handles, a center double circle for uniform UV scale, and a rotation ring for edge, face, island, and multi-corner vertex selections',
          'Hide pane / Panes menu: hide the editor or Inspector for a full-width 3D stage, then restore it from the Application Bar'
        ]
      },
      {
        heading: 'Editing the layout',
        paragraphs: [
          'Fit frames the current charts in the pane. Drag a selected corner directly, or use G, R, and S for move, rotate, and scale. Edge, face, and island selections show a 2D gizmo at their median with U/V move and scale handles, a center double circle for uniform UV scale, and a rotation ring; multi-corner vertex selections show the same gizmo. Clicking an already selected element starts a drag without changing the selection, and Multi only toggles on a click without movement. U and V lock the transform to one texture axis. Clamp keeps direct transforms inside the 0–1 square; it is off by default because rotation can move a different corner outside first.',
          'Pin uses exactly two selected corners as fixed anchors for the next Unwrap. Pins are session-only and do not lock normal UV transforms; select two different corners and pin again to replace them, or press the active pin button to clear.',
          'Stack compares the topology of two islands and copies the active island layout when vertex, edge, face, and boundary counts match. It is useful for repeated shapes that need identical UV layouts. Mirror stack applies a reflected correspondence for symmetric albedo; the texture is intentionally mirrored on the copied island.'
        ],
        controls: [
          'Stack / Mirror stack: copy an island layout directly or with reflected correspondence',
          'UV Action Dock: Seam toggle; Boundary; By angle…; Unseam all',
          'G / R / S: move, rotate, or scale UV corners',
          'U / V: lock the U or V axis',
          'Shift: fine transform precision',
          'Fit: frame the UV layout',
          'Maximize pane: hide the 3D viewport and Inspector for more UV space; Escape or the Inspector button restores the split'
        ]
      }
    ]
  },
  {
    id: 'paint',
    label: 'Paint',
    title: 'Texture painting',
    summary:
      'Paint edits the active texture layer. The texture pane shows the atlas, while the 3D viewport can project brush strokes onto the selected surface.',
    sections: [
      {
        heading: 'Assets and layers',
        paragraphs: [
          'A texture asset is a shared stack of layers. Each layer has a name, visibility, opacity, blend mode, and role: color, detail, or lighting. The active layer receives paint. Assets can be assigned to several objects, so a change to a shared atlas appears everywhere that asset is bound.',
          'New creates a texture from a square preset or a custom width and height. New primitives receive their own texture automatically, and deleting an object removes that auto-created texture when nothing else uses it. Custom sizes accept any proportion up to 4096 px and the texture pixel budget; Paint displays that aspect ratio. Texture mode samples the composite atlas. Paint uses the same atlas, which makes the texture pane, UV view, and 3D surface consistent. Layer pixels are authoritative; metadata changes and undo do not redraw them.'
        ],
        controls: [
          'Texture: choose the asset and active layer',
          'Add layer: solid, checker, transparent, or image',
          'Normal / Multiply / Screen: layer blend mode'
        ]
      },
      {
        heading: 'Painting',
        paragraphs: [
          'Brush, Eraser, Line, Rectangle, Ellipse, Gradient, and Fill operate on the active layer. Size, opacity, hardness, and smoothing live in the compact Brush section; tool mode and the brush preset are there too. [ and ] step brush size—hold to accelerate—and the toolbar’s Size chip also scrubs horizontally (Shift for fine control). With an Apple Pencil hovering over the texture pane, a two-finger pinch changes brush size instead of zooming; move the Pencil away to pinch-zoom normally. Advanced brush character settings, custom brushes, and the test pad live in Brush Studio; the pad preloads a curved S sample that shows pressure, taper, and spacing, and S preview redraws it. Shape fill and type are mode controls. The toolbar shows the active color, plus From and To side by side for gradients. Clicking a swatch opens an HSV picker with hue, hex, and alpha; alpha multiplies with brush opacity. The eye button toggles a read-only UV wireframe over the texture; it starts on, seams stay amber, and the overlay never intercepts paint input. The paint engine previews each gesture on a scratch layer and commits one undoable pixel patch when the pointer is released.',
          'Paint in the texture pane, or choose Brush or Eraser and paint on the 3D model. Projected strokes are generated in screen space and then projected through the visible mesh into its UV layout. A depth prepass excludes hidden surfaces, and every texture texel samples the same screen brush footprint, so paint crosses UV seams continuously without texture-space gaps or spill into neighboring islands. Hovering the model while Brush is active shows a dashed projected footprint in the texture pane; it uses the warning color when outside the active selection. Selecting another object while Paint is open switches the texture tools to that object\'s assigned texture. In the texture pane, use the wheel to zoom and drag with the middle or right mouse button to pan. Over the 3D model, middle mouse or Alt orbits and right mouse or Space pans.',
          'Paint edge bleed is a device preference in Settings & information → General. It refreshes UV-edge colour 0–16 texture pixels (default 2) into empty gutter after every paint gesture. Gutter is chart-owned and blends the nearest boundary colours at corners, so filtered seams do not show, stale gutter is repaired, and a stroke cannot shift toward one side of a seam. It never paints across a selection edge or over covered pixels of another UV island; 0 disables it. Paint selection is a texture-space mask. Choose Face, Island, Rectangle, or Lasso in the Selection Bar. Face and Island can be picked in either the texture or the 3D viewport; Rectangle and Lasso drag in the texture or on the 3D model, where they select whole visible evaluated faces and map them back to base faces. Fill stays inside UV coverage. The Paint pane shows the exact selected area, the 3D view highlights the faces it touches, and every paint tool is clipped to it. Replace/Multi, Shift/Cmd, All, and None follow the shared selection rules. Invert selection and Frame selection live in the Selection Inspector; the Paint selection footer is status only, while image placement keeps its own contextual footer. Selection is session-only and is cleared when the object or texture changes.',
          'Clone stamp is a drawing tool in the Paint toolbar. Click or tap once to set a source point in the texture or on the 3D model, then paint to copy from the active raster layer using a fixed texture offset. The Paint pane shows a purple source marker. Alt-click in the texture resets the source; the compact Brush Inspector shows its U/V position and provides Clear source. Clone output uses the normal brush dynamics, selection clipping, undo, and autosave.'
        ],
        controls: [
          'Eye: show or hide the read-only UV overlay over the texture',
          'From / To: gradient endpoint colors and alpha',
          'B / E: brush or eraser in the toolbar',
          'Selection Bar: Face, Island, Rectangle, or Lasso; click/drag in the texture or model viewport. With Subdivision, the domain badge shows whether the current workspace edits the cage or displays the result.',
          'Paint tools: always clipped to the active texture selection; All/None/Multi stay in the Selection Bar',
          'Brush Studio: Edit brush… opens the character editor, preloaded S test pad, and built-in/custom library; S preview redraws the sample; selecting a brush does not switch paint tools',
          '[: decrease brush size; ]: increase brush size (hold to accelerate); Shift+[: decrease hardness; Shift+]: increase hardness; drag the Size chip to scrub (Paint canvas focused; a transient reading confirms it)',
          'Apple Pencil hover + two-finger pinch: adjust brush size in Paint or proportional radius in a 3D editing workspace',
          'Invert selection / Frame selection: Selection Inspector',
          'C: Clone stamp; click/tap once to set source, then paint to clone',
          'Left drag: paint when no selection mode is active; middle/right drag: pan the texture pane',
          'Wheel: zoom; MMB/Alt: orbit over the 3D model; Space: pan the 3D view',
          'Maximize pane: hide the 3D viewport and Inspector; Escape or the Inspector button restores the split',
          'Pen pressure and tilt: brush radius, opacity, and stamp shape'
        ]
      }
    ]
  },
  {
    id: 'light',
    label: 'Light',
    title: 'Lighting',
    summary:
      'Light owns the document light rig. Directional and point lights drive the Lit viewport and the direct-light texture bake.',
    sections: [
      {
        heading: 'Lights and markers',
        paragraphs: [
          'A directional light has a position marker and a direction arrow. The position is an editor anchor; the arrow direction defines the incoming light. A point light uses its marker position directly. Select a light in the Lighting list or click its marker to edit Color, Intensity, Cast shadows, and Shadow softness.',
          'Lit mode applies the document lights to the shaded viewport. Ambient color and intensity fill the unlit parts of the surface. Hard and soft shadows are available in Lit rendering; the same light state is used by the bake. Camera and light animation are edited from the optional top-bar timeline in Light and Render.'
        ],
        controls: [
          'Add light: directional or point',
          'Show timeline / Keying: reveal the timeline, select the light lane, then Key at playhead',
          'Drag body: move the light; drag arrow tip: aim a directional light',
          'Cast shadows: enable the light shadow in Lit and bake',
          'Shadow softness: widen the sampled light source'
        ]
      },
      {
        heading: 'Environment background and fog',
        paragraphs: [
          'The Environment section is shared by Light and Render. Background is document data: Solid fills the view with one color, Gradient blends top to bottom in screen space, and Skybox renders a smooth procedural world-space sky with adjustable sky, horizon, and ground colors plus cloud density. Style presets provide Clear day, Golden hour, Dusk, Night, and Overcast palettes; changing any color or Clouds switches the selector to Custom. The generated skybox has no image assets and uses linear filtering. It is visible in the viewport, render preview, stills, sequences, and video; Transparent background remains a clean-render override. Use Color depth or Dither in Render effects to add retro banding.',
          'Fog is also a scene property, not a post effect: it is evaluated from camera distance and affects the viewport, preview, stills, sequences, and video. Linear fog uses Near and Far distances; Exponential fog uses a density. Editor overlays, reference planes, and annotations remain clear. The PS1/Texture shader receives the same fog values as the Lit and Solid material paths. Ray traced final renders sample the background per camera ray and apply fog once after the per-light passes.'
        ],
        controls: [
          'Background: Solid, Gradient, or Skybox',
          'Sky style: Clear day, Golden hour, Dusk, Night, or Overcast; edits become Custom',
          'Color / Top / Bottom: solid or screen-space gradient colors',
          'Sky top / Horizon / Ground: world-space skybox colors',
          'Clouds: procedural sky cloud density (0–1)',
          'Fog: enable scene fog',
          'Color: fog and distance haze color',
          'Mode: Linear with Near/Far, or Exponential with Density',
          'Near/Far/Density: distance falloff in the selected project unit'
        ]
      },
      {
        heading: 'Baking',
        paragraphs: [
          'Bake lighting writes direct light and shadows into a multiply layer on the active texture. It evaluates the modifier stack, so an unapplied Subdivision contributes its subdivided surface and self-shadowing while the cage remains editable. If the active object has overlapping UV islands, Bake offers a confirmed Prepare bake atlas step: it creates a duplicate object with a unique shelf-packed UV layout and a resampled texture, hides the original, and keeps the original object and texture for recovery. The copy and its lighting layer are created in one action. The bake copy preserves node-local data and clones its transform, shape-weight, Mesh Motion, and deformation animation plus node-targeted modulators into every clip; texture animation is omitted because the copy uses a new atlas. Existing non-overlapping UV layers are preserved, whole-island packing and a four-pixel bleed protect island edges, and symmetric painting ends on the duplicate. Bake normals follow authored winding on concave surfaces instead of a per-face center test. Ambient occlusion is previewed per face corner in Lit and baked per texel into the same result. The result is a normal texture layer, so it can be previewed in Texture, edited in Paint, and removed with undo. Selected textured objects can also be packed into one shared atlas with Merge textures; each texture is flattened, UVs are repacked, and the objects are rebound in one undoable transaction.',
          'If several objects share the texture, the bake creates a copy for the active object before adding the lighting layer. Other objects keep their original asset.'
        ],
        controls: [
          'Bake lighting: direct diffuse light plus shadows',
          'Prepare and bake copy: unique UV layers, resized texture, and lighting',
          'Intensity: light energy; higher values brighten the Lit surface',
          'Ambient: unshadowed fill for the document'
        ]
      }
    ]
  },
  {
    id: 'animate',
    label: 'Animate',
    title: 'Animation',
    summary:
      'Animate adds transform tracks and shape-weight tracks to the document. A key stores a value at a whole frame; playback evaluates the tracks without changing the rest transforms.',
    sections: [
      {
        heading: 'Tracks and keys',
        paragraphs: [
          'The timeline shows grouped, collapsible tracks for transforms, shape keys, Mesh motion, deformation, texture, cameras, lights, modulators, and audio. Keyed and active lanes show by default; All lanes reveals empty pending tracks. Select a lane, then use Key in the timeline or Key at playhead in the Inspector. Transform has its own Key transform and Delete key controls, so a transform can be keyed without selecting a lane first. Drag the top handle to resize the timeline; use the frame field or previous/next frame and keyframe buttons to navigate.',
          'Diamonds can be dragged between whole frames and selected for interpolation editing. Linear blends between values; Step holds the previous value until the next key. Key actions in the timeline header copy, paste, or delete selected keys. The Clip section owns the clip name, actions, range, and audio; the separate Playback section owns project FPS, the interpolation used for new keys, and loop playback. Shape keys, Mesh motion, Deformation, and Texture animation are separate Inspector sections. Auto-key is session-only: when on, transform edits and camera/light edits create or update keys at the playhead; when off, they update only an existing key at that frame. The keying set uses checked Position, Rotation, and Scale channels; channels without keys fall back to the rest transform. Shape, deformation, and texture changes always use their explicit key actions. Object-targeted modulators remain in Animate; camera-targeted modulators live in Render → Camera animation. Camera and light animation use the same clip timeline and Keying section. In Light and Render, the timeline is hidden by default and can be opened from the top-bar Timeline button; Animate always shows it.',
          'Modulators add procedural motion on top of the keyed pose: LFO waves and BPM-synced square pulses, deterministic noise, audio-peak envelope following, and camera orbit around a pivot. Object-targeted modulators are edited in Animate → Modulators. Camera orbit and other camera-targeted modulators are edited in Render → Camera animation, where the camera path and Render preview are visible. Each modulator appears as a timeline band and can add to or replace the keyed/rest value. Modulators persist with the clip and are evaluated during playback, stills, and video export. Target any object or camera/light field, or choose a Modifier or Shape key entry in the target list to drive a scalar field: Noise Displace strength/frequency/evolution, Deform amount, Solidify/Outline thickness, Wave amplitude/wavelength/speed/phase/root falloff, or shape-key weight. Modulator values are temporary per-frame overrides—they do not rewrite the modifier stack or shape key, and edits remain undoable. Geometry modulation is sampled by viewport playback, stills, video, and OBJ frame export; GLB export still writes only its existing transform/shape/motion animation channels. Add audio imports one audio file for the active clip in the Clip inspector. The waveform lane follows the clip range, starts and stops with playback, and the Clip inspector handles mute and removal. Audio assets are stored in the project. Browser WebM/MP4 recording and native Apple MP4 export mux the active clip audio; PNG stills and frame sequences are silent.'
        ],
        controls: [
          'Key: insert the current pose on the selected timeline lane',
          'Auto-key: create transform, camera, and light keys while editing; off updates only an existing key at the playhead',
          'Keying set: check Position, Rotation, and/or Scale; explicit keys and Auto-key write only the checked channels',
          'Frame field and step buttons: jump to an exact frame or the previous/next keyframe; Left/Right steps one frame, K keys the selected lane',
          'Transform: Key transform and Delete key beside the values; the current key shows its channel coverage and the Keying set controls what is written',
          'Keying: Key at playhead, Delete key, selected-key interpolation, and Delete track',
          'Deformation: Twist, Stretch, Bend, Taper, then Key deformation',
          'Wheel over the lane list: scroll grouped tracks; Ctrl/Cmd + wheel: zoom',
          'Key actions menu: copy, paste, or delete selected keys',
          'Add modulator: LFO, Noise, or Audio envelope in Animate → Modulators; target modifier fields and shape-key weights from the target list; camera-targeted modulators in Render → Camera animation',
          'Add / Replace audio: Clip inspector; mute or remove it in the Audio block'
        ]
      },
      {
        heading: 'Shape keys',
        paragraphs: [
          'A shape key stores a complete target position set for one mesh. Add shape key creates a key at zero weight. Edit target captures a live edited mesh into that key and restores the base when you Finish. Capture current mesh stores the current edited base as the target.',
          'Weight blends the target positions into the evaluated mesh. Shape keys evaluate beneath modifiers. The Shape keys section provides rename, visibility, drag reorder, weight, Key weight, Edit target, Capture current mesh, and Delete controls. Key weight writes the current weight at the playhead. The timeline selects and drags keys; Keying edits the selected key and deletes the lane.'
        ],
        controls: [
          'Add shape key: create a zero-weight target',
          'Edit target: edit the target directly, then Finish',
          'Key weight: store the current weight at the playhead',
          'Capture current mesh: capture the current base mesh',
          'Key at playhead on a shape lane: also stores the weight at the frame'
        ]
      }
    ]
  },
  {
    id: 'render',
    label: 'Render',
    title: 'Rendering',
    summary:
      'Render composes a clean image through a saved scene camera. The viewport is a free camera-editing view; the camera, output settings, and project render-effect stack define the capture.',
    sections: [
      {
        heading: 'Cameras and view',
        paragraphs: [
          'Cameras store a name, position, target, projection, and lens setting. Perspective cameras use a field of view; orthographic cameras use a vertical View height in scene units. Add from view creates a camera from the current navigation view, including its projection. Frame places the camera marker and target in view; From view replaces its position, target, projection, and lens setting with the current navigation view. The Render section also offers Render view for stills and Render view frames for sequences, which render the current viewport framing and projection directly without changing the saved camera.',
          'Through looks through the active camera and hides its handles. Orbiting, panning, or zooming leaves that view and restores the handles. Captures never include the grid, camera markers, light markers, selection overlays, or edit handles.'
        ],
        controls: [
          'Frame: frame the active camera in free editing',
          'From view: update the camera from the viewport',
          'Through: toggle camera view; navigation returns to free editing',
          'FOV: set the perspective field of view'
        ]
      },
      {
        heading: 'Output',
        paragraphs: [
          'Virtual resolution is the internal render size and defines the camera frame; the camera frustum marker follows its aspect. Output resolution is the saved image size. Upscale chooses nearest or smooth sampling between them. If the two aspect ratios differ, the virtual frame is letterboxed or pillarboxed into the output, with background or transparent bars, never stretched. Shading selects Lit, Texture, or Solid; the background can be transparent or a solid color. Final shadows chooses PCF for a fast final image, Ray traced for offline per-light direct shadows on animated scenes, or Baked for existing static lighting textures. Ray traced final masks sample composited cutout alpha, so transparent leaf texels do not cast solid card-shaped shadows. The live preview always uses PCF so it stays responsive; the selected final mode applies to stills, frame sequences, and video exports.',
          'Render PNG saves the PNG and a same-named .camera.json sidecar, and embeds the identical JSON in the PNG under the loupoli.camera iTXt keyword plus a readable Comment chunk. The schema records the evaluated Z-up right-handed world conventions (1 unit = 1 meter, camera up +Z), position, target, perspective/orthographic projection, vertical FOV or orthographic height, actual near/far planes, virtual aspect, output dimensions, shading, and frame/time context. The comment states that perspective FOV is vertical and that the virtual aspect controls framing. Render frames embeds the same per-frame metadata in every PNG and adds render-manifest.json inside the ZIP or native folder. Browser still export downloads PNG and JSON separately; native export writes the JSON sidecar beside the chosen PNG.',
          'Animated GIF uses the same source frame range, clean-render path, shading, post effects, upscale and output dimensions as other animated exports. It loops forever, uses a 256-color palette per frame, supports one-bit transparency (pixels below 50% alpha become transparent), carries no audio, and is limited to 1200 source frames. Frame delays are rounded by cumulative centiseconds. GIF export writes the GIF plus a .camera.json manifest; Render → Loop repeats remains video-only.',
          'The docked preview pane updates live through the active camera whenever the camera, scene, lighting, or animation pose changes. Its header includes the same hide and maximize/restore controls as UV and Paint; hiding leaves the 3D stage full-width and restoring is available from the Panes menu, while maximizing hides the 3D viewport, Inspector, and timeline. Escape restores a maximized split. Play and Pause run the existing animation playback without leaving Render. Render PNG writes one still. Render frames writes a PNG sequence. Render WebM appears when the WebView supports it. Render MP4 is native on macOS/iPad and uses the WebView recorder when the browser advertises MP4 support. Video exports render each unique source frame once, then repeat the frame plan for the requested Loop repeats, so expensive ray-traced frames are not recomputed per loop. The source range remains one animation loop; output frames are capped at 1200, and the clip audio is repeated with each visual loop. Browser video pre-renders the unique frames then encodes the repeated frame plan; native Apple MP4 repeats the finished video track and muxes repeated audio, avoiding additional scene renders. PNG stills, sequences, and video frames use the same color-managed frame path. Rendered output uses the evaluated modifier geometry and the assigned texture, and excludes editor helpers.'
        ],
        controls: [
          'Output kind: still, frame sequence, Animated GIF, WebM, or MP4. Long exports and bakes show progress in the global strip and can be cancelled. MP4 is native on macOS/iPad; other platforms use the WebView recorder when available. Video export muxes the active clip audio and repeats it with Loop repeats. GIF loops forever, has no audio, and writes a camera JSON manifest.',
          'Virtual preset / Output preset: common PS1, landscape, square, and portrait sizes; Custom keeps the current dimensions',
          'Virtual width / height: internal render size',
          'Output width / height: saved image size',
          'Play/Pause: run the animation in the live preview',
          'Virtual size: camera frame aspect; Output size: delivery canvas with letterboxing when aspects differ',
          'Upscale: nearest or smooth; Shading: Lit, Texture, or Solid; Final shadows: PCF, Ray traced, or Baked',
          'Render metadata: PNG embeds loupoli.camera JSON and Comment; stills also save a .camera.json sidecar; sequences include render-manifest.json',
          'Loop repeats: repeat the source render range up to 1200 output frames; audio repeats with each loop'
        ]
      },
      {
        heading: 'Camera animation',
        paragraphs: [
          'Camera-targeted modulators live in Render rather than Animate. The Camera animation section lists only modulators whose target is a camera, including Camera orbit. The camera, frustum, Render preview, and timeline stay visible while you tune orbit pivot, radius, height, angular rate, and phase.',
          'When the active camera has an enabled orbit modulator, Render draws its orbit ring, pivot marker, and radial stem. Show timeline makes the shared clip timeline visible; scrubbing updates the camera and preview immediately. Object-targeted modulators remain in Animate.'
        ],
        controls: [
          'Add modulator: LFO, Noise, Audio envelope, or Camera orbit targeting a camera',
          'Orbit pivot: Vector3 pivot point',
          'Radius / Height: orbit distance and vertical offset',
          'Angular rate / Phase: orbit speed and starting phase',
          'Show timeline: reveal the shared clip timeline in Render',
          'Keying: select the camera lane in the timeline, then Key at playhead; Auto-key can create camera keys on edit'
        ]
      },
      {
        heading: 'Render effects',
        paragraphs: [
          'The Render effects section is an optional, project-wide stack. Material effects feed the PS1 shader: Vertex snap quantizes projected vertices and Affine texture changes UV interpolation. Post effects run after the scene is rendered at virtual resolution and before upscale, so dither cells stay aligned to virtual pixels. Post effects update the live preview, stills, frame sequences, and video but do not alter the interactive viewport.', 'Post effects include color grade, posterize, pixelate, scanlines, vignette, grain, chroma bleed, chromatic aberration, VHS tracking, CRT curvature, bloom, aperture grille, interlace, dropout bands, ghost trails, motion blur, compression, film damage, head switching, rain, snow, color depth, and dither. Rain and Snow are deterministic 2D weather overlays; their Drops/Flakes, speed, wind, length/size, and opacity controls can be combined with fog and the rest of the stack. Temporal effects are deterministic by animation frame; ghost trails blend the previous rendered frame and export sequences reset their history at the first frame.',
          'Clean clears the stack. PS1 enables vertex snap, affine texture, and RGB555 Bayer dithering. Dither adds just the dither effect. VHS combines tracking, chromatic aberration, chroma bleed, color grade, scanlines, grain, and vignette. CRT combines scanlines, aperture grille, bloom, and vignette. Film combines color grade, grain, film damage, and vignette. Editing any preset makes the stack Custom. Effects can be enabled, disabled, reordered, removed, and edited. The stack is saved with the project and autosave and participates in undo.',
          'Color depth and dither are separate: Color depth quantizes the image without a pattern, while Dither adds a selectable threshold or error-diffusion pass and quantizes to its own selected depth. Dither supports ordered Bayer 2×2, 4×4, or 8×8, or serpentine Floyd–Steinberg error diffusion, at RGB555, RGB332, or 1-bit; Strength scales the threshold or error spread, and Monochrome converts to luminance first. Color grade exposes mode, exposure, contrast, gamma, and saturation. Material effects require Texture shading and switch the viewport and final render to Texture when enabled.'
        ],
        controls: [
          'Clean / PS1 / Dither: replace the stack with a preset',
          'Add effect: append a material or post effect',
          'Rain / Snow: deterministic 2D weather with density, speed, wind, size, and opacity',
          'Vertex snap width/height: virtual snapping grid in pixels',
          'Color grade: mode, exposure, contrast, gamma, and saturation',
          'Color depth: RGB555, RGB332, or 1-bit quantization',
          'Dither method/depth/pattern/strength/monochrome: Ordered or Error diffusion, quantization target, Bayer matrix, blend amount, and luminance-only output'
        ]
      }
    ]
  }
] as const;
