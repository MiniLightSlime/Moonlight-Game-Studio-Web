# Roadmap

This roadmap describes the intended direction. Items are plans until they are implemented and tested in the application.

## 1. Editor foundation

**Status: migrated**

- [x] Multi-file code editor.
- [x] HTML, CSS, and JavaScript editing.
- [x] Live preview and preview console.
- [x] Local draft recovery and browser asset storage.
- [x] File and folder importing.
- [x] Find and replace.
- [ ] Formal project files with reliable open, save, and reopen workflows.
- [ ] Project-aware asset paths and dependency checks.

## 2. Project workspace

- [ ] Create, open, rename, duplicate, and close projects.
- [ ] Project tree with folders, files, and asset categories.
- [ ] Recent projects and recovery after an interrupted session.
- [ ] Project settings for title, viewport, scaling, and startup scene.
- [ ] Templates for common web game types.

## 3. Visual design tools

- [ ] Canvas and scene editor.
- [ ] Select, move, resize, align, and layer objects.
- [ ] Layout guides, snapping, and responsive viewport presets.
- [ ] Reusable UI elements and visual component editing.
- [ ] Direct handoff between visual editing and source code.

## 4. Assets and sprites

- [ ] Central asset library with image, audio, font, and data previews.
- [ ] Sprite and spritesheet tools.
- [ ] Tilemap editor.
- [ ] Asset metadata, dimensions, and usage references.
- [ ] Safe import and export without silently changing original assets.

## 5. Animation and audio

- [ ] Timeline and keyframe editor.
- [ ] Sprite animation preview.
- [ ] Animation states and reusable clips.
- [ ] Audio library, playback preview, and volume controls.
- [ ] Basic audio event and track management.

## 6. Game systems

- [ ] Input mapping for keyboard, mouse, and touch.
- [ ] Scene transitions and reusable scene logic.
- [ ] Collision helpers and simple 2D physics tools.
- [ ] Camera and viewport helpers.
- [ ] UI, menus, and responsive HUD components.
- [ ] Optional starter systems that remain editable in JavaScript.

## 7. Test, debug, and profile

- [ ] Better runtime error grouping and source locations.
- [ ] Project-wide search and validation.
- [ ] Frame timing and performance inspection.
- [ ] Device-size and touch-input testing.
- [ ] Repeatable test scenes and regression checks.

## 8. Export and publishing

- [ ] Export a complete project as a ZIP.
- [ ] Produce a clean static web build.
- [ ] Validate missing assets and broken references before export.
- [ ] GitHub Pages publishing guidance.
- [ ] Optional PWA/offline packaging.

## Development order

Prioritize project management and asset handling before the larger visual editors. The project format and asset paths need to be dependable first; scene, sprite, animation, and audio tools should build on that foundation instead of introducing separate incompatible storage systems.
