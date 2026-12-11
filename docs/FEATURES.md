# Feature guide

This page describes tools that are implemented in the current repository.

## Projects

Open **Project** in the top bar to:

- Create a new project from one of six templates.
- Set a project name, design resolution, and starting HTML page.
- Save an editable `.mgsp` project file.
- Open a previously saved `.mgsp` project.
- Export the project as a static web ZIP.
- Run project checks.

The project file includes source text and imported binary assets. It is the recommended way to move an editable project between browsers or devices.

## Starter templates

- **Blank web game:** a minimal HTML/CSS/JavaScript workspace.
- **Idle / clicker:** a working clicker loop with upgrades and local save data.
- **2D platformer:** a canvas platformer starter with movement, jumping, gravity, and platforms.
- **Top-down adventure:** a grid world with movement, walls, and collectible items.
- **Grid puzzle:** a playable sliding-number puzzle.
- **Visual novel:** branching dialogue with choices and scene data.

Templates are starting points, not locked engine formats. Their generated files can be edited normally.

## Asset browser

Open **Tools → Asset browser** to browse imported assets. Image, audio, video, and font files can be previewed. Assets remain part of the project and are included in `.mgsp` and ZIP exports.

### Sprite-sheet slicer

Select an image and configure:

- Columns and rows.
- Outer margin.
- Spacing between frames.

The slicer creates individual PNG files and a JSON metadata file with each frame's source coordinates and dimensions. It does not alter the original image.

### Pixel sprite editor

Open **Tools → Pixel sprite editor** to draw sprites on a transparent pixel canvas.

- Draw with pencil, eraser, flood fill, eyedropper, line, and rectangle tools.
- Choose from a built-in palette or set a custom color.
- Set brush size, enable horizontal mirror drawing, and toggle the pixel grid.
- Start with a 16 × 16 canvas that automatically fits the available workspace; use **Fit** to return to the full-canvas view or the zoom buttons for manual control.
- Undo and redo up to 30 editing steps.
- Resize, flip, rotate, and clear the canvas.
- Import a project image or a local image. Large images are scaled down to fit the 256-pixel canvas limit; the original stays unchanged.
- Save a transparent PNG into the project's `sprites/` folder or download it directly.

Keyboard shortcuts while the sprite editor is open: `B` pencil, `E` eraser, `G` fill, `I` eyedropper, `L` line, `R` rectangle, `Ctrl+S` save to project, `Ctrl+Z` undo, `Ctrl+Y` redo, and `[` / `]` brush size.

## 2D scene designer

Open **Tools → 2D scene designer** to create a visual layout.

- Add rectangles, circles, text, images, and tilemaps.
- Select objects from the layer list.
- Drag objects around the canvas.
- Edit names, positions, sizes, colors, text, and image references.
- Paint or erase tilemap cells by clicking or dragging.
- Save the scene to `scene.json`.
- Generate `scene-preview.html`, which is normal editable HTML and JavaScript.

The current scene editor is a lightweight 2D layout tool. It does not yet include physics, animation timelines, prefab instances, or advanced transform gizmos.

## Project checks

Project checks can report:

- Unclosed or mismatched HTML tags.
- Duplicate HTML IDs.
- Missing local HTML, CSS, and JavaScript file references.
- Pages without a title or viewport meta tag.
- Missing root `index.html` or a missing configured starting page.

Select a finding to jump to its file and line where possible. These checks are static heuristics; a clean report does not guarantee a game is bug-free.

## Preview sizes

Use the preview size selector to test responsive layouts at:

- Responsive.
- Desktop 1280 × 720.
- Laptop 1366 × 768.
- Tablet 768 × 1024.
- Mobile 390 × 844.
- Small mobile 360 × 800.

The fullscreen button expands the preview area.

## Game code snippets

Open **Tools → Game code snippets** to insert reusable examples for:

- Game loop with delta time.
- Keyboard and pointer/touch input.
- Rectangle collision.
- Save/load state.
- High-DPI canvas setup.
- Scene manager and pause state.
- Object pools and particle bursts.
- Audio playback.
- Tile lookup.

Snippets are inserted into the active text file at the current cursor selection.

## Tool shortcuts

- `Ctrl+Shift+S`: save the editable project file.
- `Ctrl+Shift+E`: export the static web ZIP.
- `Ctrl+Shift+A`: open the asset browser.
- `Ctrl+Shift+P`: open the game design tools.
- `Ctrl+Shift+L`: open the 2D scene designer.

These are in addition to the original editor shortcuts.

## PWA generation

Open **Tools → Build & export** and choose **Generate offline / PWA files**. This adds:

- `manifest.webmanifest`.
- `pwa-icon.svg`.
- `service-worker.js`.
- `offline.html`.
- A manifest link, theme color, and service-worker registration in the starting HTML page.

PWA service workers need HTTPS or localhost. The generated worker pre-caches the project shell and adds successful same-origin GET responses to the cache. Test the result on the host where the game will be published.
