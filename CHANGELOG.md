# Changelog

Notable project changes are recorded newest first.

## Unreleased

## [0.4.5] - 2026-12-18

### Improved
- Add persistent drag-and-drop ordering for Project Files and smooth, live editor-tab reordering.
- Group project folders beneath files and reduce file-browser selection checkbox size.
- Explain the double-click Code/Preview divider shortcut for centering the split.
- Add keyboard reordering for files and tabs with Alt+Up/Down, focus restoration, and screen-reader announcements.
- Improve keyboard navigation with a skip-to-editor link, clearer shortcut instructions, visible focus indicators, and reduced-motion support.
- Expand accessibility documentation and regression coverage.

### Fixed
- Validate imported binary assets before workspace creation, including data URL format, strict Base64 encoding, MIME type agreement, and decoded byte-size consistency.
- Reject malformed project assets before they can create an invalid workspace.

## [0.4.4] - 2026-12-18

### Improved
- Refresh the workspace with a unified midnight, sapphire, and ice-blue visual system, consistent spacing and control sizing, and shared typography.
- Allow editor file tabs to be rearranged with drag and drop, preserving their order per workspace.
- Make Project Files folders collapsible, including Sprites, while keeping sprite assets available in the sidebar finder.

### Fixed
- Remove redundant Folder and project-settings gear controls while keeping project settings accessible from the active project tab.
- Show the expanded or collapsed state of Keyboard shortcuts with a matching directional indicator.
- Keep sprite assets out of the editor tab strip without hiding them from Project Files.
- Update regression coverage for the revised navigation and workspace interactions.

## [0.4.3] - 2026-12-18

### Fixed
- Preserve missing-asset recovery warnings when switching projects instead of replacing them with a success notification.
- Roll back failed workspace switches and restore the previously active project when recovery or tab persistence fails.
- Keep the configured starting page synchronized when its file is renamed.
- Restrict automatic source-reference updates during file renames to exact quoted paths, avoiding unrelated text replacement.
- Report partial bulk file-removal failures without presenting the operation as a complete success.
- Correct the HTML fallback-page match used when a new or imported project has no valid configured start page.

### Improved
- Expand browser smoke and static validation coverage for recovery warnings, failed project switches, file renames, and fallback start-page selection.

## [0.4.2] - 2026-12-17

### Added
- Keep multiple projects open as independent workspaces, each with its own files, assets, preview-page data, editor state, and recovery snapshot.
- Restore open projects and their unsaved workspace edits after restarting the browser.
- Rename project files while preserving their folder paths and updating project references.
- Edit existing PNG sprites in place from the sprite editor.

### Fixed
- Prevent identically named files and assets in separate projects from colliding in browser storage.
- Preserve existing recovery backups when a new oversized draft cannot be stored.
- Fall back to localStorage when IndexedDB asset persistence is unavailable, with error handling.

### Improved
- Open or import a project as an additional workspace instead of replacing projects already open.
- Keep preview state synchronized when switching between project workspaces.
- Improve asset saving, project switching, and workspace recovery coverage.

## [0.4.1] - 2026-12-17

### Fixed
- Keep the full preview accessible when responsive content extends beyond the visible frame, including when the console is open.

### Improved
- Organize imported assets into navigable project folders with breadcrumbs, compact folder rows, and a dedicated folder-import action.
- Preserve nested asset paths such as `sprites/player.png` so image references are clear and remain intact in project and web exports.

### Verification
- Add browser smoke coverage for preview/status-bar separation with the console open, asset folder navigation, and bulk asset removal within a folder.

## [0.4.0] - 2026-12-16

### Added
- Save the configured starting page as a standalone HTML program by embedding supported local CSS, JavaScript, SVG, and media assets.

### Improved
- Keep the live preview running when switching the active editor file; selecting a file to edit no longer changes or reloads the running page.
- Separate project creation, settings, and editable .mgsp open/save from static website build/export, removing duplicated actions.
- Combine file and folder selection under Open, offer current-file, editable-project, and standalone-HTML save choices, and clarify the Save control's accessible name.
- Simplify the editor/preview divider and add a disclosure arrow to the keyboard-shortcuts control.

