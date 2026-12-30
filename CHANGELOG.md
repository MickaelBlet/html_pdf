# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.0.2] - 2026-12-30

### Added

- `index.html` attached to each GitHub release by a workflow.

### Changed

- The build now uses `scripts/build.sh` or `scripts/build.bat` instead of Python.

## [0.0.1] - 2026-12-29

### Added

- Local PDF editing page, in a single HTML file.
- Precise deskewing and a phone layout.
- Text, signature and image on an existing page.
- Illustrated user guide.
- Interface languages, with English as default.
- Zoom and easier touch editing in the page editors.
- Preview of the final PDF, with double-click to crop.
- SVG images rendered in high resolution.
- Third-party license notices, including pdf-lib.
- Zoom in the preview and icons on the buttons.
- Option to keep the document in the browser.
- Settings menu with theme, storage reset and redo.
- Script to regenerate the user guide screenshots.

### Changed

- README and code comments translated to English.
- README and guide link to the online page.
- Page editor fills the window height.
- File name field uses the free space of the toolbar.
- Toolbar stays on one line.
- User guide screenshots updated, with one of the preview.
- Clicking the background clears the page selection.

### Fixed

- Page scrolling to the top when selecting a page.
- Duplicated pages after changing the language.
- Tainted canvas error on SVGs with HTML content.

[Unreleased]: https://github.com/MickaelBlet/html_pdf/compare/v0.0.2...HEAD
[0.0.2]: https://github.com/MickaelBlet/html_pdf/compare/v0.0.1...v0.0.2
[0.0.1]: https://github.com/MickaelBlet/html_pdf/releases/tag/v0.0.1
