'use strict';
const $ = id => document.getElementById(id);
const MM = 72 / 25.4; // PDF points per millimetre
const FORMATS = { A4: [595.28, 841.89], A3: [841.89, 1190.55], A5: [419.53, 595.28], Letter: [612, 792] };
const THUMB = 400; // longest side of a thumbnail, in pixels

// A page is a plain object; heavy data lives in `src`, which is shared and never mutated.
//  { id, kind:'pdf'|'image', src, margin, mode, turn, angle, x, y, w, h }
//    + index for a PDF; + fmt, landscape for an image
//  x, y, w, h: content frame on the sheet as displayed, in points, from the top-left corner.
//  items: elements laid on top, in the same coordinates, also with x, y, w, h, turn, angle:
//    { type:'text', text, font, bold, color, size } or { type:'image', src, multiply }
//  turn: clockwise quarter turns, in degrees. angle: fine rotation (degrees, clockwise) around the frame centre.
let pages = [];
let selected = new Set();
let history = [];
let future = []; // undone states, for redo
let nextId = 1;
let anchor = null;
let dirty = false;
let busy = 0;
const cards = new Map();

/* ---------- Import ---------- */

function sniff(b) {
  const head = String.fromCharCode(...b.subarray(0, 1024));
  if (head.includes('%PDF-')) return 'pdf';
  if (b[0] === 0xff && b[1] === 0xd8) return 'jpg';
  if (head.startsWith('\x89PNG')) return 'png';
  if (/^(\ufeff|\xef\xbb\xbf)?\s*(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*|<!DOCTYPE[^>]*>\s*)*<svg[\s>]/i.test(head)) return 'svg';
  return 'other';
}

// EXIF orientation of a JPEG (1 = normal). pdf-lib ignores it, browsers apply it.
function exifOrientation(b) {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  try {
    for (let p = 2; v.getUint8(p) === 0xff;) {
      const marker = v.getUint8(p + 1), len = v.getUint16(p + 2);
      if (marker === 0xda) break;
      if (marker === 0xe1 && v.getUint32(p + 4) === 0x45786966) {
        const t = p + 10, le = v.getUint16(t) === 0x4949;
        const ifd = t + v.getUint32(t + 4, le);
        for (let i = 0, n = v.getUint16(ifd, le); i < n; i++) {
          const e = ifd + 2 + i * 12;
          if (v.getUint16(e, le) === 0x0112) return v.getUint16(e + 8, le);
        }
      }
      p += 2 + len;
    }
  } catch { /* truncated EXIF: assume normal orientation */ }
  return 1;
}

async function loadPdf(bytes, name) {
  const src = await openPdf(bytes, name);
  return src.lib.getPageIndices().map(index => ({
    ...place({ id: nextId++, kind: 'pdf', src, index, margin: 0, mode: 'fit', turn: 0, angle: 0, items: [] }), mode: 'free' }));
}
// The original bytes are kept so the document can be stored in the browser.
async function openPdf(bytes, name) {
  let lib;
  try {
    lib = await PDFLib.PDFDocument.load(bytes, { updateMetadata: false });
  } catch (e) {
    if (/encrypted/i.test(e.message)) throw new Error(t('protected PDF. Remove its protection first.'));
    throw new Error(t('unreadable or damaged PDF.'));
  }
  // isEvalSupported:false neutralises CVE-2024-4367 (code execution from a malicious font).
  const view = await pdfjsLib.getDocument({ data: bytes.slice(), isEvalSupported: false }).promise
    .catch(() => { throw new Error(t('unreadable or damaged PDF.')); });
  return { name, bytes, lib, view, thumbs: [], sizes: lib.getPages().map(pageSize) };
}

// Visible area of a page (CropBox clipped to the MediaBox) and its size once displayed.
function pageSize(page) {
  let box = { x: 0, y: 0, width: 612, height: 792 };
  try {
    const m = page.getMediaBox(), c = page.getCropBox();
    const x = Math.max(m.x, c.x), y = Math.max(m.y, c.y);
    const width = Math.min(m.x + m.width, c.x + c.width) - x, height = Math.min(m.y + m.height, c.y + c.height) - y;
    box = width > 0 && height > 0 ? { x, y, width, height } : m;
  } catch { /* missing boxes: default size, same as PDF.js */ }
  const rot = ((page.getRotation().angle % 360) + 360) % 360;
  return { box, rot, w: rot % 180 ? box.height : box.width, h: rot % 180 ? box.width : box.height };
}

const canvasBytes = async (c, mime = 'image/png') => {
  const blob = await new Promise(r => c.toBlob(r, mime, 0.95));
  if (!blob) throw new Error(t('image too large.'));
  return new Uint8Array(await blob.arrayBuffer());
};

// SVG size in CSS pixels, from width/height or the viewBox (a missing size breaks decoding in Firefox).
const SVG_UNITS = { px: 1, pt: 4 / 3, pc: 16, in: 96, cm: 96 / 2.54, mm: 96 / 25.4, q: 96 / 101.6 };
function svgSize(root) {
  const vb = (root.getAttribute('viewBox') || '').trim().split(/[\s,]+/).map(Number);
  const box = vb.length === 4 && vb[2] > 0 && vb[3] > 0 ? vb : null;
  const len = a => {
    const m = /^\s*([\d.]+(?:e[+-]?\d+)?)\s*([a-z]*)\s*$/i.exec(root.getAttribute(a) || '');
    const u = SVG_UNITS[(m?.[2] || 'px').toLowerCase()];
    return m && u && +m[1] > 0 ? +m[1] * u : 0;
  };
  let w = len('width'), h = len('height');
  if (box) {
    if (!w && !h) [w, h] = [box[2], box[3]];
    else if (!w) w = h * box[2] / box[3];
    else if (!h) h = w * box[3] / box[2];
  }
  return { box, w: w || 300, h: h || 150 };
}

// Rasterizes an SVG at high resolution: vector art stays sharp in the PDF.
// Returns a data: URL, as Chrome taints canvases drawn from blob: SVGs holding a <foreignObject>.
// noHtml drops <foreignObject> (HTML labels) so <switch> falls back to its plain SVG text.
function svgUrl(bytes, noHtml) {
  const doc = new DOMParser().parseFromString(new TextDecoder().decode(bytes), 'image/svg+xml');
  const root = doc.documentElement;
  if (root.nodeName !== 'svg' || doc.querySelector('parsererror')) throw new Error(t('format not supported by this browser.'));
  if (noHtml) doc.querySelectorAll('foreignObject').forEach(n => n.remove());
  const { box, w, h } = svgSize(root);
  const k = Math.sqrt(8e6 / (w * h)), W = Math.max(1, Math.round(w * k)), H = Math.max(1, Math.round(h * k));
  if (!box) root.setAttribute('viewBox', `0 0 ${w} ${h}`);
  root.setAttribute('width', W); root.setAttribute('height', H);
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(doc));
}

async function readImage(file, bytes, type, noHtml = false) {
  try {
    return await decodeImage(file, bytes, type, noHtml);
  } catch (e) {
    // Some browsers (Safari) still refuse to export an SVG with HTML content: retry without it.
    if (type === 'svg' && !noHtml && e.name === 'SecurityError') return readImage(file, bytes, type, true);
    throw e;
  }
}
async function decodeImage(file, bytes, type, noHtml) {
  const img = new Image();
  img.src = type === 'svg' ? svgUrl(bytes, noHtml) : URL.createObjectURL(file);
  try { await img.decode(); } catch { throw new Error(t('format not supported by this browser.')); }
  const w = img.naturalWidth, h = img.naturalHeight;
  if (!w || !h) throw new Error(t('image without dimensions.'));
  if (type === 'other' || type === 'svg' || (type === 'jpg' && exifOrientation(bytes) !== 1)) {
    const c = document.createElement('canvas');
    const f = Math.min(1, Math.sqrt(16e6 / (w * h))); // beyond this, canvases stay blank on iPhone
    c.width = Math.max(1, Math.floor(w * f)); c.height = Math.max(1, Math.floor(h * f));
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    const mime = type === 'jpg' ? 'image/jpeg' : 'image/png';
    bytes = await canvasBytes(c, mime);
    if (type !== 'jpg') type = 'png';
  }
  const preview = reduced(img, w, h);
  if (img.src.startsWith('blob:')) URL.revokeObjectURL(img.src);
  return { name: file.name, bytes, type, w, h, preview };
}
// Reduced copy: enough for previews, and avoids redrawing a full-size photo.
function reduced(img, w, h) {
  const k = Math.min(1, 1400 / Math.max(w, h)), c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return c;
}
async function loadImage(file, bytes, type) {
  const src = await readImage(file, bytes, type);
  return [place({ id: nextId++, kind: 'image', src, fmt: 'A4', landscape: src.w > src.h, margin: 10 * MM,
    mode: 'fit', turn: 0, angle: 0, items: [] })];
}

async function addFiles(files, at = pages.length) {
  files = [...files];
  if (!files.length) return;
  const errors = [], added = [];
  busy++;
  for (const f of files) {
    status(t('Reading {name}…', { name: f.name }));
    try {
      const bytes = new Uint8Array(await f.arrayBuffer());
      const type = sniff(bytes);
      added.push(...await (type === 'pdf' ? loadPdf(bytes, f.name) : loadImage(f, bytes, type)));
    } catch (e) { errors.push(`${f.name}: ${e.message}`); }
  }
  busy--;
  if (added.length) {
    if (!pages.length && !history.length) $('name').value = added[0].src.name.replace(/\.[^.]+$/, '') + t('-edited');
    commit(() => pages.splice(at, 0, ...added));
  } else render();
  showErrors(errors);
}

/* ---------- Page geometry ---------- */

