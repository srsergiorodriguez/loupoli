# Animation workspace

**Status:** Implemented. The Animation workspace has transform, shape-weight, mesh-motion, keyed deformation, texture, camera, and light tracks; keyframe insertion/deletion; linear/step interpolation; grouped scrubbable timeline; procedural modulators; and explicit scheduler-driven playback. Camera-targeted modulation is edited in Render → Camera animation.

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
  }[];
}
```

- The project stores FPS, start/end frames, and tracks.
- Keys store complete transform values.
- A keyed deformation track stores one axis plus complete `{ twist, stretch, bend, taper }` values per key. It is evaluated after shape keys and Mesh motion and applied to the evaluated mesh, including modifier output.
- The rest transform remains on the scene node/group.
- Playback applies a temporary **preview pose** through the renderer; it does not mutate or journal the rest transform.
- Key edits use one undoable `SetAnimationCommand` snapshot.
- Animation persists in `.lpoli` and participates in autosave recovery.

## Workspace

The `Animate` workspace is a 3D workspace with a bottom timeline.

![Animation workspace](media/animation-workspace.png)

- Scene outliner remains available for target selection.
- Inspector sections are ordered **Scene**, **Clip**, **Object animation**, **Track / key**, **Modulators**, **Transform**, and **Selection**. Animate does not expose Mesh, Modifiers, or PS1 look, and it does not show the ActionDock. Shape keys are authored in Animate only and live inside **Object animation**.
- **Clip** owns the active clip name, FPS, start/end frame, loop, default interpolation, clip actions, and audio import/replace/mute/remove. **Object animation** owns Mesh motion, keyed Deformation, Texture, and Shape keys. **Track / key** owns Key at playhead, selected-key interpolation, and Delete track for the lane selected in the timeline. **Modulators** owns object-targeted modulators. Camera-targeted modulators live in Render → Camera animation. Track / key is available in Animate, Render, and Light, so pending camera/light lanes can be keyed where they are authored.
- Animate always shows the timeline. Light and Render reset it to hidden on every entry; the top-bar **Timeline** toggle is the only way to reveal it, even when the scene or camera has animation. On compact layouts the Inspector stacks above the timeline instead of covering it.
- Timeline:
  - Play/pause and rewind
  - Scrubbable ruler and playhead
  - Resizable height; collapsed transport state
  - Grouped, collapsible Transforms, Shape keys, Mesh motion, Deformation, Texture, Cameras, Lights, Modulators, and Audio lanes
  - Keyed lanes / All lanes filter
  - Tracks and draggable key diamonds
  - Current frame, FPS, current time, and total clip duration
  - Adaptive ruler ticks
  - Minus/Fit/plus zoom; Ctrl/Cmd+wheel zooms and wheel over the lane list scrolls grouped tracks
  - Key actions menu for copy/paste/delete
- The timeline sits above the status bar and uses the full width because Animate has no ActionDock. It shows keyed/active lanes by default, with All lanes revealing empty pending tracks. Select a lane to target Track / key, then use Key at playhead there for the first key or another key. Render and Light reveal the same Track / key section for their pending camera/light lanes. Selecting a diamond updates Track / key for interpolation. Diamonds can be dragged horizontally, snap to integer frames, and commit one undo step. Ruler ticks adapt to the visible range. Key insertion rounds to the exact frame. Transform edits show from the current animated pose; an existing key at the current frame updates automatically, while an unkeyed frame requires Key at playhead.
- Clip Inspector:
  - Clip name and New/Duplicate/Delete actions
  - FPS, start/end frame
  - Loop toggle
  - Default interpolation for new keys
  - Audio add/replace, mute, and remove
- Track / key Inspector:
  - Selected lane name/kind and key count
  - Key at playhead
  - Selected key frame and interpolation
  - Delete track
  - Edit in Render for camera tracks
- Object animation Inspector:
  - Mesh motion: Edit mesh pose, Finish/Cancel, key count
  - Deformation: Axis, Twist, Stretch, Bend, Taper, preview, Key deformation, key count
  - Texture: texture track and Key current
  - Shape keys: add/select/rename/weight/visibility/reorder, Edit target, Capture current mesh, Key weight, Delete
  - Shape-weight key deletion and interpolation use Track / key
- Modulators Inspector:
  - Object-targeted LFO, noise, and audio-envelope modulators
  - Add, target, property, axis, amplitude, offset, and remove controls
- Render → Camera animation Inspector:
  - Camera-targeted LFO, noise, audio-envelope, and camera-orbit modulators
  - Orbit pivot (Vector3), radius, height, angular rate, and phase
  - Orbit ring, pivot marker, and radial stem in the Render viewport
  - Show timeline for scrubbing and playback
- Render/Light → Track / key:
  - Key at playhead for the selected camera/light lane
  - Selected-key interpolation and Delete track
  - Pending camera/light lanes are selectable in the shared timeline

## Playback rules

- A requestAnimationFrame loop runs **only while playing**.
- Pausing cancels the loop; idle remains zero frames.
- Scrubbing evaluates the pose immediately.
- Leaving the Animation workspace pauses playback; the preview pose is cleared except when moving into Render, where the current frame remains renderable.

## Current limitations

- Material tracks are not implemented.
- Keys are complete transforms; per-channel keying comes later.
- Keyed deformation is included in the viewport, stills, frame sequences, video, and OBJ frame export. GLB export does not yet bake it into morph targets or glTF animation, so GLB keeps the rest mesh for keyed deformation.
