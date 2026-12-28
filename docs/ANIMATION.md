# Animation workspace

**Status:** Implemented. The Animation workspace has transform, shape-weight, mesh-motion, keyed deformation, texture, camera, and light tracks; keyframe insertion/deletion; linear/step interpolation; grouped scrubbable timeline; procedural modulators, including modifier-field and shape-key-weight geometry modulation; and explicit scheduler-driven playback. Camera-targeted modulation is edited in Render → Camera animation.

## Model

Animation is document data:

```ts
interface AnimationTrack {
  id: string;
  targetId: string;
  targetKind: 'node' | 'group';
  keyframes: {
    frame: number;
    transform: NodeTransform;
    interpolation: 'step' | 'linear';
    // Optional for older files; omitted means all three channels.
    channels?: ('position' | 'rotation' | 'scale')[];
  }[];
}
```

- The project stores FPS, start/end frames, and tracks.
- Keys store complete transform values plus the channels they own. Position, rotation, and scale are evaluated independently; a channel with no keys falls back to the rest transform.
- The session **Keying set** chooses which channels explicit keying and Auto-key write. Keys at the same frame merge their channel ownership.
- A keyed deformation track stores one axis plus complete `{ twist, stretch, bend, taper }` values per key. It is evaluated after shape keys and Mesh motion and applied to the evaluated mesh, including modifier output.
- The rest transform remains on the scene node/group.
- Playback applies a temporary **preview pose** through the renderer; it does not mutate or journal the rest transform.
- Key edits use one undoable `SetAnimationCommand` snapshot.
- Animation persists in `.lpoli` and participates in autosave recovery.

## Workspace

The `Animate` workspace is a 3D workspace with a bottom timeline.

- Scene outliner remains available for target selection.
- Inspector sections are ordered **Scene**, **Object**, **Clip**, **Playback**, **Keying**, **Transform**, **Shape keys**, **Mesh motion**, **Deformation**, **Texture animation**, **Modulators**, and **Selection**. Animate does not expose Mesh, Modifiers, or PS1 look, and it does not show the ActionDock. Channel sections are collapsed by default so the keying surface stays near the top of the Inspector.
- **Clip** owns the active clip name, actions, start/end frame, and audio. Project timing is not clip data: **Playback** owns project FPS, the interpolation used for new keys, loop playback, and playback preferences.
- **Keying** is the selected-lane and key context. It exposes Auto-key, the transform-channel keying set, Key at playhead, Delete key, selected-key interpolation, and Delete track. Without a selected lane it points to the Transform section's direct key control. A stale lane is cleared when the active target changes.
- **Transform** exposes Key transform and Delete key beside the transform values, with the current key state and channel coverage for the playhead. It writes the active keying-set channels. Modeling-only Apply transforms and Set origin controls stay in Model.
- **Mesh motion** and **Shape keys** pose editing use the same element transforms, including a session-only node-local **Custom** Transform pivot. Select one joint vertex and use **From selection**, then rotate or scale the limb. The pivot persists while editing across frames, is not saved in `.lpoli`, and does not affect the object origin or Mirror modifier.
- **Transform → Proportional** also applies to Shape key and Mesh motion pose edits. Selected vertices move fully and nearby unselected vertices follow at the chosen falloff weight; the affected vertices stay unselected. A thick radius ring stays visible whenever proportional editing is on for the current selection.
- **Shape keys**, **Mesh motion**, **Deformation**, and **Texture animation** are separate channel sections with their own key counts and key actions. Shape-weight key editing and interpolation use Keying.
- **Modulators** owns object-targeted modulators and geometry-field modulators. Camera-targeted modulators live in Render → Camera animation. The target list includes **Modifier** and **Shape key** entries; each field is evaluated as an ephemeral per-frame value on top of its base modifier or weight. Supported fields include Noise Displace Strength/Frequency/Evolution, Deform Amount, Solidify/Outline thickness, Wave Amplitude/Wavelength/Speed/Phase/Root falloff, and Shape key Weight. Modifier evaluation stays in stack order; Wave Speed also uses the playhead time directly, so a Wave animates without a modulator.
- Keying is available in Animate, Render, and Light so pending camera and light lanes can be keyed where they are authored.
- Animate always shows the timeline. Light and Render reset it to hidden on every entry; the top-bar **Timeline** toggle is the only way to reveal it, even when the scene or camera has animation. On compact layouts the Inspector stacks above the timeline instead of covering it.
- Timeline:
  - Play/pause, rewind, previous/next frame, and previous/next keyframe
  - Editable current-frame field; scrubbable ruler and playhead
  - **Key** inserts the current pose on the selected lane
  - Auto-key indicator and toggle
  - Resizable height; collapsed transport state
  - Grouped, collapsible Transforms, Shape keys, Mesh motion, Deformation, Texture, Cameras, Lights, Modulators, and Audio lanes
  - Keyed lanes / All lanes filter
  - Tracks and draggable key diamonds with type icons
  - Current frame, FPS, current time, and total clip duration
  - Adaptive ruler ticks
  - Minus/Fit/plus zoom; Ctrl/Cmd+wheel zooms and wheel over the lane list scrolls grouped tracks
  - Key actions menu for copy/paste/delete
