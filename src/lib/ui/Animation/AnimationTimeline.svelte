<script lang="ts">
  import Icon from '../Icons/Icon.svelte';
  import type { IconName } from '../Icons/types';
  import IconButton from '../Primitives/IconButton.svelte';
  import ActionButton from '../Primitives/ActionButton.svelte';
  import ActionMenu from '../Primitives/ActionMenu.svelte';
  import SelectField from '../Primitives/SelectField.svelte';
  import NumberField from '../Primitives/NumberField.svelte';
  import type { EditorSession } from '../../editor/EditorSession.svelte';
  import { onMount } from 'svelte';
  import { shortcutBus } from '../../input/ShortcutBus';
  import { shortcut } from '../../input/shortcuts';
  import { formatAnimationDuration } from '../../animation/formatDuration';
  import type { AnimationTrackSummary } from '../../editor/types';
  import type { AnimationModulatorSnapshot } from '../../scene/AnimationModulators';

  /** Animation transport and scrubbable keyframe lane. */
  interface Props {
    session: EditorSession;
  }

  let { session }: Props = $props();
  let timelineHost = $state<HTMLElement>();
  let scrubbing = $state(false);
  const selectedTrackId = $derived(session.selectedAnimationTrackId);
  const selectedKeys = $derived(session.selectedAnimationKeys);
  let selectionClipId = $state<string | null>(null);
  let keyDrag = $state<{
    track: AnimationTrackSummary;
    from: number;
    to: number;
    startX: number;
    pointerId: number;
    moved: boolean;
    additive: boolean;
  } | null>(null);
  let zoomStart = $state<number | null>(null);
  let zoomEnd = $state<number | null>(null);
  let showEmptyTracks = $state(false);
  let timelineHeight = $state(280);
  let explicitHeight = $state(false);
  let resizePointerId = $state<number | null>(null);
  let resizeStartY = 0;
  let resizeStartHeight = 0;
  const collapsedGroups = $state<Record<string, boolean>>({
    transform: false,
    shape: false,
    mesh: false,
    deform: false,
    texture: false,
    camera: false,
    light: false,
    modulator: false,
    audio: false
  });

  const snapshot = $derived(session.snapshot);
  function modulatorKindLabel(kind: string): string {
    return kind === 'lfo'
      ? 'LFO'
      : kind === 'noise'
        ? 'Noise'
        : kind === 'audio-envelope'
          ? 'Audio'
          : 'Orbit';
  }

  function modulatorTargetName(
    modulator: AnimationModulatorSnapshot
  ): string {
    const target = snapshot.modulatorTargets.find(
      (item) =>
        item.kind === modulator.targetKind &&
        item.targetId === modulator.targetId &&
        item.targetItemId === modulator.targetItemId
    );
    if (!target) {
      return 'Missing target';
    }
    const label = target.label
      .split(' · ')
      .slice(1)
      .join(' · ');
    const property =
      target.properties.find((item) => item.value === modulator.property)
        ?.label ?? modulator.property;
    return label ? `${label} · ${property}` : property;
  }

  const animationClips = $derived(snapshot.animationClips);
  const activeClip = $derived(
    animationClips.find((clip) => clip.id === snapshot.animationClipId) ??
      animationClips[0] ??
      null
  );
  const start = $derived(snapshot.animationStartFrame);
  const end = $derived(Math.max(start + 1, snapshot.animationEndFrame));
  const span = $derived(Math.max(1, end - start));
  const viewStart = $derived(
    zoomStart === null
      ? start
      : Math.max(start, Math.min(end - 2, Math.round(zoomStart)))
  );
  const viewEnd = $derived(
    zoomEnd === null
      ? end
      : Math.max(viewStart + 1, Math.min(end, Math.round(zoomEnd)))
  );
  const viewSpan = $derived(Math.max(1, viewEnd - viewStart));
  const durationSeconds = $derived(
    Math.max(0, (end - start) / Math.max(1, snapshot.animationFps))
  );
  const currentSeconds = $derived(
    Math.max(
      0,
      Math.min(
        durationSeconds,
        (snapshot.animationFrame - start) / Math.max(1, snapshot.animationFps)
      )
    )
  );
  const activeAudio = $derived(snapshot.activeClipAudio);
  const activeAudioAsset = $derived(
    activeAudio
      ? snapshot.audioAssets.find((asset) => asset.id === activeAudio.assetId) ?? null
      : null
  );
  const audioWavePath = $derived.by(() => {
    if (!activeAudioAsset || activeAudioAsset.peaks.length === 0) {
      return '';
    }
    const peaks = activeAudioAsset.peaks;
    const top = peaks.map(
      (peak, index) =>
        `${((index / Math.max(1, peaks.length - 1)) * 100).toFixed(2)},${(
          10 - peak * 9
        ).toFixed(2)}`
    );
    return `M 0,10 L ${top.join(' L ')} L 100,10 Z`;
  });
  const audioStart = $derived(
    activeAudio ? Math.max(viewStart, activeAudio.startFrame) : 0
  );
  const audioEnd = $derived(
    activeAudio
      ? Math.min(
          viewEnd,
          activeAudio.startFrame +
            (activeAudio.trimEnd - activeAudio.trimStart) * snapshot.animationFps
        )
      : 0
  );
  const audioLeft = $derived(
    activeAudio ? percent(audioStart) : 0
  );
  const audioWidth = $derived(
    activeAudio ? Math.max(0, percent(audioEnd) - audioLeft) : 0
  );
  const tickStep = $derived(niceStep(viewSpan, 8));
  const ticks = $derived.by(() => {
    const result: { frame: number; label: string; major: boolean }[] = [];
    const minor = Math.max(1, Math.floor(tickStep / 5));
    const first = Math.ceil(viewStart / minor) * minor;
    for (let frame = first; frame <= viewEnd; frame += minor) {
      const major = frame % tickStep === 0;
      result.push({
        frame,
        label: major ? String(frame) : '',
        major
      });
    }
    return result;
  });
  const activeTargetId = $derived(
    snapshot.activeGroupId ?? snapshot.activeNodeId
  );
  const activeTrack = $derived(
    snapshot.animationTracks.find((track) => track.targetId === activeTargetId) ??
      null
  );
  const selectedTrack = $derived(
    snapshot.animationTracks.find((track) => track.id === selectedTrackId) ?? null
  );
  const readoutTrack = $derived(selectedTrack ?? activeTrack);
  const currentFrame = $derived(Math.round(snapshot.animationFrame));

  const trackGroups = $derived.by(() => {
    const groups = [
      { id: 'transform', label: 'Transforms' },
      { id: 'shape', label: 'Shape keys' },
      { id: 'mesh', label: 'Mesh motion' },
      { id: 'deform', label: 'Deformation' },
      { id: 'texture', label: 'Texture' },
      { id: 'camera', label: 'Cameras' },
      { id: 'light', label: 'Lights' }
    ].map((group) => ({
      ...group,
      tracks: snapshot.animationTracks.filter((track) => {
        if (track.kind !== group.id) {
          return false;
        }
        if (showEmptyTracks || track.hasTrack) {
          return true;
        }
        return (
          track.kind === 'transform' ||
          track.id.startsWith('pending-camera:') ||
          track.id.startsWith('pending-light:')
        );
      })
    }));
    return groups.filter((group) => group.tracks.length > 0);
  });
  const modulatorCount = $derived(snapshot.animationModulators.length);
  const audioGroupVisible = $derived(activeAudio !== null);
  const hasTimelineRows = $derived(
    trackGroups.length > 0 || modulatorCount > 0 || audioGroupVisible
  );
  const navigationFrames = $derived.by(() => {
    const source = selectedTrack
      ? [selectedTrack]
      : trackGroups.flatMap((group) => group.tracks);
    const frames = new Set<number>();
    for (const track of source) {
      for (const key of track.keyframes) {
        frames.add(key.frame);
      }
    }
    return [...frames].sort((a, b) => a - b);
  });
  const previousKeyFrame = $derived(
    navigationFrames.filter((frame) => frame < currentFrame).at(-1) ?? null
  );
  const nextKeyFrame = $derived(
    navigationFrames.find((frame) => frame > currentFrame) ?? null
  );
  let timelineCollapsed = $state(false);

  function toggleGroup(id: string): void {
    collapsedGroups[id] = !collapsedGroups[id];
  }

  function setDefaultTimelineHeight(): number {
    return window.matchMedia('(max-width: 899px)').matches
      ? Math.min(480, Math.max(300, Math.round(window.innerHeight * 0.42)))
      : 280;
  }

  function beginResize(event: PointerEvent): void {
    if (event.button !== 0) {
      return;
    }
    event.preventDefault();
    const current = timelineHost?.getBoundingClientRect().height;
    if (!explicitHeight && current !== undefined) {
      timelineHeight = Math.round(current);
      explicitHeight = true;
    }
    resizePointerId = event.pointerId;
    resizeStartY = event.clientY;
    resizeStartHeight = timelineHeight;
    try {
      (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    } catch {
      // Pointer capture is best-effort; the handle still owns the gesture.
    }
  }

  function moveResize(event: PointerEvent): void {
    if (resizePointerId !== event.pointerId) {
      return;
    }
    const next = resizeStartHeight + resizeStartY - event.clientY;
    timelineHeight = Math.max(
      150,
      Math.min(Math.round(window.innerHeight * 0.62), next)
    );
  }

  function endResize(event: PointerEvent): void {
    if (resizePointerId !== event.pointerId) {
      return;
    }
    resizePointerId = null;
  }

  function toggleTimelineCollapsed(): void {
    timelineCollapsed = !timelineCollapsed;
  }

  onMount(() => {
    timelineHeight = setDefaultTimelineHeight();
    const unregister = shortcutBus.register((event) => handleTimelineShortcut(event));
    const host = timelineHost;
    let observer: ResizeObserver | null = null;
    if (host) {
      const publishHeight = (): void => {
        document.documentElement.style.setProperty(
          '--animation-timeline-height',
          `${host.getBoundingClientRect().height}px`
        );
      };
      observer = new ResizeObserver(publishHeight);
      observer.observe(host);
      publishHeight();
    }
    return () => {
      observer?.disconnect();
      document.documentElement.style.removeProperty('--animation-timeline-height');
      unregister();
    };
  });

  $effect(() => {
    if (selectionClipId === null) {
      selectionClipId = snapshot.animationClipId;
      return;
    }
    if (selectionClipId === snapshot.animationClipId) {
      return;
    }
    selectionClipId = snapshot.animationClipId;
    session.clearAnimationSelection();
  });

  function clampFrame(frame: number): number {
    return Math.max(start, Math.min(end, Math.round(frame)));
  }

  function goToFrame(frame: number): void {
    session.setAnimationFrame(clampFrame(frame));
  }

  function stepFrame(delta: number): void {
    goToFrame(currentFrame + delta);
  }

  function stepToKey(direction: -1 | 1): void {
    if (direction < 0 && previousKeyFrame !== null) {
      goToFrame(previousKeyFrame);
    } else if (direction > 0 && nextKeyFrame !== null) {
      goToFrame(nextKeyFrame);
    }
  }

  function keySelectedTrackAtPlayhead(): void {
    if (!selectedTrack || snapshot.meshPoseEditing) {
      return;
    }
    const frame = currentFrame;
    const target = selectedTrack;
    session.keyAnimationTrack(target);
    const next = session.snapshot.animationTracks.find(
      (candidate) =>
        candidate.targetId === target.targetId &&
        candidate.targetKind === target.targetKind &&
        candidate.kind === target.kind &&
        candidate.shapeKeyId === target.shapeKeyId
    );
    session.setAnimationFrame(frame);
    if (next) {
      session.selectAnimationTrack(next.id);
      session.selectAnimationKeys([{ trackId: next.id, frame }]);
    }
  }

  function keyChannelsLabel(
    channels: AnimationTrackSummary['keyframes'][number]['channels']
  ): string {
    if (!channels || channels.length >= 3) {
      return '';
    }
    return channels
      .map((channel) =>
        channel === 'position'
          ? 'Position'
          : channel === 'rotation'
            ? 'Rotation'
            : 'Scale'
      )
      .join(' + ');
  }

  function trackIcon(track: AnimationTrackSummary): IconName {
    if (track.kind === 'shape') return 'checker';
    if (track.kind === 'mesh') return 'mesh';
    if (track.kind === 'deform') return 'rotate';
    if (track.kind === 'texture') return 'image';
    if (track.kind === 'camera') return 'camera';
    if (track.kind === 'light') return 'lamp';
    return 'move';
  }

  function niceStep(spanFrames: number, targetTicks: number): number {
    const raw = Math.max(1, spanFrames / Math.max(1, targetTicks));
    const power = 10 ** Math.floor(Math.log10(raw));
    const unit = raw / power;
    const nice = unit <= 1 ? 1 : unit <= 2 ? 2 : unit <= 5 ? 5 : 10;
    return Math.max(1, Math.round(nice * power));
  }

  function percent(frame: number): number {
    return Math.max(
      0,
      Math.min(100, ((frame - viewStart) / viewSpan) * 100)
    );
  }

  function zoomTo(nextStart: number, nextEnd: number): void {
    const minimum = Math.min(4, span);
    const nextSpan = Math.max(minimum, Math.min(span, Math.round(nextEnd - nextStart)));
    const center = (nextStart + nextEnd) / 2;
    let clampedStart = Math.round(center - nextSpan / 2);
    clampedStart = Math.max(start, Math.min(end - nextSpan, clampedStart));
    zoomStart = clampedStart;
    zoomEnd = clampedStart + nextSpan;
  }

  function zoomBy(factor: number): void {
    const current = Math.round(snapshot.animationFrame);
    const center =
      current >= viewStart && current <= viewEnd
        ? current
        : (viewStart + viewEnd) / 2;
    const nextSpan = Math.max(
      Math.min(4, span),
      Math.min(span, viewSpan * factor)
    );
    zoomTo(center - nextSpan / 2, center + nextSpan / 2);
  }

  function fitTimeline(): void {
    zoomStart = null;
    zoomEnd = null;
  }

  function panBy(frames: number): void {
    if (viewSpan >= span) {
      return;
    }
    const nextStart = Math.max(
      start,
      Math.min(end - viewSpan, viewStart + Math.round(frames))
    );
    zoomStart = nextStart;
    zoomEnd = nextStart + viewSpan;
  }

  function wheelTimeline(event: WheelEvent): void {
    const target = event.target;
    if (
      !event.ctrlKey &&
      !event.metaKey &&
      target instanceof HTMLElement &&
      target.closest('.timeline-tracks') !== null &&
      Math.abs(event.deltaY) >= Math.abs(event.deltaX)
    ) {
      // The lane list is the scroll surface; keep vertical wheel for scrolling
      // grouped tracks instead of panning the time axis.
      return;
    }
    if (event.ctrlKey || event.metaKey) {
      event.preventDefault();
      zoomBy(event.deltaY > 0 ? 1.25 : 0.8);
      return;
    }
    if (viewSpan < span) {
      event.preventDefault();
      panBy(event.deltaY > 0 ? viewSpan * 0.12 : -viewSpan * 0.12);
    }
  }

  function frameAt(clientX: number, element: HTMLElement): number {
    // The tracks container includes the 120 px name gutter. Scrub against the
    // first lane (or the playhead overlay when there are no tracks) so the
    // pointer, ruler labels, diamonds, and playhead share one coordinate space.
    const lane =
      element.querySelector<HTMLElement>('.track-lane') ??
      element.querySelector<HTMLElement>('.timeline-lane-overlay') ??
      element;
    const rect = lane.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    return Math.round(viewStart + ratio * viewSpan);
  }

  function scrub(event: PointerEvent): void {
    const target = event.currentTarget as HTMLElement;
    session.setAnimationFrame(frameAt(event.clientX, target));
  }

  function beginScrub(event: PointerEvent): void {
    if (snapshot.meshPoseEditing) {
      return;
    }
    const target = event.currentTarget as HTMLElement;
    if (event.button !== 0) {
      return;
    }
    scrubbing = true;
    try {
      target.setPointerCapture(event.pointerId);
    } catch {
      // Pointer capture is best-effort.
    }
    scrub(event);
  }

  function moveScrub(event: PointerEvent): void {
    if (scrubbing) {
      scrub(event);
    }
  }

  function endScrub(event: PointerEvent): void {
    if (!scrubbing) {
      return;
    }
    scrubbing = false;
    scrub(event);
  }

  function selectTrack(track: AnimationTrackSummary): void {
    session.selectAnimationTrack(track.id);
    if (track.targetKind === 'node') {
      session.selectNode(track.targetId);
    } else if (track.targetKind === 'group') {
      session.selectGroup(track.targetId);
    } else if (track.targetKind === 'camera') {
      session.selectCamera(track.targetId);
    } else {
      session.selectLight(track.targetId);
    }
    if (track.kind === 'shape' && track.shapeKeyId) {
      session.selectShapeKey(track.shapeKeyId);
    }
  }

  function isKeySelected(trackId: string, frame: number): boolean {
    return selectedKeys.some(
      (selection) => selection.trackId === trackId && selection.frame === frame
    );
  }

  function selectKey(
    track: AnimationTrackSummary,
    frame: number,
    additive = false
  ): void {
    selectTrack(track);
    if (additive) {
      toggleKey(track.id, frame);
    } else {
      session.selectAnimationKeys([{ trackId: track.id, frame }]);
    }
    session.setAnimationFrame(frame);
  }

  function toggleKey(trackId: string, frame: number): void {
    if (isKeySelected(trackId, frame)) {
      session.selectAnimationKeys(selectedKeys.filter(
        (selection) =>
          selection.trackId !== trackId || selection.frame !== frame
      ));
    } else {
      session.selectAnimationKeys([...selectedKeys, { trackId, frame }]);
    }
  }

  function deleteSelectedKeys(): void {
    if (selectedKeys.length === 0) {
      return;
    }
    session.deleteAnimationKeys(selectedKeys);
    session.selectAnimationKeys([]);
  }

  function copySelectedKeys(): void {
    if (selectedKeys.length === 0) {
      return;
    }
    session.copyAnimationKeys(selectedKeys);
  }

  function pasteKeys(): void {
    if (session.pasteAnimationKeys() > 0) {
      session.selectAnimationKeys([]);
      zoomStart = null;
      zoomEnd = null;
    }
  }

  function handleTimelineShortcut(event: KeyboardEvent): void {
    if (
      snapshot.meshPoseEditing ||
      event.repeat ||
      document.querySelector('dialog[open]') !== null
    ) {
      return;
    }
    const focused = document.activeElement;
    if (
      focused instanceof HTMLElement &&
      focused.matches('input, textarea, select, [contenteditable="true"]')
    ) {
      return;
    }
    if (
      !event.metaKey &&
      !event.ctrlKey &&
      !event.altKey &&
      !event.shiftKey &&
      (event.key === 'ArrowLeft' || event.key === 'ArrowRight')
    ) {
      event.preventDefault();
      stepFrame(event.key === 'ArrowLeft' ? -1 : 1);
      return;
    }
    if (
      !event.metaKey &&
      !event.ctrlKey &&
      !event.altKey &&
      event.key.toLowerCase() === 'k'
    ) {
      event.preventDefault();
      keySelectedTrackAtPlayhead();
      return;
    }
    if (
      event.shiftKey &&
      !event.metaKey &&
      !event.ctrlKey &&
      !event.altKey &&
      event.key === 'ArrowLeft'
    ) {
      event.preventDefault();
      session.rewindAnimation();
      return;
    }
    if (
      (event.key === ' ' || event.code === 'Space') &&
      !event.metaKey &&
      !event.ctrlKey &&
      !event.altKey
    ) {
      event.preventDefault();
      if (snapshot.animationPlaying) {
        session.pauseAnimation();
      } else {
        session.playAnimation();
      }
      return;
    }
    if (!(event.metaKey || event.ctrlKey) || event.altKey) {
      return;
    }
    const active = document.activeElement;
    if (
      !(active instanceof HTMLElement) ||
      !timelineHost?.contains(active) ||
      active.matches('input, textarea, select, [contenteditable="true"]')
    ) {
      return;
    }
    if (event.key.toLowerCase() === 'c' && selectedKeys.length > 0) {
      event.preventDefault();
      copySelectedKeys();
    } else if (
      event.key.toLowerCase() === 'v' &&
      snapshot.animationClipboardCount > 0
    ) {
      event.preventDefault();
      pasteKeys();
    }
  }

  function beginKeyDrag(
    event: PointerEvent,
    track: AnimationTrackSummary,
    frame: number
  ): void {
    if (event.button !== 0 || snapshot.meshPoseEditing) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    selectTrack(track);
    const additive = event.shiftKey || event.metaKey || event.ctrlKey;
    if (!additive) {
      session.selectAnimationKeys([{ trackId: track.id, frame }]);
    }
    const element = event.currentTarget as HTMLElement;
    element.focus({ preventScroll: true });
    try {
      element.setPointerCapture(event.pointerId);
    } catch {
      // Pointer capture is best-effort.
    }
    keyDrag = {
      track,
      from: frame,
      to: frame,
      startX: event.clientX,
      pointerId: event.pointerId,
      moved: false,
      additive
    };
  }

  function moveKeyDrag(event: PointerEvent): void {
    const drag = keyDrag;
    if (!drag || drag.pointerId !== event.pointerId) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    if (Math.abs(event.clientX - drag.startX) > 3) {
      drag.moved = true;
    }
    const lane = (event.currentTarget as HTMLElement).parentElement;
    if (!lane) {
      return;
    }
    const rect = lane.getBoundingClientRect();
    const ratio = Math.max(
      0,
      Math.min(1, (event.clientX - rect.left) / Math.max(1, rect.width))
    );
    drag.to = Math.round(viewStart + ratio * viewSpan);
  }

  function endKeyDrag(event: PointerEvent): void {
    const drag = keyDrag;
    if (!drag || drag.pointerId !== event.pointerId) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    keyDrag = null;
    if (drag.moved && drag.to !== drag.from) {
      session.moveAnimationKey(drag.track, drag.from, drag.to);
      session.selectAnimationKeys([{ trackId: drag.track.id, frame: drag.to }]);
      session.selectAnimationTrack(drag.track.id);
    } else if (!drag.moved) {
      selectKey(drag.track, drag.from, drag.additive);
    }
  }

  function cancelKeyDrag(): void {
    keyDrag = null;
  }
</script>

<section
  class="animation-timeline loupoli-panel"
  class:is-collapsed={timelineCollapsed}
  class:explicit-height={explicitHeight}
  aria-label="Animation timeline"
  bind:this={timelineHost}
  style={`--timeline-height:${timelineHeight}px`}
  onwheel={wheelTimeline}
>
  <div
    class="timeline-resize"
    role="separator"
    aria-label="Resize animation timeline"
    aria-orientation="horizontal"
    onpointerdown={beginResize}
    onpointermove={moveResize}
    onpointerup={endResize}
    onpointercancel={endResize}
  ></div>

  <div class="timeline-clipbar">
    <SelectField
      label="Clip"
      value={snapshot.animationClipId}
      options={animationClips.map((clip) => ({
        value: clip.id,
        label: clip.name
      }))}
      disabled={snapshot.meshPoseEditing}
      onChange={(value) => session.setActiveAnimationClip(value)}
    />
    {#if activeClip}
      <span class="timeline-clip-meta">
        {activeClip.trackCount} track{activeClip.trackCount === 1 ? '' : 's'}{activeAudio ? ' + audio' : ''}
        · {formatAnimationDuration(durationSeconds)}
      </span>
    {/if}
    <ActionButton
      label={showEmptyTracks ? 'All lanes' : 'Keyed lanes'}
      icon="rows"
      active={showEmptyTracks}
      onActivate={() => (showEmptyTracks = !showEmptyTracks)}
    />
    <ActionButton
      label="Auto-key"
      icon="key"
      active={snapshot.animationAutoKey}
      onActivate={() =>
        session.setAnimationAutoKey(!snapshot.animationAutoKey)}
    />
    <IconButton
      label={timelineCollapsed ? 'Expand timeline' : 'Collapse timeline'}
      icon={timelineCollapsed ? 'chevron-up' : 'chevron-down'}
      tooltip={timelineCollapsed ? 'Expand timeline' : 'Collapse timeline'}
      onActivate={toggleTimelineCollapsed}
    />
  </div>

  <div class="timeline-head">
    <div class="timeline-transport">
      <IconButton
        label="Rewind animation to start"
        icon="rewind"
        tooltip="Rewind to start"
        shortcut={shortcut('rewind').display}
        disabled={snapshot.meshPoseEditing}
        onActivate={() => session.rewindAnimation()}
      />
      <IconButton
        label="Step back one frame"
        icon="step-back"
        tooltip="Previous frame"
        disabled={snapshot.meshPoseEditing || currentFrame <= start}
        onActivate={() => stepFrame(-1)}
      />
      <IconButton
        label="Previous keyframe"
        icon="prev-key"
        tooltip="Previous keyframe"
        disabled={snapshot.meshPoseEditing || previousKeyFrame === null}
        onActivate={() => stepToKey(-1)}
      />
      <IconButton
        label={snapshot.animationPlaying ? 'Pause animation' : 'Play animation'}
        icon={snapshot.animationPlaying ? 'pause' : 'play'}
        tooltip={snapshot.animationPlaying ? 'Pause' : 'Play'}
        shortcut={shortcut('playback').display}
        disabled={snapshot.meshPoseEditing}
        onActivate={() =>
          snapshot.animationPlaying
            ? session.pauseAnimation()
            : session.playAnimation()}
      />
      <IconButton
        label="Step forward one frame"
        icon="step-forward"
        tooltip="Next frame"
        disabled={snapshot.meshPoseEditing || currentFrame >= end}
        onActivate={() => stepFrame(1)}
      />
      <IconButton
        label="Next keyframe"
        icon="next-key"
        tooltip="Next keyframe"
        disabled={snapshot.meshPoseEditing || nextKeyFrame === null}
        onActivate={() => stepToKey(1)}
      />
      <ActionButton
        label="Key"
        icon="key"
        variant="primary"
        disabled={!selectedTrack || snapshot.meshPoseEditing}
        onActivate={keySelectedTrackAtPlayhead}
      />
      <ActionMenu
        label="Key actions"
        icon="more"
        menuTitle="Selected keys"
        options={[
          {
            label: 'Copy keys',
            icon: 'copy',
            disabled: selectedKeys.length === 0 || snapshot.meshPoseEditing,
            onSelect: copySelectedKeys
          },
          {
            label: 'Paste keys',
            icon: 'paste',
            disabled:
              snapshot.animationClipboardCount === 0 ||
              snapshot.meshPoseEditing,
            onSelect: pasteKeys
          },
          {
            label: selectedKeys.length > 1 ? 'Delete keys' : 'Delete key',
            icon: 'trash',
            destructive: true,
            separatorBefore: true,
            disabled: selectedKeys.length === 0 || snapshot.meshPoseEditing,
            onSelect: deleteSelectedKeys
          }
        ]}
      />
    </div>
    <div class="timeline-zoom">
      <IconButton
        label="Zoom out timeline"
        icon="minus"
        tooltip="Zoom out"
        disabled={viewSpan >= span}
        onActivate={() => zoomBy(1.5)}
      />
      <IconButton
        label="Fit timeline"
        icon="frame"
        tooltip="Fit timeline"
        disabled={viewSpan >= span}
        onActivate={fitTimeline}
      />
      <IconButton
        label="Zoom in timeline"
        icon="plus"
        tooltip="Zoom in"
        disabled={viewSpan <= Math.min(4, span)}
        onActivate={() => zoomBy(0.67)}
      />
    </div>
    <div class="timeline-readout">
      <div class="timeline-frame-field">
        <NumberField
          label="Current frame"
          value={currentFrame}
          step={1}
          precision={0}
          min={start}
          max={end}
          framed
          disabled={snapshot.meshPoseEditing}
          onCommit={goToFrame}
        />
      </div>
      <span>/ {end} f</span>
      <span>{snapshot.animationFps} fps</span>
      <span class="timeline-duration">
        {formatAnimationDuration(currentSeconds)} / {formatAnimationDuration(durationSeconds)}
      </span>
      {#if selectedKeys.length > 1}
        <span class="timeline-target">{selectedKeys.length} keys</span>
      {:else if readoutTrack}
        <span class="timeline-target">{readoutTrack.targetName}</span>
      {/if}
    </div>
  </div>

  {#if !timelineCollapsed}
  <div class="timeline-ruler" aria-hidden="true">
    <div class="timeline-ruler-lane">
      {#each ticks as tick (tick.frame)}
        <span
          class="timeline-tick"
          class:major={tick.major}
          style:left={`${percent(tick.frame)}%`}
        >{tick.label}</span>
      {/each}
    </div>
  </div>

  <div
    class="timeline-tracks"
    class:scrubbing
    role="group"
    aria-label="Animation tracks"
    onpointerdown={beginScrub}
    onpointermove={moveScrub}
    onpointerup={endScrub}
    onpointercancel={() => (scrubbing = false)}
  >
    <div class="timeline-lanes">
    {#if snapshot.animationFrame >= viewStart && snapshot.animationFrame <= viewEnd}
      <span class="timeline-lane-overlay" aria-hidden="true">
        <span
          class="timeline-playhead"
          style:left={`${percent(snapshot.animationFrame)}%`}
        ></span>
      </span>
    {/if}
    {#if !hasTimelineRows}
      <p class="timeline-empty">
        Select an object or group, then use Key transform in the Inspector or select a lane and press Key.
      </p>
    {:else}
      {#each trackGroups as group (group.id)}
        {#if group.tracks.length > 1}
          <button
            type="button"
            class="track-group-head"
            class:collapsed={collapsedGroups[group.id]}
            aria-expanded={!collapsedGroups[group.id]}
            onpointerdown={(event) => event.stopPropagation()}
            onclick={() => toggleGroup(group.id)}
          >
            <Icon name="chevron-down" size={12} />
            <span>{group.label}</span>
            <span class="track-group-count">{group.tracks.length}</span>
          </button>
        {/if}
        {#if group.tracks.length === 1 || !collapsedGroups[group.id]}
          {#each group.tracks as track (track.id)}
            <div
              class="timeline-track"
              class:active={selectedTrack?.id === track.id ||
                (!selectedTrack && activeTrack?.id === track.id)}
              class:shape-track={track.kind === 'shape'}
              class:mesh-track={track.kind === 'mesh'}
              class:deform-track={track.kind === 'deform'}
              class:texture-track={track.kind === 'texture'}
              class:camera-track={track.kind === 'camera'}
              class:light-track={track.kind === 'light'}
            >
              <span class="track-label">
                <button
                  type="button"
                  class="track-select"
                  aria-label={`Select ${track.targetName} track`}
                  aria-pressed={selectedTrack?.id === track.id ||
                    (!selectedTrack && activeTrack?.id === track.id)}
                  title={track.targetName}
                  onpointerdown={(event) => event.stopPropagation()}
                  onclick={() => selectTrack(track)}
                >
                  <Icon
                    name={trackIcon(track)}
                    size={11}
                  />
                  <span class="track-name" title={track.targetName}>{track.targetName}</span>
                </button>
              </span>
              <span class="track-lane">
                {#each track.keyframes.filter((key) => key.frame >= viewStart && key.frame <= viewEnd) as key (key.frame)}
                  <button
                    type="button"
                    class="track-key"
                    class:selected={isKeySelected(track.id, key.frame)}
                    class:dragging={keyDrag?.track.id === track.id &&
                      keyDrag.from === key.frame}
                    style:left={`${percent(
                      keyDrag?.track.id === track.id && keyDrag.from === key.frame
                        ? keyDrag.to
                        : key.frame
                    )}%`}
                    aria-label={`Frame ${key.frame}`}
                    title={`Frame ${key.frame} · ${key.interpolation}${keyChannelsLabel(key.channels) ? ` · ${keyChannelsLabel(key.channels)}` : ''}`}
                    onpointerdown={(event) => beginKeyDrag(event, track, key.frame)}
                    onpointermove={moveKeyDrag}
                    onpointerup={endKeyDrag}
                    onpointercancel={cancelKeyDrag}
                    onkeydown={(event) => {
                      if (
                        (event.key === 'Delete' || event.key === 'Backspace') &&
                        !snapshot.meshPoseEditing
                      ) {
                        event.preventDefault();
                        event.stopPropagation();
                        if (selectedKeys.length > 1) {
                          deleteSelectedKeys();
                        } else {
                          session.deleteAnimationKeyAt(track, key.frame);
                          session.selectAnimationKeys([]);
                        }
                      }
                    }}
                  ></button>
                {/each}
              </span>
            </div>
          {/each}
        {/if}
      {/each}
      {#if modulatorCount > 0}
        {#if modulatorCount > 1}
          <button
            type="button"
            class="track-group-head"
            class:collapsed={collapsedGroups.modulator}
            aria-expanded={!collapsedGroups.modulator}
            onpointerdown={(event) => event.stopPropagation()}
            onclick={() => toggleGroup('modulator')}
          >
            <Icon name="chevron-down" size={12} />
            <span>Modulators</span>
            <span class="track-group-count">{modulatorCount}</span>
          </button>
        {/if}
        {#if modulatorCount === 1 || !collapsedGroups.modulator}
          {#each snapshot.animationModulators as modulator (modulator.id)}
            <div
              class="timeline-track modulator-track"
              class:disabled={!modulator.enabled}
              class:modulator-orbit={modulator.kind === 'orbit'}
            >
              <span class="track-label">
                <span
                  class="track-name"
                  title={`${modulatorKindLabel(modulator.kind)} · ${modulatorTargetName(modulator)}`}
                >
                  {modulatorKindLabel(modulator.kind)} · {modulatorTargetName(modulator)}
                </span>
              </span>
              <span class="track-lane">
                <span
                  class="modulator-band"
                  title={`${modulatorKindLabel(modulator.kind)} · ${modulatorTargetName(modulator)}`}
                ></span>
              </span>
            </div>
          {/each}
        {/if}
      {/if}
      {#if activeAudio}
        {#if !collapsedGroups.audio}
          <div class="timeline-track audio-track">
            <span class="track-label">
              <span class="track-name" title={activeAudio.name}>{activeAudio.name}</span>
            </span>
            <span class="track-lane">
              <span
                class="audio-lane"
                style:left={`${audioLeft}%`}
                style:width={`${audioWidth}%`}
                title={`${activeAudio.name} · ${activeAudio.duration.toFixed(1)}s`}
              >
                {#if audioWavePath}
                  <svg
                    class="audio-wave"
                    viewBox="0 0 100 20"
                    preserveAspectRatio="none"
                    aria-hidden="true"
                  >
                    <path d={audioWavePath}></path>
                  </svg>
                {/if}
              </span>
            </span>
          </div>
        {/if}
      {/if}
    {/if}
    </div>
  </div>
  {/if}
</section>

<style>
  .animation-timeline {
    position: absolute;
    right: 12px;
    bottom: calc(38px + env(safe-area-inset-bottom));
    left: 12px;
    z-index: 30;
    display: flex;
    flex-direction: column;
    width: auto;
    height: auto;
    max-height: min(var(--timeline-height, 260px), calc(100dvh - 80px));
    min-width: 0;
    padding: 10px 10px 10px;
    pointer-events: auto;
    overflow: hidden;
  }

  .animation-timeline.is-collapsed {
    height: auto;
  }

  .animation-timeline.explicit-height:not(.is-collapsed) {
    height: var(--timeline-height, 280px);
  }

  .animation-timeline.explicit-height:not(.is-collapsed) .timeline-tracks {
    flex: 1 1 auto;
    max-height: none;
  }

  .timeline-resize {
    position: relative;
    z-index: 3;
    flex: 0 0 18px;
    height: 18px;
    margin: -10px 0 2px;
    cursor: ns-resize;
    touch-action: none;
  }

  .timeline-resize::after {
    content: '';
    position: absolute;
    top: 7px;
    left: 50%;
    width: 42px;
    height: 3px;
    border-radius: 2px;
    background: var(--border-strong);
    transform: translateX(-50%);
  }

  .timeline-clipbar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2);
    margin: 0 4px var(--space-1) 4px;
  }

  .timeline-clipbar :global(.select-field) {
    grid-template-columns: auto minmax(120px, 220px);
    justify-content: start;
    min-width: 0;
  }

  .timeline-clip-meta {
    color: var(--text-tertiary);
    font-family: var(--font-mono);
    font-size: var(--text-2xs);
  }

  .timeline-head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2) var(--space-3);
    min-height: var(--hit-min);
  }

  .timeline-transport {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-1);
  }

  .timeline-zoom {
    display: flex;
    align-items: center;
    gap: 1px;
  }

  .timeline-readout {
    display: flex;
    align-items: center;
    gap: 7px;
    color: var(--text-tertiary);
    font-family: var(--font-mono);
    font-size: var(--text-2xs);
    font-variant-numeric: tabular-nums;
  }

  .timeline-frame-field {
    width: 64px;
  }

  .timeline-frame-field :global(.number-field) {
    width: 100%;
  }

  .track-select :global(.icon) {
    flex: 0 0 auto;
    color: var(--text-tertiary);
  }

  .timeline-target {
    max-width: 20ch;
    overflow: hidden;
    color: var(--text-secondary);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .timeline-ruler {
    position: relative;
    height: 14px;
    margin: 2px 4px 3px 132px;
    border-bottom: var(--hairline) solid var(--border-subtle);
    color: var(--text-tertiary);
    font-family: var(--font-mono);
    font-size: 9px;
  }

  .timeline-ruler-lane {
    position: relative;
    height: 100%;
  }

  .timeline-ruler-lane span {
    position: absolute;
    bottom: 2px;
    transform: translateX(-50%);
    white-space: nowrap;
  }

  .timeline-ruler-lane span::after {
    content: '';
    position: absolute;
    right: 50%;
    bottom: -4px;
    width: 1px;
    height: 3px;
    background: var(--border-strong);
  }

  .timeline-ruler-lane span.major::after {
    height: 5px;
    background: var(--text-tertiary);
  }

  .timeline-ruler-lane span:first-child {
    transform: none;
  }

  .timeline-ruler-lane span:last-child {
    transform: translateX(-100%);
  }

  .timeline-tracks {
    position: relative;
    display: block;
    flex: 0 1 auto;
    min-height: 0;
    max-height: max(64px, calc(var(--timeline-height) - 170px));
    overflow-y: auto;
    overscroll-behavior: contain;
    cursor: default;
    touch-action: pan-y;
  }

  .timeline-lanes {
    position: relative;
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-height: 100%;
    padding-top: 2px;
  }

  .track-group-head {
    position: sticky;
    top: 0;
    z-index: 2;
    display: flex;
    align-items: center;
    width: 100%;
    min-height: 24px;
    padding: 0 4px;
    border: 0;
    border-radius: var(--radius-xs);
    background: var(--bg-panel);
    color: var(--text-tertiary);
    font-family: var(--font-ui);
    font-size: var(--text-2xs);
    letter-spacing: 0.04em;
    text-align: left;
    cursor: pointer;
  }

  .track-group-head:hover {
    background: var(--bg-hover);
    color: var(--text-secondary);
  }

  .track-group-head :global(svg) {
    flex: 0 0 auto;
    margin-right: 4px;
    transition: transform var(--motion-fast) var(--ease-out);
  }

  .track-group-head.collapsed :global(svg) {
    transform: rotate(-90deg);
  }

  .track-group-count {
    margin-left: auto;
    color: var(--text-disabled);
    font-family: var(--font-mono);
  }

  .timeline-track.shape-track .track-name {
    color: var(--accent-primary);
  }

  .timeline-track.mesh-track .track-name {
    color: var(--accent-warning);
  }

  .timeline-track.deform-track .track-name {
    color: var(--accent-secondary);
  }

  .timeline-track.texture-track .track-name {
    color: var(--accent-success);
  }

  .timeline-track.modulator-track .track-name {
    color: var(--text-secondary);
  }

  .timeline-track.modulator-track.disabled {
    opacity: 0.45;
  }

  .modulator-band {
    position: absolute;
    top: 6px;
    bottom: 6px;
    right: 2px;
    left: 2px;
    border: 1px solid color-mix(in srgb, var(--accent-primary) 45%, transparent);
    border-radius: var(--radius-sm);
    background:
      repeating-linear-gradient(
        135deg,
        color-mix(in srgb, var(--accent-primary) 16%, transparent) 0 6px,
        transparent 6px 12px
      );
  }

  .timeline-track.modulator-orbit .modulator-band {
    border-color: color-mix(in srgb, var(--axis-color-z) 55%, transparent);
    background:
      repeating-linear-gradient(
        135deg,
        color-mix(in srgb, var(--axis-color-z) 18%, transparent) 0 6px,
        transparent 6px 12px
      );
  }

  .timeline-track.audio-track .track-name {
    color: var(--accent-secondary);
  }

  .audio-lane {
    position: absolute;
    top: 0;
    bottom: 0;
    display: block;
    min-width: 2px;
    overflow: hidden;
    border: var(--hairline) solid
      color-mix(in srgb, var(--accent-secondary) 45%, var(--border-subtle));
    border-radius: var(--radius-xs);
    background: color-mix(in srgb, var(--accent-secondary) 8%, transparent);
  }

  .audio-wave {
    display: block;
    width: 100%;
    height: 100%;
  }

  .audio-wave path {
    fill: color-mix(in srgb, var(--accent-secondary) 65%, transparent);
  }

  .timeline-track.camera-track .track-name,
  .timeline-track.light-track .track-name {
    color: var(--accent-secondary);
  }

  .timeline-lane-overlay {
    position: absolute;
    z-index: 1;
    top: 0;
    right: 4px;
    bottom: 0;
    left: 132px;
    pointer-events: none;
  }

  .timeline-playhead {
    position: absolute;
    top: 0;
    bottom: 0;
    width: 1px;
    background: var(--accent-primary);
    box-shadow: 0 0 6px color-mix(in srgb, var(--accent-primary) 50%, transparent);
    pointer-events: none;
  }

  .timeline-empty {
    margin: 6px 0;
    color: var(--text-tertiary);
    font-size: var(--text-xs);
  }

  .timeline-track {
    display: grid;
    grid-template-columns: 120px minmax(0, 1fr);
    align-items: center;
    gap: 8px;
    min-height: 22px;
    padding: 1px 4px;
    border-radius: var(--radius-xs);
  }

  .timeline-track.active {
    background: var(--bg-selected);
  }

  .track-label {
    display: flex;
    align-items: center;
    gap: 4px;
    min-width: 0;
    overflow: hidden;
  }

  .track-select {
    display: flex;
    align-items: center;
    gap: 4px;
    flex: 1 1 auto;
    min-width: 0;
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--text-secondary);
    font-family: var(--font-ui);
    text-align: left;
    cursor: pointer;
  }

  .track-select:focus-visible {
    outline: var(--focus-ring-width) solid var(--border-focus);
    outline-offset: 1px;
  }

  .track-name {
    display: block;
    min-width: 0;
    overflow: hidden;
    color: inherit;
    font-size: var(--text-2xs);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .track-lane {
    position: relative;
    display: block;
    height: 18px;
    border-left: var(--hairline) solid var(--border-subtle);
    border-right: var(--hairline) solid var(--border-subtle);
  }

  .track-key {
    position: absolute;
    z-index: 2;
    touch-action: none;
    top: 50%;
    width: 11px;
    height: 11px;
    margin: -5.5px 0 0 -5.5px;
    padding: 0;
    border: 1px solid var(--accent-primary);
    border-radius: 2px;
    background: var(--bg-input);
    transform: rotate(45deg);
    cursor: pointer;
  }

  .track-key::after {
    content: '';
    position: absolute;
    inset: -7px;
  }

  .track-key.selected {
    background: var(--accent-primary);
  }

  .track-key.dragging {
    cursor: grabbing;
    transform: rotate(45deg) scale(1.35);
  }

  :global(:root[data-density='touch']) .track-key {
    width: 18px;
    height: 18px;
    margin: -9px 0 0 -9px;
  }

  :global(:root[data-density='touch']) .track-key::after {
    inset: -13px;
  }

  :global(:root[data-density='touch']) .timeline-track {
    min-height: var(--hit-min);
  }

  :global(:root[data-density='touch']) .track-group-head {
    min-height: var(--hit-min);
  }

  :global(:root[data-density='touch']) .timeline-resize {
    flex-basis: var(--hit-min);
    height: var(--hit-min);
  }
</style>
