// Regenerates docs/images/*.png from the built index.html (run scripts/build.sh first).
//
// Usage, from anywhere:
//   npm install --prefix /tmp/pw playwright-core
//   NODE_PATH=/tmp/pw/node_modules CHROME=/path/to/chrome node tools/screenshots.js
// CHROME may be left out if the Chromium build matching playwright-core is installed.
const { chromium } = require('playwright-core');
const fs = require('fs'), os = require('os'), path = require('path');
const ROOT = path.resolve(__dirname, '..'), OUT = path.join(ROOT, 'docs/images');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'html_pdf-shots-'));
const EXE = process.env.CHROME || undefined;
const APP = 'file://' + ROOT + '/index.html';

const P = (n, title, body) => `<section><h1>${title}</h1>${[1, 2, 3, 4].map(i => `<h3>${n}.${i}</h3><p>${body[i - 1]}</p>`).join('')}`;
const BODY = [
  'This agreement sets out the terms under which the workshop room is made available to the borrower for the dates listed below. The room is handed over clean and in working order.',
  'The borrower agrees to return the keys on the last day before 6 pm, to report any damage without delay, and to leave the furniture as it was found.',
  'Equipment stored in the cupboards may be used on site. It must not be taken out of the building without written permission.',
  'Either party may cancel this agreement in writing at least seven days before the first date, at no cost.'];
const DOC_CSS = `@page{size:A4;margin:0} body{margin:0;font:11pt/1.55 Arial,Helvetica,sans-serif;color:#111}
section{width:210mm;height:297mm;box-sizing:border-box;padding:22mm 25mm;position:relative;page-break-after:always;overflow:hidden}
h1{font-size:18pt;margin:0 0 8mm;padding-bottom:2mm;border-bottom:1px solid #111} h3{font-size:11pt;margin:5mm 0 1mm} p{margin:0}
.foot{position:absolute;bottom:12mm;left:0;right:0;text-align:center;font-size:9pt}
.sig{position:absolute;top:160mm;left:25mm;right:25mm;display:flex;justify-content:space-between}
.sig div{width:72mm} .sig div:first-child{width:60mm} .sig span{display:block;border-bottom:1px solid #111;height:16mm}
.sig div:last-child span{height:25mm}`;

async function assets(browser) {
  const page = await browser.newPage();
  await page.setContent(`<style>${DOC_CSS}</style>${P(1, 'Room loan agreement', BODY)}<div class=foot>Page 1</div></section>
    ${P(2, 'Signatures', BODY)}<div class=sig><div>Date and place<span></span></div><div>Signature of the borrower<span></span></div></div><div class=foot>Page 2</div></section>`);
  await page.pdf({ path: path.join(TMP, 'agreement.pdf'), format: 'A4', printBackground: true });
  // Skewed scan: page 3 rendered as an image, rotated on off-white paper.
  await page.setViewportSize({ width: 794, height: 1123 });
  await page.setContent(`<style>${DOC_CSS} html,body{background:#ece6df} section{background:#fbfaf7;transform:rotate(-3.4deg) scale(1.02);transform-origin:50% 50%;box-shadow:0 0 0 1px #e3ddd5}</style>
    ${P(3, 'Inventory', BODY)}<div class=foot>Page 3</div></section>`);
  const scan = await page.screenshot({ type: 'jpeg', quality: 88, scale: 'device' });
  await page.setContent(`<style>@page{size:A4;margin:0}body{margin:0}img{width:210mm;height:297mm;display:block}</style><img src="data:image/jpeg;base64,${scan.toString('base64')}">`);
  await page.pdf({ path: path.join(TMP, 'scan.pdf'), format: 'A4' });
  await page.setViewportSize({ width: 1500, height: 1000 });
  await page.setContent(`<style>body{margin:0}</style><svg width=1500 height=1000 viewBox="0 0 1500 1000"><defs><linearGradient id=s x1=0 y1=0 x2=0 y2=1><stop offset=0 stop-color="#7aa7d4"/><stop offset=.8 stop-color="#c9cfd6"/></linearGradient></defs>
    <rect width=1500 height=1000 fill="url(#s)"/><circle cx=1100 cy=260 r=75 fill="#fbefc6"/>
    <path d="M0 640 C200 560 300 400 450 420 S650 640 800 600 S1050 380 1180 420 S1400 560 1500 600 V1000 H0Z" fill="#6c86a0"/>
    <path d="M0 720 C150 650 250 560 380 600 S560 760 700 700 S900 560 1000 620 S1250 760 1500 700 V1000 H0Z" fill="#4c6c74"/>
    <path d="M0 820 C120 760 200 700 300 760 S480 860 600 800 S800 720 900 780 S1200 840 1500 780 V1000 H0Z" fill="#2f5149"/></svg>`);
  await page.locator('svg').screenshot({ path: path.join(TMP, 'landscape.jpg'), type: 'jpeg', quality: 90 });
  await page.close();
}