const natural = p => p.kind === 'pdf' ? p.src.sizes[p.index] : p.src;
function sheetSize(p) {
  if (p.kind === 'pdf') {
    const { w, h } = natural(p);
    return p.turn % 180 ? [h, w] : [w, h];
  }
  const [a, b] = FORMATS[p.fmt];
  return p.landscape ? [b, a] : [a, b];
}
function ratio(p) {
  const { w, h } = natural(p);
  return p.turn % 180 ? h / w : w / h;
}
// Bounding size of a w × h frame tilted by `angle`.
function extent(w, h, angle) {
  const c = Math.abs(Math.cos(angle * Math.PI / 180)), s = Math.abs(Math.sin(angle * Math.PI / 180));
  return [w * c + h * s, w * s + h * c];
}

// Computes the size for the current mode, then centres the content.
function place(p) {
  const [W, H] = sheetSize(p), r = ratio(p);
  if (p.mode === 'fill') { // no white corners: the tilted frame covers the sheet
    const [w, h] = extent(W, H, p.angle);
    p.w = Math.max(w, h * r);
  } else { // nothing cropped: the tilted frame fits within the margins
    p.mode = 'fit';
    const [w, h] = extent(1, 1 / r, p.angle);
    p.w = Math.min((W - 2 * p.margin) / w, (H - 2 * p.margin) / h);
  }
  p.h = p.w / r;
  p.x = (W - p.w) / 2; p.y = (H - p.h) / 2;
  return p;
}

function drawTurned(ctx, source, turn, x, y, w, h, angle = 0) {
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  ctx.rotate((turn + angle) * Math.PI / 180);
  const [a, b] = turn % 180 ? [h, w] : [w, h];
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, -a / 2, -b / 2, a, b);
  ctx.restore();
}

// Rotates the sheet along with its content: the placement follows.
function rotatePage(p, deg) {
  const [W, H] = sheetSize(p), cw = deg === 90;
  const spin = o => ({ ...o, turn: (o.turn + deg + 360) % 360, w: o.h, h: o.w,
    x: cw ? H - o.y - o.h : o.y, y: cw ? o.x : W - o.x - o.w });
  const q = { ...spin(p), items: p.items.map(spin) };
  if (p.kind === 'image') q.landscape = !p.landscape;
  return q;
}

/* ---------- Text and added elements ---------- */

const FONTS = { Helvetica: 'Arial, Helvetica, sans-serif', Times: '"Times New Roman", Times, serif', Courier: '"Courier New", Courier, monospace' };
const PDF_FONTS = {
  Helvetica: ['Helvetica', 'Helvetica-Bold'], Times: ['Times-Roman', 'Times-Bold'], Courier: ['Courier', 'Courier-Bold'],
};
const LINE = 1.2, BASE = 0.93; // line height and baseline position, relative to the font size
const metrics = {};
const fontsReady = (async () => {
  const doc = await PDFLib.PDFDocument.create();
  for (const n of Object.values(PDF_FONTS).flat()) metrics[n] = await doc.embedFont(n);
})();
const fontName = it => PDF_FONTS[it.font][+it.bold];
const cssFont = it => `${it.bold ? 'bold ' : ''}${it.size}px ${FONTS[it.font]}`;
const textLines = it => it.text.normalize('NFC').replace(/[\u2009\u202f]/g, '\u00a0').replace(/\t/g, '    ').split(/\r?\n/);
// Standard PDF fonts only cover Latin text; anything else (emoji, Greek…) is drawn as an image.
function isLatin(it) {
  try { textLines(it).forEach(l => metrics[fontName(it)].encodeText(l)); return true; } catch { return false; }
}
const ruler = document.createElement('canvas').getContext('2d');
function lineWidth(it, line, latin) {
  // Character by character: the PDF is written without kerning.
  if (latin) return [...line].reduce((w, ch) => w + metrics[fontName(it)].widthOfTextAtSize(ch, it.size), 0);
  ruler.font = cssFont(it);
  return ruler.measureText(line).width;
}
function measureText(it) {
  const latin = isLatin(it), lines = textLines(it);
  const w = Math.max(it.size / 2, ...lines.map(l => lineWidth(it, l, latin))), h = lines.length * LINE * it.size;
  [it.w, it.h] = it.turn % 180 ? [h, w] : [w, h];
}

function drawItem(ctx, it, k) {
  ctx.save();
  if (it.type === 'image') {
    if (it.multiply) ctx.globalCompositeOperation = 'multiply';
    drawTurned(ctx, it.src.preview, it.turn, it.x * k, it.y * k, it.w * k, it.h * k, it.angle);
  } else {
    const [a, b] = it.turn % 180 ? [it.h, it.w] : [it.w, it.h], latin = isLatin(it);
    ctx.scale(k, k);
    ctx.translate(it.x + it.w / 2, it.y + it.h / 2);
    ctx.rotate((it.turn + it.angle) * Math.PI / 180);
    ctx.font = cssFont(it); ctx.fillStyle = it.color;
    textLines(it).forEach((line, i) => {
      const real = ctx.measureText(line).width;
      if (!real) return;
      ctx.save();
      ctx.translate(-a / 2, -b / 2 + (i * LINE + BASE) * it.size);
      if (latin) ctx.scale(lineWidth(it, line, true) / real, 1); // same width as in the PDF, whatever font is installed
      ctx.fillText(line, 0, 0);
      ctx.restore();
    });
  }
  ctx.restore();
}

/* ---------- Edits ---------- */

function commit(change) {
  history.push(pages.slice());
  if (history.length > 100) history.shift();
  future = [];
  change();
  dirty = true;
  keepSoon();
  render();
}
function rotate(ids, deg) { commit(() => { pages = pages.map(p => ids.has(p.id) ? rotatePage(p, deg) : p); }); }
function remove(ids) { commit(() => { pages = pages.filter(p => !ids.has(p.id)); }); }
function move(ids, to) {
  const moved = pages.filter(p => ids.has(p.id));
  const before = pages.slice(0, to).filter(p => !ids.has(p.id));
  const after = pages.slice(to).filter(p => !ids.has(p.id));
  commit(() => { pages = [...before, ...moved, ...after]; });
}
function undo() {
  if (!history.length) return;
  future.push(pages);
  pages = history.pop();
  dirty = true;
  keepSoon();
  render();
}
function redo() {
  if (!future.length) return;
  history.push(pages);
  pages = future.pop();
  dirty = true;
  keepSoon();
  render();
}
const targets = () => selected.size ? selected : new Set(pages.map(p => p.id));

/* ---------- Thumbnails ---------- */

let queue = Promise.resolve();
const watcher = new IntersectionObserver(entries => {
  for (const e of entries) if (e.isIntersecting) { watcher.unobserve(e.target); paint(e.target); }
}, { rootMargin: '400px' });

function paint(card) {
  const p = card.page;
  if (p.kind === 'pdf' && !p.src.thumbs[p.index]) {
    queue = queue.then(() => renderPdfThumb(p)).then(() => paintNow(card), e => {
      console.error(e);
      card.querySelector('.cap span').textContent = t('Preview unavailable');
    });
  } else paintNow(card);
}

async function renderPdf(p, size) {
  const page = await p.src.view.getPage(p.index + 1);
  const base = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({ scale: size / Math.max(base.width, base.height) });
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(viewport.width)); c.height = Math.max(1, Math.round(viewport.height));
  await page.render({ canvasContext: c.getContext('2d'), viewport }).promise;
  page.cleanup();
  return c;
}
async function renderPdfThumb(p) {
  p.src.thumbs[p.index] ??= await renderPdf(p, THUMB);
}

const picture = p => p.kind === 'pdf' ? p.src.thumbs[p.index] : p.src.preview;
function paintNow(card) {
  const p = card.page, c = card.querySelector('canvas'), ctx = c.getContext('2d');
  if (!picture(p)) return;
  const [W, H] = sheetSize(p), k = THUMB / Math.max(W, H);
  c.width = Math.max(1, Math.round(W * k)); c.height = Math.max(1, Math.round(H * k));
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
  drawTurned(ctx, picture(p), p.turn, p.x * k, p.y * k, p.w * k, p.h * k, p.angle);
  for (const it of p.items) drawItem(ctx, it, k);
}

/* ---------- Rendering ---------- */

// An icon from the sprite of index.html.
function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), use = document.createElementNS(svg.namespaceURI, 'use');
  svg.setAttribute('class', 'i'); svg.setAttribute('aria-hidden', 'true');
  use.setAttribute('href', '#i-' + name);
  svg.append(use);
  return svg;
}

// text: a label, or an icon node.
function button(text, label, fn, cls = '') {
  const b = document.createElement('button');
  b.append(text); b.title = label; b.className = cls;
  b.setAttribute('aria-label', label);
  b.onclick = fn;
  return b;
}

function makeCard(id) {
  const li = document.createElement('li');
  li.className = 'card'; li.draggable = true;
  const thumb = button('', '', e => select(id, e.shiftKey), 'thumb');
  // The two clicks select then deselect, so the selection is left as it was.
  thumb.ondblclick = e => { if (!e.shiftKey) openEditor(id, 'content'); };
  thumb.append(document.createElement('canvas'));
  const cap = document.createElement('div');
  cap.className = 'cap';
  cap.append(document.createElement('b'), document.createElement('span'));
  const acts = document.createElement('div');
  acts.className = 'acts';
  const at = () => pages.findIndex(p => p.id === id), one = new Set([id]);
  acts.append(
    button('←', t('Move page earlier'), () => at() > 0 && move(one, at() - 1), 'tone t-move'),
    button(icon('rotL'), t('Rotate 90° left'), () => rotate(one, -90), 'tone t-turn'),
    button(icon('rotR'), t('Rotate 90° right'), () => rotate(one, 90), 'tone t-turn'),
    button(icon('del'), t('Delete page'), () => remove(one), 'tone t-del'),
    button('→', t('Move page later'), () => at() < pages.length - 1 && move(one, at() + 2), 'tone t-move'));
  li.append(thumb, cap, acts);
  li.ondragstart = e => {
    dragging = selected.has(id) ? new Set(selected) : one;
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', '');
    for (const d of dragging) cards.get(d).classList.add('moving');
  };
  li.ondragend = endDrag;
  return li;
}