### Removed
- Remove the offline PWA file generator and its manifest, service-worker, and offline-fallback output workflow.

### Verification
- Cover persistent preview state, separate project/build actions, file/folder opening, save choices, and standalone HTML export.
- Reject unsupported standalone-export dependencies (JavaScript modules/dynamic imports, srcset, CSS @import, and missing local assets) instead of silently producing incomplete files.

## [0.3.2] - 2026-12-15

### Improved
- Reduce pixel-editor transparency checkerboard squares to cover 2 × 2 sprite pixels, scaling with canvas zoom.
- Add a high-contrast, zoom-aware outline and live coordinates for the pixel under the pointer; keep the overlay out of saved and exported sprite artwork.

### Verification
- Expand static validation and browser smoke coverage for checkerboard sizing, hover alignment, coordinate updates, and pointer-leave cleanup.

## [0.3.1] - 2026-12-15

### Improved
- Replace browser confirmation popups for project-file and asset removal with accessible in-app confirmation checks.
- Add checkbox-based asset multi-selection, select-visible support, selected counts, and bulk removal while preserving unselected assets.
- Standardize interface typography and semantic colors with a shared font, a compact type scale, and consistent text and surface tokens.

### Verification
- Expand static validation and Playwright browser coverage for partial selection, select-visible removal, in-app acknowledgement, mobile file removal, and confirmation dismissal.

## [0.3.0] - 2026-12-15

### Improved
- Move the editor core and workspace shell into dedicated, independently cacheable JavaScript and CSS files, and extract starter templates and reusable snippets into their own modules.
- Improve mobile Code / Preview switching with accessible selected-state semantics and add polite announcements for editor status updates.
- Refine touch targets, narrow toolbar wrapping, dialog scroll containment, long-content wrapping, visible keyboard focus, reduced-motion behavior, and forced-colors support.
- Expand browser smoke coverage for accessible control names, mobile view state, and keyboard dialog focus trapping, Escape dismissal, and focus restoration.

### Documentation
- Add the UI/UX review with audit findings, architecture notes, verification scope, and follow-up opportunities.
- Expand static and browser validation across the extracted modules, templates, snippets, responsive layouts, dialogs, and project workflows.
- Verify the release ZIP includes the extracted core, shell, template, and snippet modules.

## [0.2.0] - 2026-12-14

### Improved
- Move studio tools into a dedicated sidebar navigation and reduce the top bar to project and file actions.
- Reorganize the workspace shell with a calmer sapphire hierarchy, compact project-file controls, and more distinct editor and preview panels.

## [0.1.2] - 2026-12-14

### Fixed
- Route the pixel sprite editor through the shared modal lifecycle so background content is inert and keyboard focus returns to its launcher.
- Resolve sprite-save path collisions case-insensitively to match project import and export rules.
- Preflight every generated PWA output path so a binary-asset conflict cannot leave a partially generated PWA setup.
- Use stable content-based PWA cache versions, cache only within the active project cache, refresh files from the network when online, keep runtime cache writes alive, and precache the selected start page without assuming a root index file.
- Validate project imports before replacing the workspace, persist imported assets in one IndexedDB transaction, reject malformed or conflicting paths, and enforce project-file, aggregate-content, and per-file size limits.
- Reject unsafe cross-platform file paths and case conflicts, cap editor layout width, calculate editor metrics in one pass, defer draft saves for large active files, pause automatic localStorage drafts above 2 MB with a clear save-project warning, and check source-image dimensions before sprite decoding.
- Confirm replacement of existing generated PWA files, give sprite-sheet metadata unique paths, and save clicker upgrade prices with game progress.
- Trap focus in open dialogs, make background content inert, restore focus on close, and give compact top-bar actions explicit accessible names.
- Resolve project-relative JavaScript module imports and sibling HTML navigation in the live preview; changing the project start page now changes the preview.

### Improved
- Add browser smoke tests for modal accessibility, start-page preview, multi-page navigation, ES modules, and clicker save restoration.
- Run CI on Node.js 24 with current checkout/setup actions.

