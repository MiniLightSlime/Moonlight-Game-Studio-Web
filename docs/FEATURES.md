# Feature guide

This page describes tools that are implemented in the current repository.

## Projects

Use **+ New project** beside the open project tabs to create another workspace. The project setup dialog lets you:

- Create a new project from one of six templates.
- Set a project name, design resolution, and starting HTML page.
- Save an editable `.mgsp` project file.
- Open a previously saved `.mgsp` project.

The project file includes source text and imported binary assets. It is the recommended way to move an editable project between browsers or devices. Project settings and `.mgsp` files live in **Project**; website packaging lives in **Build & export**.

## Open and save

Click **Open** to choose multiple files directly, or **Folder** to import a complete directory. Both are separate direct actions; the browser does not allow files and directories in one native picker.

The **Save** dropdown provides three distinct actions: save the active source file with its normal filename, export a standalone playable HTML file, or save the complete editable `.mgsp` project. File rows can be renamed with a double-click or right-click; renaming also updates direct quoted local path references in source files. **Ctrl+S** saves the active source file without automatically changing its filename or adding a version suffix.

## Starter templates

- **Blank web game:** a minimal HTML/CSS/JavaScript workspace.
- **Idle / clicker:** a working clicker loop with upgrades and local save data.
- **2D platformer:** a canvas platformer starter with movement, jumping, gravity, and platforms.
- **Top-down adventure:** a grid world with movement, walls, and collectible items.
- **Grid puzzle:** a playable sliding-number puzzle.
- **Visual novel:** branching dialogue with choices and scene data.

Templates are starting points, not locked engine formats. Their generated files can be edited normally.

## Asset browser

Open **Assets** in the sidebar to browse imported assets in their project folders. Use the folder rows and breadcrumbs to navigate, or search across folders. **Files** imports individual assets; individual images are automatically placed in `sprites/`, while other asset types stay at the project root. **Folder** imports a complete directory while preserving its internal folder structure. For example, an image imported into `sprites/player.png` can be referenced from a root `index.html` with `<img src="sprites/player.png" alt="Player">`. Image, audio, video, and font files can be previewed. Assets remain part of the project and are included in `.mgsp` and ZIP exports.

### Sprite-sheet slicer

Select an image and configure:

- Columns and rows.
- Outer margin.
- Spacing between frames.

The slicer creates individual PNG files and a JSON metadata file with each frame's source coordinates and dimensions. It does not alter the original image.

### Pixel sprite editor

Open **Sprite** in the sidebar to draw sprites on a transparent pixel canvas.

- Draw with pencil, eraser, flood fill, eyedropper, line, and rectangle tools.
- Choose from a built-in palette or set a custom color.
- Set brush size, enable horizontal mirror drawing, and toggle the pixel grid.
- Start with a 16 × 16 canvas that automatically fits the available workspace; use **Fit** to return to the full-canvas view or the zoom buttons for manual control.
- Undo and redo up to 30 editing steps.
- Resize, flip, rotate, and clear the canvas.
- Edit an existing project PNG in place, or import another project/local image. Saving an opened PNG updates that same asset; non-PNG sources are kept intact and saved as a new PNG. Large images are scaled down to fit the 256-pixel canvas limit.
- Save a transparent PNG into the project's `sprites/` folder or download it directly.

Keyboard shortcuts while the sprite editor is open: `B` pencil, `E` eraser, `G` fill, `I` eyedropper, `L` line, `R` rectangle, `Ctrl+S` save to project, `Ctrl+Z` undo, `Ctrl+Y` redo, and `[` / `]` brush size.

## Project checks

Project checks can report:

- Unclosed or mismatched HTML tags.
- Duplicate HTML IDs.
- Missing local HTML, CSS, and JavaScript file references.
- Pages without a title or viewport meta tag.
- Missing root `index.html` or a missing configured starting page.

Select a finding to jump to its file and line where possible. These checks are static heuristics; a clean report does not guarantee a game is bug-free.

## Build & export

Open **Build & export** in the sidebar to package the current project as a deployable static website ZIP. The archive includes:

- HTML, CSS, JavaScript, and project data files.
- Imported images, audio, fonts, and other binary assets.
- Original folder paths and a small project manifest.

This export is separate from the editable `.mgsp` project file. Use **Project** to create, open, and save editable workspaces; use **Build & export** only for the website package. Project checks remain available as their own sidebar tool.

## Preview sizes

Switching the active editor file does not restart the running preview. The preview page stays selected independently, so you can move between HTML, CSS, and JavaScript files without losing the current game state.

Use the preview size selector to test responsive layouts at:

- Responsive.
- Desktop 1280 × 720.
- Laptop 1366 × 768.
- Tablet 768 × 1024.
- Mobile 390 × 844.
- Small mobile 360 × 800.

The fullscreen button expands the preview area.

## Game code snippets

Open **Snippets** in the sidebar to insert reusable examples for:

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

These are in addition to the original editor shortcuts.


## Independent project workspaces

- Creating a project or opening an `.mgsp` file adds a separate open workspace instead of replacing the current project.
- The project tabs switch between independent workspaces. Each workspace keeps its own source files, unsaved editor drafts, active file, preview page, split ratio, editor selection and scroll position, preview device setting, console visibility, and project settings. Use the gear on a tab to edit that project's settings without creating another project.
- Use the **×** on a project tab to close that workspace. Closing keeps its recovery data and moves it to the **Reopen project…** selector.
- Project file checkboxes support multi-selection without changing the active editor file. Use **Select all**, **Clear**, and **Remove selected** for bulk file management; removal warns before discarding unsaved edits.
- Workspace snapshots are stored in IndexedDB and restored when the studio is reopened. Unsaved text drafts are not restricted by the small localStorage recovery limit.
- Binary assets and the preview page's emulated localStorage use a project-specific key, so two projects can both contain paths such as `sprites/player.png` or `index.html` without overwriting each other.
- The portable `.mgsp` project format remains version 1 and does not include browser-only workspace identifiers.


## Accessibility and keyboard navigation

- Use the **Skip to code editor** link at the top of the page to bypass navigation.
- Project files and editor tabs can be reordered without dragging: focus a file's **Edit** button or a tab's **Select** button, then press **Alt + Up Arrow** or **Alt + Down Arrow**.
- The studio announces successful keyboard reordering and boundary conditions through a screen-reader status region.
- File and tab controls expose their keyboard shortcuts and concise instructions to assistive technology.
- The editor/preview divider is a keyboard-operable separator. Focus it and use the arrow keys to adjust the split; Home and End move to the supported limits. Double-clicking centers the divider.
- Modal dialogs manage focus while open, make the background inert, and return focus to the control that opened them.
- The interface respects the operating system's reduced-motion preference, including live drag-reorder animations.
- Visible keyboard focus indicators are provided for interactive controls.

The studio aims to make core editing and project organization usable with a keyboard and assistive technology. User-created content and embedded preview pages may have their own accessibility requirements.