function render() {
  const ids = new Set(pages.map(p => p.id));
  selected = new Set([...selected].filter(id => ids.has(id)));
  for (const [id, li] of cards) if (!ids.has(id)) { watcher.unobserve(li); li.remove(); cards.delete(id); }
  const focus = document.activeElement;
  const nodes = pages.map((p, i) => {
    let li = cards.get(p.id);
    if (!li) {
      cards.set(p.id, li = makeCard(p.id));
      li.append(
        p.kind === 'image'
          ? button(t('Place / straighten'), t('Place or straighten the image on the page'), () => openEditor(p.id, 'content'), 'place tone t-edit')
          : button(t('Straighten / crop'), t('Straighten or crop the page'), () => openEditor(p.id, 'content'), 'place tone t-edit'),
        button(t('Text / signature / image'), t('Add text, a signature or an image to the page'), () => openEditor(p.id, 'annot'), 'place tone t-note'));
    }
    if (li.page !== p) { li.page = p; watcher.unobserve(li); watcher.observe(li); }
    li.querySelector('b').textContent = i + 1;
    const cap = li.querySelector('.cap span');
    cap.textContent = cap.title = p.src.name + (p.kind === 'pdf' ? ` ${t('(p. {n})', { n: p.index + 1 })}` : '');
    const on = selected.has(p.id), thumb = li.querySelector('.thumb');
    li.dataset.sel = on;
    thumb.title = t('Click to select, double-click to crop, drag to move');
    thumb.setAttribute('aria-label', t('Select page {n}', { n: i + 1 }));
    thumb.setAttribute('aria-pressed', on);
    return li;
  });
  // Only cards that change place are touched: emptying the list, even briefly, would scroll the window back to the top.
  const list = $('pages');
  nodes.forEach((li, i) => { if (list.children[i] !== li) list.insertBefore(li, list.children[i] ?? null); });
  while (list.children.length > nodes.length) list.lastChild.remove(); // cards replaced after a language change
  if (focus?.isConnected && focus !== document.activeElement) focus.focus({ preventScroll: true });

  const n = pages.length, s = selected.size;
  $('empty').hidden = n > 0;
  $('rotL').disabled = $('rotR').disabled = $('selAll').disabled = !n;
  $('save').disabled = $('preview').disabled = !n || busy > 0;
  $('del').disabled = !s;
  $('undo').disabled = !history.length;
  $('redo').disabled = !future.length;
  $('selAll').lastChild.data = n && s === n ? t('Select none') : t('Select all');
  if (busy) return;
  status(!n ? '' : `${n > 1 ? t('{n} pages.', { n }) : t('1 page.')} ` + (s
    ? s > 1 ? t('{n} selected.', { n: s }) : t('1 selected.')
    : t('With nothing selected, rotation applies to all pages.')));
}

function select(id, range) {
  if (range && anchor !== null && pages.some(p => p.id === anchor)) {
    const [a, b] = [anchor, id].map(x => pages.findIndex(p => p.id === x)).sort((x, y) => x - y);
    for (const p of pages.slice(a, b + 1)) selected.add(p.id);
  } else {
    selected.has(id) ? selected.delete(id) : selected.add(id);
    anchor = id;
  }
  render();
}
function status(t) { $('status').textContent = t; }
function showErrors(list) {
  $('errors').hidden = !list.length;
  $('errors').replaceChildren(...list.map(t => Object.assign(document.createElement('li'), { textContent: t })));
}

/* ---------- Drag and drop (pages and files) ---------- */

let dragging = null, dropAt = null;
const inDialog = () => $('editor').open || $('viewer').open;
function clearMarks() { for (const li of cards.values()) li.classList.remove('before', 'after'); }
function endDrag() {
  dragging = dropAt = null;
  clearMarks();
  document.body.classList.remove('dropping');
  for (const li of cards.values()) li.classList.remove('moving');
}
document.addEventListener('dragover', e => {
  const isFiles = e.dataTransfer.types.includes('Files') && !dragging;
  if (!isFiles && !dragging) return;
  e.preventDefault();
  if (inDialog()) { e.dataTransfer.dropEffect = 'none'; return; }
  document.body.classList.toggle('dropping', isFiles);
  const li = e.target.closest?.('.card');
  if (!li) { if (isFiles && !e.target.closest?.('#pages')) { clearMarks(); dropAt = null; } return; }
  clearMarks();
  const r = li.getBoundingClientRect(), after = e.clientX > r.left + r.width / 2;
  li.classList.add(after ? 'after' : 'before');
  dropAt = pages.indexOf(li.page) + after;
});
document.addEventListener('dragleave', e => { if (!e.relatedTarget) { clearMarks(); dropAt = null; document.body.classList.remove('dropping'); } });
document.addEventListener('drop', e => {
  if (!dragging && !e.dataTransfer.types.includes('Files')) return;
  e.preventDefault();
  const ids = dragging, at = dropAt;
  endDrag();
  if (inDialog()) return;
  if (ids) { if (at !== null) move(ids, at); }
  else addFiles(e.dataTransfer.files, at ?? pages.length);
});

/* ---------- Export ---------- */

// Applies fine rotation and cropping to a PDF page while keeping its text, links and annotations.
function adjustPdfPage(page, p) {
  const { PDFName, PDFArray, PDFDict, PDFRawStream } = PDFLib;
  const [W, H] = sheetSize(p), { box, rot } = natural(p), ctx = page.doc.context;
  const dx = p.x + p.w / 2 - W / 2, dy = p.y + p.h / 2 - H / 2, k = p.w / W;
  if (!p.angle && Math.abs(dx) < .01 && Math.abs(dy) < .01 && Math.abs(k - 1) < 1e-4) return;

  // Matrix in page space (y axis up, before /Rotate).
  const t = -p.angle * Math.PI / 180, R = (rot + p.turn) * Math.PI / 180;
  const a = k * Math.cos(t), b = k * Math.sin(t);
  const ux = box.x + box.width / 2, uy = box.y + box.height / 2;
  const e = ux + dx * Math.cos(R) + dy * Math.sin(R) - (a * ux - b * uy);
  const f = uy + dx * Math.sin(R) - dy * Math.cos(R) - (b * ux + a * uy);
  const n = v => v.toFixed(6);
  // The clip rectangle avoids revealing content that was outside the original page.
  const start = `q ${[a, b, -b, a, e, f].map(n).join(' ')} cm ${[box.x, box.y, box.width, box.height].map(n).join(' ')} re W n\n`;
  page.node.normalize();
  page.node.wrapContentStreams(ctx.register(ctx.flateStream(start)), ctx.register(ctx.flateStream('\nQ')));

  const name = s => PDFName.of(s);
  const nums = arr => arr.asArray().map((_, i) => arr.lookup(i).asNumber());
  const map = v => v.flatMap((_, i) => i % 2 ? [] : [a * v[i] - b * v[i + 1] + e, b * v[i] + a * v[i + 1] + f]);
  // Copy of an appearance (it may be shared between pages) with a tilted matrix.
  const tilt = form => {
    const dict = form.dict.clone(ctx), m = dict.lookupMaybe(name('Matrix'), PDFArray);
    const [A, B, C, D, E, F] = m ? nums(m) : [1, 0, 0, 1, 0, 0];
    dict.set(name('Matrix'), ctx.obj([a * A - b * B, b * A + a * B, a * C - b * D, b * C + a * D, a * E - b * F, b * E + a * F]));
    return ctx.register(PDFRawStream.of(dict, form.contents));
  };
  const annots = page.node.Annots();
  for (let i = 0; annots && i < annots.size(); i++) {
    const an = annots.lookup(i);
    if (!(an instanceof PDFDict)) continue;
    const rect = an.lookupMaybe(name('Rect'), PDFArray), quads = an.lookupMaybe(name('QuadPoints'), PDFArray);
    if (!rect) continue;
    const [x0, y0, x1, y1] = nums(rect), q = map([x0, y0, x1, y0, x1, y1, x0, y1]);
    const xs = q.filter((_, j) => j % 2 === 0), ys = q.filter((_, j) => j % 2);
    an.set(name('Rect'), ctx.obj([Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]));
    if (quads) an.set(name('QuadPoints'), ctx.obj(map(nums(quads))));
    const ap = an.lookup(name('AP'));
    if (!(ap instanceof PDFDict)) continue;
    const newAp = ap.clone(ctx);
    for (const [key] of ap.entries()) {
      const v = ap.lookup(key);
      if (v instanceof PDFRawStream) newAp.set(key, tilt(v));
      else if (v instanceof PDFDict) { // one appearance per state (checkboxes)
        const states = v.clone(ctx);
        for (const [s] of v.entries()) if (v.lookup(s) instanceof PDFRawStream) states.set(s, tilt(v.lookup(s)));
        newAp.set(key, states);
      }
    }
    an.set(name('AP'), newAp);
  }
}

