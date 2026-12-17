# UI/UX and maintainability review

This document records the UI/UX, accessibility, responsive-design, and maintainability review of the current Moonlight Game Studio workspace. The changes preserve the existing editor, project, asset, sprite, diagnostics, snippets, and export workflows while making the application shell easier to maintain and more usable across input methods and screen sizes.

## Findings

### Structure and maintainability
- The main document had accumulated a large inline editor implementation and a substantial inline stylesheet alongside the HTML shell, making routine markup and layout work harder to review.
- The studio tools and sprite editor were already separate modules. Moving the core editor, shell stylesheet, starter templates, and snippet catalog into dedicated files creates clearer boundaries and allows browser caching without changing the public `window.MoonlightStudio` API.
- The stylesheet still contains historical override sections. A focused final section is used for the new accessibility and responsive refinements; a full CSS consolidation should be a separate, screenshot-verified change to avoid unintentionally changing cascade behavior.

### UI and responsive behavior
- Compact file rows and tool launchers needed more practical touch targets.
- Narrow editor toolbars needed to wrap rather than force cramped horizontal rows.
- Dialog content needed to contain its own scroll gestures, and long status messages and filenames needed safe wrapping.
- The mobile Code / Preview switch needed an explicit, perceivable selected state.

### Accessibility
- Keyboard focus needed to remain visible across native controls, custom cards, and tool launchers.
- Dialogs needed consistent focus entry, trapping, Escape dismissal, and focus restoration.
- Mobile view controls needed accessible names, relationships, and state.
- Status updates needed to be announced without forcing users to hunt for changing text.
- Reduced-motion and forced-colors preferences needed to cover the tool surfaces as well as the original shell.

## Changes in this branch

- Extracted the core editor script from `index.html` into `studio-core.js`, retaining the existing deferred script order and public `window.MoonlightStudio` API.
- Extracted the main shell stylesheet into `studio-shell.css`, loaded before the tool-specific stylesheet.
- Extracted starter templates into `studio-templates.js` and reusable code examples into `studio-snippets.js`.
- Updated the HTML shell to load the modules in dependency order.
- Increased practical touch target sizes for file and tool rows and enlarged tab-close hit areas.
- Added multi-select checkboxes to project files with Select all, Clear, and a guarded Remove selected workflow; selection does not change the active editor file.
- Added per-project settings and close controls to every project tab. Closed workspaces retain their IndexedDB recovery snapshot and can be reopened from the project-tab selector; at least one workspace must remain open.
- Improved workspace-save failure handling so a failed recovery write blocks project switching or project creation and reports the problem.
- Kept missing or unreadable binary asset entries visible during workspace restoration and warned the user instead of silently dropping them.
- Corrected project file indentation so hierarchy is applied once, and expanded file-selection hit areas to 24 × 24 CSS pixels.
- Improved narrow-screen toolbar wrapping, mobile spacing, dialog overscroll containment, stable dialog scrollbars, and wrapping for status metadata and toast messages.
- Added visible keyboard focus, reduced-motion refinements, and forced-colors support.
- Added explicit `aria-controls` and `aria-pressed` semantics to the mobile Code / Preview controls and synchronized their state as the view changes.
- Made the editor status a polite live region.
- Expanded Playwright smoke tests to check accessible names, mobile view state, keyboard focus trapping, Escape dismissal, and focus restoration across all six dialogs.

## Verification

- GitHub Actions static validation passed on the updated PR changes. Playwright browser smoke tests were expanded for project-tab close/reopen, missing-asset recovery, failed-save protection, and bulk file removal; the latest browser run is the final acceptance check.
- The browser suite covers responsive widths from 320px through desktop, visible workspace and dialog control names, all six dialogs, mobile view state, keyboard dialog behavior, project preview and navigation, ES module imports, clicker save restoration, and PWA path-conflict safety.
- The release metadata update is limited to the app version, `VERSION`, changelog, and release documentation; the final PR checks provide the authoritative test result.
- The release packaging workflow is updated to verify that every extracted editor module is included in the distributable ZIP.
- No screenshot-based visual comparison or dedicated runtime performance benchmark was run.

## Follow-up opportunities

These remain separate follow-ups because they need focused implementation and verification:
- Add targeted fault-injection coverage for browser storage quota failures, corrupt assets, mixed valid/invalid imports, and near-limit file replacement.
- Consolidate historical CSS sections after capturing reference screenshots and verifying every tool modal and sprite-editor state.
- Split the largest editor and tools modules along tested responsibility boundaries; avoid a mechanical split that changes script initialization or the public core bridge.
- Add a lightweight performance budget for initial script parse/execute time and large project previews, then benchmark representative project sizes.
