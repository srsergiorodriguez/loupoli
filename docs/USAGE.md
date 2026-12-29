# Using loupoli

## Contents

- [Web app](#web-app)
- [Native app](#native-app)
- [Rigged assets](#rigged-assets)
- [First steps](#first-steps)
- [Input model](#input-model)
- [Controls](#controls)

## Web app

Open the deployed app at:

https://srsergiorodriguez.github.io/loupoli/app/

On iPad, open the same URL in Safari and choose **Share → Add to Home Screen** to install the PWA. The web app is fully functional for modeling, UVs, painting, lighting, animation, and rendering. It saves projects as downloaded `.lpoli` copies rather than writing in place; after the system share/save screen, a completed write reports success independently of background autosave.

The PWA can run offline after the first load; the cached shell includes the logo, icons, manifest, and app bundle. Browser storage can be evicted, so export important work.

## Native app

The native Tauri shell is the desktop and App Store target. It adds native file dialogs, atomic save-in-place, AVFoundation MP4 export on Apple platforms, and the normal app lifecycle.

Native builds are currently development builds and are not published as executables or installers yet. The iPad build has been installed and smoke-tested from Xcode; macOS, Windows, and Linux packaging is planned.

The native and web builds use the same editor and `.lpoli` format. Move work between them by saving a project and opening it in the other app.

## Rigged assets

Rig a model externally after exporting it from loupoli as GLB. Animate it in Blender, Mixamo, or another DCC, then export a GLB that contains the skin and animation clips.

Use **Import rigged GLB…** in the Application Bar. The asset becomes a render-only scene object:

- It is selectable from the outliner or viewport and transforms as a whole object.
- Bones, skin weights, and rig animation are not editable in loupoli.
- It is excluded from topology, UV, Paint, Texture, mesh joins, atlas merges, and OBJ/GLB model exports.
- Its clip is bound per project animation clip in Object → Rigged asset. Clip time follows the project timeline.
- Materials can use the converted loupoli-compatible look or the source glTF materials. An optional project texture can replace the base map.
- Lit lighting, fog, PCF shadows, render effects, and final video apply. Ray-traced finals collect skinned shadow casters. Static baked lighting is not evaluated for a moving rig.

The imported GLB bytes are stored in the `.lpoli` project, so the asset reopens with the project. If the source is re-rigged or retextured, import the updated GLB as a replacement workflow in a future pass.

## First steps

- The first-run scene and New Project both create an editable cube.
- Use the workspace tabs to switch between Model, UV, Paint, Light, Animate, and Render.
- The Inspector is on the right on desktop and is a non-modal bottom sheet on iPad.
- The status bar owns snapping and displays the current tool hints.
- Save with **Cmd/Ctrl+S**; the browser build downloads a copy.
- Open **Settings & information → General → Display units** to choose meters, centimeters, or millimeters. One scene unit is one meter internally; a 10 cm object is 0.1 units.

## Input model

The footer **Pencil** toggle selects the input policy:

- **Pencil mode (default, persisted):** the Pencil selects, edits, and paints. The finger is navigation-only on the canvas: one-finger drag orbits in 3D or pans the Paint texture, and two fingers pan/pinch. Canvas taps do not select.
- **Touch mode:** the finger behaves like the mouse primary button. Tap selects, handles and gizmos edit, empty drag orbits, and one finger paints in the Paint pane. Two fingers still pan/pinch.
- **Pencil:** selects and edits in either mode. It never moves the camera. Pressure and tilt affect painting. Hovering the Pencil previews the brush in the Paint pane and on the projected surface; tilt rotates and flattens the cursor footprint.
- **Eyedropper:** open a Paint color swatch and choose **Pick**, then click the texture to sample its composited color. Esc cancels the pick.
- Two-finger tap undoes and three-finger tap redoes in both modes.

The Pencil toggle sits before Snap in the status bar and is stored in `localStorage`.
- **Mouse** uses the DCC mappings below. LMB on a topology handle edits; LMB on empty space or a face away from a handle orbits.
- Shift/Cmd/Ctrl adds to a selection. The sticky **Multi** control provides additive selection for touch and pen.
- A plain tap on empty viewport space clears the selection.

## Controls

| Input | Action |
|---|---|
| Pen | Select a vertex, edge, or face in the current mode. In vertex mode, drag the selected vertex. Pen never moves the camera. |
| Mouse LMB on a topology element | Select it, or drag it in vertex mode. |
| Object row click | Make that object active. Shift/Cmd/Ctrl-click toggles multi-selection; the sticky **Multi-object** toggle does the same for pen/touch. |
| Group row click | Select the group for numeric or gizmo transforms. Group children stay editable from the indented outliner rows. Use the chevron before the visibility eye to collapse or expand its children. |
| Group drag handle | Drag a group above or below another group. The reorder is undoable and persists in the project. |
| X/Y/Z while a vertex is selected | Toggle a world-axis lock for the next vertex drag. 44 px X/Y/Z chips provide the same control for pen/touch. |
| Grid snap toggle/step | Snap object/vertex movement, gizmo rotation, and action amounts from the status-bar control; Shift+Tab toggles snapping, world steps 0.01–1.0 m shown in the selected unit, with independent UV and rotation steps. Extrude and Bevel snap to the world step; Inset, Loop Cut, and Loop Slide snap in 5% increments. |
| Settings & information | Open the sliders button in the Application Bar. Tabs provide **General** project/application settings, the workspace **Guide** and shortcuts, **Licenses**, and **About**. General includes display units, the background-autosave switch, and the paint edge-bleed setting. |
| Display units | Open **Settings & information → General** and choose `m`, `cm`, or `mm`. One scene unit is one meter internally; the setting changes length fields, Dimensions, snap labels, and action readouts without changing geometry. A 10 cm object is 0.1 scene units. |
| Dimensions | Open Transform to see the active object's local XYZ dimensions in the selected unit. Dimensions include the object's scale and evaluated modifiers and are read-only. The 1 m grid and Dimensions are the size reference; there is no ruler/measure tool yet. |
| Move/Rotate/Scale handle | With an element selection, the gizmo sits at the active Transform pivot and drags the selected elements; otherwise it transforms the active object/group on that axis. Pen, mouse, and touch are supported. |
| Uniform scale | In the Scale tool, drag the screen-facing double circle at the gizmo center. It scales all three axes together for an object, group, or element selection. Drag away from the center to grow toward it to shrink; snapping applies to the scale factor. Translation keeps its center handle only for element selections. |
| Two-sided (Mesh Inspector) | Render backfaces for billboard/foliage cards. Works with Cutout or Blend texture alpha. |
| Texture + Wire | Texture surface plus a front-only topological wire overlay. Back edges are depth-occluded. |
| Select object in Paint | Activates that object's assigned texture for painting; selecting another object switches to its texture automatically. |
| Paint selection | Choose Face, Island, Rectangle, or Lasso in the Selection Bar. Face/Island can be picked in the texture or the 3D viewport. Rectangle and Lasso drag in the texture or on the 3D model; the 3D path selects visible evaluated faces inside the screen polygon and maps them back to base faces, so it selects whole faces rather than per-texel fragments. The selected texture area clips every paint tool, and Fill stays inside UV coverage. Paint edge bleed is applied after clipping. |
| Paint selection combination | Replace/Multi in the Selection Bar; Shift/Cmd adds or toggles. All selects the active object's UV-covered texels, None clears the paint selection. |
| Paint selection actions | The Paint Selection Inspector provides Invert selection and Frame selection. The Paint footer only reports the active mode, face count, and percentage of UV area. |
| Paint edge bleed | Choose **Settings & information → General → Paint edge bleed** and set 0–16 texture pixels (default 2, stored on this device). After every paint tool commits, UV-edge colour refreshes empty gutter so filtered seams do not show and stale gutter is repaired. Bleed never crosses a paint-selection edge or writes over covered pixels of another UV island; 0 disables it. |
| Projected brush feedback | Hovering the 3D model while Brush is active shows a dashed projected footprint in the Paint pane; it turns to the warning color outside the active selection. |
| Fill boundary | Select any edge on an open boundary in Edge mode, then press **Shift+F** or use **Selection → Edges → Fill**. The whole touched boundary loop is closed with one n-gon; selecting several loops fills all of them. The new face uses the adjacent material and planar per-corner UVs, and is selected in Face mode afterwards. Use Grid Fill for a four-sided rim when you need quads. |
| Grid Fill | Select any edge on a four-sided boundary loop with equal opposite edge counts, then use **Selection → Edges → Grid Fill**. A Coons-patch quad grid is built with new interior vertices. The result uses the adjacent material and planar UVs and is selected in Face mode. This is intended for planar or gently curved rectangular rims; irregular boundaries use Fill instead. |
| Tri Fill | Select any edge on a simple boundary loop, then use **Selection → Edges → Tri Fill**. The loop is ear-clipped into triangles using its existing boundary vertices; the result inherits the adjacent material and planar UVs and is selected in Face mode. Multiple independent loops are filled separately. Nested hole rings are not supported yet; use n-gon Fill or Bridge for those. |
| Dissolve edges | Select one or more interior manifold edges in Edge mode, then use **Selection → Edges → Dissolve**. The faces on either side merge into one n-gon. Surviving boundary seams and per-corner boundary UVs are preserved; boundary edges, mixed-material regions, and regions that would create a face with a hole are rejected. |
| Dissolve vertices | Select one or more interior vertices in Vertex mode, then use **Selection → Vertices → Dissolve**. Each closed face fan merges into one n-gon and the vertex is removed. Open-boundary vertices, mixed-material fans, and fans that would create a hole are rejected. |
| Dissolve faces | Select two or more connected faces in Face mode, then use **Selection → Faces → Dissolve**. Each connected selection becomes one n-gon; separate regions dissolve independently. Mixed materials and regions with holes are rejected. Dissolve does not delete geometry — use Delete for that. |
| Bridge boundaries | Select two open boundary loops/chains and use **Selection → Edges → Bridge**. Bridge joins two loops with quads; Fill closes one loop with an n-gon. |
| Brush Studio | Use **Edit brush…** in the compact Brush section. Edit character settings in Shape/Dynamics/Stroke tabs, test strokes in the live pad, and Apply or save a built-in as a custom brush. Custom brushes persist on this device, not in the project. Built-ins are immutable; Save as new duplicates the current draft. Brush selection never switches the active paint tool. In the Paint canvas, `[` and `]` decrease/increase size (hold to accelerate); drag the **Size** chip in the Paint toolbar for continuous adjustment (Shift for fine control). Shift with the bracket keys changes hardness. With an Apple Pencil hovering over the texture, two-finger pinch changes brush size instead of zooming. The studio preloads a curved S sample that shows pressure and taper; S preview redraws it. |
| Clone stamp | Select Clone stamp in the Paint toolbar. Click/tap once to set a source point in the texture or on the 3D model, then paint to clone from the active layer. Alt-click in the texture resets the source; Clear source is in the Brush Inspector's Mode group. |
| Clone source | The clone source is on the active raster layer and the texture offset stays fixed for the stroke. Destination pixels are clipped by the active paint selection. |
| Hide a pane | Use the eye-off control in a UV, Paint, Render preview, or Inspector header. The 3D stage expands into the freed space; restore the pane from the **Panes** menu in the Application Bar. |
| Animation duration | The timeline readout shows the current and total clip time in seconds, alongside the frame and FPS. The Clip Inspector repeats the total duration. |
| Deformation | In the Deformation section, set Axis, Twist, Stretch, Bend, and Taper, then choose **Key deformation**. Values preview on the mesh; a key stores all four values at the playhead, and the Deformation lane interpolates them. |
| Animation lanes | In Animate, click a group header to fold a lane category. Use **Keyed lanes / All lanes** to hide or show empty tracks; drag the top handle to resize the timeline. On iPad, the Inspector stacks above the timeline rather than covering it. |
| Track / key | Select a lane in the timeline, then use **Track / key** in the Inspector for Key at playhead, selected-key interpolation, or Delete track. It is available in Animate, Render, and Light; in Render/Light show the timeline, select the pending camera or light lane, then key it. |
| Camera projection | In Render → Camera, choose Perspective or Orthographic. Orthographic cameras use a vertical **View height** in scene units; perspective cameras use Field of view. The saved camera drives the live preview, stills, frame sequences, and video. **Render view** (or **Render view frames** for a sequence) renders the current viewport framing and projection without changing the saved camera. |
| Render camera metadata | Render PNG writes `<name>-render.camera.json` beside the image and embeds the same JSON inside the PNG as the `loupoli.camera` iTXt chunk, plus a readable PNG `Comment`. The manifest records the evaluated camera position, target, +Z up vector, projection, vertical FOV or orthographic height, actual near/far planes, virtual aspect, output size, and frame/time context. Frame sequences carry the same metadata per PNG and include `render-manifest.json` inside the sequence ZIP/folder. Animated GIF writes `<project>.gif` plus `<project>.camera.json` with the same manifest schema. |
| Animated GIF | Choose **Animated GIF** under Render → Output kind and press Render GIF. It uses the start/end range, virtual/output resolution, upscale, shading and post effects, loops forever, uses per-frame 256-color palettes with one-bit transparency when enabled, is silent, and is limited to 1200 source frames. Delays use cumulative centisecond rounding. Animated WebP and APNG are not available. |
| Camera orbit | In Render, open **Camera animation**; camera-targeted modulators and orbit are edited there with the camera and Render preview visible. The ring and pivot marker show the orbit path. Use **Show timeline** to scrub or play. |
| Background | Open Environment in Light or Render. Choose Solid, Gradient, or Skybox. Skybox offers Clear day, Golden hour, Dusk, Night, and Overcast style presets; editing a sky color or Clouds shows Custom. Solid and gradient are screen-space; the skybox is a smoothly generated world-space sky with adjustable zenith, horizon, ground, and cloud density. The background is document data, appears in the viewport, preview, and final renders, and persists in `.lpoli`. Transparent render output overrides it for clean stills/video. Use Color depth or Dither in Render effects for a retro look. |
| Fog | Open Environment in Light or Render. Linear uses Near/Far; Exponential uses Density. Fog affects the viewport and final stills/sequences/video, and editor overlays stay clear. |
| Rain / Snow | Add either as a post effect in Render effects. They are deterministic 2D weather overlays at virtual resolution; use Drops/Flakes, Speed, Wind, Length/Size, and Opacity. |
| Toast notifications | Import/export/save/render results close automatically after a few seconds; error toasts remain for 7 s and can also be dismissed manually. |
| UV Unwrap | In the UV toolbar, unwraps the selected faces only when a face selection exists; otherwise unwraps all charts. Unselected UVs stay untouched. |
| Project from view | In the UV toolbar, maps the selected faces from the current 3D view into 0–1. Useful for placing a window, door, sign, or button on a reference texture. |
| UV transform gizmo | Edge, face, island, and multi-corner vertex selections show a 2D gizmo at their median: drag U/V to constrain scaling to one axis, drag the center double circle to scale both UV axes uniformly, or drag the ring to rotate. Single vertices are dragged directly. |
| UV selection drag | Drag starts from an already selected element without changing the selection. Multi toggles an element on a click without movement, never during a drag. |
| Merge textures | With two or more textured objects selected, pack their UV layouts into one shared atlas. Texture layers are flattened; the operation is undoable. |
| Export model | Application Bar → Import / Export opens the shared OBJ/GLB dialog. Choose active/selected/scene scope, texture or export-time atlas, OBJ axis/units/scale, or GLB clip/range/FPS, camera/light, and procedural-modulator options. GLB is always meters; OBJ defaults to meters and can explicitly export meters, centimeters, or millimeters. |
| Import OBJ | Application Bar → Import / Export → Import OBJ asks for the source unit (`m`, `cm`, `mm`; default meters) before converting coordinates to the meter-based scene. GLB import assumes meters, as required by glTF. |
| Add primitive | Choose a kind in Scene and press **Add…** to open the non-modal floating builder. QuadSphere, Cube, Cylinder, Grid, Cone, Torus, Disc, Wedge, and Pyramid expose their dimension, radius, segment, and subdivision parameters. A transient preview updates at the origin in the live viewport; the viewport remains interactive, and Frame preview reframes it on request. The resulting object is ordinary editable mesh geometry. |
| Scene recipe | Application Bar → Import / Export → Import scene recipe… accepts version 1 primitive recipes (append as one undo step) and version 2 full-scene recipes (replace the scene with editable meshes, embedded textures, groups, cameras, lights, and Environment). Export scene recipe writes the current document as version 2 JSON. See [Scene recipes](./SCENE_RECIPES.md). |
| ActionDock | In Model, the dock contains exactly Extrude, Inset, Bevel, and Loop Cut. Tap/click to arm the tool, drag up/right or type an exact amount, then release/Enter. Drag down/left or type a negative amount to extrude inward. Extrude treats connected selected faces as one region; edge extrusion works only on boundary edges. Bevel accepts manifold edges or every edge of selected faces and uses a world-space width. The dock hides when no primary action is available. |
| Seams | The UV viewport Action Dock stays visible while a mesh is active. **Seam** toggles selected 3D or UV edges. **Boundary** marks the boundary of selected UV faces as seams. **By angle…** sets a minimum face angle and scope, previews the count, and adds seams on sharper edges while preserving existing ones. **Unseam all** clears every seam without changing UVs. Each action is undoable. |
| E / I | Arm Extrude / Inset for the current face selection. Extrude also accepts boundary-edge selections. Inset applies independently to every selected face; faces in one inset must not share an edge or vertex. |
| Bevel | Select one or more interior manifold edges, or one or more faces, then choose Bevel in the Action Dock. Drag or type the width. Face mode uses every unique edge included in the selected faces, following Blender's face-selection behavior. The generalized chamfer handles connected edges, edge loops, and arbitrary vertex valence, adding chamfer quads and vertex-cap polygons. With exactly one edge selected, Inspector → Topology exposes Bevel Segments (1–16) and Profile (0–1) for a rounded multi-segment chamfer; other selections remain one segment. It preserves seams on surviving shortened edges and propagates a seam on the beveled edge to both long chamfer boundaries. Clamp Overlap and Loop Slide options are not implemented. |
| L / Shift+L | Arm Loop Cut for the selected edge or loop / Loop Slide for the selected edge loop. Loop Cut follows the selected edge; Loop Slide moves either way from its starting position. |
| Subdivide | Select edges or faces, then choose Subdivide in Inspector → Topology. The dialog sets Number of Cuts (1–10 per edge) and Smoothness (0–100%); smoothness bends new points outward along local curvature while original corners remain fixed. Selected quads receive a full grid; triangles and n-gons receive quad-based rings; faces with only some selected boundary edges stay single n-gons with the new cut points, so there are no triangle fans or T-junctions. No selection subdivides all edges. Original corners stay fixed, open boundaries stay straight, and the child faces of a face selection remain selected. UVs, materials, and seams are preserved; one undo restores the mesh. |
| Deform / Noise Displace / Wave / Weld | Add from the Modifiers section. Deform twists, bends, or tapers; Noise Displace moves vertices along normals with seeded noise and has an Evolution coordinate; Wave makes a traveling local-axis displacement with amplitude, wavelength, speed (Hz), phase, seed, and root falloff; Weld merges nearby vertices. Each supports per-modifier Apply while no geometry-field modulator targets the object. |
| Subdivision | Add Subdivision from Modifiers. Levels 1–2 apply simplified Catmull-Clark smoothing; open boundaries stay fixed. In Model the cage shows the geometry-modifier stack up to the first enabled Subdivision, so Mirror/Array copies preceding Subdivision stay visible and selectable and dragging a generated copy edits its source base element. A non-pickable x-ray wireframe and silhouette preview the final result. **Show shaded result** displays the final evaluated surface; leave it off to edit the cage. The viewport context badge names the active domain: **Cage**/**Result** in Model, **Cage UVs** in UV, **Result paint** in Paint, **Cage anim** in Animate, and **Result** in Light/Render. The object's Flat/Smooth shading setting still controls the result. |
| Type a number during an action | Exact amount: selected length unit for Extrude and Bevel, percent for Inset and Loop position. Enter applies. |
| Vertex / Edge / Face buttons | Switch selection mode with the geometric mode icons; 1 / 2 / 3 are the keyboard shortcuts. |
| Shift+Tab | Toggle snapping. The status bar opens the popover for the grid step, geometry on/off, and geometry target (Auto, Vertex, Edge, Midpoint, Face center). Geometry wins when a visible target is within 16 CSS px; otherwise grid rounding applies. |
| Image placement snapping | With Snapping on, moving and sizing a placed image rounds to whole texture texels, rotation rounds to the Rotation step, and scale rounds to the Scale step. The numeric rotation field remains exact. |
| Geometry snapping | Enable Snapping and Geometry in the status-bar popover. Move the active Transform pivot near a vertex, edge, midpoint, or face center on another visible object; a lime marker confirms the target. Direct vertex drags use the same targets. |
| Two-finger tap over a pane | Undo while a pane, such as UV or Paint, has focus. |
| O | Toggle perspective and orthographic viewport projection. The toggle sits with Frame/Home/Annotate; axis views remain true orthographic when enabled. |
| Set origin | In Transform, use **Bottom**, **Center**, or **Selection** to move the local origin without moving geometry. Selection requires a vertex/edge/face selection. Linked copies share the origin and compensate their transforms. |
| Transform pivot | With an element selection, Transform → Pivot offers Median, Object origin, and Custom. Custom is a session-only node-local point: select one vertex and choose From selection, or edit its X/Y/Z values. Rotate and Scale use it, and a lime crosshair marks it. Changing the object origin or applying transforms clears session pivots. Mirror always uses the object origin. |
| Proportional editing | With an element selection, enable **Proportional** in Transform. Selected vertices keep full weight; unselected vertices inside **Radius** follow with **Smooth**, **Linear**, or **Sharp** falloff. **Connected only** uses mesh-edge distance. It applies to G/R/S, gizmo drags, and direct vertex drags without adding affected vertices to the selection. A thick ring shows the radius whenever proportional editing is on for the current selection. Sparse meshes may need a larger radius. |
| Proportional radius controls | When Proportional is on with an element selection, `[` and `]` scale the radius, and the viewport’s **Radius** chip scrubs it horizontally (Shift for fine control). During G/R/S the mouse wheel recalculates the weighted set live from the gesture’s original positions while keeping one undo step. With an Apple Pencil hovering over the viewport, two-finger pinch adjusts the radius instead of zooming. |
| Geometry modulators | In Animate → Modulators, choose a **Modifier** or **Shape key** entry in Target, then choose its scalar Property. Supported fields are Noise Displace Strength/Frequency/Evolution, Deform Amount, Solidify/Outline thickness, Wave Amplitude/Wavelength/Speed/Phase/Root falloff, and Shape key Weight. LFO, Noise, or Audio envelope values add to or replace those inputs per frame without editing the base value. Modifier fields are evaluated in stack order after shape keys and Mesh Motion; Wave speed also responds to the timeline automatically. |
| Cmd/Ctrl+D | Duplicate the active mesh object in place. The copy gets its own editable mesh. |
| Linked copy | Scene → Linked copy adds another object that shares the active mesh topology. Transforms, names, modifiers, and textures stay independent; topology/UV edits update every linked copy. |
| Group instance | Select a group in Scene, then **Group instance**. The instance renders the source group's current children live. Source child membership, topology, modifiers, materials, and transforms propagate; the instance group has its own transform. Creating the first instance hides the source group as a template; **Edit source** reveals it. Remove instances before ungrouping a source group. |
| Make unique | Select a linked copy and use Scene → Make unique to clone its mesh and detach it from the group. Undo relinks it. |
| Scatter | Select the emitter object and other objects as prototypes in Scene → Scatter. The dialog places linked copies on evaluated emitter vertices with a seed, max-instance cap, jitter, scale range, optional surface alignment, random yaw, and per-instance tint/color variation. Editing a prototype updates all of its scattered copies. Prototypes use their local mesh coordinates (their object transform is not baked), and prototypes with shape keys or Mesh Motion are rejected. Compatible surfaces render as GPU instances; wire and selection overlays remain per node. The current cap is 64 copies per operation. |
| Shift, Cmd, or Ctrl + click | Toggle an element in the current selection. |
| Right-drag | Pan the view. |
| Lasso tool + drag | Select a screen-space region in the current element mode. |
| Multi | Sticky multi-selection for pen, mouse, and touch taps. Clicking a selected element removes it. |
| None / Alt+A | Clear the element selection in the active editor. An empty click/tap also clears, including while Multi is active. |
| Touch tap / drag | One-finger tap selects the current element mode; dragging a handle or gizmo edits, while empty-space drag orbits unless the Lasso tool is active. With Multi on, taps toggle the set, and an empty tap clears it. |
| Mouse LMB on empty canvas or a mesh face away from a handle | Orbit the camera. |
| Alt/Option + LMB | Orbit. Useful for trackpads and one-button mice. |
| Alt/Option + Shift + LMB | Pan. |
| Mouse MMB | Orbit. |
| Shift + MMB | Pan. |
| Lasso / touch drag | Lasso works with mouse, Pencil, and one-finger touch when the Lasso tool is active. |
| Mouse wheel | Zoom. |
| One-finger touch | Orbit on empty space; drag handles and gizmos edit. |
| Two-finger touch | Pinch to zoom; drag to pan in the viewport, UV pane, and Paint pane. |
| Pencil-mode one-finger touch in UV/Paint | No canvas action; use two fingers to pan/zoom. Pencil edits/selects/paints. |
| Two-finger tap | Undo. |
| Three-finger tap | Redo. |
| Cmd/Ctrl+Z | Undo. |
| Shift+Cmd/Ctrl+Z, Ctrl+Y | Redo. |
| Cmd/Ctrl+S | Save the project. |
| Render video Loop repeats | In Render, choose WebM or MP4 and set Loop repeats. The source range is rendered once and repeated; the clip audio repeats with each loop, and output is capped at 1200 frames. |
| Cmd/Ctrl+O | Open a project. |
| G | Start a modal move of the active object or group. Move the mouse to set the offset. |
| R | Start a modal rotate. Without an axis constraint, rotation follows the pointer angle around the object pivot; moving counterclockwise on screen rotates counterclockwise. |
| S | Start a modal scale. Without an axis constraint, scaling is uniform and follows the pointer distance from the object pivot. |
| X / Y / Z during G/R/S | Constrain to an axis. Pressing the same axis again clears the constraint. |
| Type a number during G/R/S | Exact amount: selected length unit for move, degrees for rotate, factor for scale. Move requires an axis constraint. |
| Enter / left click | Commit the modal transform. |
| Escape / right click | Cancel the modal transform and restore the previous pose. |
| F | Frame the active object. |
| Escape | Cancel the active drag or modal transform, or close the mobile inspector. |
| Orientation gizmo | Drag to orbit. Click a bright `+X/+Y/+Z` or darker `−X/−Y/−Z` endpoint to view that side. Click the center to frame the active object. Use the toolbar Home button or `Home` to reset to Blender Front (camera on −Y). |

Selection modes are switched with the **Vertex / Edge / Face** control at the top-left of the viewport. The Scene outliner selects the active object; picking always edits that object.