// Flattens form fields into the page: otherwise they would cover the added elements.
function flattenWidgets(page) {
  const { PDFName, PDFArray, PDFDict, PDFNumber, PDFRawStream } = PDFLib;
  const name = s => PDFName.of(s), annots = page.node.Annots();
  const nums = arr => arr.asArray().map((_, i) => arr.lookup(i).asNumber());
  const done = [];
  for (let i = (annots?.size() ?? 0) - 1; i >= 0; i--) {
    const an = annots.lookup(i);
    if (!(an instanceof PDFDict) || an.lookup(name('Subtype')) !== name('Widget')) continue;
    const flags = an.lookup(name('F'));
    if (flags instanceof PDFNumber && flags.asNumber() & 0b100010) continue; // hidden
    const ap = an.lookup(name('AP')), rect = an.lookup(name('Rect'));
    let ref = ap instanceof PDFDict ? ap.get(name('N')) : undefined, form = page.doc.context.lookup(ref);
    if (form instanceof PDFDict) { ref = form.get(an.lookup(name('AS')) ?? name('Off')); form = page.doc.context.lookup(ref); }
    if (!(form instanceof PDFRawStream) || !(rect instanceof PDFArray)) continue;
    const bbox = form.dict.lookup(name('BBox')), m = form.dict.lookup(name('Matrix'));
    if (!(bbox instanceof PDFArray)) continue;
    // Placement defined by the PDF specification: the transformed appearance is fitted to the field rectangle.
    const [a, b, c, d, e, f] = m instanceof PDFArray ? nums(m) : [1, 0, 0, 1, 0, 0], [x0, y0, x1, y1] = nums(bbox);
    const pts = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(([x, y]) => [a * x + c * y + e, b * x + d * y + f]);
    const span = j => { const v = pts.map(p => p[j]); return [Math.min(...v), Math.max(...v)]; };
    const [l, r] = span(0), [t, u] = span(1), R = nums(rect);
    if (r === l || u === t) continue;
    const sx = Math.abs(R[2] - R[0]) / (r - l), sy = Math.abs(R[3] - R[1]) / (u - t);
    form.dict.set(name('Subtype'), name('Form'));
    const key = page.node.newXObject('Champ', ref);
    done.push([PDFLib.pushGraphicsState(),
      PDFLib.concatTransformationMatrix(sx, 0, 0, sy, Math.min(R[0], R[2]) - l * sx, Math.min(R[1], R[3]) - t * sy),
      PDFLib.drawObject(key), PDFLib.popGraphicsState()]);
    annots.remove(i);
  }
  page.pushOperators(...done.reverse().flat());
}

// Writes the added elements. `box` and `R` describe the page: visible area and display rotation.
async function drawItems(page, p, box, R, embed) {
  const [W, H] = sheetSize(p), { degrees, rgb } = PDFLib;
  const turnBy = (x, y, t) => [x * Math.cos(t) - y * Math.sin(t), x * Math.sin(t) + y * Math.cos(t)];
  for (const it of p.items) {
    const [a, b] = it.turn % 180 ? [it.h, it.w] : [it.w, it.h];
    const deg = R - it.turn - it.angle, [cx, cy] = turnBy(it.x + it.w / 2 - W / 2, H / 2 - it.y - it.h / 2, R * Math.PI / 180);
    // From element space (centre origin, y up) to page space.
    const at = (x, y) => {
      const [u, v] = turnBy(x, y, deg * Math.PI / 180);
      return { x: box.x + box.width / 2 + cx + u, y: box.y + box.height / 2 + cy + v, rotate: degrees(deg) };
    };
    if (it.type === 'text' && isLatin(it)) {
      const font = await embed.font(fontName(it)), n = parseInt(it.color.slice(1), 16);
      const color = rgb((n >> 16) / 255, (n >> 8 & 255) / 255, (n & 255) / 255);
      textLines(it).forEach((line, i) => {
        if (line.trim()) page.drawText(line, { ...at(-a / 2, b / 2 - (i * LINE + BASE) * it.size), size: it.size, font, color });
      });
      continue;
    }
    let src = it.src;
    if (it.type === 'text') {
      const k = Math.min(6, 4000 / Math.max(a, b)), c = document.createElement('canvas');
      c.width = Math.ceil(a * k); c.height = Math.ceil(b * k);
      drawItem(c.getContext('2d'), { ...it, x: 0, y: 0, w: a, h: b, turn: 0, angle: 0 }, k);
      src = { name: 'text', type: 'png', bytes: await canvasBytes(c) };
    }
    page.drawImage(await embed.image(src), { ...at(-a / 2, -b / 2), width: a, height: b,
      ...(it.multiply && { blendMode: PDFLib.BlendMode.Multiply }) });
  }
}

async function buildPdf() {
  const { PDFDocument, degrees } = PDFLib;
  const out = await PDFDocument.create();
  // Copy each source file only once, so shared fonts and images are not duplicated.
  const copies = new Map();
  for (const src of new Set(pages.filter(p => p.kind === 'pdf').map(p => p.src))) {
    const idx = pages.filter(p => p.src === src).map(p => p.index);
    const got = await out.copyPages(src.lib, idx);
    copies.set(src, new Map(idx.map((n, i) => [n, got[i]])));
  }
  // Fonts and images are written only once, even when used on several pages.
  const cache = new Map();
  const once = (key, make) => { if (!cache.has(key)) cache.set(key, make()); return cache.get(key); };
  const embed = {
    font: n => once(n, () => out.embedFont(n)),
    image: src => once(src, () => (src.type === 'jpg' ? out.embedJpg(src.bytes) : out.embedPng(src.bytes))
      .catch(() => { throw new Error(t('the image {name} is damaged', { name: src.name })); })),
  };
  for (const p of pages) {
    if (p.kind === 'pdf') {
      const page = out.addPage(copies.get(p.src).get(p.index));
      adjustPdfPage(page, p);
      const { rot, box } = natural(p), R = (rot + p.turn) % 360;
      if (p.turn) page.setRotation(degrees(R));
      if (p.items.length) {
        flattenWidgets(page);
        await drawItems(page, p, box, R, embed);
      }
      continue;
    }
    const [W, H] = sheetSize(p), page = out.addPage([W, H]);
    const img = await embed.image(p.src);
    // pdf-lib rotates around the bottom-left corner of the image: derive it from the wanted centre.
    const t = -(p.turn + p.angle) * Math.PI / 180, cos = Math.cos(t), sin = Math.sin(t);
    const [width, height] = p.turn % 180 ? [p.h, p.w] : [p.w, p.h];
    page.drawImage(img, {
      x: p.x + p.w / 2 - (width * cos - height * sin) / 2,
      y: H - p.y - p.h / 2 - (width * sin + height * cos) / 2,
      width, height, rotate: degrees(-(p.turn + p.angle)),
    });
    await drawItems(page, p, { x: 0, y: 0, width: W, height: H }, 0, embed);
  }
  return out.save();
}

