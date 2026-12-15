# UI/UX and maintainability review

This review accompanies the `ui-ux/accessibility-polish-2026-12` branch. It is intentionally scoped as a safe first cleanup pass: preserve the existing editor, project, asset, sprite, diagnostics, snippets, and export behavior while improving the application shell and making the core easier to maintain.

## Findings

### Structure and maintainability
- The main document had accumulated a large inline editor implementation (about 78 KB) and a substantial inline stylesheet alongside the HTML shell. This made routine markup and layout work harder to review.
- The repository already separates the studio tools and sprite editor, so keeping the core editor in its own script and the shell styles in a cached stylesheet creates a more consistent structure without changing its runtime API.
- The stylesheet has accumulated several historical override sections. A focused final section is used for the new accessibility and responsive refinements; a full CSS consolidation should be a separate, screenshot-verified change to avoid changing cascade behavior unintentionally.

### UI and responsive behavior
- The editor and tool dialogs contain many compact controls. On touch screens, small file rows and tool launchers are harder to target accurately.
- At narrow widths, editor toolbar controls need permission to wrap instead of forcing the pane to remain a single row.
- Dialog content should contain its own scroll gestures so scrolling inside a long tool panel does not unexpectedly scroll the page behind it.
- Status and preview metadata should be allowed to wrap when filenames or messages are long.

### Accessibility
- Keyboard focus should remain clearly visible across native controls, custom cards, and tool launchers.
- Reduced-motion preferences should cover animations and transitions added by the different tool surfaces, not just the original shell controls.
- High-contrast / forced-colors modes need a visible focus indicator and borders that do not rely solely on subtle background color differences.

## Changes in this branch

- Extracted the core editor script from `index.html` into `studio-core.js` and loaded it as a deferred script before the existing deferred tool scripts.
- Extracted the main shell stylesheet into `studio-shell.css`, leaving the HTML document focused on structure and loading the shell CSS before the tool-specific overrides. This keeps the existing execution order and public `window.MoonlightStudio` API.
- Updated static validation to syntax-check the extracted core script and to check that the HTML shell references it instead of embedding the large implementation.
- Increased the practical touch target height for file and tool rows, and enlarged tab-close hit areas.
- Added consistent keyboard focus treatment, including tool cards and other custom interactive surfaces.
- Improved narrow-screen toolbar wrapping and touch spacing.
- Contained dialog overscroll, stabilized dialog scrollbars, and allowed status metadata and toast messages to wrap safely.
- Added reduced-motion and forced-colors refinements.

## Verification

- The existing static validation suite has been updated to cover the extracted script and still checks the editor/tool/sprite scripts, project safety helpers, templates, snippets, ZIP generation, and PWA behavior.
- The existing Playwright browser smoke suite should run in CI on the pull request, covering desktop/tablet/mobile layout, navigation, tool launchers, and horizontal overflow.
- No version, changelog, release, tag, or deployment files are changed by this branch.

## Follow-up opportunities

These are deliberately not bundled into this first pass because they need more focused interaction tests:
- Split the core editor into smaller modules (file model, editor view, preview bridge, persistence, and keyboard commands) behind the current public API.
- Add automated keyboard-only checks for modal focus entry/exit, Escape behavior, and focus restoration.
- Consolidate historical CSS sections after capturing reference screenshots and verifying every tool modal and sprite-editor state.
- Add a lightweight performance budget for initial script parse/execute time and large project previews.
