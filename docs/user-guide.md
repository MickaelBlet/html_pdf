# User guide

The interface is in French. This guide gives each button's name as it appears on screen, followed by what it does. The numbers in the tables match the red markers on the screenshots; the markers are not part of the application.

- [Open files](#open-files)
- [Main screen](#main-screen)
- [Straighten or crop a PDF page](#straighten-or-crop-a-pdf-page)
- [Place an image on its page](#place-an-image-on-its-page)
- [Add text, a signature or an image](#add-text-a-signature-or-an-image)
- [Export](#export)
- [Use it on a phone](#use-it-on-a-phone)
- [Mouse, touch and keyboard](#mouse-touch-and-keyboard)
- [Messages](#messages)

## Open files

![Start screen with a large drop area](images/start.png)

Drop PDFs and images anywhere on the page, or click the central area to choose them. You can add several files at once.

- **PDF**: every page is added.
- **Image** (JPEG, PNG, WebP and any other format your browser can display): each image becomes one A4 page with a 10 mm margin. Wide images get a landscape page, others a portrait page.

To merge documents, just add more files. New pages go at the end, unless you drop the files between two pages.

## Main screen

![Main screen showing four pages, with numbered controls](images/overview.png)

| No. | Control | What it does |
| --- | --- | --- |
| 1 | **Ajouter PDF / images** | Adds files at the end of the document. |
| 2 | **⟲ Gauche**, **⟳ Droite** | Rotates by 90° left or right. Applies to the selected pages, or to **all pages if none is selected**. |
| 3 | **Supprimer** | Deletes the selected pages. |
| 4 | **Tout cocher** | Selects all pages. Becomes **Tout décocher** (clear selection) when all are selected. |
| 5 | **Annuler** | Undoes the last change, up to 100 steps. |
| 6 | **Nom** | Name of the exported file, without `.pdf`. |
| 7 | **Télécharger le PDF** | Creates and downloads the PDF. |
| 8 | Page thumbnail | Click to select or deselect. Shift-click selects a range. Drag to reorder; dragging a selected page moves the whole selection. |
| 9 | **←** **⟲** **⟳** **✕** **→** | For this page only: move earlier, rotate left, rotate right, delete, move later. |
| 10 | **Redresser / recadrer** (PDF page) or **Placer / redresser** (image) | Opens the [straightening](#straighten-or-crop-a-pdf-page) or [placement](#place-an-image-on-its-page) editor. |
| 11 | **Texte / signature / image** | Opens the editor to [add elements](#add-text-a-signature-or-an-image) to the page. |

## Straighten or crop a PDF page

Use this for a crooked scan, or to enlarge and reposition a page's content. The page size does not change.

![Straightening editor: a skewed scan aligned with the guide grid](images/straighten.png)

1. Click **Redresser / recadrer** under the page.
2. Adjust the angle until the lines of text follow the grid. The grid appears while you use the angle controls.
3. If white corners appear, click **Remplir la page**.
4. Click **Appliquer**.

| No. | Control | What it does |
| --- | --- | --- |
| 1 | **Redressement** slider | Angle from −45° to +45°, in 0.1° steps. Positive values turn clockwise. |
| 2 | Angle field | Type an exact angle. |
| 3 | **Remettre à 0°** | Resets the angle. |
| 4 | **Ajuster à la page** | Keeps all the content visible, shrinking it if needed. |
| 5 | **Remplir la page** | Enlarges the content until there are no white corners. The edges are cropped. |
| 6 | **Position** | Aligns the content with a corner, an edge or the centre. |
| 7 | **Valeurs exactes (mm)** | Left (**Gauche**), top (**Haut**), width (**Largeur**) and height (**Hauteur**) in millimetres. Proportions are always kept. |
| 8 | **Appliquer** | Applies the changes. **Annuler** closes the editor without saving them. |

To crop to a specific area, enlarge the content with a corner handle and drag it into position. Anything outside the sheet is dimmed in the editor and hidden in the PDF.

> [!WARNING]
> Cropping hides content but does not erase it from the file. Do not use it to remove confidential information.

## Place an image on its page

![Image placement editor on a portrait page](images/place-image.png)

Click **Placer / redresser** under an image page.

| No. | Control | What it does |
| --- | --- | --- |
| 1 | **Portrait** / **Paysage** | Portrait or landscape page. |
| 2 | **Format** | A4, A3, A5 or Letter. |
| 3 | **Marge (mm)** | Margin from 0 to 60 mm, shown as a dashed line. Used by **Ajuster à la page** and **Position**. |
| 4 | **Redressement** | Fine angle, as for PDF pages. |
| 5 | **Ajuster à la page** / **Remplir la page** | Fits the image within the margins, or covers the whole page and crops the edges. |
| 6 | **Position** | Aligns the image with the margins or the centre. |
| 7 | **Quart de tour** | Rotates the image by 90° without rotating the page. |
| 8 | **Valeurs exactes (mm)** | Exact position and size. |
| 9 | Corner handles | Resize the image. Drag the image itself to move it; it snaps to the centre, margins and page edges. |

When the document has several image pages, a checkbox at the bottom of the panel, **Même format, orientation et marge pour toutes les images**, gives them all the same page settings. The other images are then placed again automatically, so any manual position they had is lost.

## Add text, a signature or an image

Elements can be added to any page, whether it comes from a PDF or an image.

![Editor with a text element selected and a signature on the page](images/annotate.png)

| No. | Control | What it does |
| --- | --- | --- |
| 1 | **+ Texte** | Adds a text element. |
| 2 | **+ Signature** | Opens the signature pad. |
| 3 | **+ Image** | Adds a picture from a file. |
| 4 | **Texte** | The text itself, on one or more lines. |
| 5 | **Police** | Sans serif (**Sans empattement**), serif (**Avec empattement**) or monospaced (**Machine à écrire**). |
| 6 | **Taille (pt)** | Font size. Dragging a corner handle also changes it. |
| 7 | **Couleur** | Text colour. |
| 8 | **Gras** | Bold. |
| 9 | **Supprimer cet élément** | Deletes the selected element. |
| 10 | **Redressement** | Tilts the element. |
| 11 | **Quart de tour** | Rotates the element by 90°. |

Scroll the panel down for the exact position and size. Click an element to select it, and an empty area to deselect it.

Click **Appliquer** when you are done: closing the editor with **Annuler** or Escape discards your changes without asking. You can reopen the editor later to change or delete elements. If you rotate the page afterwards, they rotate with it.

Text stays selectable and searchable in the PDF. Text containing emoji or non-Latin characters is exported as an image instead.

### Signature

![Signature pad](images/signature.png)

1. Click **+ Signature** and sign with a mouse, finger or stylus.
2. Choose **Noir** (black) or **Bleu** (blue). **Effacer** clears the pad.
3. Click **Placer sur la page**, then move and resize the signature.

To sign another page, click **+ Signature** again, then **Reprendre la signature précédente**. The signature is only kept until you close or reload the tool.

For a signature scanned on white paper, use **+ Image** and tick **Fond blanc transparent**: the white background disappears and the page shows through. The whiter the paper in the scan, the better the result.

> [!NOTE]
> The signature is a picture placed on the page. It is not a certified electronic signature.

## Export

Enter a name in **Nom**, then click **Télécharger le PDF**. The original files are never modified.

- Text and links in PDF pages are kept.
- Bookmarks are not kept.
- Form fields keep their appearance but can no longer be filled in.

## Use it on a phone

![Phone layout: page list, signature pad and element editor](images/phone.png)

The layout adapts to small screens: the page tools move to the bottom and the editors take the full screen. The [README](../README.md#on-a-phone) explains how to open the tool on Android and iPhone.

## Mouse, touch and keyboard

**Main screen**

| Input | Effect |
| --- | --- |
| Click / Shift-click a thumbnail | Select / select a range |
| Drag a page | Reorder |
| Delete | Delete the selected pages |
| Ctrl+Z (Cmd+Z on Mac) | Undo |

**In an editor**, for the content or the selected element:

| Input | Effect |
| --- | --- |
| Drag | Move |
| Drag a corner | Resize |
| Two-finger pinch | Resize |
| Arrow keys / Shift + arrow keys | Move by 1 mm / 10 mm |
| `+` / `-` | Enlarge / shrink by 5% |
| Delete | Delete the selected added element |
| Escape | Close without saving |

Arrow keys, `+`, `-` and Delete only work when the frame has focus: click the content or the element first.

## Messages

| Message | Meaning |
| --- | --- |
| **PDF protégé : retirez d'abord sa protection.** | The PDF is encrypted, with a password or restrictions. Remove the protection first. |
| **PDF illisible ou endommagé.** | The PDF is damaged or invalid. |
| **format non pris en charge par ce navigateur.** | The browser cannot display this file as an image. This can happen with HEIC photos: convert them to JPEG. |
| **image trop grande.** | The browser does not have enough capacity for this image. Reduce its size. |
| **Aperçu indisponible** | The page preview could not be drawn. |

When you add several files, those that can be read are still added.