- The timeline sits above the status bar and uses the full width because Animate has no ActionDock. It shows keyed/active lanes by default, with All lanes revealing empty pending tracks. Select a lane to target Keying, then use Key or Key at playhead for the first key or another key. Render and Light reveal the same Keying section for their pending camera/light lanes. Diamonds can be dragged horizontally, snap to integer frames, and commit one undo step. Ruler ticks adapt to the visible range. Key insertion rounds to the exact frame.
- **Auto-key** is session-only and off by default. When on, transform edits in Animate and camera/light edits in Render/Light create or update a key at the playhead using the active Keying set; camera and light keys remain whole poses. When off, edits update only a key that already exists at the playhead. Shape weights, deformation, and texture changes always use their explicit key actions.
- **Clip Inspector**:
  - Clip name and New/Duplicate/Delete actions
  - Start/end frame
  - Audio add/replace, mute, and remove
- **Playback Inspector**:
  - Project FPS, used by every clip
  - New-key interpolation
  - Loop playback (session preference)
- **Keying Inspector**:
  - Auto-key toggle
  - Keying set: Position, Rotation, and Scale channel toggles for transform keys
  - Selected lane name/kind, key count, and selected-key channel coverage
  - Key at playhead and Delete key
  - Selected key frame and interpolation
  - Delete track
  - Edit in Render for camera tracks
- **Channel Inspector**:
  - Mesh motion: Edit mesh pose, Finish/Cancel, key count
  - Deformation: Axis, Twist, Stretch, Bend, Taper, preview, Key deformation, key count
  - Texture animation: texture assignment, Key texture/Update texture key, key count
  - Shape keys: add/select/rename/weight/visibility/reorder, Edit target, Capture current mesh, Key weight, Delete
- Imported render-only rigs keep Clip and Playback, can key their object transform through Keying/Transform, and do not expose editable glTF bone channels. The imported glTF clip remains driven by the clip binding.

## Playback rules

- A requestAnimationFrame loop runs **only while playing**.
- Pausing cancels the loop; idle remains zero frames.
- Scrubbing evaluates the pose immediately.
- Leaving the Animation workspace pauses playback; the preview pose is cleared except when moving into Render, where the current frame remains renderable.

## Current limitations

- Material tracks are not implemented.
- Transform keys support independent Position, Rotation, and Scale channels. Other track types remain whole-value tracks. Auto-key applies to transforms, cameras, and lights only.
- Keyed deformation is included in the viewport, stills, frame sequences, video, and OBJ frame export. GLB export does not yet bake it into morph targets or glTF animation, so GLB keeps the rest mesh for keyed deformation.
- Geometry-field and shape-weight modulators are ephemeral evaluation overrides: editing them is undoable in the document, but playback does not write the overridden values. GLB export does not yet sample procedural modifier geometry or shape-weight modulator output; use the viewport, stills, video, or OBJ frame export for those.