function download(bytes) {
  const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = ($('name').value.trim().replace(/\.pdf$/i, '').replace(/[\\/:*?"<>|]/g, '_') || 'document') + '.pdf';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

async function save() {
  busy++;
  $('save').disabled = $('preview').disabled = true;
  status(t('Creating the PDF…'));
  showErrors([]);
  const snapshot = pages;
  try {
    download(await buildPdf());
    if (pages === snapshot) dirty = false;
  } catch (e) {
    console.error(e);
    showErrors([t('The PDF could not be created: {error}', { error: e.message })]);
  }
  busy--;
  render();
}

/* ---------- Preview ---------- */

// Shows the exported file itself, so that the preview matches the download exactly.
let shown = null; // { bytes, doc, seen } while the preview is open
async function preview() {
  const me = shown = { bytes: null, doc: null, seen: null }, list = $('viewPages');
  showErrors([]);
  list.textContent = t('Creating the PDF…');
  $('viewSave').disabled = true;
  setZoom(1);
  $('viewer').showModal();
  try {
    const bytes = await buildPdf();
    if (shown !== me) return; // closed in the meantime
    const doc = await pdfjsLib.getDocument({ data: bytes.slice(), isEvalSupported: false }).promise;
    if (shown !== me) { doc.destroy(); return; }
    Object.assign(me, { bytes, doc });
  } catch (e) {
    if (shown !== me) return;
    console.error(e);
    $('viewer').close();
    showErrors([t('The PDF could not be created: {error}', { error: e.message })]);
    return;
  }
  // Only the pages near the visible area are kept drawn, to spare memory on long documents.
  me.seen = new IntersectionObserver(entries => {
    for (const { target, isIntersecting } of entries) {
      target.near = isIntersecting;
      if (isIntersecting) queue = queue.then(() => drawSheet(me, target)); else target.replaceChildren();
    }
  }, { root: list, rootMargin: '100% 0px' });
  list.replaceChildren(...pages.map((p, i) => {
    const el = document.createElement('div'), [W, H] = sheetSize(p);
    el.className = 'sheet'; el.index = i;
    el.style.aspectRatio = `${W} / ${H}`;
    el.setAttribute('role', 'img');
    el.setAttribute('aria-label', t('Page {n}', { n: i + 1 }));
    return el;
  }));
  list.scrollTop = 0;
  for (const el of list.children) me.seen.observe(el);
  $('viewSave').disabled = false;
}
async function drawSheet(me, el) {
  if (shown !== me || !el.near) return;
  const size = Math.min(4096, Math.max(el.clientWidth, el.clientHeight) * (devicePixelRatio || 1)), had = el.firstChild;
  // Drawn already, unless zooming in made it too coarse.
  if (had && !(had instanceof HTMLCanvasElement && Math.max(had.width, had.height) < size * 0.85)) return;
  try {
    const c = await renderPdf({ src: { view: me.doc }, index: el.index }, size);
    if (shown === me && el.near) el.replaceChildren(c);
  } catch (e) {
    if (shown !== me) return;
    console.error(e);
    el.textContent = t('Preview unavailable');
  }
}

// Zoom: relative to the pages fitting the width.
let viewZoom = 1, viewSettle = 0, viewPinch = null;
function setZoom(z) {
  viewZoom = Math.min(5, Math.max(0.5, z));
  $('viewPages').style.setProperty('--zoom', viewZoom);
  $('viewFit').textContent = Math.round(viewZoom * 100) + '%';
}
// Zooms while keeping the page point under (cx, cy) in place; the middle of the view by default.
function zoomPreview(z, cx, cy) {
  const list = $('viewPages'), r = list.getBoundingClientRect();
  cx ??= r.left + r.width / 2; cy ??= r.top + r.height / 2;
  const el = [...list.children].find(s => s.getBoundingClientRect().bottom >= cy);
  const b = el?.getBoundingClientRect(), fx = b && (cx - b.left) / b.width, fy = b && (cy - b.top) / b.height;
  setZoom(z);
  if (b) {
    const a = el.getBoundingClientRect();
    list.scrollLeft += a.left + fx * a.width - cx; list.scrollTop += a.top + fy * a.height - cy;
  }
  clearTimeout(viewSettle);
  viewSettle = setTimeout(() => { // redraw the visible pages sharper once the gesture is over
    const me = shown;
    if (me?.seen) for (const el of list.children) if (el.near) queue = queue.then(() => drawSheet(me, el));
  }, 200);
}
$('viewIn').onclick = () => zoomPreview(viewZoom * 1.25);
$('viewOut').onclick = () => zoomPreview(viewZoom / 1.25);
$('viewFit').onclick = () => zoomPreview(1);
$('viewPages').addEventListener('wheel', e => {
  if (!e.ctrlKey && !e.metaKey) return;
  e.preventDefault();
  zoomPreview(viewZoom * Math.exp(-e.deltaY * 0.01), e.clientX, e.clientY);
}, { passive: false });
$('viewer').addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const k = { '+': 1.25, '=': 1.25, '-': 1 / 1.25, '0': 0 }[e.key];
  if (k === undefined) return;
  e.preventDefault();
  zoomPreview(k ? viewZoom * k : 1);
});
// Pinch with two fingers.
const pinchOf = ([a, b]) => ({ x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2, d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) || 1 });
$('viewPages').addEventListener('touchstart', e => { viewPinch = e.touches.length === 2 ? pinchOf(e.touches) : null; }, { passive: true });
$('viewPages').addEventListener('touchmove', e => {
  if (e.touches.length !== 2 || !viewPinch) return;
  e.preventDefault();
  const m = pinchOf(e.touches), list = $('viewPages');
  zoomPreview(viewZoom * m.d / viewPinch.d, m.x, m.y);
  list.scrollLeft -= m.x - viewPinch.x; list.scrollTop -= m.y - viewPinch.y;
  viewPinch = m;
}, { passive: false });
$('viewPages').addEventListener('touchend', e => { if (e.touches.length < 2) viewPinch = null; });
$('preview').onclick = preview;
$('viewClose').onclick = () => $('viewer').close();
$('viewSave').onclick = () => { download(shown.bytes); dirty = false; };
$('viewer').onclose = () => {
  if ($('viewer').open) return; // reopened at once
  shown?.seen?.disconnect();
  shown?.doc?.destroy();
  shown = null;
  $('viewPages').replaceChildren();
};

/* ---------- Page editor ---------- */

// Two uses: 'content' places the page or image itself, 'annot' manages the added elements.
let ed = null, edPic = null, scale = 1, edMode = 'content', sel = null;
const cur = () => edMode === 'content' ? ed : sel;
const touched = o => { if (o === ed) ed.mode = 'free'; };

function openEditor(id, mode) {
  const p = pages.find(q => q.id === id);
  ed = { ...p, items: p.items.map(it => ({ ...it })) };
  edMode = mode; sel = null;
  $('all').checked = false;
  $('edTitle').textContent = mode === 'annot' ? t('Text, signature, image')
    : ed.kind === 'pdf' ? t('Straighten page') : t('Image placement');
  edPic = picture(ed);
  editorError('');
  view.zoom = 1; view.x = view.y = 0;
  $('editor').classList.remove('wide');
  $('wide').setAttribute('aria-pressed', false);
  $('editor').classList.toggle('annot', mode === 'annot');
  $('editor').showModal();
  if (ed.kind === 'pdf') { // sharper render than the thumbnail
    const mine = ed;
    queue = queue.then(() => renderPdf(mine, 1800)).then(c => { if (ed === mine) { edPic = c; drawPic(); } }, console.error);
  }
  refreshEditor();
}
function editorError(t) { $('edError').textContent = t; $('edError').hidden = !t; }
function refreshEditor() { showFields(); buildItems(); showEditor(); drawPic(); }

function showFields() {
  const on = new Set([edMode]);
  if (edMode === 'content') { if (ed.kind === 'image') on.add('sheet'); }
  else if (!sel) on.add('none');
  else on.add('item').add(sel.type === 'text' ? 'text' : 'pic');
  for (const el of document.querySelectorAll('#fields [data-for]')) el.hidden = !el.dataset.for.split(' ').some(t => on.has(t));
  $('allRow').hidden = !on.has('sheet') || pages.filter(p => p.kind === 'image').length < 2;
  if (sel?.type === 'text') {
    $('txt').value = sel.text; $('txtFont').value = sel.font; $('txtColor').value = sel.color; $('txtBold').checked = sel.bold;
  } else if (sel) $('multiply').checked = sel.multiply;
}

// In 'content' mode the frame holds the page picture; in 'annot' mode it is a fixed background.
function drawPic() {
  const c = $('pic'), bg = $('under');
  c.width = c.height = bg.width = bg.height = 1;
  if (!edPic) return;
  if (edMode === 'content') {
    [c.width, c.height] = ed.turn % 180 ? [edPic.height, edPic.width] : [edPic.width, edPic.height];
    drawTurned(c.getContext('2d'), edPic, ed.turn, 0, 0, c.width, c.height);
  } else {
    const [W, H] = sheetSize(ed), k = Math.min(3400 / Math.max(W, H), scale * Math.min(3, devicePixelRatio || 1));
    bg.width = Math.max(1, Math.round(W * k)); bg.height = Math.max(1, Math.round(H * k));
    drawTurned(bg.getContext('2d'), edPic, ed.turn, ed.x * k, ed.y * k, ed.w * k, ed.h * k, ed.angle);
  }
}

const itemEls = new Map();
function buildItems() {
  for (const el of itemEls.values()) el.remove();
  itemEls.clear();
  for (const it of ed.items) {
    const c = document.createElement('canvas');
    c.className = 'item';
    c.item = it;
    itemEls.set(it, c);
    $('grid').before(c);
  }
}

const css = (el, x, y, w, h) => Object.assign(el.style,
  { left: x * scale + 'px', top: y * scale + 'px', width: w * scale + 'px', height: h * scale + 'px' });

function showItem(it, fast) {
  const c = itemEls.get(it), k = scale * Math.min(3, devicePixelRatio || 1);
  css(c, it.x, it.y, it.w, it.h);
  c.style.transform = `rotate(${it.angle}deg)`;
  c.style.mixBlendMode = it.multiply ? 'multiply' : '';
  if (fast) return; // during a gesture, only stretch the existing drawing
  const f = Math.min(k, 2400 / Math.max(it.w, it.h));
  c.width = Math.max(1, Math.ceil(it.w * f)); c.height = Math.max(1, Math.ceil(it.h * f));
  drawItem(c.getContext('2d'), { ...it, x: 0, y: 0, angle: 0, multiply: false }, c.width / it.w);
}

// Scale at which the whole sheet fits in the preview area.
function fitScale() {
  const [W, H] = sheetSize(ed), st = $('stage'), room = edMode === 'annot' ? 24 : 60;
  return Math.max(0.05, Math.min((st.clientWidth - room) / W, (st.clientHeight - room) / H));
}
function showEditor(all = true, fast = false) {
  const [W, H] = sheetSize(ed), st = $('stage'), o = cur();
  scale = fitScale() * view.zoom;
  css($('sheet'), 0, 0, W, H);
  $('sheet').style.transform = `translate(${view.x}px, ${view.y}px)`;
  $('zoomFit').textContent = Math.round(view.zoom * 100) + '%';
  css($('margin'), ed.margin, ed.margin, W - 2 * ed.margin, H - 2 * ed.margin);
  if (all) ed.items.forEach(it => showItem(it, fast)); else if (o && o !== ed) showItem(o);
  if (ed.kind === 'image') {
    document.querySelector(`[name=orient][value=${ed.landscape ? 'landscape' : 'portrait'}]`).checked = true;
    $('fmt').value = ed.fmt;
  }
  const set = (i, v) => { if (document.activeElement !== $(i)) $(i).value = +v.toFixed(1); };
  set('marginMm', ed.margin / MM);
  $('box').hidden = !o;
  if (!o) return;
  css($('box'), o.x, o.y, o.w, o.h);
  $('box').style.transform = `rotate(${o.angle}deg)`;
  // Small elements get fewer handles, moved outwards, so they stay easy to grab.
  $('box').classList.toggle('tiny', Math.min(o.w, o.h) * scale < 56);
  const below = st.clientHeight / 2 + view.y + (o.y + o.h - H / 2) * scale;
  $('box').classList.toggle('flip', below > st.clientHeight - 64);
  $('angle').value = o.angle;
  if (document.activeElement !== $('angleNum')) $('angleNum').value = o.angle;
  const [ox, oy] = overhang();
  set('mx', (o.x - ox) / MM); set('my', (o.y - oy) / MM); set('mw', o.w / MM); set('mh', o.h / MM);
  if (o.type === 'text') set('txtSize', o.size);
}

// How far the tilted content extends beyond its upright frame, on each side.
function overhang() {
  const o = cur(), [w, h] = extent(o.w, o.h, o.angle);
  return [(w - o.w) / 2, (h - o.h) / 2];
}
function setAngle(v) {
  const o = cur();
  o.angle = Math.round(Math.min(45, Math.max(-45, v)) * 100) / 100;
  if (o === ed && ed.mode !== 'free') place(ed);
  showEditor(false);
}

// Changes the sheet. A manual placement keeps its size and relative position.
function changeSheet(change) {
  const [W0, H0] = sheetSize(ed), cx = (ed.x + ed.w / 2) / W0, cy = (ed.y + ed.h / 2) / H0;
  change();
  const [W, H] = sheetSize(ed);
  if (ed.mode !== 'free') place(ed);
  else { ed.x = cx * W - ed.w / 2; ed.y = cy * H - ed.h / 2; }
  for (const it of ed.items) Object.assign(it, recenter(it, W0, H0, W, H));
  showEditor();
}
const recenter = (it, W0, H0, W, H) => ({ ...it,
  x: (it.x + it.w / 2) / W0 * W - it.w / 2, y: (it.y + it.h / 2) / H0 * H - it.h / 2 });

function setWidth(w) {
  const o = cur(), k = Math.max(MM, w) / o.w;
  touched(o);
  o.w *= k; o.h *= k;
  if (o.type === 'text') o.size *= k;
}
function turnContent(deg) {
  const o = cur(), cx = o.x + o.w / 2, cy = o.y + o.h / 2;
  o.turn = (o.turn + deg + 360) % 360;
  if (o === ed && ed.mode !== 'free') place(ed);
  else { [o.w, o.h] = [o.h, o.w]; o.x = cx - o.w / 2; o.y = cy - o.h / 2; }
  if (o === ed) drawPic();
  showEditor(false);
}

for (const r of document.getElementsByName('orient')) r.onchange = () => changeSheet(() => { ed.landscape = r.value === 'landscape'; });
$('fmt').onchange = () => changeSheet(() => { ed.fmt = $('fmt').value; });
$('marginMm').oninput = () => changeSheet(() => { ed.margin = Math.min(60, Math.max(0, $('marginMm').valueAsNumber || 0)) * MM; });
$('fit').onclick = () => { ed.mode = 'fit'; place(ed); showEditor(); };
$('fill').onclick = () => { ed.mode = 'fill'; place(ed); showEditor(); };
$('imgL').onclick = () => turnContent(-90);
$('imgR').onclick = () => turnContent(90);
$('angle').oninput = () => setAngle($('angle').valueAsNumber);
$('angleNum').oninput = () => { const v = $('angleNum').valueAsNumber; if (Number.isFinite(v)) setAngle(v); };
$('angleNum').onblur = () => showEditor(false);
$('angle0').onclick = () => setAngle(0);
for (const [id, fn] of Object.entries({
  mx: (v, o) => { touched(o); o.x = v + overhang()[0]; }, my: (v, o) => { touched(o); o.y = v + overhang()[1]; },
  mw: v => setWidth(v), mh: (v, o) => setWidth(v * o.w / o.h),
})) $(id).oninput = () => { const v = $(id).valueAsNumber; if (Number.isFinite(v)) { fn(v * MM, cur()); showEditor(false); } };

const buildAlign = () => { $('align').replaceChildren(); [['top', 0], ['middle', .5], ['bottom', 1]].forEach(([v, fy]) => [['left', 0], ['centre', .5], ['right', 1]].forEach(([h, fx]) => {
  $('align').append(Object.assign(button('•', `${t(v)}, ${t(h)}`, () => {
    const o = cur(), [W, H] = sheetSize(ed), m = ed.margin, [ox, oy] = overhang();
    touched(o);
    o.x = m + ox + fx * (W - 2 * (m + ox) - o.w); o.y = m + oy + fy * (H - 2 * (m + oy) - o.h);
    showEditor(false);
  }), { type: 'button' }));
})); };

/* Added elements */

function choose(it) { sel = it; showFields(); showEditor(false); }

// Adds an element at the centre, slightly offset if there are others.
function addItem(it) {
  const shift = ed.items.length % 6 * 14;
  Object.assign(it, { turn: 0, angle: 0 });
  if (it.type === 'text') measureText(it);
  // In the middle of what is on screen, but never off the page.
  const st = $('stage').getBoundingClientRect(), [W, H] = sheetSize(ed);
  const c = toSheet({ x: st.left + st.width / 2, y: st.top + st.height / 2 });
  const keep = (v, size, full) => Math.max(0, Math.min(full - size, v - size / 2 + shift));
  it.x = keep(c.x, it.w, W); it.y = keep(c.y, it.h, H);
  ed.items.push(it);
  sel = it;
  refreshEditor();
}
function addPicture(src, share, multiply = false) {
  const [W, H] = sheetSize(ed), k = share / Math.max(1, view.zoom); // stays in view when zoomed in
  const w = Math.min(W * k, H * k * src.w / src.h);
  addItem({ type: 'image', src, multiply, w, h: w * src.h / src.w });
}
function removeItem() {
  ed.items = ed.items.filter(it => it !== sel);
  sel = null;
  refreshEditor();
}
function editText(change) {
  change();
  measureText(sel);
  showEditor(false);
}

$('addText').onclick = async () => {
  await fontsReady;
  if (!ed) return; // closed in the meantime
  addItem({ type: 'text', text: t('Text'), font: 'Helvetica', bold: false, color: '#000000', size: Math.max(6, Math.round(sheetSize(ed)[0] / 595 * 16)) });
  $('txt').focus(); $('txt').select();
};
$('addImage').onclick = () => $('itemFile').click();
$('itemFile').onchange = async () => {
  const f = $('itemFile').files[0], page = ed;
  $('itemFile').value = '';
  if (!f) return;
  editorError('');
  try {
    const bytes = new Uint8Array(await f.arrayBuffer()), type = sniff(bytes);
    if (type === 'pdf') throw new Error(t('choose an image, not a PDF.'));
    const src = await readImage(f, bytes, type);
    if (ed === page && $('editor').open) addPicture(src, 0.4);
  } catch (e) { editorError(`${f.name}: ${e.message}`); }
};
$('delItem').onclick = removeItem;
$('txt').oninput = () => editText(() => { sel.text = $('txt').value; });
$('txtFont').onchange = () => editText(() => { sel.font = $('txtFont').value; });
$('txtBold').onchange = () => editText(() => { sel.bold = $('txtBold').checked; });
$('txtColor').oninput = () => editText(() => { sel.color = $('txtColor').value; });
$('txtSize').oninput = () => { const v = $('txtSize').valueAsNumber; if (v >= 1 && v <= 500) editText(() => { sel.size = v; }); };
$('multiply').onchange = () => { sel.multiply = $('multiply').checked; showEditor(false); };

/* Drawn signature */

let strokes = [], stroke = null, lastSign = null, penWidth = 3;
const inkColor = () => document.querySelector('[name=ink]:checked').value;

function drawStrokes(ctx) {
  ctx.strokeStyle = ctx.fillStyle = inkColor();
  ctx.lineWidth = penWidth; ctx.lineCap = ctx.lineJoin = 'round';
  for (const s of strokes) {
    ctx.beginPath();
    if (s.length === 1) { ctx.arc(s[0][0], s[0][1], 2, 0, 7); ctx.fill(); continue; }
    ctx.moveTo(...s[0]);
    for (let i = 1; i < s.length - 1; i++) // curve through the midpoints: smooth stroke
      ctx.quadraticCurveTo(...s[i], (s[i][0] + s[i + 1][0]) / 2, (s[i][1] + s[i + 1][1]) / 2);
    ctx.lineTo(...s.at(-1));
    ctx.stroke();
  }
}
function showPad() {
  const c = $('pad'), k = devicePixelRatio || 1;
  c.width = c.clientWidth * k; c.height = c.clientHeight * k;
  const ctx = c.getContext('2d');
  ctx.scale(k, k);
  drawStrokes(ctx);
  $('signOk').disabled = $('signClear').disabled = !strokes.length;
}
$('addSign').onclick = () => {
  strokes = []; stroke = null;
  $('signAgain').hidden = !lastSign;
  $('signer').showModal();
  penWidth = Math.max(3, $('pad').clientWidth / 130);
  showPad();
};
$('pad').onpointerdown = e => {
  if (e.button || stroke) return;
  e.preventDefault();
  $('pad').setPointerCapture(e.pointerId);
  stroke = { id: e.pointerId, pts: [[e.offsetX, e.offsetY]] };
  strokes.push(stroke.pts);
  showPad();
};
$('pad').onpointermove = e => {
  if (stroke?.id !== e.pointerId) return;
  const r = $('pad').getBoundingClientRect(), list = e.getCoalescedEvents?.() ?? [];
  for (const m of list.length ? list : [e]) stroke.pts.push([m.clientX - r.left - $('pad').clientLeft, m.clientY - r.top - $('pad').clientTop]);
  showPad();
};
$('pad').onpointerup = $('pad').onpointercancel = e => { if (stroke?.id === e.pointerId) stroke = null; };
for (const r of document.getElementsByName('ink')) r.onchange = showPad;
$('signClear').onclick = () => { strokes = []; showPad(); };
$('signCancel').onclick = () => $('signer').close();
$('signAgain').onclick = () => { $('signer').close(); addPicture(lastSign, 0.3); };
$('signOk').onclick = async () => {
  // Crops tightly around the strokes, in high resolution on a transparent background.
  const xs = strokes.flat().map(p => p[0]), ys = strokes.flat().map(p => p[1]), m = penWidth, k = 4;
  const x = Math.min(...xs) - m, y = Math.min(...ys) - m;
  const c = document.createElement('canvas');
  c.width = Math.ceil((Math.max(...xs) + m - x) * k); c.height = Math.ceil((Math.max(...ys) + m - y) * k);
  const ctx = c.getContext('2d');
  ctx.scale(k, k); ctx.translate(-x, -y);
  drawStrokes(ctx);
  $('signer').close();
  lastSign = { name: 'signature', type: 'png', bytes: await canvasBytes(c), w: c.width, h: c.height, preview: c };
  keepSoon();
  addPicture(lastSign, 0.3);
};

/* View: zoom and pan */

// `zoom` is relative to the whole sheet fitting on screen; x, y: offset of the sheet centre, in screen pixels.
const view = { zoom: 1, x: 0, y: 0 };
let settle = 0;
function clampView() {
  const st = $('stage'), [W, H] = sheetSize(ed);
  view.zoom = Math.min(8, Math.max(0.5, view.zoom));
  const px = fitScale() * view.zoom;
  // Some overscroll, so that the edges of the page can be brought to the middle of the screen.
  const lim = (page, room) => view.zoom <= 1 ? 0 : Math.max(0, (page - room) / 2) + room / 3;
  const lx = lim(W * px, st.clientWidth), ly = lim(H * px, st.clientHeight);
  view.x = Math.min(lx, Math.max(-lx, view.x)); view.y = Math.min(ly, Math.max(-ly, view.y));
}
function updateView() {
  clampView();
  showEditor(true, true);
  clearTimeout(settle);
  settle = setTimeout(sharpen, 200); // redraw in full quality once the gesture is over
}
// Zooms while keeping the page point under (cx, cy) in place.
function zoomAt(zoom, cx, cy) {
  const r = $('stage').getBoundingClientRect(), old = view.zoom;
  view.zoom = Math.min(8, Math.max(0.5, zoom));
  const px = cx - r.left - r.width / 2, py = cy - r.top - r.height / 2, k = view.zoom / old;
  view.x = px - (px - view.x) * k; view.y = py - (py - view.y) * k;
  updateView();
}
function zoomStep(k) {
  const r = $('stage').getBoundingClientRect(), b = cur() && edMode === 'annot' && !$('box').hidden && $('box').getBoundingClientRect();
  // Zoom towards the selected element when it is in view, otherwise towards the middle.
  const x = b ? b.left + b.width / 2 : 0, y = b ? b.top + b.height / 2 : 0;
  const inside = b && x > r.left && x < r.right && y > r.top && y < r.bottom;
  zoomAt(view.zoom * k, inside ? x : r.left + r.width / 2, inside ? y : r.top + r.height / 2);
}
function sharpen() {
  if (!ed) return;
  showEditor(); drawPic();
  if (ed.kind !== 'pdf' || !edPic) return;
  const have = Math.max(edPic.width, edPic.height), page = ed;
  const need = Math.min(3400, Math.max(ed.w, ed.h) * scale * (devicePixelRatio || 1));
  if (need < have * 1.15) return;
  queue = queue.then(() => ed === page ? renderPdf(page, need) : null)
    .then(c => { if (c && ed === page) { edPic = c; drawPic(); } }, console.error);
}
$('zoomIn').onclick = () => zoomStep(1.5);
$('zoomOut').onclick = () => zoomStep(1 / 1.5);
$('zoomFit').onclick = () => { view.zoom = 1; view.x = view.y = 0; updateView(); };
$('wide').onclick = () => {
  $('wide').setAttribute('aria-pressed', $('editor').classList.toggle('wide'));
  updateView();
};
$('stage').addEventListener('wheel', e => {
  e.preventDefault();
  if (e.ctrlKey || e.metaKey) zoomAt(view.zoom * Math.exp(-e.deltaY * 0.01), e.clientX, e.clientY);
  else if (view.zoom > 1) { view.x -= e.deltaX; view.y -= e.deltaY; updateView(); }
}, { passive: false });

/* Mouse, touch, keyboard */

function aroundCenter(o, w) {
  const cx = o.x + o.w / 2, cy = o.y + o.h / 2;
  setWidth(w);
  o.x = cx - o.w / 2; o.y = cy - o.h / 2;
}
// Screen position to sheet position, in points.
function toSheet(p) {
  const r = $('sheet').getBoundingClientRect();
  return { x: (p.x - r.left) / scale, y: (p.y - r.top) / scale };
}
// A finger is imprecise: accept touches that land just beside an element, topmost first.
function itemNear(p) {
  const q = toSheet(p), slop = 16 / scale;
  return ed.items.findLast(it => {
    const [w, h] = extent(it.w, it.h, it.angle);
    return Math.abs(q.x - it.x - it.w / 2) < w / 2 + slop && Math.abs(q.y - it.y - it.h / 2) < h / 2 + slop;
  }) ?? null;
}

const fingers = new Map();
let pinch = null, drag = null;
const middle = () => {
  const [a, b] = [...fingers.values()];
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)) };
};

