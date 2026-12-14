'use strict';
// Range bounds include fallback-font metrics and whitespace; verify candidate ink with paint.
// An unstyled authoring draft is measured as the editor would export it.
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { createHash } = require('node:crypto');
const { parseDeck, serializeDeck, DECK_CSS } = require('../core.js');
const { launch } = require('../tests/chromium.cjs');

const tolerancePx = 0.5; // Allow subpixel layout rounding, not a hidden line.
async function measure(tolerance) {
  await document.fonts.ready;
  const rows = []; let measured = 0;
  for (const card of document.querySelectorAll('article[data-card]:not([data-kind=image])')) {
    measured++;
    const rect = card.getBoundingClientRect(), range = document.createRange();
    range.selectNodeContents(card.firstElementChild);
    const over = { left: 0, right: 0, top: 0, bottom: 0 };
    for (const line of range.getClientRects()) {
      if (!line.width || !line.height) continue; // a bare newline has no visible ink
      over.left = Math.max(over.left, rect.left - line.left);
      over.right = Math.max(over.right, line.right - rect.right);
      over.top = Math.max(over.top, rect.top - line.top);
      over.bottom = Math.max(over.bottom, line.bottom - rect.bottom);
    }
    if (card.textContent.trim() && Object.values(over).some(n => n > tolerance)) {
      const overflowPx = Object.fromEntries(Object.entries(over).filter(([,n]) => n > tolerance)
        .map(([k,n]) => [k, Number(n.toFixed(3))]));
      rows.push({ slide: card.parentElement.dataset.slide, card: card.dataset.card, rangeOverrunPx: overflowPx });
    }
  }
  return { measured, candidates: rows, offline: !navigator.onLine };
}

// Compare the actual clipped card with the same card unclipped, rather than cloning its text.
// Other cards are invisible in BOTH paints so overlap cannot mask clipping. All browser
// mutations affect only the throwaway renderer. The next viewport gets a fresh navigation.
async function paintDifference(page, id) {
  const clip = await page.evaluate(id => {
    const card = document.querySelector(`[data-card="${id}"]`), slide = card.parentElement;
    for (const c of document.querySelectorAll('article')) c.style.visibility = c === card ? 'visible' : 'hidden';
    for (const s of document.querySelectorAll('section')) s.style.visibility = s === slide ? 'visible' : 'hidden';
    slide.style.overflow = 'visible'; document.documentElement.style.scrollSnapType = 'none';
    document.body.style.background = '#fff';
    card.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
    const range = document.createRange(); range.selectNodeContents(card.firstElementChild);
    const b = range.getBoundingClientRect();
    // Keep the clip in nonnegative page coordinates, even at the edge of a slide.
    const dx = Math.max(0, 2 - Math.floor(b.left + scrollX));
    const dy = Math.max(0, 2 - Math.floor(b.top + scrollY));
    if (dx || dy) card.style.translate = dx + 'px ' + dy + 'px';
    const t = range.getBoundingClientRect();
    const x = Math.max(0, Math.floor(t.left + scrollX) - 1), y = Math.max(0, Math.floor(t.top + scrollY) - 1);
    return { x, y, width: Math.ceil(t.right + scrollX) + 1 - x, height: Math.ceil(t.bottom + scrollY) + 1 - y, scale: 1 };
  }, id);
  // Never claim fit if the requested ink proof exceeds the bounded screenshot budget.
  if (clip.width * clip.height > 4000000 || Math.max(clip.width, clip.height) > 8192) throw Error(`Ink proof exceeds screenshot budget: ${id}`);
  const shot = async () => (await page.call('Page.captureScreenshot', { format: 'png', clip, captureBeyondViewport: true })).data;
  const hidden = await shot();
  await page.evaluate(id => { document.querySelector(`[data-card="${id}"]`).style.overflow = 'visible'; }, id);
  const visible = await shot();
  await page.evaluate(id => { const c = document.querySelector(`[data-card="${id}"]`); c.style.overflow = ''; c.style.translate = ''; }, id);
  if (hidden === visible) return 0;
  return page.evaluate(async (first, second) => {
    async function pixels(data) {
      const i = new Image(); i.src = 'data:image/png;base64,' + data; await i.decode();
      const c = document.createElement('canvas'); c.width = i.width; c.height = i.height;
      const ctx = c.getContext('2d'); ctx.drawImage(i, 0, 0); return ctx.getImageData(0, 0, c.width, c.height).data;
    }
    const [a,b] = await Promise.all([pixels(first),pixels(second)]);
    if (a.length !== b.length) throw Error('Incomparable paint sizes');
    let count = 0; for (let p=0; p<a.length; p+=4) if (a[p]!==b[p] || a[p+1]!==b[p+1] || a[p+2]!==b[p+2]) count++;
    return count;
  }, hidden, visible);
}

async function check(file) {
  const bytes = await fs.readFile(file);
  const source = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
  const deck = parseDeck(source); // Reject unsupported markup before invoking Chromium.
  const expected = deck.slides.flatMap(s => s.cards).filter(c => c.kind !== 'image').length;
  const styled = /<style\s*>/i.test(source); // After validation, no other raw markup is permitted.
  const report = { file, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex'),
    rendering: styled ? 'original validated HTML' : 'canonical export (input has no reader CSS)',
    tolerancePx, viewports: [], fit: true };
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'gs-fit-')); let browser;
  try {
    const rendered = path.join(dir, 'reader.html');
    await fs.writeFile(rendered, styled ? bytes : serializeDeck(deck), { flag: 'wx' });
    browser = await launch(); report.browser = (await browser.send('Browser.getVersion')).product;
    const page = await browser.newTab();
    await page.call('Emulation.setScrollbarsHidden', { hidden: true });
    for (const [width, height, mobile] of [[1440, 900, false], [390, 844, true]]) {
      await page.call('Emulation.setDeviceMetricsOverride', { width, height, mobile, deviceScaleFactor: 1 });
      await page.open(rendered);
      const hasCss = await page.evaluate(css => document.querySelector('style')?.textContent.trim() === css, DECK_CSS);
      if (!hasCss) throw Error('Canonical reader CSS is missing from rendered document');
      const result = await page.evaluate(measure, tolerancePx);
      if (!result.offline || result.measured !== expected || page.errors.length ||
          page.requests.some(url => url !== pathToFileURL(rendered).href)) throw Error('Incomplete or non-offline render');
      result.overflowing = []; result.rangeOnly = [];
      for (const row of result.candidates) {
        const changedPixels = await paintDifference(page, row.card);
        (changedPixels ? result.overflowing : result.rangeOnly).push({ ...row, changedPixels });
      }
      delete result.candidates;
      report.viewports.push({ width, height, mobile, ...result });
      if (result.overflowing.length) report.fit = false;
    }
    return report;
  } finally {
    try { if (browser) await browser.close(); } finally { await fs.rm(dir, { recursive: true, force: true }); }
  }
}
(async () => {
  if (process.argv.length !== 3) throw Error('Usage: node tools/check-fit.cjs file.html');
  const report = await check(process.argv[2]); console.log(JSON.stringify(report, null, 2));
  if (!report.fit) process.exitCode = 1;
})().catch(e => { console.error(e.message); process.exitCode = 1; });
