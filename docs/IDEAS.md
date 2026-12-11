# Feature ideas backlog

This is the wider product vision. Items in this document are ideas, not current features. The [roadmap](../ROADMAP.md) tracks implementation status.

## Scene and visual authoring

- Multi-select, alignment, snapping, guides, transform handles, zoom, and pan.
- Reusable prefabs, nested scenes, components, and property overrides.
- UI layout editor for menus, HUDs, anchors, responsive constraints, and navigation.
- Rich tilemap workflow: tileset palette, collision flags, layers, autotiling, and terrain rules.
- Scene graph search, grouping, locking, visibility, and reusable object collections.
- Optional 3D scene editor as a separate renderer rather than complicating the 2D workflow.

## Animation

- Timeline with tracks, keyframes, markers, easing curves, and playback controls.
- Sprite animation clips and animation state machines.
- Animation preview with onion-skinning and frame duration controls.
- Reusable transitions and motion presets.
- Animation event callbacks for sound, particles, and gameplay actions.

## Runtime and gameplay systems

- A small optional 2D runtime with scene lifecycle and deterministic update steps.
- Input maps for keyboard, mouse, touch, and gamepad.
- Camera follow, zoom, shake, dead zones, and split-screen helpers.
- Collision shapes, collision layers, raycasts, triggers, and optional physics.
- Reusable UI widgets, menus, dialog boxes, HUDs, and accessibility helpers.
- Save slots, settings, checkpoints, achievements, and localization.
- Visual event sheets or node-based scripting alongside normal JavaScript.
- Multiplayer/networking helpers and example lobbies.

## Audio and effects

- Audio mixer with master, music, ambience, and sound-effect buses.
- Audio timeline, looping regions, event triggers, and volume automation.
- Spatial audio and positional sound.
- Particle editor with presets, curves, emitters, and preview controls.
- Screen transitions, shaders, post-processing, and lightweight visual effects.

## Asset pipeline

- Sprite atlas packing, trimming, rotation, and duplicate detection.
- Image optimization and export size reports.
- Audio conversion and format recommendations.
- Font preview controls, bitmap-font import, and text measurement.
- Asset tags, folders, usage references, and missing/unused asset reports.
- Drag-and-drop asset assignment from the browser into scenes and UI layouts.

## Coding and debugging

- Project-wide search and replace.
- JavaScript syntax checking and richer CSS/HTML diagnostics.
- Autocomplete, code folding, bracket matching improvements, and formatting.
- Command palette and configurable keyboard shortcuts.
- Runtime pause, step, variable watch, event tracing, and source maps.
- Frame-time, memory, draw-call, and asset-size profiler.
- Automated test scenes and repeatable regression checks.
- Optional TypeScript support with a lightweight browser-compatible workflow.

## Export and publishing

- Minification and optional asset compression.
- Export presets for GitHub Pages and other static hosts.
- Guided GitHub Pages publishing from a repository.
- Versioned builds, reproducible manifests, and build validation reports.
- Optional desktop packaging with a thin wrapper.
- Optional PWA update/version management and offline cache controls.

## Extensibility and collaboration

- Plugin API for custom panels, tools, project templates, and validators.
- Optional AI assistance for code explanations, scaffolding, and project-aware help.
- Optional Git integration with diff and history review.
- Self-hosted collaboration with explicit roles and conflict handling.
- Optional cloud sync only if it can remain transparent and user-controlled.

## Product principles

- Code-first and visual-first workflows should coexist.
- Generated code and project data must remain readable.
- Core editing and exporting should work without an account.
- Network-connected features should be optional and clearly disclosed.
- New tools should reuse the same project and asset formats instead of inventing isolated storage systems.