$('stage').onpointerdown = e => {
  if (e.button || e.target.closest('#viewbar')) return;
  e.preventDefault();
  if (e.isPrimary) { fingers.clear(); pinch = null; endMove(); }
  const p = { x: e.clientX, y: e.clientY };
  fingers.set(e.pointerId, p);
  $('stage').setPointerCapture(e.pointerId);
  if (fingers.size === 2) { // second finger: zoom and pan the view, undoing any move just started
    if (drag?.o) { Object.assign(drag.o, drag.start); showEditor(false); }
    endMove();
    pinch = middle();
    return;
  }
  if (fingers.size > 2) return;
  let o = null;
  if ($('box').contains(e.target)) o = cur();
  else if (edMode === 'annot') {
    const it = e.target.item ?? (e.pointerType === 'touch' ? itemNear(p) : null);
    if (it) { choose(it); o = it; }
  }
  if (o) $('box').focus({ preventScroll: true });
  drag = { id: e.pointerId, o, corner: o && e.target.dataset.c, start: o && { ...o }, from: p, at: p,
    page: toSheet(p), vx: view.x, vy: view.y, moved: false, slop: e.pointerType === 'touch' ? 6 : 1, timer: 0 };
};
$('stage').onpointermove = e => {
  if (!fingers.has(e.pointerId)) return;
  const p = { x: e.clientX, y: e.clientY };
  fingers.set(e.pointerId, p);
  if (pinch && fingers.size === 2) {
    const m = middle();
    zoomAt(view.zoom * m.d / pinch.d, pinch.x, pinch.y);
    view.x += m.x - pinch.x; view.y += m.y - pinch.y;
    updateView();
    pinch = m;
    return;
  }
  if (drag?.id !== e.pointerId) return;
  if (!drag.moved) { // a tap must not nudge the element
    if (Math.hypot(p.x - drag.from.x, p.y - drag.from.y) < drag.slop) return;
    drag.moved = true;
    if (drag.slop > 1) { drag.from = p; drag.page = toSheet(p); }
    if (drag.o) drag.timer = setInterval(edgeScroll, 16);
  }
  drag.at = p;
  if (drag.o) moveItem();
  else { view.x = drag.vx + p.x - drag.from.x; view.y = drag.vy + p.y - drag.from.y; updateView(); }
};
function endMove() { clearInterval(drag?.timer); drag = null; }
$('stage').onpointerup = $('stage').onpointercancel = e => {
  if (!fingers.delete(e.pointerId)) return;
  pinch = null;
  if (drag?.id !== e.pointerId) return;
  if (!drag.o && !drag.moved && edMode === 'annot') choose(null); // tap on an empty area
  endMove();
};

