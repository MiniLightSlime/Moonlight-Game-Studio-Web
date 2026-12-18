# Architecture

## Current application

The application is a browser-first workspace made from local files:

- `index.html` contains the original editor shell, code editor, preview, and console.
- `studio-core.js` owns editor state, browser draft recovery, IndexedDB-backed asset storage, and the core editor bridge.
- `studio-tools.js` adds the workspace manager, project recovery/close/reopen flow, templates, asset browsing, sprite slicing, diagnostics, snippets, and static web ZIP export.
- `sprite-editor.js` provides a separate pixel-art editor that uses the core asset bridge to import and save project sprites.
- `studio-tools.css` contains the additional tool and modal styling, including the pixel-art workspace.
- The application shell keeps project/file actions in the header, studio-tool launchers in the sidebar, and the project file list directly beneath them.

The files are loaded locally by the browser. There is no package installation, build step, remote runtime library, or required backend. The `scripts/validate.mjs` check is run by GitHub Actions on pushes and pull requests.

## Core editor responsibilities

The original editor remains responsible for:

- Multi-file editor state and file navigation.
- Code editing, syntax highlighting, and editor navigation.
- Live preview and preview-console capture, with the running page selected independently from the active editor file.
- Browser draft persistence.
- IndexedDB-backed asset storage with a browser-storage fallback.
- Find/replace and basic HTML issue checks.
- Responsive editor/preview presentation.

The original `offline-html-studio-*` storage identifiers are intentionally retained so existing browser drafts and imported assets are not needlessly orphaned.

## Tool integration boundary

The core editor exposes a small `window.MoonlightStudio` bridge after initialization. The tool layer and pixel-art editor use it for file access, file creation/removal, asset persistence, editor activation, diagnostics navigation, and preview refresh.

The tool layer also exposes the shared modal open/close lifecycle through the bridge so integrated tools use the same focus, inert-background, and accessibility behavior.

The bridge is an integration boundary, not a public plugin API yet. New tools should avoid reaching into core closure variables directly.

## Project format and persistence

- `.mgsp` is a versioned JSON project container with project settings and a list of files.
- Text files are stored as text.
- Binary assets are embedded as data URLs in the portable project file and written to IndexedDB when opened.
- The browser draft remains a recovery convenience, not the only project backup.
- Static ZIP export preserves relative file paths and includes a small `moonlight-project.json` manifest.

Project imports reject absolute paths, parent-directory traversal, duplicate paths, and oversized files before replacing the current workspace.

## Intended application boundaries

As the studio grows, responsibilities should be separated into clearer modules:

- **Project manager:** project metadata, file tree, open/save/recovery, and project migrations.
- **Editor:** source editing, language services, search, and diagnostics.
- **Asset manager:** imported files, metadata, previews, references, and optimization.
- **Animation tools:** timelines, keyframes, sprite clips, and state machines.
- **Audio tools:** audio assets, previews, mixing, and event wiring.
- **Runtime:** preview sandbox, scene lifecycle, input routing, physics, and game helpers.
- **Build/export:** package the current project as a deployable static web ZIP.

These boundaries describe the direction of the product; advanced animation, physics, audio mixing, and visual scripting are not implemented yet.

## Design constraints

1. Keep the app usable without a mandatory account or hosted backend.
2. Keep game source readable and editable as normal web technologies.
3. Make visual tools generate or edit understandable project data.
4. Keep project and asset formats portable.
5. Preserve existing editor behavior while introducing changes in small, testable steps.
6. Do not make a planned feature appear available until it is implemented and verified.
7. Validate imported project paths and avoid unsafe ZIP entry paths.
8. Keep optional publishing and collaboration features opt-in.
