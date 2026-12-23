'use strict';
const $ = id => document.getElementById(id);
const MM = 72 / 25.4; // points PDF par millimètre
const FORMATS = { A4: [595.28, 841.89], A3: [841.89, 1190.55], A5: [419.53, 595.28], Letter: [612, 792] };
const THUMB = 400; // plus grand côté des miniatures, en pixels

// Une page est un objet simple ; les fichiers lourds sont dans `src`, partagé et jamais modifié.
//  { id, kind:'pdf'|'image', src, margin, mode, turn, angle, x, y, w, h }
//    + index pour un PDF ; + fmt, landscape pour une image
//  x, y, w, h : cadre du contenu sur la feuille affichée, en points, depuis le coin haut-gauche.
//  items : éléments posés par-dessus, dans le même repère, avec aussi x, y, w, h, turn, angle :
//    { type:'text', text, font, bold, color, size } ou { type:'image', src, multiply }
//  turn : quarts de tour horaires. angle : redressement fin (degrés, horaire) autour du centre du cadre.
let pages = [];
let selected = new Set();
let history = [];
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
  return 'other';
}

// Orientation EXIF d'un JPEG (1 = normale). pdf-lib l'ignore, le navigateur l'applique.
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
  } catch { /* EXIF tronqué : on garde l'orientation normale */ }
  return 1;
}

async function loadPdf(bytes, name) {
  let lib;
  try {
    lib = await PDFLib.PDFDocument.load(bytes, { updateMetadata: false });
  } catch (e) {
    if (/encrypted/i.test(e.message)) throw new Error('PDF protégé : retirez d’abord sa protection.');
    throw new Error('PDF illisible ou endommagé.');
  }
  // isEvalSupported:false neutralise CVE-2024-4367 (code exécuté depuis une police piégée).
  const view = await pdfjsLib.getDocument({ data: bytes.slice(), isEvalSupported: false }).promise
    .catch(() => { throw new Error('PDF illisible ou endommagé.'); });
  const src = { name, lib, view, thumbs: [], sizes: lib.getPages().map(pageSize) };
  return lib.getPageIndices().map(index => ({
    ...place({ id: nextId++, kind: 'pdf', src, index, margin: 0, mode: 'fit', turn: 0, angle: 0, items: [] }), mode: 'free' }));
}

// Zone visible d'une page (CropBox limitée à la MediaBox) et sa taille une fois affichée.
function pageSize(page) {
  let box = { x: 0, y: 0, width: 612, height: 792 };
  try {
    const m = page.getMediaBox(), c = page.getCropBox();
    const x = Math.max(m.x, c.x), y = Math.max(m.y, c.y);
    const width = Math.min(m.x + m.width, c.x + c.width) - x, height = Math.min(m.y + m.height, c.y + c.height) - y;
    box = width > 0 && height > 0 ? { x, y, width, height } : m;
  } catch { /* boîtes absentes : format par défaut, comme PDF.js */ }
  const rot = ((page.getRotation().angle % 360) + 360) % 360;
  return { box, rot, w: rot % 180 ? box.height : box.width, h: rot % 180 ? box.width : box.height };
}

const canvasBytes = async (c, mime = 'image/png') => {
  const blob = await new Promise(r => c.toBlob(r, mime, 0.95));
  if (!blob) throw new Error('image trop grande.');
  return new Uint8Array(await blob.arrayBuffer());
};

