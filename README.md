# Moonlight Game Studio Web

Moonlight Game Studio is a browser-based environment for creating, editing, testing, and eventually publishing web games.

The project starts with the existing Offline HTML Studio v1.12.0 editor and will grow into an all-in-one web game development workspace. The editor is being preserved as the foundation rather than replaced.

## Current status

**Early development — editor foundation migrated.**

The current build provides:

- Multi-file code workspace with file and folder importing.
- HTML, CSS, and JavaScript editing with syntax highlighting.
- Live page preview and a preview console.
- Local draft recovery and browser-based asset storage.
- Find and replace, editor navigation, and basic HTML issue checks.
- Responsive editor and preview views.
- A self-contained app with no build step or required external runtime dependencies.

The visual scene tools, animation, audio, game-specific systems, and export workflow are planned work; they are not represented as completed features yet.

## Run it

Open index.html in a modern browser. The app is self-contained, so there is no package installation or build command.

GitHub Pages can serve the repository root once Pages is enabled for the main branch.

## Direction

The goal is one coherent workspace for the full web-game workflow:

1. Create and organize a game project.
2. Write and edit HTML, CSS, and JavaScript.
3. Manage images, sprites, audio, fonts, and other assets.
4. Build scenes, layouts, and game interfaces visually.
5. Create sprite animations and timelines.
6. Add reusable game systems for input, scenes, cameras, collision, and UI.
7. Run, inspect, and debug the game in a live preview.
8. Export a portable web build that can be hosted anywhere.

See ROADMAP.md for the planned stages and docs/ARCHITECTURE.md for the current technical direction.

## Project principles

- Browser-first and offline-friendly.
- Keep direct access to the underlying HTML, CSS, and JavaScript.
- Avoid unnecessary services and build complexity.
- Keep projects portable and make export formats straightforward.
- Add visual tools without taking control away from people who prefer code.

## Repository layout

- index.html — current editor application.
- ROADMAP.md — planned product stages.
- CHANGELOG.md — project migration and notable changes.
- docs/ARCHITECTURE.md — current structure and future modularization approach.

## License

This project is distributed under the GNU General Public License v3.0. See LICENSE.