// Red numbered markers at the top-right corner of each target.
async function badges(page, list) {
  const hs = [];
  for (const [loc, n, corner = 'tr'] of list) {
    const b = await loc.boundingBox();
    if (!b) throw new Error('no box for marker ' + n);
    const vw = page.viewportSize().width;
    hs.push({ x: Math.min(vw - 14, b.x + b.width), y: Math.max(14, b.y), n });
  }
  await page.evaluate(hs => {
    for (const { x, y, n } of hs) {
      const d = document.createElement('div');
      d.className = 'doc-badge'; d.textContent = n;
      Object.assign(d.style, { position: 'fixed', left: x - 13 + 'px', top: y - 13 + 'px', width: '24px', height: '24px', borderRadius: '50%',
        background: '#d42a1e', color: '#fff', font: '700 14px/24px system-ui,sans-serif', textAlign: 'center', zIndex: 2147483647,
        boxShadow: '0 0 0 2px #fff', pointerEvents: 'none' });
      (document.querySelector('dialog[open]') || document.body).append(d);
    }
  }, hs);
}
const clearBadges = page => page.evaluate(() => document.querySelectorAll('.doc-badge').forEach(e => e.remove()));

async function signature(page) {
  const b = await page.locator('#pad').boundingBox();
  const pt = t => [b.x + b.width * (0.17 + 0.66 * t) + Math.sin(t * 4 * 2 * Math.PI - 1.4) * b.width * 0.05 * (1 - t * 0.4),
    b.y + b.height * 0.5 - Math.cos(t * 4 * 2 * Math.PI - 1.4) * b.height * 0.26 * (1 - t * 0.35) + b.height * 0.08];
  await page.mouse.move(...pt(0)); await page.mouse.down();
  for (let i = 1; i <= 240; i++) await page.mouse.move(...pt(i / 240 * 0.97));
  await page.mouse.up();
}

const setNum = async (page, id, v) => { await page.fill('#' + id, String(v)); await page.press('#' + id, 'Tab'); await page.evaluate(() => document.activeElement.blur()); };

async function open(browser, opts) {
  const ctx = await browser.newContext({ colorScheme: 'light', ...opts });
  await ctx.addInitScript(() => { try { localStorage.setItem('html_pdf.theme', 'light'); localStorage.setItem('html_pdf.lang', 'en'); localStorage.removeItem('html_pdf.keep'); } catch {} });
  const page = await ctx.newPage();
  await page.goto(APP);
  return page;
}
async function load(page) {
  await page.setInputFiles('#files', ['agreement.pdf', 'scan.pdf', 'landscape.jpg'].map(f => path.join(TMP, f)));
  await page.waitForFunction(() => document.querySelectorAll('#pages .card').length === 4);
  await page.fill('#name', 'agreement-edited'); await page.evaluate(() => document.activeElement.blur());
  await page.waitForTimeout(1200);
}
const card = (page, i) => page.locator('#pages .card').nth(i);
const shot = (page, name) => page.screenshot({ path: path.join(OUT, name) });

