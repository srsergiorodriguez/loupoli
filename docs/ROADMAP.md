# loupoli — Roadmap

**Status:** Current product roadmap. The modeler, UV/paint stack, lighting and bake, animation, Render workspace, persistence, interchange, and installable PWA are implemented. The iPad development build has been installed and smoke-tested on hardware.

**Targets:** iPadOS, macOS desktop, and browser during development.
**Related:** [Docs index](./README.md) · [Working instructions](../AGENTS.md) · [Architecture](./ARCHITECTURE.md) · [Persistence](./PERSISTENCE.md) · [README](../README.md)

## Product direction

`loupoli` is a precise, pen-first, low-poly 3D modeler. It favors direct topology control, readable quads and seams, instant local editing, and a deliberately small tool surface over general-purpose DCC bloat.

The non-negotiable engine, persistence, precision, modifier, PS1, UI, and quality rules live in [AGENTS.md](../AGENTS.md). This roadmap does not duplicate them.

## Current baseline

- **Modeling:** half-edge DCEL with explicit boundaries, per-corner UVs, seams, per-object flat/smooth shading, adaptive quad rendering, object/group/element transforms, true orthographic views, local-origin editing, grid plus vertex/edge/midpoint/face-center snapping, source-linked group instances, GPU-instanced scatter surfaces with per-instance tint, N-gon/Grid/Tri Fill, vertex/edge/face Dissolve, generalized Bevel with single-edge segments/profile and seam propagation, individual face inset, screen-space Cut, modifiers, shape keys, mesh-motion poses, linked mesh-copy groups with Make unique, and deterministic linked-copy scatter on evaluated emitter vertices.
- **UV and paint:** seam charts, LSCM unwrap, pinned unwrap, pixel-art layout, layered textures, texture-space and projected painting, shared brush engine, and paint selection.
- **Lighting:** directional/point/ambient lights, Lit shadows, AO preview, direct-light and AO texture baking, and bake-atlas preparation.
- **Animation and render:** transform/shape-weight/texture/camera/light tracks, keyed deformation, mesh motion, multiple clips, clip audio, scene cameras, live preview, still/frame/video export, and deterministic render effects.
- **Persistence and interchange:** `.lpoli` v14 with binary texture/audio/rigged-GLB chunks, IndexedDB autosave/recovery, native file I/O, OBJ/GLB import/export, glTF animation/camera/light round-trip, and render-only skinned GLB assets with clip binding and skinned material paths.
- **Platforms:** browser/PWA, Tauri desktop shell, and a signed iPad development build smoke-tested on hardware.

## Next work

1. **Release packaging.** Produce reproducible macOS, Windows, and Linux installers; complete App Store/TestFlight packaging and signing; document installation and update paths.
2. **iPad release validation.** Keep the confirmed hardware smoke test current and add repeatable long-session memory, thermal, and touch regression checks before public distribution.
3. **Interchange depth.** glTF texture-library import, rigged-asset replacement fixtures, external OBJ texture maps, and additional importer validation fixtures.
4. **Autosave efficiency.** Add bounded texture-pixel deltas so texture-heavy edits do not require a full checkpoint.
5. **Paint verification.** Add a repeatable multi-angle projected-paint tolerance test and representative texture-atlas fixtures.
6. **Topology follow-ups.** Span/Offset Grid Fill for ambiguous single loops, nested-hole Tri Fill, bevel segments/profile/clamp controls, and increasingly general seam propagation.
7. **Instance performance.** Add GPU-instanced rendering for large scatter counts, group/collection prototypes, per-instance color/material variation, and a larger scatter budget after profiling on iPad.

## Explicitly deferred

- Full character-rig authoring, physics, sculpting, and simulation.
- A node-based material or procedural geometry system.
- A second UV renderer, per-project multi-document recovery, or a general scripting API.
- Features that require a continuous idle render loop.

## Definition of done

A feature is complete only when its requested scope works end to end, mutations are undoable and persistable as appropriate, topology invariants hold, touch interaction remains usable, tests cover failure-prone math and formats, documentation matches behavior including limitations, and the relevant browser/desktop/iPad verification gates pass.
