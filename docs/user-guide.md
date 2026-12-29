# User guide

**[Open the PDF editor](https://mickaelblet.github.io/html_pdf/)**

The interface is in English by default; see [Change the language](#change-the-language). This guide uses the English button names. The numbers in the tables match the red markers on the screenshots; the markers are not part of the application.

- [Open files](#open-files)
- [Change the language](#change-the-language)
- [Main screen](#main-screen)
- [Straighten or crop a PDF page](#straighten-or-crop-a-pdf-page)
- [Place an image on its page](#place-an-image-on-its-page)
- [Add text, a signature or an image](#add-text-a-signature-or-an-image)
- [Zoom and move around the page](#zoom-and-move-around-the-page)
- [Export](#export)
- [Use it on a phone](#use-it-on-a-phone)
- [Mouse, touch and keyboard](#mouse-touch-and-keyboard)
- [Messages](#messages)

## Open files

![Start screen with a large drop area](images/start.png)

Drop PDFs and images anywhere on the page, or click the central area to choose them. You can add several files at once.

- **PDF**: every page is added.
- **Image** (JPEG, PNG, WebP, SVG and any other format your browser can display): each image becomes one A4 page with a 10 mm margin. Wide images get a landscape page, others a portrait page. SVG files are rendered in high resolution.

To merge documents, just add more files. New pages go at the end, unless you drop the files between two pages.

## Change the language

Open the settings menu (the button at the right end of the top bar) and choose a language: English, Français, Deutsch, Español, Italiano, Português or Nederlands. The change is immediate and keeps your pages. The browser remembers your choice for next time, unless its storage is blocked.

## Main screen

![Main screen showing four pages, with numbered controls](images/overview.png)

| No. | Control | What it does |
| --- | --- | --- |
| 1 | **Add PDF / images** | Adds files at the end of the document. |
| 2 | **⟲**, **⟳** (**⟲ Left**, **⟳ Right** when there is room) | Rotates by 90° left or right. Applies to the selected pages, or to **all pages if none is selected**. |
| 3 | **Delete** | Deletes the selected pages. |
| 4 | **Select all** | Selects all pages. Becomes **Select none** when all are selected. |
| 5 | **Undo** | Undoes the last change, up to 100 steps. |
| 6 | **Name** | Name of the exported file, without `.pdf`. |
| 7 | **Download PDF** | Creates and downloads the PDF. |
| 8 | Page thumbnail | Click to select or deselect. Double-click to open the straightening or placement editor. Shift-click selects a range. Drag to reorder; dragging a selected page moves the whole selection. |
| 9 | **←** **⟲** **⟳** **✕** **→** | For this page only: move earlier, rotate left, rotate right, delete, move later. |
| 10 | **Straighten / crop** (PDF page) or **Place / straighten** (image) | Opens the [straightening](#straighten-or-crop-a-pdf-page) or [placement](#place-an-image-on-its-page) editor. |
| 11 | **Text / signature / image** | Opens the editor to [add elements](#add-text-a-signature-or-an-image) to the page. |
| 12 | Language list (now in the settings menu) | Changes the [interface language](#change-the-language). |
| 13 | **Preview** | Shows the [final PDF](#export) before you download it. |

## Straighten or crop a PDF page

Use this for a crooked scan, or to enlarge and reposition a page's content. The page size does not change.

![Straightening editor: a skewed scan aligned with the guide grid](images/straighten.png)

1. Click **Straighten / crop** under the page.
2. Adjust the angle until the lines of text follow the grid. The grid appears while you use the angle controls.
3. If white corners appear, click **Fill page**.
4. Click **Apply**.

| No. | Control | What it does |
| --- | --- | --- |
| 1 | **Straighten (degrees)** slider | Angle from −45° to +45°, in 0.1° steps. Positive values turn clockwise. |
| 2 | Angle field | Type an exact angle. |
| 3 | **Reset to 0°** | Resets the angle. |
| 4 | **Fit to page** | Keeps all the content visible, shrinking it if needed. |
| 5 | **Fill page** | Enlarges the content until there are no white corners. The edges are cropped. |
| 6 | **Position** | Aligns the content with a corner, an edge or the centre. |
| 7 | **Exact values (mm)** | Left and top position, width and height, in millimetres. Proportions are always kept. |
| 8 | **Apply** | Applies the changes. **Cancel** closes the editor without saving them. |
| 9 | View buttons | [Zoom](#zoom-and-move-around-the-page) in or out. Only the view changes, not the page. |

To crop to a specific area, enlarge the content with a corner handle and drag it into position. Anything outside the sheet is dimmed in the editor and hidden in the PDF.

> [!WARNING]
> Cropping hides content but does not erase it from the file. Do not use it to remove confidential information.

## Place an image on its page

![Image placement editor on a portrait page](images/place-image.png)

Click **Place / straighten** under an image page.

| No. | Control | What it does |
| --- | --- | --- |
| 1 | **Portrait** / **Landscape** | Portrait or landscape page. |
| 2 | **Format** | A4, A3, A5 or Letter. |
| 3 | **Margin (mm)** | Margin from 0 to 60 mm, shown as a dashed line. Used by **Fit to page** and **Position**. |
| 4 | **Straighten (degrees)** | Fine angle, as for PDF pages. |
| 5 | **Fit to page** / **Fill page** | Fits the image within the margins, or covers the whole page and crops the edges. |
| 6 | **Position** | Aligns the image with the margins or the centre. |
| 7 | **Quarter turn** | Rotates the image by 90° without rotating the page. |
| 8 | **Exact values (mm)** | Exact position and size. |
| 9 | Corner handles | Resize the image. Drag the image itself to move it; it snaps to the centre, margins and page edges. |

When the document has several image pages, a checkbox at the bottom of the panel, **Same format, orientation and margin for all images**, gives them all the same page settings. The other images are then placed again automatically, so any manual position they had is lost.

## Add text, a signature or an image

Elements can be added to any page, whether it comes from a PDF or an image.

![Editor with a text element selected and a signature on the page](images/annotate.png)

| No. | Control | What it does |
| --- | --- | --- |
| 1 | **+ Text** | Adds a text element. |
| 2 | **+ Signature** | Opens the signature pad. |
| 3 | **+ Image** | Adds a picture from a file. |
| 4 | **Text** | The text itself, on one or more lines. |
| 5 | **Font** | **Sans serif**, **Serif** or **Monospaced**. |
| 6 | **Size (pt)** | Font size. Dragging a corner handle also changes it. |
| 7 | **Colour** | Text colour. |
| 8 | **Bold** | Bold. |
| 9 | **Delete this element** | Deletes the selected element. |
| 10 | **Straighten (degrees)** | Tilts the element. |
| 11 | **Quarter turn** | Rotates the element by 90°. |
| 12 | View buttons | [Zoom](#zoom-and-move-around-the-page) in or out to place elements precisely. |

Scroll the panel down for the exact position and size. Click an element to select it, and an empty area to deselect it.

Click **Apply** when you are done: closing the editor with **Cancel** or Escape discards your changes without asking. You can reopen the editor later to change or delete elements. If you rotate the page afterwards, they rotate with it.

Text stays selectable and searchable in the PDF. Text containing emoji or non-Latin characters is exported as an image instead.

### Signature

![Signature pad](images/signature.png)

1. Click **+ Signature** and sign with a mouse, finger or stylus.
2. Choose **Black** or **Blue**. **Clear** empties the pad.
3. Click **Place on page**, then move and resize the signature.

To sign another page, click **+ Signature** again, then **Use previous signature**. The signature is only kept until you close or reload the tool.

For a signature scanned on white paper, use **+ Image** and tick **Transparent white background**: the white background disappears and the page shows through. The whiter the paper in the scan, the better the result.

> [!NOTE]
> The signature is a picture placed on the page. It is not a certified electronic signature.

## Zoom and move around the page

Every editor has the same view buttons. They only change what you see, never the exported page.

| Button | What it does |
| --- | --- |
| **−** / **+** | Zooms out or in, from 50% to 800%. When an added element is selected and visible, the zoom is centred on it. |
| Percentage | Shows the current zoom. Click it to see the whole page again. |
| **⤢** | Enlarges the page area by hiding the settings. Click it again to bring them back. |

- **Touch**: pinch with two fingers to zoom, and move both fingers to scroll the page. When adding elements, you can also scroll with one finger from an empty area.
- **Mouse**: Ctrl + wheel to zoom. Once zoomed in, the wheel scrolls the page; when adding elements, you can also drag an empty area.

While zoomed in, dragging an element to the edge of the screen scrolls the page. New elements are placed in the middle of the visible area.

## Export

Click **Preview** to see the final PDF before downloading it. You can also download it from there. **Close** or Escape returns to your pages.

![Preview of the final PDF, with the added text and signature](images/preview.png)

Enter a name in **Name**, then click **Download PDF**. The original files are never modified.

- Text and links in PDF pages are kept.
- Bookmarks are not kept.
- Form fields keep their appearance but can no longer be filled in.

## Use it on a phone

![Phone layout: page list, signature pad and element editor](images/phone.png)

The layout adapts to small screens and narrow windows: the page tools move to the bottom. On a phone, the editors take the full screen.

To place text, a signature or an image precisely:

1. Add the element, then pinch to zoom in on the area you want.
2. Drag the round **move handle** next to the element, so that your finger does not hide it. You can also drag the element itself.
3. Drag a corner handle to resize it. Small elements only show two corner handles, set slightly apart so they are easier to grab.
4. Tap **⤢** if you need more room.

A touch that lands just beside an element still selects it, and a simple tap never moves it.

 The [README](../README.md#on-a-phone) explains how to open the tool on Android and iPhone.

## Mouse, touch and keyboard

**Main screen**

| Input | Effect |
| --- | --- |
| Click / Shift-click a thumbnail | Select / select a range |
| Double-click a thumbnail | Open the straightening or placement editor |
| Drag a page | Reorder |
| Delete | Delete the selected pages |
| Ctrl+Z (Cmd+Z on Mac) | Undo |

**In an editor**, for the content or the selected element:

| Input | Effect |
| --- | --- |
| Drag | Move |
| Drag a corner | Resize |
| Two-finger pinch, or Ctrl + wheel | Zoom the view |
| Two-finger drag, or wheel | Scroll the page when zoomed in |
| Arrow keys / Shift + arrow keys | Move by 1 mm / 10 mm |
| `+` / `-` | Enlarge / shrink by 5% |
| Delete | Delete the selected added element |
| Escape | Close without saving |

Arrow keys, `+`, `-` and Delete only work when the frame has focus: click the content or the element first.

## Messages

| Message | Meaning |
| --- | --- |
| **protected PDF. Remove its protection first.** | The PDF is encrypted, with a password or restrictions. |
| **unreadable or damaged PDF.** | The PDF is damaged or invalid. |
| **format not supported by this browser.** | The browser cannot display this file as an image. This can happen with HEIC photos: convert them to JPEG. |
| **image too large.** | The browser does not have enough capacity for this image. Reduce its size. |
| **Preview unavailable** | The page preview could not be drawn. |

When you add several files, those that can be read are still added.