(async () => {
  const browser = await chromium.launch({ executablePath: EXE });
  await assets(browser);
  const D = 1.6, W = 1600;

  // Desktop
  const page = await open(browser, { viewport: { width: W, height: 600 }, deviceScaleFactor: D });
  await page.waitForTimeout(300);
  await shot(page, 'start.png');
  await page.setViewportSize({ width: W, height: 520 });
  await load(page);
  await card(page, 1).locator('.thumb').click();
  await page.mouse.move(0, 515);
  await badges(page, [[page.locator('#add'), 1], [page.locator('#rotL'), 2], [page.locator('#del'), 3], [page.locator('#selAll'), 4],
    [page.locator('#undo'), 5], [page.locator('#name'), 6], [page.locator('#save'), 7], [card(page, 1).locator('.thumb'), 8],
    [card(page, 0).locator('.acts button').last(), 9], [card(page, 0).getByRole('button', { name: /Straighten or crop/ }), 10],
    [card(page, 0).getByRole('button', { name: /Add text/ }), 11], [page.locator('#gear'), 12], [page.locator('#preview'), 13]]);
  await shot(page, 'overview.png');
  await clearBadges(page);
  await card(page, 1).locator('.thumb').click();

  await page.setViewportSize({ width: W, height: 1000 });
  // Straighten
  await card(page, 2).getByRole('button', { name: /Straighten or crop/ }).click();
  await page.waitForTimeout(600);
  await page.fill('#angleNum', '3.4');
  await page.focus('#angleNum');
  await page.waitForTimeout(300);
  await badges(page, [[page.locator('#angle'), 1], [page.locator('#angleNum'), 2], [page.locator('#angle0'), 3], [page.locator('#fit'), 4],
    [page.locator('#fill'), 5], [page.locator('#align').locator('xpath=..'), 6], [page.locator('#mx'), 7],
    [page.locator('#ok'), 8], [page.locator('#wide'), 9]]);
  await shot(page, 'straighten.png');
  await clearBadges(page);
  await page.click('#cancel');

  // Image placement
  await card(page, 3).getByRole('button', { name: /Place or straighten/ }).click();
  await page.waitForTimeout(600);
  await page.check('input[name=orient][value=portrait]', { force: true });
  await setNum(page, 'mw', 130);
  await page.locator('#align button').nth(1).click();
  await page.mouse.move(W - 5, 995);
  await page.waitForTimeout(300);
  await badges(page, [[page.locator('fieldset.seg'), 1], [page.locator('#fmt'), 2], [page.locator('#marginMm'), 3], [page.locator('#angle'), 4],
    [page.locator('#fit'), 5], [page.locator('#align').locator('xpath=..'), 6], [page.locator('#imgL'), 7],
    [page.locator('#mx'), 8], [page.locator('#box i[data-c=se]'), 9]]);
  await shot(page, 'place-image.png');
  await clearBadges(page);
  await page.click('#cancel');

  // Text and signature
  await card(page, 1).getByRole('button', { name: /Add text/ }).click();
  await page.waitForTimeout(600);
  await page.click('#addSign');
  await page.check('input[name=ink][value="#14399a"]');
  await signature(page);
  await page.waitForTimeout(200);
  await shot(page, 'signature.png');
  await page.click('#signOk');
  await page.waitForTimeout(300);
  await setNum(page, 'mw', 52); await setNum(page, 'mx', 113); await setNum(page, 'my', 167);
  await page.click('#addText');
  await page.fill('#txt', 'Read and approved\n3 August, Lyon');
  await setNum(page, 'txtSize', 13); await setNum(page, 'mx', 26); await setNum(page, 'my', 168);
  await page.mouse.move(W - 5, 995);
  await page.waitForTimeout(300);
  await badges(page, [[page.locator('#addText'), 1], [page.locator('#addSign'), 2], [page.locator('#addImage'), 3], [page.locator('#txt'), 4],
    [page.locator('#txtFont'), 5], [page.locator('#txtSize'), 6], [page.locator('#txtColor'), 7], [page.locator('#txtBold'), 8],
    [page.locator('#delItem'), 9], [page.locator('#angle'), 10], [page.locator('#imgL'), 11], [page.locator('#wide'), 12]]);
  await shot(page, 'annotate.png');
  await clearBadges(page);
  await page.click('#ok');
  await page.waitForTimeout(800);

  // Preview, zoomed on the signatures
  await page.click('#preview');
  await page.waitForTimeout(1500);
  await page.waitForTimeout(1200);
  await page.evaluate(() => {
    const v = document.getElementById('viewPages'), s = v.querySelectorAll('.sheet')[1] || v.children[1];
    v.scrollTop = s.offsetTop + s.offsetHeight * 0.33;
    v.scrollLeft = (v.scrollWidth - v.clientWidth) / 2;
  });
  await page.waitForTimeout(1200);
  await page.mouse.move(W - 5, 995);
  await shot(page, 'preview.png');

  // Phone: three screens side by side
  const ph = await open(browser, { viewport: { width: 440, height: 750 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await load(ph);
  const parts = [await ph.screenshot()];
  await card(ph, 1).getByRole('button', { name: /Add text/ }).click();
  await ph.waitForTimeout(600);
  await ph.click('#addSign');
  await signature(ph);
  parts.push(await ph.screenshot());
  await ph.click('#signOk');
  await ph.waitForTimeout(300);
  await setNum(ph, 'mw', 52); await setNum(ph, 'mx', 113); await setNum(ph, 'my', 167);
  for (let i = 0; i < 2; i++) await ph.click('#zoomIn');
  await ph.evaluate(() => { document.getElementById('fields').scrollTop = 0; });
  await ph.waitForTimeout(800);
  parts.unshift(); parts.push(await ph.screenshot());

  const strip = await browser.newPage({ viewport: { width: 1323, height: 750 }, deviceScaleFactor: 2 });
  await strip.setContent(`<style>body{margin:0;display:flex;gap:1.5px;background:#888;width:1323px;height:750px;padding:0;box-sizing:border-box}
    img{width:440px;height:750px;display:block}</style>${parts.map(b => `<img src="data:image/png;base64,${b.toString('base64')}">`).join('')}`);
  await strip.waitForTimeout(300);
  await strip.screenshot({ path: path.join(OUT, 'phone.png') });
  await browser.close();
  fs.rmSync(TMP, { recursive: true, force: true });
})().catch(e => { console.error(e); process.exit(1); });