async function readImage(file, bytes, type) {
  const img = new Image();
  img.src = URL.createObjectURL(file);
  try { await img.decode(); } catch { throw new Error('format non pris en charge par ce navigateur.'); }
  const w = img.naturalWidth, h = img.naturalHeight;
  if (!w || !h) throw new Error('image sans dimensions.');
  if (type === 'other' || (type === 'jpg' && exifOrientation(bytes) !== 1)) {
    const c = document.createElement('canvas');
    const f = Math.min(1, Math.sqrt(16e6 / (w * h))); // au-delà, les canvas restent vides sur iPhone
    c.width = Math.max(1, Math.floor(w * f)); c.height = Math.max(1, Math.floor(h * f));
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    const mime = type === 'jpg' ? 'image/jpeg' : 'image/png';
    bytes = await canvasBytes(c, mime);
    if (type === 'other') type = 'png';
  }
  // Copie réduite : suffit pour l'aperçu et évite de redessiner une photo entière.
  const k = Math.min(1, 1400 / Math.max(w, h));
  const preview = document.createElement('canvas');
  preview.width = Math.max(1, Math.round(w * k)); preview.height = Math.max(1, Math.round(h * k));
  preview.getContext('2d').drawImage(img, 0, 0, preview.width, preview.height);
  URL.revokeObjectURL(img.src);
  return { name: file.name, bytes, type, w, h, preview };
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
    status(`Lecture de ${f.name}…`);
    try {
      const bytes = new Uint8Array(await f.arrayBuffer());
      const type = sniff(bytes);
      added.push(...await (type === 'pdf' ? loadPdf(bytes, f.name) : loadImage(f, bytes, type)));
    } catch (e) { errors.push(`${f.name} : ${e.message}`); }
  }
  busy--;
  if (added.length) {
    if (!pages.length && !history.length) $('name').value = added[0].src.name.replace(/\.[^.]+$/, '') + '-modifié';
    commit(() => pages.splice(at, 0, ...added));
  } else render();
  showErrors(errors);
}

/* ---------- Géométrie des pages image ---------- */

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
// Encombrement d'un cadre w × h incliné de `angle`.
function extent(w, h, angle) {
  const c = Math.abs(Math.cos(angle * Math.PI / 180)), s = Math.abs(Math.sin(angle * Math.PI / 180));
  return [w * c + h * s, w * s + h * c];
}

// Calcule la taille selon le mode, puis centre le contenu.
function place(p) {
  const [W, H] = sheetSize(p), r = ratio(p);
  if (p.mode === 'fill') { // aucun coin blanc : le cadre incliné couvre la feuille
    const [w, h] = extent(W, H, p.angle);
    p.w = Math.max(w, h * r);
  } else { // rien de coupé : le cadre incliné tient dans les marges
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

// Tourne la feuille avec son contenu : le placement suit.
function rotatePage(p, deg) {
  const [W, H] = sheetSize(p), cw = deg === 90;
  const spin = o => ({ ...o, turn: (o.turn + deg + 360) % 360, w: o.h, h: o.w,
    x: cw ? H - o.y - o.h : o.y, y: cw ? o.x : W - o.x - o.w });
  const q = { ...spin(p), items: p.items.map(spin) };
  if (p.kind === 'image') q.landscape = !p.landscape;
  return q;
}

/* ---------- Texte et éléments ajoutés ---------- */

const FONTS = { Helvetica: 'Arial, Helvetica, sans-serif', Times: '"Times New Roman", Times, serif', Courier: '"Courier New", Courier, monospace' };
const PDF_FONTS = {
  Helvetica: ['Helvetica', 'Helvetica-Bold'], Times: ['Times-Roman', 'Times-Bold'], Courier: ['Courier', 'Courier-Bold'],
};
const LINE = 1.2, BASE = 0.93; // interligne et position de la ligne de base, en corps
const metrics = {};
const fontsReady = (async () => {
  const doc = await PDFLib.PDFDocument.create();
  for (const n of Object.values(PDF_FONTS).flat()) metrics[n] = await doc.embedFont(n);
})();
const fontName = it => PDF_FONTS[it.font][+it.bold];
const cssFont = it => `${it.bold ? 'bold ' : ''}${it.size}px ${FONTS[it.font]}`;
const textLines = it => it.text.normalize('NFC').replace(/[\u2009\u202f]/g, '\u00a0').replace(/\t/g, '    ').split(/\r?\n/);
// Les polices standard du PDF ne couvrent que l'alphabet latin ; le reste (emoji, grec…) sera dessiné en image.
function isLatin(it) {
  try { textLines(it).forEach(l => metrics[fontName(it)].encodeText(l)); return true; } catch { return false; }
}
const ruler = document.createElement('canvas').getContext('2d');
function lineWidth(it, line, latin) {
  // Lettre à lettre : le PDF est écrit sans crénage.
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
      if (latin) ctx.scale(lineWidth(it, line, true) / real, 1); // même largeur que dans le PDF, quelle que soit la police installée
      ctx.fillText(line, 0, 0);
      ctx.restore();
    });
  }
  ctx.restore();
}

