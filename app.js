'use strict';
const $ = id => document.getElementById(id);
const MM = 72 / 25.4; // points PDF par millimètre
const FORMATS = { A4: [595.28, 841.89], A3: [841.89, 1190.55], A5: [419.53, 595.28], Letter: [612, 792] };
const THUMB = 400; // plus grand côté des miniatures, en pixels

// Une page est un objet simple ; les fichiers lourds sont dans `src`, partagé et jamais modifié.
//  PDF   : { id, kind:'pdf', src, index, rot }
//  image : { id, kind:'image', src, fmt, landscape, margin, mode, turn, x, y, w, h }
//          (x, y = coin haut-gauche, en points ; turn = rotation horaire de l'image)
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
  const src = { name, lib, view, thumbs: [] };
  return lib.getPageIndices().map(index => ({ id: nextId++, kind: 'pdf', src, index, rot: 0 }));
}

async function loadImage(file, bytes, type) {
  const img = new Image();
  img.src = URL.createObjectURL(file);
  try { await img.decode(); } catch { throw new Error('format non pris en charge par ce navigateur.'); }
  const w = img.naturalWidth, h = img.naturalHeight;
  if (!w || !h) throw new Error('image sans dimensions.');
  if (type === 'other' || (type === 'jpg' && exifOrientation(bytes) !== 1)) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    c.getContext('2d').drawImage(img, 0, 0, w, h);
    const mime = type === 'jpg' ? 'image/jpeg' : 'image/png';
    const blob = await new Promise(r => c.toBlob(r, mime, 0.95));
    if (!blob) throw new Error('image trop grande.');
    bytes = new Uint8Array(await blob.arrayBuffer());
    if (type === 'other') type = 'png';
  }
  // Copie réduite : suffit pour l'aperçu et évite de redessiner une photo entière.
  const k = Math.min(1, 1400 / Math.max(w, h));
  const preview = document.createElement('canvas');
  preview.width = Math.max(1, Math.round(w * k)); preview.height = Math.max(1, Math.round(h * k));
  preview.getContext('2d').drawImage(img, 0, 0, preview.width, preview.height);
  URL.revokeObjectURL(img.src);
  const src = { name: file.name, bytes, type, w, h, preview };
  return [place({ id: nextId++, kind: 'image', src, fmt: 'A4', landscape: w > h, margin: 10 * MM, mode: 'fit', turn: 0 })];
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

function sheetSize(p) {
  const [a, b] = FORMATS[p.fmt];
  return p.landscape ? [b, a] : [a, b];
}
const ratio = p => p.turn % 180 ? p.src.h / p.src.w : p.src.w / p.src.h;

// Calcule la taille selon le mode, puis centre l'image.
function place(p) {
  const [W, H] = sheetSize(p), r = ratio(p);
  if (p.mode === 'fill') {
    p.w = Math.max(W, H * r);
  } else {
    p.mode = 'fit';
    p.w = Math.min(W - 2 * p.margin, (H - 2 * p.margin) * r);
  }
  p.h = p.w / r;
  p.x = (W - p.w) / 2; p.y = (H - p.h) / 2;
  return p;
}

function drawTurned(ctx, source, turn, x, y, w, h) {
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  ctx.rotate(turn * Math.PI / 180);
  const [a, b] = turn % 180 ? [h, w] : [w, h];
  ctx.drawImage(source, -a / 2, -b / 2, a, b);
  ctx.restore();
}

function rotatePage(p, deg) {
  if (p.kind === 'pdf') return { ...p, rot: (p.rot + deg + 360) % 360 };
  // On tourne la feuille avec son contenu : l'orientation change et le placement suit.
  const [W, H] = sheetSize(p), cw = deg === 90;
  return { ...p, landscape: !p.landscape, turn: (p.turn + deg + 360) % 360, w: p.h, h: p.w,
    x: cw ? H - p.y - p.h : p.y, y: cw ? p.x : W - p.x - p.w };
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

async function renderPdfThumb(p) {
  if (p.src.thumbs[p.index]) return;
  const page = await p.src.view.getPage(p.index + 1);
  const base = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({ scale: THUMB / Math.max(base.width, base.height) });
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(viewport.width)); c.height = Math.max(1, Math.round(viewport.height));
  await page.render({ canvasContext: c.getContext('2d'), viewport }).promise;
  page.cleanup();
  p.src.thumbs[p.index] = c;
}