// When zoomed in, dragging near the edge of the screen scrolls the page.
function edgeScroll() {
  if (view.zoom <= 1 || !drag?.o || !ed) return;
  const r = $('stage').getBoundingClientRect(), zone = 32;
  const push = (v, lo, hi) => v < lo + zone ? 5 : v > hi - zone ? -5 : 0;
  const dx = push(drag.at.x, r.left, r.right), dy = push(drag.at.y, r.top, r.bottom), { x, y } = view;
  if (!dx && !dy) return;
  view.x += dx; view.y += dy;
  clampView();
  if (view.x === x && view.y === y) return;
  updateView();
  moveItem();
}

function moveItem() {
  const { o, corner, start: s, page } = drag, r = s.w / s.h, q = toSheet(drag.at);
  const dx = q.x - page.x, dy = q.y - page.y;
  touched(o);
  if (corner) {
    const left = corner[1] === 'w', top = corner[0] === 'n';
    const a = o.angle * Math.PI / 180, c = Math.cos(a), n = Math.sin(a);
    const lx = dx * c + dy * n, ly = dy * c - dx * n; // movement in tilted space
    const gw = left ? -lx : lx, gh = (top ? -ly : ly) * r;
    setWidth(s.w + (Math.abs(gw) > Math.abs(gh) ? gw : gh));
    // The opposite corner stays fixed: the centre moves by half the growth.
    const mx = (left ? -1 : 1) * (o.w - s.w) / 2, my = (top ? -1 : 1) * (o.h - s.h) / 2;
    o.x = s.x + s.w / 2 + mx * c - my * n - o.w / 2;
    o.y = s.y + s.h / 2 + mx * n + my * c - o.h / 2;
  } else {
    const [W, H] = sheetSize(ed), g = 6 / scale;
    // Snap to the centre, margins and edges.
    const snap = (v, size, full) => [(full - size) / 2, ed.margin, full - ed.margin - size, 0, full - size]
      .find(goal => Math.abs(goal - v) < g) ?? v;
    const [ox, oy] = overhang();
    o.x = snap(s.x + dx - ox, s.w + 2 * ox, W) + ox; o.y = snap(s.y + dy - oy, s.h + 2 * oy, H) + oy;
  }
  showEditor(false);
}
$('box').onkeydown = e => {
  const d = (e.shiftKey ? 10 : 1) * MM, o = cur();
  const mv = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, -d], ArrowDown: [0, d] }[e.key];
  if (mv) { touched(o); o.x += mv[0]; o.y += mv[1]; }
  else if (e.key === '+' || e.key === '-') aroundCenter(o, o.w * (e.key === '+' ? 1.05 : 1 / 1.05));
  else if (e.key === 'Delete' && o !== ed) { e.preventDefault(); removeItem(); return; }
  else return;
  e.preventDefault();
  showEditor(false);
};
$('panel').onsubmit = e => e.preventDefault(); // Enter in a field must not close the dialog
$('cancel').onclick = () => $('editor').close();
$('editor').onclose = () => { if (!$('editor').open) ed = sel = null; };
$('ok').onclick = () => {
  const { id, fmt, landscape, margin } = ed, all = $('all').checked && edMode === 'content';
  const done = { ...ed, items: ed.items.filter(it => it.type !== 'text' || it.text.trim()) };
  $('editor').close();
  commit(() => {
    pages = pages.map(p => {
      if (p.id === id) return done;
      if (!all || p.kind !== 'image') return p;
      const q = place({ ...p, fmt, landscape, margin, mode: p.mode === 'fill' ? 'fill' : 'fit' });
      q.items = p.items.map(it => recenter(it, ...sheetSize(p), ...sheetSize(q)));
      return q;
    });
  });
};

/* ---------- Toolbar ---------- */

