# loupoli UI rules

These are implementation constraints, not style suggestions. A change that violates them is incomplete.

**Related:** [Docs index](./README.md) · [UI map](./UI_MAP.md) · [Design system](./DESIGN_SYSTEM.md) · [Root README](../README.md)

## Contents

1. [One action, one home](#1-one-action-one-home)
2. [Context is explicit](#2-context-is-explicit)
2a. [Render-only rigged assets](#2a-render-only-rigged-assets)
3. [Selection combination is one model](#3-selection-combination-is-one-model)
3a. [Editing domain](#3a-editing-domain)
3b. [Inspector copy](#3b-inspector-copy)
4. [One disclosure](#4-one-disclosure)
5. [One numeric control](#5-one-numeric-control)
6. [One tooltip and shortcut source](#6-one-tooltip-and-shortcut-source)
7. [Shortcut rules](#7-shortcut-rules)
8. [Icon and text matrix](#8-icon-and-text-matrix)
9. [Shared UI contracts](#9-shared-ui-contracts)
10. [Touch and pointer parity](#10-touch-and-pointer-parity)
11. [Command and shortcut registry](#11-command-and-shortcut-registry)
12. [New-control checklist](#12-new-control-checklist)
13. [Layout, camera, and resize](#13-layout-camera-and-resize)
14. [UV interaction](#14-uv-interaction)

## 1. One action, one home

Every command has exactly one visible home. Contextual behavior changes the target, not the location of the control.

- Selection modes and combination: Selection Bar.
- Pointer tools: Tool Rail. In Model, ActionDock contains exactly four primary topology commands: Extrude, Inset, Bevel, Loop Cut; in UV it becomes an always-available 2×2 seam dock (Seam, Boundary, By angle…, Unseam all) while a mesh is active.
- Paint uses a fixed two-row toolbar: icon tool strip, then brush preview/quick controls. The Paint toolbar contains drawing tools only, including Clone stamp. Face, Island, Rectangle, and Lasso are selection modes owned by the Selection Bar, never paint-tool buttons. The compact Brush Inspector owns tool mode, the brush preset, and Size, Opacity, Hardness, and Smoothing. Advanced brush character controls live in the Brush Studio modal, which also owns the brush library and test pad; the Clone Stamp source status/Clear source action stays in the compact Brush Inspector. Clone source is never a Paint-toolbar or footer action. Tool changes must not resize the canvas.
- Inspector sections are filtered and ordered by the shared workspace capability policy. Never hardcode workspace checks inside a section; require a capability and let the Inspector shell order the visible sections. Hidden sections keep their open state.
- Edge-loop selection is a sticky toggle shown only in 3D Edge mode; it expands an edge pick through the connected quad loop, following an open boundary and stopping at poles or non-quad junctions.
- UV layout and transform operations: UV Toolbar. Seam authoring: ActionDock.
- Document actions: Application Bar, including project import/export.
- Primary topology one-shots: Action Dock in Model. Secondary topology commands and bevel parameters live in the Selection Inspector’s **Topology** section. In UV the same viewport Action Dock hosts the four seam actions and stays visible while a mesh is active; the UV pane never owns a seam-marking command. UV owns seam visualization and UV editing only.

Do not add a duplicate button to a pane because it is convenient. Shared primitives (`InspectorSection`, `SegmentedControl`, `NumberField`, `Vector3Field`, `ToolButton`, `IconButton`) cover repeated structures.

## 2. Context is explicit
## 2a. Render-only rigged assets

A rigged GLB is one whole scene object, never a DCEL mesh in disguise.

- Import through **Import rigged GLB…**; a normal GLB import that contains a skin must fail with a pointer to this command.
- The outliner row uses the **Rig** kind and a lock glyph. Viewport clicks select the whole rig; object gizmos and numeric transforms edit the whole object.
- The Object section owns the clip binding for the current project clip, the material policy, and the optional project texture. It has no bone, skin-weight, topology, UV, paint, mesh, modifier, or shape-key controls.
- The Inspector hides Selection, Topology, Mesh, Modifiers, UV, Paint, Brush, Pixel art, and Texture sections for an active rig. UV and Paint workspace entry refuses a rig and names the reason.
- The renderer owns the skinned hierarchy, mixer, clip time, material adapter, and selection bounds. The hidden DCEL proxy exists only for scene bounds, transforms, and command compatibility.
- The status bar replaces mesh counts with the rig clip count and source size.
- Rigged assets are excluded from mesh joins, atlas merges, bakes, and OBJ/GLB model export. They remain in render stills, frames, video, and ray-traced shadow casting.
- Persist the source GLB bytes and clip bindings in `.lpoli`; never serialize Three.js objects or base64.


`activeEditor` is the pane last clicked. Shared commands target it. The active pane gets a lime dot and title accent; no full-pane border.

## 3. Selection combination is one model

Keyed deformation is a per-object animation track with Twist, Stretch, Bend, and Taper. It previews on the evaluated mesh, stores all four values in one key, and uses the same interpolation/track selection rules as other animation lanes. The timeline readout always includes total clip duration in seconds.

Scene fog is an Environment property, not an ordered Render effect: it applies to the interactive viewport and final output, and ray-traced finals composite it once after all light passes. Rain and Snow are deterministic post effects at virtual resolution.

Camera-targeted modulators, including camera orbit, belong in Render → Camera animation because camera framing and the Render preview are the relevant visual context. Object-targeted modulators belong in Animate → Modulators. The shared timeline must not own semantic property forms; it selects lanes and keys for contextual Inspector editing.

Replace / Multi are mutually exclusive, sticky modes in the Selection Bar. Replace replaces the current set; Multi toggles individual picks (whole edge loops where Loop is active) and works with Shift/Cmd as a temporary toggle. An empty click clears the set in both modes; None / Alt+A is the explicit clear command. They apply to clicks and lasso in both editors. UV must not own a second combination control.

Clone Stamp samples the active texture layer, not the flattened composite. Its source marker is read-only in the Paint pane; the source status and Clear source action live in the Brush Inspector's compact Mode group. The first click/tap sets a source, subsequent strokes clone, and the texture pane's Alt-click resets it. Clone offset is fixed for a stroke and every clone dab obeys the active paint selection.

Paint selection is a session-only texture-space mask built inside the active object's UV coverage. Every paint tool uses the configured edge bleed (Settings & information → General) after selection clipping: covered UV-edge pixels refresh empty gutter on every commit, never across a selection edge or over a covered texel of another UV island bound to the shared texture. Face, Island, Rectangle, and Lasso are Selection Bar modes; Rectangle/Lasso work in the texture or as face-level projected selections on the 3D model, and are never duplicated in the Paint toolbar. Paint tools are clipped to the mask, the Paint pane shows the exact area, and the 3D view highlights faces touched by it. Selection mode and paint tool are separate state: choosing a paint tool leaves the selection visible, while a selection mode temporarily owns primary drags. Use All, None, and Multi in the Selection Bar, and Invert selection / Frame selection in the Selection Inspector. The Paint selection footer is read-only status and must not accumulate selection action buttons; image placement keeps its own contextual footer. Paint selection never enters `.lpoli`, autosave, or undo history, and must be discarded when the object or texture changes.

## 3a. Editing domain

A Subdivision modifier has two domains: the editable cage and the evaluated result. In Model the cage is the geometry-modifier stack evaluated up to the first enabled Subdivision, so Mirror/Array copies preceding Subdivision remain part of the selectable cage and generated copies map back to their source base elements; the final subdivided result stays non-pickable. When the active object has one, the viewport context must show a domain badge: **Cage** or **Result** in Model, **Cage UVs** in UV, **Result paint** in Paint, **Cage anim** in Animate, and **Result** in Light/Render. The badge is informational, not a toggle; switching edit domain would require applying topology and must not be implied by a dead control. Paint paints the evaluated surface but still uses cage UVs and cage-face selection masks; animation and shape keys target the base cage. The badge title must state that relationship in one sentence.

## 3b. Inspector copy

Section titles, control labels, and action labels state **what** a control does; hints state only consequences, constraints, or unusual state. Do not repeat instructions that the control row already makes obvious. Keep each hint to one sentence where possible, and prefer a meta count or compact note over a paragraph. The Inspector is a control surface, not documentation; longer explanations belong in the Guide.

## 4. One disclosure

Every Inspector Section uses `InspectorSection` (`<details>/<summary>`). No custom collapsible headers. First-run defaults come from the section registry: Scene, Object, Transform, Selection, Clip, Playback, Keying, Lighting, Camera, Camera animation, Render effects, Render, Brush, Pixel art, and Texture open; Environment, Topology, Mesh, Modifiers, and channel sections start closed. Persist one section-state object.

## 5. One numeric control

All editable numbers use `NumberField`; all editable vectors use `Vector3Field`. Read-only numeric text is not a field and must not look like one. Single-vertex Selection uses `Vector3Field` and commits through an undoable vertex move.

Inspector field rows share one compact rhythm:

- Section bodies and module bodies stack direct children with `--inspector-row-gap` (6 px). Section padding is `--inspector-section-pad` (12 px). Do not add per-field `margin-top`/`margin-bottom`.
- Inline fields share `--inspector-label-width` (96 px), so their controls start at one x-position regardless of label length.
- Vector cell separators are 1 px borders, not grid gaps. This keeps the three cells stable when sections remount on a workspace change.
- Vector groups are plain `role="group"` containers. Do not use `<fieldset>`/`<legend>`: WebKit adds fieldset padding and margins that survive some style resets and reappear after DOM reuse.
- Spatial vectors use three decimal places by default. Degree values use one, and counts or pixel sizes use zero.
- A vector field is one row. Its label-to-control gap is `--field-label-gap` (4 px), matching a field label above its control.
- Labels use the shared UI label style; numeric prefixes and values remain monospace.
- Nested outliner/track lists keep their own 2 px row gap. Grouped cards may keep internal gaps but must not add outer margins.
- Actions stay in compact `ActionRow` clusters with a 4 px gap. Do not add a new subtitle or card header for every button group; use the section body and existing group labels. Primary actions sit first; destructive actions sit last, end-aligned, and use `variant="danger"`.
- `ActionButton` handles icon+text actions and `IconButton` handles icon-only actions. Do not create per-section button styles; `variant="danger"` is neutral at rest and red on hover/focus.

## 6. One tooltip and shortcut source

All tooltips come from the command registry. Format: `Label — Shortcut` when a shortcut exists; otherwise `Label`. Components must not hard-code tooltip text for commands.

## 7. Shortcut rules

- One registry and one keyboard dispatcher own global, 3D, and UV shortcuts.
- Components do not install their own window key listeners for commands.
- Inputs, textareas, selects, and contenteditable suppress shortcuts centrally.
- G/R/S resolve against `activeEditor`.
- U/V are UV axis locks; X/Y/Z are 3D axis locks.
- Enter/Escape resolve against the active modal command.
- Space plays or pauses the active animation clip when a timeline context is available; inputs and editable fields keep normal text entry.

## 8. Icon and text matrix

Use the least ambiguous representation that still fits the context. Do not add text to every icon, and do not rely on icon literacy for uncommon or consequential actions.

| Tier | Use it for | Examples | Requirement |
|---|---|---|---|
| **Icon only** | Universally recognized, frequent, reversible controls in a dense tool or transport surface | Undo/redo, open/save, play/pause, zoom, visibility, view orientation | Accessible name, tooltip, focus state; long-press or first-use discovery on touch |
| **Icon + short text** | Domain actions, creation actions, expensive actions, and destructive actions | Extrude, Inset, Bevel, Loop Cut, Join, Merge textures, Apply geometry, Delete object | Visible verb label; icon is a scanning aid, not the label |
| **Text only** | Stateful choices and non-spatial modes | Replace/Multi, Linear/Step, Mute/Unmute, Local/World | The label must name the state or result, not an internal concept |
| **Mode icons** | Spatial selection granularity | Vertex, Edge, Face, Island, Paint rectangle, Paint lasso | Distinct geometric glyph; accessible name and shortcut tooltip. Paint rectangle uses the dashed-marquee glyph, not the solid drawing-rectangle glyph. |

Additional rules:

- **Never icon-only for a destructive action.** Use `DangerAction`, which requires a visible label and handles end alignment.
- If an action is destructive, expensive, asynchronous, or domain-specific, prefer icon + text even when a symbol exists.
- Element-mode buttons use distinct vertex, edge, face, and island glyphs rather than initials; All, None, Multi, and Loop stay text because they are actions/state, not selection granularity.
- A tooltip is documentation, not a label. Hover is supplemental; touch users must be able to identify the control without hover.
- Keep icon + text actions separate from adjacent icon-only actions; do not allow them to read as one composite control.
- Use a standard icon only for its established meaning. Do not reuse a visibility eye for sound, for example; audio uses `volume` / `volume-off` or a text state.
- Every icon-only control has an accessible label and a tooltip via `TooltipLayer`.


Texture asset actions use visible commands: New and Duplicate sit together; Delete texture is a separate end-aligned danger action, disabled while assigned or last. Layer-local actions (including Import image) live under Add layer. Do not use a three-dot asset menu for these actions.

Snapping is global session state. Its compact status-bar control opens a single popover for world, UV, rotation, and scale-factor steps; the Transform section must not duplicate those controls. Pointer-driven object, group, element, camera, light, UV, image-placement, and Action Dock transforms all resolve through the same session snap policy. Typed numeric values remain exact. PS1 look is a preset inside the Render effects section under Render, not a standalone Inspector section.

Project **Display units** live once in **Settings & information → General** (`m`, `cm`, `mm`). Internal geometry is always meters; all user-facing length fields, dimensions, snap labels, and action amounts convert at the presentation boundary. Import/export units are explicit and default to meters. Transform shows **Dimensions** as a read-only row; do not fake an editable size control. There is no unit toggle in the status bar, the Scene Inspector, or a pane. OBJ import asks for source units; GLB is always meters. Background autosave is also a General setting; its top-bar label remains status-only.

The Action Dock owns the four primary topology commands only: **Extrude**, **Inset**, **Bevel**, and **Loop Cut**. The Selection Inspector's **Topology** section owns the secondary commands: **Fill**, **Grid Fill**, **Tri Fill**, **Bridge**, **Loop Slide**, **Subdivide**, and **Dissolve** in Edge mode; **Merge**, **Subdivide**, and **Dissolve** in Vertex mode; **Subdivide** and **Dissolve** in Face mode. Bevel Segments/Profile are parameters under Topology, not a second Bevel command. Subdivide opens its focused cuts/smoothness dialog from Topology. Seam marking belongs to the UV viewport Action Dock for selected 3D or UV edges, not to Topology or the UV pane. Do not duplicate these commands in the Paint toolbar; Shift+F is the keyboard path for n-gon Fill.

## 9. Shared UI contracts

These are mandatory reuse rules. A new surface that duplicates one of these patterns is incomplete.

### Outliner rows

- Use `OutlinerRow` for scene objects, scene groups, cameras, lights, and texture layers.
- Drag slot is always left. Visibility is always right.
- Keep a 2 px inner gutter inside the row border; the drag handle and eye must not sit flush against it.
- Active row: accent border plus selected background.
- Additional multi-selected row: accent border only.
- Never add a separate selected-dot marker. Selection state is the row treatment, not an extra glyph.
- Hidden rows dim; dragging/drop-target rows use the shared transient states.
- A non-draggable row renders the same drag spacer as a draggable row so names align.
- Group rows use the same leading drag handle as object rows. Collapsible groups add a disclosure button immediately before visibility, matching the drag handle's 28 px desktop / 44 px touch width. Disclosure buttons expose `aria-expanded`, leave group selection untouched, and collapse only their child rows. Collapse state is a local view preference, not document, history, or autosave state.

### Naming

- Use `InlineNameField` for every editable name: scene objects, groups, cameras, lights, texture assets, and texture layers.
- Naming lives in the selected-item header, not in a one-off dialog or a differently styled boxed field.
- Enter commits, Escape restores, blur commits, and the same 64-character bound applies everywhere.
- Rename commands are undoable and journaled.

### Modal dialogs

- License and sample-asset links in About open an in-app license viewer. External URLs use the shared `ExternalLink` primitive. It opens a browser tab in web builds and delegates to the native URL opener inside Tauri, so links work in both shells.
- Use `ModalDialog` for focused options and confirmations. It owns the native `<dialog>`, title/kicker, close control, body, footer, backdrop, and Escape handling. The header and footer respect the top and bottom safe-area insets so the close control stays below iPad system chrome. Modal bodies scroll without shrinking their children; switch rows keep their full description height. Multi-column field grids use stacked labels rather than inspector-style inline labels. Use `size="full"` for reference content such as **Settings & information**; it fills the safe app area and keeps the close control in the header. Multi-section modals use the shared `TabBar` primitive, with arrow-key/Home/End navigation and roving focus; nested license detail dialogs may stack over the parent modal.
- Do not hand-roll a fixed overlay or per-feature dialog header. Feature code supplies body content and an optional action snippet. Help headings and dialog titles use sentence case; preserve acronyms such as UV, OBJ, GLB, and MTL.
- Modal confirmation actions sit last/right; the close control is icon-only and always labeled.
- Action menus inside the application bar use the same ghost trigger treatment as adjacent icon buttons. Filled menu triggers belong inside panels and forms.

### Floating panels

- Use `FloatingPanel` for non-modal contextual tools that must keep the viewport interactive, such as primitive creation with a live preview. It is portaled above the app without a scrim, has a draggable labeled header and close control, clamps to the visual viewport, and scrolls its body while the footer stays visible. Clicking the viewport does not close it; Escape closes it when focus is inside; Cancel and the primary action close it explicitly.
- Do not use `FloatingPanel` for confirmations, focused options, or anything that must block the document. Those use `ModalDialog`.
- The primitive builder's preview is viewport/renderer state, not scene state. It never enters the document, outliner, history, autosave, or exports; Cancel removes it and Add replaces it with the committed object.

### Notifications

- Use `ToastStack` for operation results: import, export, render, recovery, warnings, and project errors. Success/warning/error operation toasts auto-dismiss.
- Persistent `projectError` state renders as a dismissible error card in the same bottom-center stack. When an operation also raises an error toast, the persistent fallback is cleared so the failure is announced once.
- Recovery is the exception: it remains an actionable top banner with Recover/Discard because it requires a document decision, not a transient notification.
- Notifications sit bottom-center above the status bar and never block the inspector or viewport.
- Do not use toasts for field validation or destructive confirmation; those belong inline or in `ModalDialog`.

- Project save/open/recovery and import/export/render operations report completion or failure through the same toast path.

### Actions

- Use `ActionButton` for icon+text actions, `IconButton` for icon-only actions, and `ActionMenu` for overflow.
- Use `DangerAction` for every destructive action. It requires a visible label and renders last/end-aligned; do not hand-build destructive rows.
- Use `CreateRow` for selector + Add creation rows, with an optional trailing action snippet.
- Primitive creation uses `CreateRow` for the kind selector and opens a `FloatingPanel` from the Add action. Initialization fields and limits come from the primitive catalog; the panel updates a transient viewport preview from the same builder and temporary field values, with depth-tested shading, a faint x-ray tint, and accent edges that show through existing geometry. Do not add per-kind inline parameter rows or duplicate defaults in the panel.
- Use `CompactAction` only where a dense row genuinely owns its actions. Timeline lanes use the full row as the track selector; key and delete actions for the selected lane belong in Keying, so iPad lanes stay at 44 px instead of expanding around per-row controls.
- Model Action Dock commands must be registered in `commands.ts`; use their label, shortcut, icon, and presentation metadata for tooltips and `aria-keyshortcuts` instead of a parallel action table. Action availability and disabled reasons come from the editor snapshot, not component-local selection checks. The dock is a 2×2 grid of the four primary commands and does not repeat secondary topology actions.
- Use `ActionRow` for grouped commands. Do not create per-section action layouts or button skins.
- `ActionButton` and `IconButton` set `aria-pressed` only when `active`/`pressed` is explicitly provided; set it only for toggle actions.
- `ModalDialog` owns the footer layout: action snippets provide `ActionButton`s in secondary-to-primary order. Do not add per-dialog footer wrappers; the confirm action uses `variant="primary"` and sits last.
- Create actions sit above the outliner.
- Contextual selection actions sit below the outliner.
- Destructive actions are last and right-aligned.

| Region | Create above list | Context actions below list | Destructive |
|---|---|---|---|
| Scene | primitive select + Add + Reference; outliner multi-object toggle | — | — |
| Object | active object/group identity and source state | Duplicate + Object… menu (linked copy, make unique, scatter, grouping, instancing, join, merge textures) | Delete object, last/right |
| Texture assets | New, import/duplicate overflow | Assign/Unassign, filter, alpha | Delete texture in overflow |
| Texture layers | Add layer | selection properties | Delete layer, last/right |
| Clip | — | clip name, range, audio | — |
| Playback | — | project FPS, loop playback, new-key interpolation | — |
| Mesh motion | — | Edit mesh pose and Finish/Cancel | — |
| Texture animation | — | texture assignment + Key/Update texture key | — |
| Modulators | Add modulator | object-targeted target, property, axis, amplitude, offset | Remove modulator |
| Deformation | — | axis, twist, stretch, bend, taper, Key deformation | — |
| Camera | Add from view above list | selected camera name/position/target/FOV; compact Frame/From view/Through toggle on one row | Delete camera isolated last/right |
| Camera animation | Add modulator | camera-targeted modulators, orbit pivot/radius/height/rate/phase; Show timeline | Remove modulator |
| Keying | — | Auto-key, checked transform-channel keying set, selected-lane Key at playhead, channel coverage, and interpolation; available in Animate, Render, and Light | Delete track |
| Render effects | preset buttons + Add effect | material/post cards with enable, parameters, reorder | Remove effect |
| Render | — | output settings below header; Render action in the final row; live preview lives in the pane | — |
| Shape keys | Add shape key | selected key: name, weight, Key weight, Edit target, Capture current mesh; rows support visibility and drag reorder | Delete shape key, last/right |

- Timeline lanes own time and keys; the contextual Keying Inspector owns Key at playhead, key interpolation, channel coverage, and Delete track. Timeline lanes are full-row selectors and do not repeat compact action buttons in every lane. Diamonds can be dragged between integer frames; copy/paste/delete live in the timeline’s key-action menu or keyboard.
- Track selection is a real button in the track label. Never put `role="button"` on a row that contains buttons or other interactive controls.
- Shape-key weight keys are selected and dragged in the timeline; Keying owns interpolation and lane deletion. The Shape keys section also exposes **Key weight** to write the current weight at the playhead. Shape-key rows use the same outliner grouping, visibility, and drag-reorder behavior as scene objects and texture layers.
- A more-actions (`ActionMenu`) or overflow menu is always the last control in its action row.
- Camera and Render use `ActionRow` rather than per-section button wrappers; primary/destructive actions sit last and right. The render preview is an always-open PaneHost pane beside the camera view, built from the same PaneFrame as UV and Paint, with live output and a play/pause control.
- Timeline zoom uses minus/Fit/plus in the timeline header. Ruler ticks adapt to the visible range; Ctrl/Cmd+wheel zooms, wheel over the lane list scrolls grouped tracks, and wheel over the header pans the time axis.
- Labels name the noun: `Delete object`, `Delete layer`, `Delete texture`, `Delete shape key`, `Delete key`, `Delete elements`.
- Destructive controls are neutral at rest and use `--accent-danger` on hover/focus. Overflow destructive items follow the same neutral/red-hover rule.
- `--accent-warning` is reserved for warnings and recoverable errors; never use amber for deletion.

### Controls and rhythm

- Inputs, selects, action buttons, and outliner rows share `--control-h`: 32 px desktop, 44 px touch.
- Form rows use a 6 px gap; outliner and track-list rows use 2 px; controls inside one action row use 4 px. Inline field labels share a 96 px column.
- Inputs and selects must be the same height as adjacent controls; do not put a small input inside a tall row.
- Paint colors use `PaintColorSwatch` with a body-mounted `PaintColorPicker`. Do not add inline alpha sliders to the Paint toolbar; gradient From/To swatches stay adjacent.
- Use the shared `SliderField`, `SelectField`, `ColorField`, `InlineNameField`, and `NumberField` shapes.

### Tooltips

- Render tooltips through the body-mounted `TooltipLayer`.
- Never add pseudo-element tooltips to buttons; they clip inside transformed/overflow panels and fall behind the Inspector.
- Tooltips use `--z-toast` and must remain above the Top Bar, Inspector, and panes.
- Tooltip text and shortcut formatting come from the command registry.

## 10. Touch and pointer parity

- Every interactive target is at least 44 CSS px on touch.
- No hover-only actions.
- Hover tooltips are desktop aids; accessible labels and the Shortcuts/Help section cover iPad. The Tool Rail is icon-only at every density and width; labels remain available through accessible names and tooltips.
Use exact numeric entry alongside sliders for settings where slider resolution is insufficient, and prefer compact status/action footers over instructional prose.
- Test mouse, pen, one-finger touch, and two-finger navigation for any new gesture.

## 11. Command and shortcut registry

Every command entry defines:

- stable id;
- label;
- icon or text mode;
- scope: `global`, `3d`, `uv`, or future pane;
- primary/alternate shortcut;
- enabled predicate;
- undo behavior;
- touch-visible control location.

The command registry is the source for labels, scopes, tooltips, shortcut help, and presentation mode. The ShortcutBus is the single keyboard dispatch entry point.

## 12. New-control checklist

Before adding a control, answer all of these:

1. Which named region owns it?
2. Which command id does it invoke?
3. Does the same action already exist elsewhere?
4. Is it global, active-editor, or pane-specific?
5. Is it icon, icon + text, or text?
6. What is its shortcut, if any?
7. Is it undoable, persisted, or session-only?
8. Does it work with mouse, pen, and touch?
9. Is its target at least 44 px on touch?
10. Does its tooltip come from command metadata and render through `TooltipLayer`?
11. Does it reuse `OutlinerRow`, `InlineNameField`, `ActionButton`, `IconButton`, or `ActionMenu` where applicable?
12. Does it follow create-above / context-below / destructive-last placement?
13. Does destructive styling use `--accent-danger` rather than `--accent-warning`?

If any answer is missing, do not add the control.

## 13. Layout, camera, and resize

- Pane resize handles straddle the actual pane boundary, with a 44 px hit area centered on the visible divider.
- Resize math uses the pane boundary, not an unrelated viewport offset.
- Breakpoints are shared tokens or a small documented set; do not invent per-component breakpoints.
- A collapsed sidebar is controlled by the Application Bar toggle only. No duplicate X.
- The Application Bar identity area truncates first; workspace tabs and the right-side action cluster never shrink or overlap. About, documentation, licenses, and general settings share one **Settings & information** entry rather than separate top-bar icons.
- The viewport context strip follows Tool Rail visibility: with the rail hidden, it starts at the same left inset as the no-selection control stack.
- A docked pane keeps its right-edge inset when the desktop Inspector is collapsed; it must not sit against the window edge.
- The Viewport Stage owns HUD and lasso overlays; HUD anchors to the visible 3D rectangle, not the window.
- Transparent HUD wrappers are `pointer-events: none`; only visible controls opt back in. No invisible rectangle may block viewport picking.
- Pane dividers are constrained to the pane frame bounds and must never extend over the Application Bar or Workspace Tabs.
- The 3D seam overlay is visible only while the UV workspace is open; Model and Paint keep the model clean. The UV canvas always draws seam edges.
- UV transforms use the fitted projection cached at the start of the gesture; auto-fit is not allowed to move the view mid-transform.
- Camera pan/orbit/zoom never mutate selection. Only a no-move click/tap on empty viewport space clears it.
- A selection gesture applies its pick exactly once. Pointer-up resolves only the deferred empty-click case; it must never re-run additive selection or toggle the pick back off.
- Workspace panes use the shared PaneHost and PaneFrame; the divider hit area straddles the pane edge, and the canvas/overlay body has one positioning context.
- UV, Paint, and Render preview panes expose the same hide and maximize/restore controls in PaneHeader; the Inspector exposes the same hide control in its header. Hide leaves the 3D stage full-width and is restorable from the Application Bar's Panes menu. Maximize hides the 3D stage, Inspector, Tool Rail, timeline, and other 3D HUDs; the Application Bar and Status Bar remain. The split fraction is preserved. Escape restores the split first, changing workspace exits maximize and clears a hidden workspace pane, and the Panes menu restores the Inspector.
- New Project is a command-owned document reset and defaults to a Cube.

## 14. UV interaction

- Preserve a multi-selection on pointer-down so a drag can begin.
- Resolve a click without movement to the exact hit entity. Vertex/edge clicks must be able to reduce an All/Island selection.
- Rotate/Scale use a minimum pivot radius and sensitivity falloff.
- Shift during an active UV drag is 0.1× precision.
- A 44 px Fine toggle provides touch precision.
- Move remains direct 1:1.