function paintNow(card) {
  const p = card.page, c = card.querySelector('canvas'), ctx = c.getContext('2d');
  if (p.kind === 'pdf') {
    const t = p.src.thumbs[p.index];
    if (!t) return;
    [c.width, c.height] = p.rot % 180 ? [t.height, t.width] : [t.width, t.height];
    drawTurned(ctx, t, p.rot, 0, 0, c.width, c.height);
  } else {
    const [W, H] = sheetSize(p), k = THUMB / Math.max(W, H);
    c.width = Math.round(W * k); c.height = Math.round(H * k);
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
    drawTurned(ctx, p.src.preview, p.turn, p.x * k, p.y * k, p.w * k, p.h * k);
  }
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
      if (p.kind === 'image') li.append(button('Placer l’image', 'Placer l’image sur la page', () => openEditor(p.id), 'place'));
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
  $('selAll').textContent = n && s === n ? 'Tout désélectionner' : 'Tout sélectionner';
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
  for (const p of pages) {
    if (p.kind === 'pdf') {
      const page = out.addPage(copies.get(p.src).get(p.index));
      if (p.rot) page.setRotation(degrees((((page.getRotation().angle + p.rot) % 360) + 360) % 360));
      continue;
    }
    const [W, H] = sheetSize(p), page = out.addPage([W, H]);
    let img;
    try { img = await (p.src.type === 'jpg' ? out.embedJpg(p.src.bytes) : out.embedPng(p.src.bytes)); }
    catch { throw new Error(`l’image ${p.src.name} est endommagée`); }
    // pdf-lib tourne autour du coin bas-gauche de l'image : on déplace ce coin selon l'angle.
    const bottom = H - p.y - p.h, side = p.turn % 180 !== 0;
    page.drawImage(img, {
      x: p.turn >= 180 ? p.x + p.w : p.x,
      y: p.turn === 90 || p.turn === 180 ? bottom + p.h : bottom,
      width: side ? p.h : p.w, height: side ? p.w : p.h,
      rotate: degrees(-p.turn),
    });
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

/* ---------- Éditeur de placement ---------- */

let ed = null, scale = 1;

function openEditor(id) {
  ed = { ...pages.find(p => p.id === id) };
  $('all').checked = false;
  $('allRow').hidden = pages.filter(p => p.kind === 'image').length < 2;
  $('editor').showModal();
  drawPic(); showEditor();
}

function drawPic() {
  const s = ed.src.preview, c = $('pic');
  [c.width, c.height] = ed.turn % 180 ? [s.height, s.width] : [s.width, s.height];
  drawTurned(c.getContext('2d'), s, ed.turn, 0, 0, c.width, c.height);
}

function showEditor() {
  const [W, H] = sheetSize(ed), st = $('stage');
  scale = Math.max(0.05, Math.min((st.clientWidth - 60) / W, (st.clientHeight - 60) / H));
  const css = (el, x, y, w, h) => Object.assign(el.style,
    { left: x * scale + 'px', top: y * scale + 'px', width: w * scale + 'px', height: h * scale + 'px' });
  css($('sheet'), 0, 0, W, H);
  css($('margin'), ed.margin, ed.margin, W - 2 * ed.margin, H - 2 * ed.margin);
  css($('box'), ed.x, ed.y, ed.w, ed.h);
  document.querySelector(`[name=orient][value=${ed.landscape ? 'landscape' : 'portrait'}]`).checked = true;
  $('fmt').value = ed.fmt;
  const set = (i, v) => { if (document.activeElement !== $(i)) $(i).value = +(v / MM).toFixed(1); };
  set('marginMm', ed.margin); set('mx', ed.x); set('my', ed.y); set('mw', ed.w); set('mh', ed.h);
}

// Change la feuille. Un placement manuel garde sa taille et sa position relative.
function changeSheet(change) {
  const [W0, H0] = sheetSize(ed), cx = (ed.x + ed.w / 2) / W0, cy = (ed.y + ed.h / 2) / H0;
  change();
  if (ed.mode !== 'free') place(ed);
  else { const [W, H] = sheetSize(ed); ed.x = cx * W - ed.w / 2; ed.y = cy * H - ed.h / 2; }
  showEditor();
}
function setWidth(w) { ed.mode = 'free'; ed.w = Math.max(MM, w); ed.h = ed.w / ratio(ed); }
function turnImage(deg) {
  const cx = ed.x + ed.w / 2, cy = ed.y + ed.h / 2;
  ed.turn = (ed.turn + deg + 360) % 360;
  if (ed.mode !== 'free') place(ed);
  else { [ed.w, ed.h] = [ed.h, ed.w]; ed.x = cx - ed.w / 2; ed.y = cy - ed.h / 2; }
  drawPic(); showEditor();
}

for (const r of document.getElementsByName('orient')) r.onchange = () => changeSheet(() => { ed.landscape = r.value === 'landscape'; });
$('fmt').onchange = () => changeSheet(() => { ed.fmt = $('fmt').value; });
$('marginMm').oninput = () => changeSheet(() => { ed.margin = Math.min(60, Math.max(0, $('marginMm').valueAsNumber || 0)) * MM; });
$('fit').onclick = () => { ed.mode = 'fit'; place(ed); showEditor(); };
$('fill').onclick = () => { ed.mode = 'fill'; place(ed); showEditor(); };
$('imgL').onclick = () => turnImage(-90);
$('imgR').onclick = () => turnImage(90);
for (const [id, fn] of Object.entries({
  mx: v => { ed.mode = 'free'; ed.x = v; }, my: v => { ed.mode = 'free'; ed.y = v; },
  mw: v => setWidth(v), mh: v => setWidth(v * ratio(ed)),
})) $(id).oninput = () => { const v = $(id).valueAsNumber; if (Number.isFinite(v)) { fn(v * MM); showEditor(); } };

[['haut', 0], ['milieu', .5], ['bas', 1]].forEach(([v, fy]) => [['gauche', 0], ['centre', .5], ['droite', 1]].forEach(([h, fx]) => {
  $('align').append(Object.assign(button('•', `${v} ${h}`, () => {
    const [W, H] = sheetSize(ed), m = ed.margin;
    ed.mode = 'free';
    ed.x = m + fx * (W - 2 * m - ed.w); ed.y = m + fy * (H - 2 * m - ed.h);
    showEditor();
  }), { type: 'button' }));
}));

$('box').onpointerdown = e => {
  if (e.button) return;
  e.preventDefault();
  const box = $('box'), corner = e.target.dataset.c, s = { ...ed }, r = ratio(ed);
  box.focus({ preventScroll: true });
  box.setPointerCapture(e.pointerId);
  box.onpointermove = m => {
    const dx = (m.clientX - e.clientX) / scale, dy = (m.clientY - e.clientY) / scale;
    if (!dx && !dy) return;
    ed.mode = 'free';
    if (corner) {
      const left = corner[1] === 'w', top = corner[0] === 'n';
      const gw = left ? -dx : dx, gh = (top ? -dy : dy) * r;
      setWidth(s.w + (Math.abs(gw) > Math.abs(gh) ? gw : gh));
      ed.x = left ? s.x + s.w - ed.w : s.x;
      ed.y = top ? s.y + s.h - ed.h : s.y;
    } else {
      const [W, H] = sheetSize(ed), g = 6 / scale;
      // Aimantation au centre, aux marges et aux bords.
      const snap = (v, size, full) => [(full - size) / 2, ed.margin, full - ed.margin - size, 0, full - size]
        .find(t => Math.abs(t - v) < g) ?? v;
      ed.x = snap(s.x + dx, s.w, W); ed.y = snap(s.y + dy, s.h, H);
    }
    showEditor();
  };
  box.onpointerup = box.onpointercancel = () => { box.onpointermove = null; };
};
$('box').onkeydown = e => {
  const d = (e.shiftKey ? 10 : 1) * MM;
  const mv = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, -d], ArrowDown: [0, d] }[e.key];
  if (mv) { ed.mode = 'free'; ed.x += mv[0]; ed.y += mv[1]; }
  else if (e.key === '+' || e.key === '-') {
    const cx = ed.x + ed.w / 2, cy = ed.y + ed.h / 2;
    setWidth(ed.w * (e.key === '+' ? 1.05 : 1 / 1.05));
    ed.x = cx - ed.w / 2; ed.y = cy - ed.h / 2;
  } else return;
  e.preventDefault();
  showEditor();
};
$('panel').onsubmit = e => e.preventDefault(); // Entrée dans un champ ne ferme pas la fenêtre
$('cancel').onclick = () => $('editor').close();
$('ok').onclick = () => {
  const { id, fmt, landscape, margin } = ed, done = ed, all = $('all').checked;
  $('editor').close();
  commit(() => {
    pages = pages.map(p => p.id === id ? done
      : all && p.kind === 'image' ? place({ ...p, fmt, landscape, margin, mode: p.mode === 'fill' ? 'fill' : 'fit' }) : p);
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
window.addEventListener('resize', () => { if ($('editor').open) showEditor(); });
window.addEventListener('beforeunload', e => { if (dirty && pages.length) e.preventDefault(); });
render();
