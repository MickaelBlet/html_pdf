# html_pdf

A local web page for editing PDFs: rotate and straighten pages, merge PDFs and images, turn images into PDFs, and add text, signatures or pictures to existing pages.

**[Open the PDF editor](https://mickaelblet.github.io/html_pdf/)**

Everything runs in the browser. Your files are never uploaded.

![Main screen showing the pages of a document](docs/images/overview.png)

**[Read the user guide](docs/user-guide.md)** for every feature, step by step, with screenshots.

## Getting started

Open <https://mickaelblet.github.io/html_pdf/> in a recent browser.

To keep your own copy, download `index.html` and double-click it. This single file contains everything (styles, scripts, libraries), so there is nothing to install and it works offline.

The interface is in English by default. French, German, Spanish, Italian, Portuguese and Dutch can be chosen in the settings menu, at the right end of the top bar.

### On a phone

Open <https://mickaelblet.github.io/html_pdf/> in the phone's browser.

To use a local copy instead:

- **Android**: copy `index.html` to the phone and open it with Chrome or Firefox.
- **iPhone**: the Files app preview does not run the page. Run `python3 -m http.server 8000` in this folder on a computer on the same Wi-Fi, then open `http://<computer IP address>:8000` in Safari.

In every case, documents are processed on the phone and nothing is sent.

## Features

| Action | Button | Details |
| --- | --- | --- |
| Add files | **Add PDF / images** | Several files at once, or drag and drop. Dropping between two pages inserts them there. |
| Rotate by 90° | **⟲** **⟳** | One page, the selected pages, or the whole document when nothing is selected. |
| Reorder | **←** **→** | Or drag the pages. |
| Delete | **✕**, **Delete** | One page, or the selected pages. |
| Straighten / crop a PDF page | **Straighten / crop** | Angle from −45° to +45° in 0.1° steps, with a guide grid. |
| Place an image on its page | **Place / straighten** | Portrait or landscape, A4, A3, A5 or Letter, margin, angle, size and position. |
| Add elements to a page | **Text / signature / image** | Move, resize, rotate and edit them again later. |
| Zoom in an editor | **−** **+** **⤢** | Pinch on a phone, or Ctrl + wheel. |
| Undo / redo | **Undo**, **Redo** | Or Ctrl+Z, and Ctrl+Y or Ctrl+Shift+Z. |
| Preview | **Preview** | Shows the final PDF, exactly as it will be downloaded. |
| Export | **Download PDF** | Downloads the result under the name in the **Name** field. |
| Light / dark theme | Settings menu, **Light theme** or **Dark theme** | Follows the system until switched; the choice is remembered. |
| Keep the work | Settings menu, **Keep in this browser** | Off by default. When ticked, the document is stored in the browser (IndexedDB) and comes back after a reload. Unticking it, or **Clear browser storage**, erases it. |

| Straighten a scan | Add text and a signature |
| --- | --- |
| [![Straightening editor](docs/images/straighten.png)](docs/user-guide.md#straighten-or-crop-a-pdf-page) | [![Text and signature editor](docs/images/annotate.png)](docs/user-guide.md#add-text-a-signature-or-an-image) |

The numbered markers in the screenshots are explained in the guide.

## Limitations

- Protected PDFs (password or restrictions) are rejected.
- Bookmarks are lost on export, and form fields are no longer editable.
- Text already in the PDF cannot be edited.
- Cropping hides content but does not erase it from the file.
- A signature is a picture placed on the page, not a certified electronic signature.

## Development

The sources are in `src/`. `index.html` at the root is generated, so do not edit it directly. After a change, rebuild it (no dependencies):

```sh
scripts/build.sh      # Linux, macOS
scripts\build.bat     # Windows
```

To add a language, add its code and name to `LANGS` in `src/i18n.js`, then one translation to every row of `TEXTS`.

| File | Role |
| --- | --- |
| `src/index.html` | Page structure |
| `src/style.css` | Styles, including the phone layout |
| `src/app.js` | Application code |
| `src/i18n.js` | Interface texts in every language |
| `src/vendor/` | Bundled libraries and their licences |
| `docs/` | User guide and screenshots |
| `scripts/` | Build scripts that inline everything into `index.html` |

## License

See [LICENSE](LICENSE).

### Third-party licenses

`index.html` bundles the following libraries, distributed under their own licenses:

| Library | Version | Role | License | Copyright | Full text |
| --- | --- | --- | --- | --- | --- |
| [pdf-lib](https://github.com/Hopding/pdf-lib) | 1.17.1 | Writes the PDF | MIT | © 2019 Andrew Dillon | [src/vendor/pdf-lib.LICENSE.md](src/vendor/pdf-lib.LICENSE.md) |
| [PDF.js](https://github.com/mozilla/pdf.js) | 3.11.174 | Renders the page previews | Apache 2.0 | © Mozilla Foundation | [src/vendor/pdfjs.LICENSE](src/vendor/pdfjs.LICENSE) |
