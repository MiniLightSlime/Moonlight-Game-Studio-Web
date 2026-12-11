# Moonlight Game Studio Web

Moonlight Game Studio is a browser-based workspace for designing, coding, testing, and packaging web games. It keeps normal HTML, CSS, and JavaScript editable while adding visual tools around the code.

**Open the hosted studio:** [Moonlight Game Studio](https://minilightslime.github.io/Moonlight-Game-Studio-Web/)

**Latest release:** [Moonlight Game Studio v0.1.0](https://github.com/MiniLightSlime/Moonlight-Game-Studio-Web/releases/tag/v0.1.0) · [Download the ZIP](https://github.com/MiniLightSlime/Moonlight-Game-Studio-Web/releases/download/v0.1.0/Moonlight-Game-Studio-Web-v0.1.0.zip)

## Current status

**Editor foundation plus the first integrated game-design toolset.** The application is still early, but it now has working project, asset, scene, diagnostics, and export workflows.

### Code workspace

- Multi-file editor with HTML, CSS, JavaScript, JSON, Markdown, and other text files.
- Syntax highlighting, line navigation, find/replace, word wrap, and keyboard shortcuts.
- Live preview with a sandboxed console and per-page localStorage simulation.
- Local draft recovery and browser-backed asset storage.
- Import individual files or whole folders.

### Project workflow

- Create a project from blank, idle/clicker, platformer, top-down, puzzle, or visual-novel templates.
- Set project name, design resolution, and starting HTML page.
- Save and reopen a portable `.mgsp` project file containing source files and imported binary assets.
- Export a static web project as a ZIP while preserving folder paths.

### Visual and asset tools

- Asset browser with image, audio, video, font, and other-file previews.
- Pixel-art sprite editor with drawing tools, a color palette, mirror mode, undo/redo, pixel zoom/grid, and transparent PNG export.
- Sprite-sheet slicer that exports individual PNG frames and frame metadata.
- 2D scene designer with layers, rectangles, circles, text, imported images, and paintable tilemaps.
- Save scenes as `scene.json` and generate editable `scene-preview.html` output.

### Testing and publishing

- Project checks for malformed HTML structure, duplicate IDs, missing local references, and common page setup issues.
- Responsive preview presets for desktop, laptop, tablet, and mobile sizes, plus fullscreen preview.
- Reusable game-code snippets for game loops, input, collision, saving, scenes, particles, audio, and more.
- Generate PWA files, including a manifest, icon, service worker, and offline fallback page.

See [docs/FEATURES.md](docs/FEATURES.md) for a feature guide, [ROADMAP.md](ROADMAP.md) for development status, and [docs/IDEAS.md](docs/IDEAS.md) for the larger feature backlog.

## Run it locally

Open `index.html` in a modern browser. Keep `studio-tools.js`, `sprite-editor.js`, and `studio-tools.css` beside it. There is no package installation, build command, required account, or external runtime dependency. A GitHub Actions check validates the editor scripts, tool interfaces, templates, snippets, project-path safety, ZIP structure, and generated PWA worker syntax on pushes and pull requests.

Most editing works from a local file. PWA service workers require a secure context, such as HTTPS or localhost.

## GitHub Pages hosting

The live studio is published from the root of the `main` branch:

- **Website:** https://minilightslime.github.io/Moonlight-Game-Studio-Web/
- **Source:** `main` branch, `/(root)` folder.
- **Updates:** GitHub Pages automatically rebuilds and publishes after pushes to `main`.

Keep `index.html`, `studio-tools.css`, `studio-tools.js`, and `sprite-editor.js` together in the repository root. The page loads its stylesheet and script using relative paths, which also work under the repository's GitHub Pages URL.

If Pages needs to be configured again, open **Settings → Pages**, choose **Deploy from a branch**, then select `main` and `/(root)`.

## Project files and browser storage

- `.mgsp` is the editable project format. It is JSON-based and includes text files, project settings, and imported binary assets.
- `.zip` is the deployable static web project. Extract it and upload the contents to a static host.
- Draft recovery and imported assets are stored in the current browser profile. Export a project file regularly when moving devices or clearing browser data.
- PWA generation creates install/offline support files; it does not publish the game or guarantee that every host/browser will cache every asset.

## Known limits

The visual scene editor is a lightweight 2D layout tool, not yet a full engine editor. Tilemaps are basic paintable grids; there is not yet a full tileset/autotile workflow. Animation timelines, physics, collision authoring, audio mixing, visual scripting, advanced profiling, and automated publishing are still planned.

Project checks are static heuristics, not a complete JavaScript/CSS compiler or a guarantee that the game will run correctly. ZIP files are currently stored without compression.

## Project principles

- Browser-first and offline-friendly.
- Keep game source readable and directly editable.
- Visual tools should generate understandable project data and code.
- Keep projects portable and avoid mandatory hosted services.
- Preserve the original editor workflow while adding tools in small, testable steps.

## License

This project is distributed under the GNU General Public License v3.0. See [LICENSE](LICENSE).
