# loupoli documentation

This directory is the documentation set for `loupoli`. It is intentionally organized by ownership: each rule or fact has one canonical home, and other documents link to it instead of repeating it.

## Reading order

1. [Working instructions](../AGENTS.md) — mandatory project rules and quality gates.
2. [Master plan](./PLAN.md) — product scope, phases, risks, and approved decisions.
3. [UI rules](./UI_RULES.md) — behavioral UI contracts and the new-control checklist.
4. [UI map](./UI_MAP.md) — shell regions, subregions, and ownership.
5. [Design system](./DESIGN_SYSTEM.md) — visual language, tokens, component inventory, visual QA.
6. [Using loupoli](./USAGE.md) — web/native usage, controls, saving, and installation.
7. [Architecture](./ARCHITECTURE.md) — runtime boundaries, DCEL, rendering, input, and platform.
8. [Persistence](./PERSISTENCE.md) — autosave journal and the `.lpoli` format.
9. [Paint engine](./PAINT_ENGINE.md) — shared stroke sampling, projected painting, and paint invariants.
10. [Phase 4 texturing](./PHASE4_TEXTURING.md) — historical texture/UV implementation plan and gates.
11. [Phase 4 exit audit](./PHASE4_AUDIT.md) — historical gate-by-gate result and deferrals.
12. [Phase 5A lighting](./PHASE5_LIGHTING.md) — light model, Light workspace, and bake.
13. [Render workspace and camera](./RENDER.md) — scene cameras, virtual resolution, and clean still rendering.
14. [Animation workspace](./ANIMATION.md) — transform tracks, timeline, playback, and persistence.
15. [OBJ and GLB interchange](./INTERCHANGE.md) — model import/export, shared scoped export dialog, optional or unified textures, simple materials, GLB animation/modulator options, and coordinate conversion.
16. [Shape keys](./SHAPE_KEYS.md) — morph targets, weights, persistence, and topology guards.
17. [PWA](./PWA.md) — installable web deployment, service worker, and GitHub Pages.
18. [iOS CI](./CI.md) — manual signed iPad builds on GitHub Actions.
19. [Root README](../README.md) — product overview, setup, and current capabilities.

## Document ownership

| Document | Owns | Does not own |
|---|---|---|
| [Working instructions](../AGENTS.md) | Mandatory engine, persistence, UI-consistency, and quality rules | Component inventories or visual tokens |
| [Master plan](./PLAN.md) | Scope, phases, exits, risks, approved decisions | Implementation detail |
| [UI rules](./UI_RULES.md) | Action homes, selection contracts, shared row/naming/action/tooltip behavior, new-control checklist | Tokens, spacing values, component visuals |
| [UI map](./UI_MAP.md) | Shell regions, subregions, Inspector section sets, active-editor rules | Interaction behavior |
| [Design system](./DESIGN_SYSTEM.md) | Tokens, typography, surfaces, layout, component shapes, visual QA | A second copy of UI behavior rules |
| [Paint engine](./PAINT_ENGINE.md) | Shared stroke sampler, GPU coverage mask, dirty compositing, and paint invariants | UI styling or persistence format |
| [Using loupoli](./USAGE.md) | Web/native use, controls, saving, installation | Architecture or implementation detail |
| [Architecture](./ARCHITECTURE.md) | Code boundaries, DCEL, commands, rendering, picking, platform | Product scope or visual styling |
| [Persistence](./PERSISTENCE.md) | Autosave, journal patches, `.lpoli` format, filesystem boundary | UI behavior |
| [Phase 4 texturing](./PHASE4_TEXTURING.md) | Historical texture/UV slices, data rules, and format-era implications | Current UI or document architecture |
| [Phase 4 exit audit](./PHASE4_AUDIT.md) | Historical gate results, evidence, and accepted deferrals | New feature design |
| [Phase 5A lighting](./PHASE5_LIGHTING.md) | Light model, Light workspace, and direct-light bake (format-era notes marked historical) | Current persistence version or shape-key design |
| [Render workspace](./RENDER.md) | Scene camera model, Render workspace, virtual resolution, and still export | Frame/video export or camera animation |
| [Animation workspace](./ANIMATION.md) | Transform tracks, timeline, playback, and persistence | Camera/shape-key animation design |
| [Interchange](./INTERCHANGE.md) | OBJ/GLB import/export, evaluated geometry, scoped exports, export-time texture atlas, simple materials, GLB animation/camera/light options, Y-up conversion | Texture import, skins |
| [Shape keys](./SHAPE_KEYS.md) | Morph targets, weights, persistence, topology guard | Weight animation and GLB morph export |
| [PWA](./PWA.md) | Installable web build, service worker, and GitHub Pages deployment | Native packaging |
| [iOS CI](./CI.md) | Manual signed IPA workflow, signing secrets, artifact install | Local build instructions |
| [Root README](../README.md) | Product overview and quick start | Canonical rules or format specifications |

## Canonical cross-links

- UI behavior: [UI rules](./UI_RULES.md), especially [Shared UI contracts](./UI_RULES.md#9-shared-ui-contracts).
- Visual tokens and component shapes: [Design system](./DESIGN_SYSTEM.md).
- Shell regions: [UI map](./UI_MAP.md).
- Autosave and file format: [Persistence](./PERSISTENCE.md).
- Phase 4 exit state: [Phase 4 exit audit](./PHASE4_AUDIT.md).
- Lighting and bake: [Phase 5A lighting](./PHASE5_LIGHTING.md).
- Camera and still rendering: [Render workspace](./RENDER.md).
- Animation: [Animation workspace](./ANIMATION.md).
- Model interchange: [OBJ and GLB](./INTERCHANGE.md).
- Shape keys: [Shape keys](./SHAPE_KEYS.md).

## Maintenance rules

- **Current docs vs phase records.** `PHASE4_*` and `PHASE5_LIGHTING` are historical delivery records. Do not use their format-version numbers as the current `.lpoli` version; [Persistence](./PERSISTENCE.md) owns the current format.

- **One owner.** Add a rule to its owning document, then link to it from summaries. Do not paste the same rule into README, AGENTS, and the design system.
- **TOC for long documents.** Every document longer than ~100 lines has a top-level Contents block. Update it when adding or renaming a top-level section.
- **No append-only sections.** Insert content into the correct section. If a section grows into a distinct topic, promote it to a top-level section with a heading, not a numbered fragment like `8.1`.
- **Cross-reference, don’t duplicate.** Prefer `[UI rules §9](./UI_RULES.md#9-shared-ui-contracts)` over a second prose copy.
- **Changing behavior changes docs.** A UI-visible change updates the owning contract and its screenshots if visuals changed.
- **Keep indexes current.** Add new docs to this index and to the README “Planning and architecture” table.
- **Documentation is acceptance work.** A feature with stale or contradictory docs is not complete.
