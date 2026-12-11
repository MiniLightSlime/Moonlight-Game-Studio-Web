# Roadmap

This roadmap distinguishes working features from planned systems. A checked item is implemented in the current application; an unchecked item is not yet available.

## 1. Editor foundation

**Status: available**

- [x] Multi-file code editor.
- [x] HTML, CSS, JavaScript, JSON, Markdown, and plain-text editing.
- [x] Syntax highlighting, find/replace, word wrap, and keyboard navigation.
- [x] Live preview with a sandboxed console.
- [x] Local draft recovery and browser asset storage.
- [x] File and folder importing.
- [x] Responsive editor/preview layout.

## 2. Project workspace

**Status: first project workflow available**

- [x] Project name, design resolution, and starting page settings.
- [x] Create projects from blank, clicker, platformer, top-down, puzzle, and visual-novel templates.
- [x] Portable `.mgsp` project save/open format.
- [x] Project files include imported binary assets.
- [x] Export a complete static web project as ZIP.
- [ ] Recent-project library with multiple independent browser workspaces.
- [ ] Project file tree with rename, move, duplicate, and folder creation.
- [ ] Project schema migrations and automatic backup snapshots.
- [ ] Dependency graph and unused-file report.

## 3. Visual design tools

**Status: basic 2D scene workflow available**

- [x] Canvas scene designer with rectangle, circle, text, and image objects.
- [x] Layer selection, object dragging, and property inspector.
- [x] Basic paintable tilemap layers.
- [x] Save scene data as JSON and generate editable HTML output.
- [ ] Transform gizmos, snapping, alignment guides, and multi-select.
- [ ] Reusable prefabs/components and nested scene composition.
- [ ] UI layout editor for menus, HUDs, anchors, and responsive constraints.
- [ ] Tileset palette, tile collision flags, autotiling, and map layers.
- [ ] Scene transitions and a multi-scene project view.

## 4. Assets and sprites

**Status: asset browser, pixel-art drawing, and sprite slicing available**

- [x] Asset browser with image, audio, video, font, and generic file previews.
- [x] Import assets and retain their project-relative paths.
- [x] Pixel-art sprite editor with pencil, eraser, fill, eyedropper, line, rectangle, color palette, and mirror drawing.
- [x] Pixel-perfect zoom and grid, undo/redo history, canvas resizing, flipping, and rotation.
- [x] Import project images or local images into the sprite editor without changing the source asset.
- [x] Export transparent PNG sprites and save them into the project.
- [x] Sprite-sheet slicing by rows, columns, margin, and spacing.
- [x] Export individual PNG frames and JSON frame metadata.
- [ ] Sprite atlas packing and automatic trimming.
- [ ] Animation clips and sprite animation preview.
- [ ] Asset tags, search by type, and usage references.
- [ ] Image optimization, audio conversion, and web export size reports.
- [ ] Font preview controls and bitmap-font import.

## 5. Animation and audio

**Status: asset preview only**

- [ ] Timeline with keyframes, tracks, easing, and playback controls.
- [ ] Sprite animation clips and animation state machines.
- [ ] Reusable animation presets.
- [ ] Audio mixer with master/music/SFX buses.
- [ ] Audio timeline, looping regions, and event triggers.
- [ ] Spatial audio helpers and volume automation.

## 6. Game systems

**Status: starter templates and code snippets available**

- [x] Starter templates for several common 2D game genres.
- [x] Reusable snippets for loops, input, collision, save data, scenes, particles, audio, and tile lookup.
- [ ] Optional game runtime with a scene manager and lifecycle.
- [ ] Input maps for keyboard, mouse, touch, and gamepad.
- [ ] Collision shapes, collision layers, raycasts, and optional 2D physics.
- [ ] Camera follow, shake, zoom, and viewport scaling helpers.
- [ ] UI widgets, menus, HUDs, and accessibility helpers.
- [ ] Save slots, settings, checkpoints, and localization helpers.
- [ ] Visual event sheets or node-based scripting.
- [ ] Multiplayer/networking starter systems.

## 7. Test, debug, and profile

**Status: static checks and device preview available**

- [x] HTML structure checks.
- [x] Duplicate HTML ID checks.
- [x] Missing local HTML, CSS, and JavaScript dependency checks.
- [x] Missing title and viewport-meta warnings.
- [x] Desktop, laptop, tablet, and mobile preview presets.
- [x] Fullscreen preview.
- [ ] JavaScript syntax diagnostics and richer source locations.
- [ ] Project-wide search and replace.
- [ ] Frame-time, memory, draw-call, and asset-size inspection.
- [ ] Touch and gamepad input simulator.
- [ ] Automated test scenes and repeatable regression checks.
- [x] GitHub Actions validation for JavaScript syntax, tool interface IDs, templates, snippets, project-path safety, ZIP structure, and generated PWA worker syntax.
- [ ] Runtime pause, step, variable watch, and event tracing.

## 8. Export and publishing

**Status: static ZIP and PWA file generation available**

- [x] Portable editable project export.
- [x] Static web ZIP export with folders and binary assets.
- [x] PWA manifest, icon, service worker, and offline fallback generation.
- [ ] Export validation with a detailed build report.
- [ ] Minification and optional asset compression.
- [ ] GitHub Pages publishing workflow.
- [ ] Export presets for common hosting providers.
- [ ] Optional desktop wrapper packaging.
- [ ] Versioned builds and reproducible release manifests.

## 9. Extensibility and quality of life

- [ ] Command palette and configurable shortcuts.
- [ ] Theme and editor preference settings.
- [ ] Plugin API for custom panels, tools, and project validators.
- [ ] Optional AI-assisted code explanations and game-system scaffolding.
- [ ] Optional Git integration and visual change review.
- [ ] Optional collaboration with explicit self-hosting/privacy controls.

## Suggested development order

1. Stabilize the project format, file tree, and asset references.
2. Improve the 2D scene editor, tilemaps, and UI layout tools.
3. Add a real runtime layer for scenes, input, cameras, and collision.
4. Build the animation and audio workflows on top of that runtime.
5. Improve validation, profiling, and export automation.

The current application should remain useful as a code editor throughout this expansion. Visual authoring must never make the underlying HTML, CSS, JavaScript, or project data inaccessible.
