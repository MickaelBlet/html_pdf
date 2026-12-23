# html_pdf

A local web page for editing PDFs: rotate and straighten pages, merge PDFs and images, turn images into PDFs, and add text, signatures or pictures to existing pages.

Everything runs in the browser. Your files are never uploaded.

## Getting started

Download `index.html` and open it in a recent browser (double-click). This single file contains everything (styles, scripts, libraries), so there is nothing to install and it works offline.

The interface is in French; the button names are given below with their meaning.

### On a phone

- **Android**: copy `index.html` to the phone and open it with Chrome or Firefox.
- **iPhone**: the Files app preview does not run the page, so open it in Safari from a web address. For example, run `python3 -m http.server 8000` in this folder on a computer on the same Wi-Fi, then go to `http://<computer IP address>:8000`. GitHub Pages works too.

Either way, documents are processed on the phone and nothing is sent.

## Features

| Action | Button | Details |
| --- | --- | --- |
| Add files | **Ajouter PDF / images** | Several files at once, or drag and drop. Dropping between two pages inserts them there. |
| Rotate by 90° | **⟲** **⟳** | One page, the selected pages, or the whole document when nothing is selected. |
| Reorder | **←** **→** | Or drag the pages. |
| Delete | **✕**, **Supprimer** | One page, or the selected pages. |
| Straighten / crop a PDF page | **Redresser / recadrer** | Angle from −45° to +45° in 0.1° steps, with a guide grid. |
| Place an image on its page | **Placer / redresser** | Portrait or landscape, A4, A3, A5 or Letter, margin, angle, size and position. |
| Add elements to a page | **Texte / signature / image** | See below. |
| Undo | **Annuler** | Or Ctrl+Z. |
| Export | **Télécharger le PDF** | Downloads the result under the name in the **Nom** field. |

When straightening or placing, **Remplir la page** fills the page and leaves no white corners, while **Ajuster à la page** keeps all the content visible.

### Text, signatures and images

- **Text**: font, size, colour and bold. It stays selectable in the exported PDF, except for text with emoji or non-Latin characters, which is exported as an image.
- **Signature**: drawn with a mouse or finger, in black or blue. It can be reused on other pages until the tool is closed.
- **Image**: the **Fond blanc transparent** option makes a white background see-through, which suits scanned signatures and stamps.

Elements can be moved, resized, rotated and edited again later. In the editor:

| Input | Effect |
| --- | --- |
| Drag / drag a corner | Move / resize |
| Two-finger pinch | Resize |
| Arrow keys (with Shift) | Move by 1 mm (10 mm) |
| `+` / `-` | Resize |
| Delete | Remove the element |

The keyboard shortcuts apply when the frame around the element has focus: click the element first.

## Limitations

- Protected PDFs (password or restrictions) are rejected.
- Bookmarks are lost on export, and form fields are no longer editable.
- Text already in the PDF cannot be edited.
- A signature is a picture placed on the page, not a certified electronic signature.

## Development

The sources are in `src/`. `index.html` at the root is generated, so do not edit it directly. After a change, rebuild it (Python 3, no dependencies):

```sh
python3 build.py
```

| File | Role |
| --- | --- |
| `src/index.html` | Page structure |
| `src/style.css` | Styles, including the phone layout |
| `src/app.js` | Application code |
| `src/vendor/` | Bundled libraries and their licences |
| `build.py` | Inlines everything into `index.html` |

### Bundled libraries

- [pdf-lib](https://github.com/Hopding/pdf-lib) 1.17.1 (MIT): writes the PDF
- [PDF.js](https://github.com/mozilla/pdf.js) 3.11.174 (Apache 2.0): renders the page previews

## License

See [LICENSE](LICENSE).
