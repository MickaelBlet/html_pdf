# AGENTS.md

This file provides guidance to AI coding agents when working with code in this repository.

## Overview

Client-side PDF editor shipped as one self-contained `index.html` (works offline from `file://`, files never uploaded). No framework, no npm dependencies, no test suite, no linter.

## Commands

- Build: `scripts/build.sh` (Windows: `scripts\build.bat`) — regenerates the root `index.html` from `src/`. Run after every change in `src/`; never edit the root `index.html` by hand.
- Run: open `index.html` (or `src/index.html` for unbundled dev) in a browser.
- Screenshots for `docs/images/` (needs a built `index.html`):
  ```sh
  npm install --prefix /tmp/pw playwright-core
  NODE_PATH=/tmp/pw/node_modules CHROME=/path/to/chrome node tools/screenshots.js
  ```

## Build

`scripts/build.sh` and `scripts/build.bat` (PowerShell embedded after a marker) inline every `<link rel="stylesheet">` and `<script src>` of `src/index.html` (CSS, `src/vendor/*` libs, `i18n.js`, `app.js`), escaping `</script` and `<!--`, and prepend the pdf-lib licence. Keep both scripts in sync; their output must be byte-identical. Script load order in `src/index.html` matters: vendor libs, then `i18n.js`, then `app.js`; all share the global scope.

## Architecture (`src/app.js`)

Single script, sectioned by `/* ---------- Name ---------- */` comments.

- **State model**: `pages` is an array of plain, immutable page objects (shape documented at the top of `app.js`). Heavy data (PDF bytes, decoded images, thumbnails) lives in `p.src`, shared between pages and never mutated. Coordinates are PDF points from the sheet's top-left; `turn` = quarter turns, `angle` = fine rotation around the frame centre. `items` are overlays (text / image) in the same coordinates.
- **Undo/redo**: every edit goes through `commit(change)`, which snapshots `pages.slice()` into `history` (max 100), clears `future`, then calls `keepSoon()` and `render()`. Mutate by replacing page objects, never in place, or undo breaks.
- **Rendering**: `render()` rebuilds the page grid from `cards` (Map id → card); thumbnails are painted lazily via an `IntersectionObserver` and a serial promise `queue`. PDF.js renders previews only.
- **Export**: `buildPdf()` uses pdf-lib — PDF pages are copied and adjusted (`adjustPdfPage`, form widgets flattened by `flattenWidgets`), images placed on a sheet of the chosen format, overlays drawn by `drawItems`. Preview shows these exact bytes.
- **Editor dialog**: `openEditor(id, mode)` handles straighten/crop, image placement and annotation (text, signature pad, image) with its own zoom/pinch/drag handling.
- **Persistence**: opt-in "Keep in this browser" stores the document in IndexedDB (`keptDb`, `writeKept`, `restoreKept`); sources are stored once, keyed by `srcKey`. Preferences (lang, theme) use `localStorage` wrapped in try/catch because storage can be blocked under `file://`.

## i18n (`src/i18n.js`)

- The English text is the lookup key. `TEXTS` rows are `[en, fr, de, es, it, pt, nl]`, in the order of `LANGS`.
- In JS use `t('English text', { var })` with `{var}` placeholders. Static texts and `title` / `aria-label` attributes in `src/index.html` are translated automatically if their exact English text is in `TEXTS`.
- Any new UI string needs a full row in `TEXTS`. To add a language: add it to `LANGS` and one column to every row.

## Conventions

- Code, comments and docs in English.
- Update `docs/user-guide.md` (and screenshots if the UI changes) and `CHANGELOG.md` (Keep a Changelog format) for user-visible changes.
- Bundled library versions and licences are listed in `README.md`; keep them in sync when updating `src/vendor/`.
