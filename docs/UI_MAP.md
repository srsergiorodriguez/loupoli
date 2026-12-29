# loupoli UI map

This is the authoritative map of the application shell. New controls must be assigned to one of these regions before implementation.

## Contents

- [Shell regions](#shell-regions)
- [Subregions](#subregions)
- [Inspector section sets](#inspector-section-sets)
- [Ownership rules](#ownership-rules)
- [Active editor](#active-editor)
- [Implemented workspaces](#implemented-workspaces)

## Shell regions

| Region | Responsibility | Owns |
| --- | --- | --- |
| **Application Bar** | Identity, project file state, global document actions | Brand, project name, save state, new/open/save, Import / Export, undo, redo, Settings & information, Panes menu |
| **Workspace Tabs** | Switch the working context | Model, UV, Paint, Light, Animate, Render |
| **Tool Rail** | Active-pointer tools shared across editors | Select, Lasso, Move, Rotate, Scale |
| **Selection Bar** | Element mode and selection combination | 3D: Vertex/Edge/Face; UV: Vertex/Edge/Face/Island; Paint: Face/Island/Rectangle/Lasso; Loop (3D Edge only), All, None, Multi |
| **Viewport Stage** | 3D editing surface plus its overlays | Viewport context strip, compact Selection Bar, icon-only Shading Bar, bottom-right View Gizmo, lasso, transform/action HUD, Action Dock; Light workspace adds selectable/draggable light markers and arrow-tip direction handles |
| **PaneHost** | Workspace-owned auxiliary pane | 44 px edge divider, resizable width, hide/restore, and maximize/restore; used by UV, Paint, and Render preview |
| **PaneFrame** | Shared pane interior | PaneHeader, optional PaneToolbar, flexible body, optional footer; used by UV, Paint, and Render preview |
| **UV Editor** | UV chart-editing surface inside PaneHost | UV Toolbar, UV Canvas, UV Footer |
| **Paint Editor** | Texture-space painting surface inside PaneHost | Paint header, paint-tool toolbar including Clone stamp, texture canvas with clone-source and selection overlays plus optional read-only UV overlay, read-only selection-status footer; image placement swaps in its contextual footer |
| **Render Preview** | Always-open live output inside PaneHost | Dimensions/upscale/frame header, play/pause, live canvas; camera and scene edits refresh it |
| **Inspector** | Properties of the active object/selection/context | Capability-filtered Inspector Sections, ordered per workspace |
| **Action Dock** | Four primary one-shot topology actions, Model only | Extrude, Inset, Bevel, Loop Cut. Secondary topology actions and bevel parameters live in Inspector → Topology. No UV action dock. |
| **Status Bar** | Persistent status | Context hint, mesh counts (or rig clip/source summary), snap state, and the Snap popover for master snapping, grid step, geometry toggle, and geometry target; no renderer internals |
| **Job Strip** | Active long operation | Top-center progress, completed/total, percent, and Cancel for frame, video, atlas, and lighting-bake jobs |
| **Settings & Information** | Full-space application modal | **General** (display units, background autosave, paint edge bleed, session summary), **Guide** (workspace documentation and shortcuts), **Licenses** (source, sample assets, and dependencies), **About** (version/author/attribution) |
| **Notifications** | Operation feedback | Bottom-center toast stack: transient results auto-dismiss after 4.2 s (errors 7 s), plus dismissible persistent project errors. Recovery uses the separate actionable top banner. |

## Subregions

- **Viewport context strip** — object/group name, element mode, active-editor marker. Its left inset follows Tool Rail visibility; Paint, Light, and Render start at the pane inset when the rail is hidden.
- **Shading Bar** — icon-only Wireframe, Solid, Texture, Texture + Wire, Lit, below the Selection Bar. Workspace defaults: Model Texture + Wire; UV/Paint Texture; Light/Animate/Render Lit. Manual choices persist per workspace for the session.
- **Seam overlay** — 3D seams appear only in the UV workspace; the UV canvas always shows seams.
- **PaneHeader** — one 44 px title row with active dot, detail, meta, optional pane actions, and shared hide/maximize controls.
- **PaneToolbar** — optional second row for pane-specific commands, such as UV operations.
- **View Actions** — Frame, Home, whole-cube orthographic / camera-perspective toggle, and Annotate in a 2×2 grid left of the View Gizmo.
- **Snap Popover** — status-bar anchored dialog with master Snapping, Geometry, target kind (Auto/Vertex/Edge/Midpoint/Face center), world grid step, UV, rotation, and scale steps.
- **Snap Marker** — transient lime point at the active geometry target during object, element, and vertex moves; hidden in clean renders.
- **View Gizmo** — signed axis endpoints and center frame.
- **UV Toolbar** — UV-only operations: U/V locks, Sync 3D, Pin, Unpin, Unwrap selected/all, Project from view, Stack, Mirror stack, pixel grid, Fit, Clamp.
- **UV Canvas** — charts, texture, picking, lasso, paint, and the 2D U/V transform gizmo with a center uniform-scale circle and rotation ring.
- **UV Footer** — exact UV values and transform hints.
- **Paint Toolbar** — drawing tools only: Brush, Eraser, Clone stamp, Line, Rectangle, Ellipse, Gradient, Fill, plus quick brush/texture controls. Its Size readout is a horizontally scrubbable chip. The tool strip scrolls horizontally when the pane is too narrow for every 44 px target.
- **Paint Canvas** — composited texture, projected-brush footprint, clone-source marker, exact paint-selection overlay, optional UV wireframe, lasso/rectangle preview, and image placement.
- **Rigged asset** — a render-only imported GLB skinned object. It appears in Scene with a **Rig** badge, is selectable and transformable as a whole, and opens a compact Object block for clip binding, material policy, and optional texture override. It has no Topology, Mesh, Selection, UV, Paint, Brush, Texture, or modifier sections. The Timeline drives its bound glTF clip; the status bar reports its clip count and source size instead of proxy mesh counts.
- **Paint Footer** — read-only paint-selection mode/face/UV-area status. Selection operations are not duplicated here.
- **Inspector Section** — one collapsible disclosure with a title, optional meta, and body. Visibility and order come from the shared workspace capability policy and section registry, never from per-section workspace checks.

### Inspector section sets

- **Model:** Scene → Object → Transform → Selection → Topology → Mesh → Modifiers. For a rigged asset, Scene → Object → Transform (the rig block replaces editable mesh sections). Scene owns creation and the outliner (with Multi-object selection); creation's Add button opens a non-modal floating Add primitive panel with kind, initialization parameters, descriptions, and Frame preview. The panel updates a transient preview object at the world origin in the live, still-interactive viewport; the preview is outside the document, outliner, history, and autosave. Object owns the selected item identity, reference settings, Duplicate, the Object… menu (linked copy, make unique, scatter, grouping/instancing, join, merge textures), and Delete. Instance groups show a stack glyph and `Instance · source`; source-linked children are not duplicated in the outliner. Transform includes read-only Dimensions, Apply transforms, Set origin, element Pivot modes (Median, Object, Custom), and proportional editing (Radius, Falloff, Connected only). A scrub-chip Radius readout sits in the viewport top HUD while a proportional element selection is active. Selection is status and single-vertex position only. Topology owns Fill, Grid Fill, Tri Fill, Bridge, Loop Slide, Subdivide, Dissolve, Merge, bevel Segments/Profile parameters, and Delete elements. The Action Dock owns only Extrude, Inset, Bevel, and Loop Cut. The domain badge makes the editable-cage/evaluated split explicit for every workspace. The viewport HUD carries Frame, Home, a whole-cube/camera projection toggle, and Annotate. When the active object has an enabled Subdivision, the viewport context shows an editing-domain badge: **Cage** or **Result** in Model, **Cage UVs** in UV, **Result paint** in Paint, **Cage anim** in Animate, and **Result** in Light/Render. The Tool Rail carries Select, Lasso, and move/rotate/scale. Mesh includes topology statistics, Two-sided, and Smooth shading. Modifiers includes Mirror, Grid Array, Radial Array, Solidify, Deform, Noise Displace with Evolution, Wave, Weld, Subdivision (Levels 1–2 with pre-subdivision cage, ghost preview, and Show shaded result), Outline, and Apply geometry. PS1 look controls live in Render.
- **UV:** Scene → Object → Selection → Pixel art. Selection remains for 3D edge selection and seam visualization. The viewport Action Dock stays visible with a 2×2 seam grid: Seam, Boundary, By angle…, and Unseam all. Seam marking is not a UV-pane action. 3D editing sections are hidden.
- **Paint:** Scene → Object → Selection → Brush → Texture. Selection shows the face/UV-area summary plus Invert selection and Frame selection; selection modes and combination stay in the Selection Bar. The compact Brush section contains tool mode, the brush preset, and Size/Opacity/Hardness/Smoothing; advanced character controls, a preloaded S test pad, and the brush library live in Brush Studio. Brackets adjust size (hold to accelerate) and Shift+Brackets adjust hardness while the Paint canvas is focused; the toolbar Size chip scrubs horizontally and a transient reading confirms keyboard changes. With Apple Pencil hover, two-finger pinch adjusts brush size instead of zooming. Clone source status and Clear source appear in its Mode group when Clone stamp is active. Brush and Texture remain adjacent.
- **Light:** Scene → Object → Lighting → Environment → Keying. Mesh editing and selection chrome are hidden; Scene remains for choosing the bake target. Environment is shared with Render and owns the document background and fog.
- **Render:** Scene → Object → Environment → Camera → Camera animation → Keying → Render effects → Render. Mesh editing and selection chrome are hidden; the active camera and output settings drive the clean render; Output kind offers Still PNG, PNG frame sequence, Animated GIF, and available WebM/MP4 video. Scene lists only mesh objects/groups; cameras and lights live in their own lists. **Through** hides camera handles; **Exit**, or orbit/pan/zoom, returns to free editing. Camera projection is Perspective or Orthographic (orthographic cameras use a world-unit View height); **Render view** (stills) and **Render view frames** (sequences) render the current viewport framing and projection without changing the saved camera. Environment holds the document background (Solid, Gradient, or Skybox with Clear day, Golden hour, Dusk, Night, Overcast, and Custom styles) and scene fog; Camera animation owns camera-targeted modulators, including orbit; Render effects is the project-wide material/post stack; PS1 is a preset.
- **Animate:** Scene → Object → Clip → Playback → Keying → Transform → Shape keys → Mesh motion → Deformation → Texture animation → Modulators → Selection. Clip owns the active clip, range, actions, and audio. Playback owns project FPS, new-key interpolation, and loop playback. Keying is the selected-lane and key context with Auto-key, a checked Position/Rotation/Scale keying set, Key at playhead, Delete key, interpolation, and Delete track. Transform owns the single direct transform Key/Update key control and current-key channel state. Channel sections own shape keys, Mesh motion, Deformation, and texture animation separately and start collapsed. Modulators own object-targeted modulators plus modifier-field and shape-key-weight targets selected from the same target list; their cards show only the properties valid for that target. Animate has no Mesh, Modifiers, PS1 look, or ActionDock. Model also exposes Add Reference image in Scene and the Annotate view button.
- **Import / Export:** Add reference image, Import OBJ/GLB, Import rigged GLB, Import scene recipe, Export OBJ…, Export OBJ frames…, Export GLB…, and Export scene recipe…. Version 1 scene recipes append native editable objects as one undo step; version 2 recipes replace the scene with editable meshes, embedded textures, groups, cameras, lights, and Environment. Import scene recipe accepts both versions; Export scene recipe writes version 2. OBJ import opens a source-unit confirmation. OBJ and GLB share an export dialog for source, textures/atlas, OBJ axis/units/scale, and GLB animation/camera/light options. GLB is always meters; OBJ defaults to meters. OBJ frames use a focused dialog for source, units, clip, frame mode/range/step, texture inclusion, and atlas unification. Reference images are saved project objects with opacity/in-front controls; annotation strokes are world-space and have an Annotate HUD with Undo/Clear/Done in every 3D workspace. GLB import appends cameras, lights, and any animation clips, selects the first imported clip, and creates the first imported camera/light as active; GLB export includes object, shape-weight, Mesh Motion, camera, and light clips, plus scene cameras and punctual lights.
- **Timeline:** always visible in Animate; available in Render and Light through the top-bar Timeline toggle, hidden by default. It is a resizable bottom surface with a drag handle and compact clip switcher. Tracks are grouped into collapsible Transforms, Shape keys, Mesh motion, Deformation, Texture, Cameras, Lights, Modulators, and Audio sections; keyed/active lanes show by default, with an All lanes option. Selecting a lane opens Keying in the Inspector, including camera and light lanes in Render and Light. The timeline owns key insertion, auto-key indication, previous/next frame and keyframe, editable current frame, FPS/current/total seconds readout, transport, playhead, zoom/fit, grouped lanes with type icons, key selection and diamond dragging, key clip/paste/delete through the key-action menu, audio waveform, and camera playhead/sync. On compact layouts the Inspector sheet stacks above the timeline instead of covering it.
- **Project import/export:** the Application Bar’s labeled **Import / Export** menu carries import options first, a separator, then export options. Internal scene units are always meters. The primitive selector remains below the object list because new objects append there. Display units now live in **Settings & information → General**.
- **Tooltip** — command label plus shortcut, from the command registry.

## Ownership rules

1. A cross-editor action lives in shared chrome.
2. A UV-only action lives in the UV Editor.
3. The Inspector never owns global tool state.
The Viewport Stage owns overlays so they adapt to the visible 3D rectangle, not the window.
4. The Selection Bar owns every selection mode and combination modifier; Paint rectangle/lasso are selection modes, not Paint toolbar drawing tools. Paint selection operations live in the Selection Inspector, and the Paint footer is a read-only status surface.
5. The Tool Rail owns pointer tools, not selection combination.
6. The Action Dock owns exactly four primary one-shot topology commands in Model. Secondary topology commands live in Inspector → Topology. In UV the same dock becomes a 2×2 seam dock (Seam, Boundary, By angle…, Unseam all) that stays visible while a mesh is active.
7. The Application Bar owns document-level actions only: New Project, open/save, and project import/export including OBJ/GLB export dialogs.
8. A workspace owns its PaneHost placement; UV, Paint, and Render preview share the side-by-side pane host, resizable divider, hide/restore control, and maximize/restore control. A hidden pane leaves the 3D stage full-width and is restored from the Panes menu; a maximized pane replaces the 3D viewport and Inspector but keeps the Application Bar and Status Bar. The same hide contract applies to the Inspector.

## Active editor

- The active editor is the pane last clicked by the user.
- `activeEditor` is `3d` or `uv`.
- Clicking a canvas or its View Gizmo activates that editor.
- Clicking shared chrome or the Inspector does not change the active editor.
- Switching workspace sets the active editor: Model/Light/Animate/Render → 3D; UV/Paint → UV (Paint's active editor owns the texture selection).
- Island mode, Paint selection modes, All, None, Multi, and context transforms target the active editor.
- The active editor is shown with a lime dot and title accent, never a full border.

## Implemented workspaces

Workspace ids:

- `model`
- `uv`
- `paint`
- `light`
- `animation`
- `render`

Export is a focused dialog from the Import / Export menu, not a seventh workspace; it reuses the active-editor, Inspector Section, command, and shortcut contracts. Add a future workspace only when it needs its own persistent editing surface.