- Give Project, all five studio tools, Open files, Folder, and Save one shared button style and equal-width layout while preserving Save's blue primary color.
- Apply a unified visual overhaul across the workspace, tool dialogs, controls, and pixel editor while preserving the existing blue palette, Inter/system font stack, and 4px spacing rhythm.
- Scale the transparency checkerboard with canvas zoom so each square covers a 4 × 4 block of sprite pixels.
- Keep the five remaining studio tools directly visible in the main top bar, wrapping into a second row on narrow screens instead of scrolling.
- Remove the 2D scene designer and its scene-generation workflow to keep the workspace focused on code, assets, sprites, checks, and export.

## [0.1.1] - 2026-12-11

### Added
- Start the pixel-art editor with a 16 × 16 canvas that automatically fits the available screen space, with a one-click Fit control.
- Add a dedicated pixel-art sprite editor with pencil, eraser, flood fill, eyedropper, line and rectangle tools, palette, mirror drawing, undo/redo, canvas transforms, and transparent PNG export.
- Add project-image import and non-destructive sprite saving into the project's `sprites/` folder.
- Publish the studio through GitHub Pages from the root of the `main` branch, with automatic updates on pushes.
- Document the live website URL and the GitHub Pages setup in the project README.

### Improved
- Make repeated sprite saves update the existing saved sprite, cancel interrupted pointer strokes, and route Ctrl+S to the sprite editor while it is open.
- Protect project files from accidental removal with an explicit remove confirmation; bind preview storage updates to their originating page.
- Guard ZIP exports against duplicate paths and ZIP32 size limits; make scene imports size-safe and limit extreme object/tilemap data.
- Correct AAC, FLAC, and MOV asset import types; restrict generated PWA offline fallback to navigation requests and encode cached project paths.
- Refresh the editor and tool panels with a calmer, more consistent dark-blue interface, clearer hierarchy, and more responsive layouts.
- Fix duplicated scene-designer help text and keep the sprite-sheet slicer alongside the new drawing workflow.

## [0.1.0] - 2026-12-11

### Added
- Add project management with editable project settings and six starter templates: blank, idle/clicker, platformer, top-down, puzzle, and visual novel.
- Add portable `.mgsp` project save/open with source files, settings, and imported binary assets.
- Add static web ZIP export with folder preservation and a project manifest.
- Add an asset browser with image, audio, video, and font previews.
- Add sprite-sheet slicing with configurable rows, columns, margin, and spacing; export PNG frames and JSON metadata.
- Add a 2D scene designer for shapes, text, imported images, layers, and paintable tilemaps.
- Add scene JSON saving and editable HTML scene generation.
- Add project diagnostics for HTML structure, duplicate IDs, missing local references, and page metadata.
- Add desktop, laptop, tablet, and mobile preview presets plus fullscreen preview.
- Add reusable game-development snippets for game loops, input, collision, save data, scenes, particles, audio, tile lookup, and more.
- Add PWA generation for a web manifest, icon, service worker, and offline fallback page.
- Add automated GitHub Actions validation for editor syntax, interface wiring, templates, snippets, path safety, ZIP structure, and generated PWA worker syntax.

### Improved
- Migrate the Offline HTML Studio v1.12.0 Sapphire Redesign into Moonlight Game Studio as its editor foundation.
- Update the visible application branding while preserving existing editor behavior and browser storage keys.
- Separate the game-design tools into local CSS and JavaScript modules while keeping the core editor and its saved browser data compatible.
- Add project overview, feature guide, roadmap, ideas backlog, and architecture documentation.
- Display the application version in the browser title and workspace header.

### Verification
- Add a repeatable Node.js validation script and GitHub Actions workflow.
- Validate all six project templates, the reusable snippet library, project-path safety, ZIP structure, and generated PWA service-worker syntax.

### Notes
- This is the first versioned release of Moonlight Game Studio Web.
- The application is a static browser-based workspace; no package installation, backend, or external runtime dependency is required.
- Larger systems such as a full animation timeline, physics editor, visual scripting, audio mixer, and multi-scene runtime remain on the roadmap.
