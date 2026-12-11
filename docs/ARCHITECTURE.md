# Architecture

## Current application

The current application is a self-contained HTML document in index.html. It includes its own CSS and JavaScript and can be opened directly in a modern browser.

The initial migration deliberately keeps this working editor intact. Splitting it into modules before the project format and new tool boundaries are designed would add risk without providing an immediate user benefit.

## Existing editor responsibilities

The current application contains:

- Multi-file editor state and file navigation.
- Code editing, syntax highlighting, and editor navigation.
- Live preview and preview-console capture.
- Browser draft persistence.
- IndexedDB-backed asset storage with a browser-storage fallback.
- Find/replace and basic HTML issue checks.
- Responsive editor/preview presentation.

The existing storage keys are intentionally retained during the branding migration so previously saved browser drafts and assets are not needlessly orphaned.

## Intended application boundaries

As the studio grows, responsibilities should be separated into clear modules:

- **Project manager:** project metadata, file tree, open/save/recovery.
- **Editor:** source editing, language services, search, and diagnostics.
- **Asset manager:** imported files, metadata, previews, and references.
- **Scene editor:** canvas, objects, layers, transforms, and layout.
- **Animation tools:** timelines, keyframes, and sprite clips.
- **Audio tools:** audio assets, previews, and event wiring.
- **Runtime:** preview sandbox, game helpers, and input routing.
- **Build/export:** validation, packaging, and static web output.

These are design boundaries, not modules that already exist.

## Design constraints

1. Keep the app usable without a mandatory account or hosted backend.
2. Keep game source readable and editable as normal web technologies.
3. Make visual tools generate or edit understandable project data.
4. Keep project and asset formats portable.
5. Preserve existing editor behavior while introducing changes in small, testable steps.
6. Do not make a planned feature appear available until it is implemented and verified.