$('add').onclick = $('empty').onclick = () => $('files').click();
$('files').onchange = async () => { const f = [...$('files').files]; $('files').value = ''; await addFiles(f); };
$('rotL').onclick = () => rotate(targets(), -90);
$('rotR').onclick = () => rotate(targets(), 90);
$('del').onclick = () => remove(selected);
$('selAll').onclick = () => { selected = selected.size === pages.length ? new Set() : new Set(pages.map(p => p.id)); render(); };
// A click on the background, outside the cards and the controls, clears the selection.
document.addEventListener('click', e => {
  if (!selected.size || inDialog() || e.shiftKey || e.ctrlKey || e.metaKey) return;
  if (e.target.closest('.card, header, button, input, select, label, dialog, [popover]')) return;
  selected = new Set(); render();
});
$('undo').onclick = undo;
$('redo').onclick = redo;
$('save').onclick = save;
document.addEventListener('keydown', e => {
  if (inDialog() || e.target.matches('input, select')) return;
  const key = e.key.toLowerCase(), mod = e.ctrlKey || e.metaKey;
  if (mod && !e.shiftKey && key === 'z') { e.preventDefault(); undo(); }
  else if (mod && (e.shiftKey && key === 'z' || !e.shiftKey && key === 'y')) { e.preventDefault(); redo(); }
  else if (e.key === 'Delete' && selected.size) remove(selected);
});
window.addEventListener('resize', () => { if ($('editor').open) updateView(); if ($('signer').open) showPad(); });
window.addEventListener('beforeunload', e => { if (dirty && pages.length && (!keeping || keepPending)) e.preventDefault(); });
$('name').addEventListener('input', keepSoon);

/* ---------- Browser storage (optional, off by default) ---------- */

// When enabled, the document is kept in IndexedDB and comes back on the next visit.
// Each file is written once in `files`; `state` holds the pages, which refer to files by key.
let keeping = false, keepTimer = 0, keepPending = 0, keepChain = Promise.resolve(), keyCount = 0;
try { keeping = localStorage.getItem('html_pdf.keep') === '1'; } catch { /* storage blocked */ }
const srcKeys = new WeakMap(), stored = new Set(); // keys of the files already in the database
const srcKey = src => { if (!srcKeys.has(src)) srcKeys.set(src, `${Date.now().toString(36)}-${keyCount++}`); return srcKeys.get(src); };
const settled = r => new Promise((ok, fail) => { r.onsuccess = () => ok(r.result); r.onerror = () => fail(r.error); });

async function keptDb(mode, fn) {
  const open = indexedDB.open('html_pdf', 1);
  open.onupgradeneeded = () => { open.result.createObjectStore('files'); open.result.createObjectStore('state'); };
  const db = await settled(open);
  try {
    const tx = db.transaction(['files', 'state'], mode), out = fn(tx.objectStore('files'), tx.objectStore('state'));
    await new Promise((ok, fail) => { tx.oncomplete = ok; tx.onerror = tx.onabort = () => fail(tx.error); });
    return out;
  } finally { db.close(); }
}
function keepSoon() {
  if (!keeping) return;
  if (!keepTimer) keepPending++;
  clearTimeout(keepTimer);
  keepTimer = setTimeout(keepNow, 400);
}
function keepNow() {
  if (keepTimer) { clearTimeout(keepTimer); keepTimer = 0; keepPending--; }
  keepPending++;
  keepChain = keepChain.then(writeKept).catch(e => {
    console.error(e);
    showErrors([t('The document could not be kept in this browser: {error}', { error: e.message })]);
  }).finally(() => keepPending--);
}
async function writeKept() {
  if (!keeping) return;
  const used = new Map();
  const ref = src => { const k = srcKey(src); used.set(k, src); return k; };
  const strip = ({ src, ...o }) => src ? { ...o, src: ref(src) } : o;
  const state = { name: $('name').value, pages: pages.map(p => ({ ...strip(p), items: p.items.map(strip) })), sign: lastSign && ref(lastSign) };
  const added = [...used].filter(([k]) => !stored.has(k)), gone = [...stored].filter(k => !used.has(k));
  await keptDb('readwrite', (files, st) => {
    for (const [k, s] of added) files.put(s.lib ? { pdf: true, name: s.name, bytes: s.bytes }
      : { name: s.name, bytes: s.bytes, type: s.type, w: s.w, h: s.h }, k);
    for (const k of gone) files.delete(k);
    st.put(state, 'doc');
  });
  for (const [k] of added) stored.add(k);
  for (const k of gone) stored.delete(k);
}
function forgetKept() {
  keepChain = keepChain.then(() => keptDb('readwrite', (files, st) => { files.clear(); st.clear(); }))
    .then(() => stored.clear(), console.error);
}
async function restoreKept() {
  busy++;
  status(t('Restoring the saved document…'));
  try {
    const [state, keys, files] = await keptDb('readonly', (f, st) => Promise.all([settled(st.get('doc')), settled(f.getAllKeys()), settled(f.getAll())]));
    keys.forEach(k => stored.add(k));
    const data = new Map(keys.map((k, i) => [k, files[i]])), made = new Map();
    const get = k => {
      if (!made.has(k)) made.set(k, (async () => {
        const d = data.get(k);
        if (!d) throw new Error(t('a stored file is missing.'));
        const s = d.pdf ? await openPdf(d.bytes, d.name) : await reopenImage(d);
        srcKeys.set(s, k);
        return s;
      })());
      return made.get(k);
    };
    const back = async ({ src, ...o }) => src ? { ...o, src: await get(src) } : o;
    const restored = [];
    for (const p of state?.pages ?? []) restored.push({ ...await back(p), id: nextId++, items: await Promise.all(p.items.map(back)) });
    if (state?.sign) lastSign = await get(state.sign);
    if (restored.length) {
      if (!pages.length) $('name').value = state.name;
      pages = [...restored, ...pages];
    }
  } catch (e) {
    console.error(e);
    showErrors([t('The saved document could not be restored: {error}', { error: e.message })]);
  }
  busy--;
  render();
}
async function reopenImage(d) {
  const img = new Image(), url = URL.createObjectURL(new Blob([d.bytes], { type: d.type === 'jpg' ? 'image/jpeg' : 'image/png' }));
  img.src = url;
  try { await img.decode(); } finally { URL.revokeObjectURL(url); }
  return { name: d.name, bytes: d.bytes, type: d.type, w: d.w, h: d.h, preview: reduced(img, d.w, d.h) };
}

// Settings menu: a popover, or a plain toggled panel where popovers are not supported.
function placeSettings() {
  const r = $('gear').getBoundingClientRect(), s = $('settings').style;
  s.top = r.bottom + 6 + 'px'; s.right = Math.max(8, innerWidth - r.right) + 'px';
}
if ('popover' in HTMLElement.prototype) {
  $('settings').addEventListener('beforetoggle', e => { if (e.newState === 'open') placeSettings(); });
} else {
  $('settings').removeAttribute('popover');
  $('gear').onclick = e => { e.stopPropagation(); placeSettings(); $('settings').classList.toggle('open'); };
  document.addEventListener('click', e => { if (!$('settings').contains(e.target)) $('settings').classList.remove('open'); });
}
window.addEventListener('resize', placeSettings);

// Theme: follows the system until a choice is made here. The button offers the other theme.
const darkSystem = matchMedia('(prefers-color-scheme: dark)');
function setTheme(theme) {
  document.documentElement.dataset.theme = theme;
  const dark = theme === 'dark';
  $('theme').querySelector('use').setAttribute('href', dark ? '#i-sun' : '#i-moon');
  $('theme').lastChild.textContent = dark ? t('Light theme') : t('Dark theme');
}
setTheme(document.documentElement.dataset.theme);
$('theme').onclick = () => {
  const theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  setTheme(theme);
  savedTheme = theme;
  try { localStorage.setItem('html_pdf.theme', theme); } catch { /* not remembered */ }
};
darkSystem.addEventListener('change', () => { if (!savedTheme) setTheme(darkSystem.matches ? 'dark' : 'light'); });
$('keep').checked = keeping;
$('keepBox').hidden = $('keepBox').nextElementSibling.hidden = $('keepReset').hidden = !window.indexedDB;
// Deletes the whole database, even a damaged one; the open pages stay.
$('keepReset').onclick = () => {
  if (!confirm(t('Erase the document kept in this browser? The open pages stay on screen.'))) return;
  clearTimeout(keepTimer);
  if (keepTimer) { keepTimer = 0; keepPending--; }
  keepChain = keepChain.then(() => new Promise((ok, fail) => {
    const rq = indexedDB.deleteDatabase('html_pdf');
    rq.onsuccess = ok; rq.onerror = () => fail(rq.error);
  })).then(() => { stored.clear(); showErrors([]); status(t('Browser storage cleared.')); }, e => {
    console.error(e);
    showErrors([t('The browser storage could not be cleared: {error}', { error: e.message })]);
  });
  $('settings').hidePopover?.(); $('settings').classList.remove('open');
};
$('keep').onchange = () => {
  keeping = $('keep').checked;
  try { keeping ? localStorage.setItem('html_pdf.keep', '1') : localStorage.removeItem('html_pdf.keep'); } catch { /* not remembered */ }
  if (keeping) keepNow();
  else { clearTimeout(keepTimer); if (keepTimer) { keepTimer = 0; keepPending--; } forgetKept(); }
};
window.addEventListener('pagehide', () => { if (keepTimer) keepNow(); });

/* ---------- Language ---------- */

function setLang(code) {
  lang = code;
  translatePage();
  buildAlign();
  setTheme(document.documentElement.dataset.theme); // its label is set here, not in index.html
  for (const li of cards.values()) watcher.unobserve(li);
  cards.clear(); // page cards are rebuilt with the new labels
  render();
}
collectTexts();
$('lang').append(...Object.entries(LANGS).map(([code, name]) => new Option(name, code, false, code === lang)));
$('lang').onchange = () => {
  showErrors([]); // earlier messages are in the previous language
  setLang($('lang').value);
  try { localStorage.setItem('html_pdf.lang', lang); } catch { /* not remembered */ }
};
setLang(lang);
if (keeping && window.indexedDB) keepChain = restoreKept(); // writes wait for it