/* ---------- Modifications ---------- */

function commit(change) {
  history.push(pages.slice());
  if (history.length > 100) history.shift();
  change();
  dirty = true;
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
  pages = history.pop();
  dirty = true;
  render();
}
const targets = () => selected.size ? selected : new Set(pages.map(p => p.id));

/* ---------- Miniatures ---------- */

let queue = Promise.resolve();
const watcher = new IntersectionObserver(entries => {
  for (const e of entries) if (e.isIntersecting) { watcher.unobserve(e.target); paint(e.target); }
}, { rootMargin: '400px' });

function paint(card) {
  const p = card.page;
  if (p.kind === 'pdf' && !p.src.thumbs[p.index]) {
    queue = queue.then(() => renderPdfThumb(p)).then(() => paintNow(card), e => {
      console.error(e);
      card.querySelector('.cap span').textContent = 'Aperçu indisponible';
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

/* ---------- Affichage ---------- */

function button(text, label, fn, cls = '') {
  const b = document.createElement('button');
  b.textContent = text; b.title = label; b.className = cls;
  b.setAttribute('aria-label', label);
  b.onclick = fn;
  return b;
}

function makeCard(id) {
  const li = document.createElement('li');
  li.className = 'card'; li.draggable = true;
  const thumb = button('', '', e => select(id, e.shiftKey), 'thumb');
  thumb.append(document.createElement('canvas'));
  const cap = document.createElement('div');
  cap.className = 'cap';
  cap.append(document.createElement('b'), document.createElement('span'));
  const acts = document.createElement('div');
  acts.className = 'acts';
  const at = () => pages.findIndex(p => p.id === id), one = new Set([id]);
  acts.append(
    button('←', 'Avancer la page', () => at() > 0 && move(one, at() - 1)),
    button('⟲', 'Pivoter à gauche', () => rotate(one, -90)),
    button('⟳', 'Pivoter à droite', () => rotate(one, 90)),
    button('✕', 'Supprimer la page', () => remove(one)),
    button('→', 'Reculer la page', () => at() < pages.length - 1 && move(one, at() + 2)));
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
  for (const [id, li] of cards) if (!ids.has(id)) { watcher.unobserve(li); cards.delete(id); }
  const focus = document.activeElement;
  const nodes = pages.map((p, i) => {
    let li = cards.get(p.id);
    if (!li) {
      cards.set(p.id, li = makeCard(p.id));
      li.append(
        p.kind === 'image'
          ? button('Placer / redresser', 'Placer ou redresser l’image sur la page', () => openEditor(p.id, 'content'), 'place')
          : button('Redresser / recadrer', 'Redresser ou recadrer la page', () => openEditor(p.id, 'content'), 'place'),
        button('Texte / signature / image', 'Ajouter du texte, une signature ou une image sur la page', () => openEditor(p.id, 'annot'), 'place'));
    }
    if (li.page !== p) { li.page = p; watcher.unobserve(li); watcher.observe(li); }
    li.querySelector('b').textContent = i + 1;
    const cap = li.querySelector('.cap span');
    cap.textContent = cap.title = p.src.name + (p.kind === 'pdf' ? ` (p. ${p.index + 1})` : '');
    const on = selected.has(p.id), thumb = li.querySelector('.thumb');
    li.dataset.sel = on;
    thumb.title = 'Cliquer pour sélectionner, glisser pour déplacer';
    thumb.setAttribute('aria-label', `Sélectionner la page ${i + 1}`);
    thumb.setAttribute('aria-pressed', on);
    return li;
  });
  $('pages').replaceChildren(...nodes);
  if (focus?.isConnected && focus !== document.activeElement) focus.focus({ preventScroll: true });

  const n = pages.length, s = selected.size;
  $('empty').hidden = n > 0;
  $('rotL').disabled = $('rotR').disabled = $('selAll').disabled = !n;
  $('save').disabled = !n || busy > 0;
  $('del').disabled = !s;
  $('undo').disabled = !history.length;
  $('selAll').textContent = n && s === n ? 'Tout décocher' : 'Tout cocher';
  if (busy) return;
  status(!n ? '' : `${n} page${n > 1 ? 's' : ''}. ` + (s
    ? `${s} sélectionnée${s > 1 ? 's' : ''}.`
    : 'Sans sélection, la rotation s’applique à toutes les pages.'));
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

/* ---------- Glisser-déposer (pages et fichiers) ---------- */

let dragging = null, dropAt = null;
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
  if ($('editor').open) { e.dataTransfer.dropEffect = 'none'; return; }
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
  if ($('editor').open) return;
  if (ids) { if (at !== null) move(ids, at); }
  else addFiles(e.dataTransfer.files, at ?? pages.length);
});

/* ---------- Export ---------- */

// Applique le redressement d'une page PDF en gardant son texte, ses liens et ses annotations.
function adjustPdfPage(page, p) {
  const { PDFName, PDFArray, PDFDict, PDFRawStream } = PDFLib;
  const [W, H] = sheetSize(p), { box, rot } = natural(p), ctx = page.doc.context;
  const dx = p.x + p.w / 2 - W / 2, dy = p.y + p.h / 2 - H / 2, k = p.w / W;
  if (!p.angle && Math.abs(dx) < .01 && Math.abs(dy) < .01 && Math.abs(k - 1) < 1e-4) return;

  // Matrice dans le repère de la page (axe y vers le haut, avant /Rotate).
  const t = -p.angle * Math.PI / 180, R = (rot + p.turn) * Math.PI / 180;
  const a = k * Math.cos(t), b = k * Math.sin(t);
  const ux = box.x + box.width / 2, uy = box.y + box.height / 2;
  const e = ux + dx * Math.cos(R) + dy * Math.sin(R) - (a * ux - b * uy);
  const f = uy + dx * Math.sin(R) - dy * Math.cos(R) - (b * ux + a * uy);
  const n = v => v.toFixed(6);
  // Le rectangle de découpe évite de révéler ce qui était hors de la page d'origine.
  const start = `q ${[a, b, -b, a, e, f].map(n).join(' ')} cm ${[box.x, box.y, box.width, box.height].map(n).join(' ')} re W n\n`;
  page.node.normalize();
  page.node.wrapContentStreams(ctx.register(ctx.flateStream(start)), ctx.register(ctx.flateStream('\nQ')));

  const name = s => PDFName.of(s);
  const nums = arr => arr.asArray().map((_, i) => arr.lookup(i).asNumber());
  const map = v => v.flatMap((_, i) => i % 2 ? [] : [a * v[i] - b * v[i + 1] + e, b * v[i] + a * v[i + 1] + f]);
  // Copie d'une apparence (elle peut être partagée entre pages), avec sa matrice inclinée.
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
      else if (v instanceof PDFDict) { // un état par apparence (cases à cocher)
        const states = v.clone(ctx);
        for (const [s] of v.entries()) if (v.lookup(s) instanceof PDFRawStream) states.set(s, tilt(v.lookup(s)));
        newAp.set(key, states);
      }
    }
    an.set(name('AP'), newAp);
  }
}

// Fond les champs de formulaire dans la page : sinon ils recouvriraient les éléments ajoutés.
function flattenWidgets(page) {
  const { PDFName, PDFArray, PDFDict, PDFNumber, PDFRawStream } = PDFLib;
  const name = s => PDFName.of(s), annots = page.node.Annots();
  const nums = arr => arr.asArray().map((_, i) => arr.lookup(i).asNumber());
  const done = [];
  for (let i = (annots?.size() ?? 0) - 1; i >= 0; i--) {
    const an = annots.lookup(i);
    if (!(an instanceof PDFDict) || an.lookup(name('Subtype')) !== name('Widget')) continue;
    const flags = an.lookup(name('F'));
    if (flags instanceof PDFNumber && flags.asNumber() & 0b100010) continue; // masqué
    const ap = an.lookup(name('AP')), rect = an.lookup(name('Rect'));
    let ref = ap instanceof PDFDict ? ap.get(name('N')) : undefined, form = page.doc.context.lookup(ref);
    if (form instanceof PDFDict) { ref = form.get(an.lookup(name('AS')) ?? name('Off')); form = page.doc.context.lookup(ref); }
    if (!(form instanceof PDFRawStream) || !(rect instanceof PDFArray)) continue;
    const bbox = form.dict.lookup(name('BBox')), m = form.dict.lookup(name('Matrix'));
    if (!(bbox instanceof PDFArray)) continue;
    // Placement défini par la norme PDF : l'apparence transformée est ajustée au rectangle du champ.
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

// Écrit les éléments ajoutés. `box` et `R` décrivent la page : zone visible et rotation d'affichage.
async function drawItems(page, p, box, R, embed) {
  const [W, H] = sheetSize(p), { degrees, rgb } = PDFLib;
  const turnBy = (x, y, t) => [x * Math.cos(t) - y * Math.sin(t), x * Math.sin(t) + y * Math.cos(t)];
  for (const it of p.items) {
    const [a, b] = it.turn % 180 ? [it.h, it.w] : [it.w, it.h];
    const deg = R - it.turn - it.angle, [cx, cy] = turnBy(it.x + it.w / 2 - W / 2, H / 2 - it.y - it.h / 2, R * Math.PI / 180);
    // Point du repère de l'élément (centre, y vers le haut) vers celui de la page.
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
      src = { name: 'texte', type: 'png', bytes: await canvasBytes(c) };
    }
    page.drawImage(await embed.image(src), { ...at(-a / 2, -b / 2), width: a, height: b,
      ...(it.multiply && { blendMode: PDFLib.BlendMode.Multiply }) });
  }
}

async function buildPdf() {
  const { PDFDocument, degrees } = PDFLib;
  const out = await PDFDocument.create();
  // Une seule copie par fichier source, pour ne pas dupliquer polices et images communes.
  const copies = new Map();
  for (const src of new Set(pages.filter(p => p.kind === 'pdf').map(p => p.src))) {
    const idx = pages.filter(p => p.src === src).map(p => p.index);
    const got = await out.copyPages(src.lib, idx);
    copies.set(src, new Map(idx.map((n, i) => [n, got[i]])));
  }
  // Polices et images ne sont écrites qu'une fois, même utilisées sur plusieurs pages.
  const cache = new Map();
  const once = (key, make) => { if (!cache.has(key)) cache.set(key, make()); return cache.get(key); };
  const embed = {
    font: n => once(n, () => out.embedFont(n)),
    image: src => once(src, () => (src.type === 'jpg' ? out.embedJpg(src.bytes) : out.embedPng(src.bytes))
      .catch(() => { throw new Error(`l’image ${src.name} est endommagée`); })),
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
    // pdf-lib tourne autour du coin bas-gauche de l'image : on le déduit du centre voulu.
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

async function save() {
  busy++;
  $('save').disabled = true;
  status('Création du PDF…');
  showErrors([]);
  const snapshot = pages;
  try {
    const url = URL.createObjectURL(new Blob([await buildPdf()], { type: 'application/pdf' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = ($('name').value.trim().replace(/\.pdf$/i, '').replace(/[\\/:*?"<>|]/g, '_') || 'document') + '.pdf';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    if (pages === snapshot) dirty = false;
  } catch (e) {
    console.error(e);
    showErrors([`Le PDF n’a pas pu être créé : ${e.message}`]);
  }
  busy--;
  render();
}

/* ---------- Éditeur de page ---------- */

// Deux usages : 'content' place la page ou l'image elle-même, 'annot' gère les éléments ajoutés.
let ed = null, edPic = null, scale = 1, edMode = 'content', sel = null;
const cur = () => edMode === 'content' ? ed : sel;
const touched = o => { if (o === ed) ed.mode = 'free'; };

function openEditor(id, mode) {
  const p = pages.find(q => q.id === id);
  ed = { ...p, items: p.items.map(it => ({ ...it })) };
  edMode = mode; sel = null;
  $('all').checked = false;
  $('edTitle').textContent = mode === 'annot' ? 'Texte, signature, image'
    : ed.kind === 'pdf' ? 'Redresser la page' : 'Placement de l’image';
  edPic = picture(ed);
  editorError('');
  $('editor').classList.toggle('annot', mode === 'annot');
  $('editor').showModal();
  if (ed.kind === 'pdf') { // rendu plus fin que la miniature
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

// En mode 'content' le cadre porte l'image de la page ; en mode 'annot' elle est un fond fixe.
function drawPic() {
  const c = $('pic'), bg = $('under');
  c.width = c.height = bg.width = bg.height = 1;
  if (!edPic) return;
  if (edMode === 'content') {
    [c.width, c.height] = ed.turn % 180 ? [edPic.height, edPic.width] : [edPic.width, edPic.height];
    drawTurned(c.getContext('2d'), edPic, ed.turn, 0, 0, c.width, c.height);
  } else {
    const [W, H] = sheetSize(ed), k = scale * Math.min(3, devicePixelRatio || 1);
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

function showItem(it) {
  const c = itemEls.get(it), k = scale * Math.min(3, devicePixelRatio || 1);
  css(c, it.x, it.y, it.w, it.h);
  c.style.transform = `rotate(${it.angle}deg)`;
  c.style.mixBlendMode = it.multiply ? 'multiply' : '';
  c.width = Math.max(1, Math.min(4000, Math.ceil(it.w * k))); c.height = Math.max(1, Math.min(4000, Math.ceil(it.h * k)));
  drawItem(c.getContext('2d'), { ...it, x: 0, y: 0, angle: 0, multiply: false }, c.width / it.w);
}

function showEditor(all = true) {
  const [W, H] = sheetSize(ed), st = $('stage'), o = cur(), room = edMode === 'annot' ? 24 : 60;
  scale = Math.max(0.05, Math.min((st.clientWidth - room) / W, (st.clientHeight - room) / H));
  css($('sheet'), 0, 0, W, H);
  css($('margin'), ed.margin, ed.margin, W - 2 * ed.margin, H - 2 * ed.margin);
  if (all) ed.items.forEach(showItem); else if (o && o !== ed) showItem(o);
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
  $('angle').value = o.angle;
  if (document.activeElement !== $('angleNum')) $('angleNum').value = o.angle;
  const [ox, oy] = overhang();
  set('mx', (o.x - ox) / MM); set('my', (o.y - oy) / MM); set('mw', o.w / MM); set('mh', o.h / MM);
  if (o.type === 'text') set('txtSize', o.size);
}

// Débord, de chaque côté, du contenu incliné par rapport à son cadre droit.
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

// Change la feuille. Un placement manuel garde sa taille et sa position relative.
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

[['haut', 0], ['milieu', .5], ['bas', 1]].forEach(([v, fy]) => [['gauche', 0], ['centre', .5], ['droite', 1]].forEach(([h, fx]) => {
  $('align').append(Object.assign(button('•', `${v} ${h}`, () => {
    const o = cur(), [W, H] = sheetSize(ed), m = ed.margin, [ox, oy] = overhang();
    touched(o);
    o.x = m + ox + fx * (W - 2 * (m + ox) - o.w); o.y = m + oy + fy * (H - 2 * (m + oy) - o.h);
    showEditor(false);
  }), { type: 'button' }));
}));

/* Éléments ajoutés */

function choose(it) { sel = it; showFields(); showEditor(false); }

// Ajoute un élément au centre, légèrement décalé s'il y en a déjà.
function addItem(it) {
  const [W, H] = sheetSize(ed), shift = ed.items.length % 6 * 14;
  Object.assign(it, { turn: 0, angle: 0 });
  if (it.type === 'text') measureText(it);
  it.x = (W - it.w) / 2 + shift; it.y = (H - it.h) / 2 + shift;
  ed.items.push(it);
  sel = it;
  refreshEditor();
}
function addPicture(src, share, multiply = false) {
  const [W, H] = sheetSize(ed), w = Math.min(W * share, H * share * src.w / src.h);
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
  addItem({ type: 'text', text: 'Texte', font: 'Helvetica', bold: false, color: '#000000', size: Math.max(6, Math.round(sheetSize(ed)[0] / 595 * 16)) });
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
    if (type === 'pdf') throw new Error('choisissez une image, pas un PDF.');
    const src = await readImage(f, bytes, type);
    if (ed === page && $('editor').open) addPicture(src, 0.4);
  } catch (e) { editorError(`${f.name} : ${e.message}`); }
};
$('delItem').onclick = removeItem;
$('txt').oninput = () => editText(() => { sel.text = $('txt').value; });
$('txtFont').onchange = () => editText(() => { sel.font = $('txtFont').value; });
$('txtBold').onchange = () => editText(() => { sel.bold = $('txtBold').checked; });
$('txtColor').oninput = () => editText(() => { sel.color = $('txtColor').value; });
$('txtSize').oninput = () => { const v = $('txtSize').valueAsNumber; if (v >= 1 && v <= 500) editText(() => { sel.size = v; }); };
$('multiply').onchange = () => { sel.multiply = $('multiply').checked; showEditor(false); };

/* Signature dessinée */

let strokes = [], stroke = null, lastSign = null, penWidth = 3;
const inkColor = () => document.querySelector('[name=ink]:checked').value;

function drawStrokes(ctx) {
  ctx.strokeStyle = ctx.fillStyle = inkColor();
  ctx.lineWidth = penWidth; ctx.lineCap = ctx.lineJoin = 'round';
  for (const s of strokes) {
    ctx.beginPath();
    if (s.length === 1) { ctx.arc(s[0][0], s[0][1], 2, 0, 7); ctx.fill(); continue; }
    ctx.moveTo(...s[0]);
    for (let i = 1; i < s.length - 1; i++) // courbe passant par les milieux : trait lissé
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
  // Recadre au plus près du tracé, en haute définition et sur fond transparent.
  const xs = strokes.flat().map(p => p[0]), ys = strokes.flat().map(p => p[1]), m = penWidth, k = 4;
  const x = Math.min(...xs) - m, y = Math.min(...ys) - m;
  const c = document.createElement('canvas');
  c.width = Math.ceil((Math.max(...xs) + m - x) * k); c.height = Math.ceil((Math.max(...ys) + m - y) * k);
  const ctx = c.getContext('2d');
  ctx.scale(k, k); ctx.translate(-x, -y);
  drawStrokes(ctx);
  $('signer').close();
  lastSign = { name: 'signature', type: 'png', bytes: await canvasBytes(c), w: c.width, h: c.height, preview: c };
  addPicture(lastSign, 0.3);
};

/* Souris, doigts, clavier */

// Pincer avec deux doigts, n'importe où sur la zone d'aperçu, redimensionne autour du centre.
const touches = new Map();
let pinch = null;
const spread = () => { const [a, b] = [...touches.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
function aroundCenter(o, w) {
  const cx = o.x + o.w / 2, cy = o.y + o.h / 2;
  setWidth(w);
  o.x = cx - o.w / 2; o.y = cy - o.h / 2;
}
$('stage').addEventListener('pointerdown', e => {
  if (e.isPrimary) touches.clear();
  touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (touches.size !== 2 || !cur()) return;
  $('box').onpointermove = null;
  pinch = { d: Math.max(1, spread()), w: cur().w };
}, true);
window.addEventListener('pointermove', e => {
  if (!touches.has(e.pointerId)) return;
  touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (!pinch || touches.size !== 2 || !cur()) return;
  aroundCenter(cur(), pinch.w * spread() / pinch.d);
  showEditor(false);
});
for (const t of ['pointerup', 'pointercancel']) window.addEventListener(t, e => { touches.delete(e.pointerId); pinch = null; });

$('stage').onpointerdown = e => {
  if (e.button || pinch || touches.size > 1) return;
  const box = $('box');
  if (!box.contains(e.target)) {
    if (edMode === 'content') return;
    choose(e.target.item ?? null);
    if (!sel) return;
  }
  e.preventDefault();
  const o = cur(), corner = e.target.dataset.c, s = { ...o }, r = o.w / o.h;
  box.focus({ preventScroll: true });
  box.setPointerCapture(e.pointerId);
  box.onpointermove = m => {
    const dx = (m.clientX - e.clientX) / scale, dy = (m.clientY - e.clientY) / scale;
    if (!dx && !dy) return;
    touched(o);
    if (corner) {
      const left = corner[1] === 'w', top = corner[0] === 'n';
      const t = o.angle * Math.PI / 180, c = Math.cos(t), n = Math.sin(t);
      const lx = dx * c + dy * n, ly = dy * c - dx * n; // déplacement dans le repère incliné
      const gw = left ? -lx : lx, gh = (top ? -ly : ly) * r;
      setWidth(s.w + (Math.abs(gw) > Math.abs(gh) ? gw : gh));
      // Le coin opposé reste fixe : le centre avance de la moitié de l'agrandissement.
      const mx = (left ? -1 : 1) * (o.w - s.w) / 2, my = (top ? -1 : 1) * (o.h - s.h) / 2;
      o.x = s.x + s.w / 2 + mx * c - my * n - o.w / 2;
      o.y = s.y + s.h / 2 + mx * n + my * c - o.h / 2;
    } else {
      const [W, H] = sheetSize(ed), g = 6 / scale;
      // Aimantation au centre, aux marges et aux bords.
      const snap = (v, size, full) => [(full - size) / 2, ed.margin, full - ed.margin - size, 0, full - size]
        .find(t => Math.abs(t - v) < g) ?? v;
      const [ox, oy] = overhang();
      o.x = snap(s.x + dx - ox, s.w + 2 * ox, W) + ox; o.y = snap(s.y + dy - oy, s.h + 2 * oy, H) + oy;
    }
    showEditor(false);
  };
  box.onpointerup = box.onpointercancel = () => { box.onpointermove = null; };
};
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
$('panel').onsubmit = e => e.preventDefault(); // Entrée dans un champ ne ferme pas la fenêtre
$('cancel').onclick = () => $('editor').close();
$('editor').onclose = () => { ed = sel = null; };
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

/* ---------- Barre d'outils ---------- */

$('add').onclick = $('empty').onclick = () => $('files').click();
$('files').onchange = async () => { const f = [...$('files').files]; $('files').value = ''; await addFiles(f); };
$('rotL').onclick = () => rotate(targets(), -90);
$('rotR').onclick = () => rotate(targets(), 90);
$('del').onclick = () => remove(selected);
$('selAll').onclick = () => { selected = selected.size === pages.length ? new Set() : new Set(pages.map(p => p.id)); render(); };
$('undo').onclick = undo;
$('save').onclick = save;
document.addEventListener('keydown', e => {
  if ($('editor').open || e.target.matches('input')) return;
  if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); }
  else if (e.key === 'Delete' && selected.size) remove(selected);
});
window.addEventListener('resize', () => { if ($('editor').open) { showEditor(); drawPic(); } if ($('signer').open) showPad(); });
window.addEventListener('beforeunload', e => { if (dirty && pages.length) e.preventDefault(); });
render();
