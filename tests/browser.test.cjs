'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { constants } = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { parseDeck } = require('../core.js');
const { stripePng, src } = require('./fixture.cjs');
const { launch, until } = require('./chromium.cjs');
const { checkReader } = require('./reader.cjs');
const root = path.resolve(__dirname, '..');
const sample = path.join(root, 'examples/demo.html');
const canvas = id => `#canvas [data-card-id="${id}"]`;
const layer = id => `#layers [data-layer-id="${id}"]`;
const coverTitle = canvas('c-cover-title'), coverArt = canvas('c-cover-art');
const revisedTitle = '社区流动阅读站\n试点现场评审';

const { download } = require('./download.cjs');
function targetedEdit(html) {
  const start = html.indexOf('data-card="c-budget-total"');
  assert.ok(start >= 0 && start === html.lastIndexOf('data-card="c-budget-total"'));
  const end = html.indexOf('</article>', start); assert.ok(end > start);
  const old = html.slice(start, end); assert.match(old, />30 万元</);
  return html.slice(0, start) + old.replace('>30 万元<', '>30 万元（上限）<') + html.slice(end);
}

test('human edit → download → AI-shaped one-card patch → file reader and re-import', { timeout: 120000 }, async t => {
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'gs-relay-'));
  let editing, reading;
  t.after(async () => { try { await editing?.close(); } finally { try { await reading?.close(); } finally {
    await fs.rm(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); } } });
  const html0 = await fs.readFile(sample, 'utf8'), deck0 = parseDeck(html0);
  const png = path.join(tmp, 'two-tone.png'); await fs.writeFile(png, stripePng());
  editing = await launch(); t.diagnostic((await editing.send('Browser.getVersion')).product + '; local file URLs, network disabled');
  const page = await editing.newTab();
  await page.open(path.join(root, 'index.html'));
  const val = s => page.evaluate(sel => document.querySelector(sel)?.value, s);
  const text = s => page.evaluate(sel => document.querySelector(sel)?.textContent ?? "", s);
  const contains = (s, value) => until(`visible text in ${s}`, async () => (await text(s)).includes(value));
  const image = () => page.evaluate(s => document.querySelector(s + ' img')?.getAttribute('src'), coverArt);
  const order = () => page.evaluate(() => [...document.querySelectorAll("#canvas [data-card-id]")].map(x => x.dataset.cardId));
  async function centerPixel(selector) {
    const clip = await page.evaluate(s => { const r = document.querySelector(s).getBoundingClientRect();
      return {x: Math.floor(scrollX + r.left + r.width/2), y: Math.floor(scrollY + r.top + r.height/2), width:1, height:1, scale:1}; }, selector);
    const shot = await page.call('Page.captureScreenshot', {format:'png', clip});
    return page.evaluate(async png => { const im = new Image(); im.src = "data:image/png;base64," + png; await im.decode();
      const c = document.createElement("canvas"); c.width = c.height = 1; const ctx = c.getContext("2d");
      ctx.drawImage(im, 0, 0, 1, 1); return [...ctx.getImageData(0,0,1,1).data].slice(0,3); }, shot.data);
  }
  async function setField(sel, value) {
    await page.evaluate((s, v) => { const field = document.querySelector(s);
      if (!field || field.disabled) throw Error(`Inactive ${s}`); field.focus(); field.value = String(v);
      field.dispatchEvent(new Event('input', { bubbles: true })); field.dispatchEvent(new Event('change', { bubbles: true })); field.blur();
    }, sel, value);
  }
  const key = (type, key, code, shift = 0) => page.call('Input.dispatchKeyEvent', { type, key, code: key === 'a' ? 'KeyA' : key, windowsVirtualKeyCode: code, modifiers: shift });
  async function undoRedo(checkOld, checkNew, label) {
    await page.click('#undo'); await until('undo ' + label, checkOld);
    await page.click('#redo'); await until('redo ' + label, checkNew);
  }
  await until('default deck', () => page.evaluate(() => document.querySelectorAll('#slides [data-slide-id]').length === 6));
  await page.fileInput('#open-file', sample); await contains('#file-name', 'demo');
  assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll("#slides [data-slide-id]")].map(e => e.dataset.slideId)), deck0.slides.map(s => s.id));
  const origTitle = deck0.slides[0].cards.find(c => c.id === "c-cover-title");
  const origImage = deck0.slides[0].cards.find(c => c.id === "c-cover-art");
  const hasTitle = v => async () => (await text(coverTitle)).includes(v);
  await page.click(coverTitle, 2);
  await until('inline textarea', () => page.evaluate(() => document.activeElement?.id === 'direct-text'));
  await key('keyDown', 'a', 65, 2); await key('keyUp', 'a', 65, 2);
  await page.call('Input.insertText', {text: revisedTitle});
  await key('keyDown', 'Enter', 13, 2); await key('keyUp', 'Enter', 13, 2);
  await until('committed title', hasTitle(revisedTitle));
  await undoRedo(hasTitle(origTitle.text), hasTitle(revisedTitle), 'title');

  // A real pointer gesture, scaled to the on-screen canvas, must commit exactly one history step.
  const p = await page.point(coverTitle);
  const scale = await page.evaluate(() => document.querySelector('#canvas').getBoundingClientRect().width / 1280);
  const dx = origTitle.x + origTitle.w + 32 <= 1280 ? 32 : -32;
  const dy = origTitle.y + origTitle.h + 18 <= 720 ? 18 : -18;
  await page.mouse('mousePressed', p, {button:'left', buttons:1, clickCount:1});
  for (const ratio of [0.3, 0.65, 1])
    await page.mouse('mouseMoved', {x:p.x + dx*scale*ratio, y:p.y + dy*scale*ratio}, {button:'left', buttons:1});
  await page.mouse('mouseReleased', {x:p.x+dx*scale, y:p.y+dy*scale}, {button:'left', buttons:0, clickCount:1});
  const movedX = Number(await val('#field-x')), movedY = Number(await val('#field-y'));
  assert.ok(Math.abs(movedX-origTitle.x-dx) <= 2 && Math.abs(movedY-origTitle.y-dy) <= 2, `drag: ${movedX},${movedY}`);
  await undoRedo(async () => Number(await val('#field-x')) === origTitle.x, async () => Number(await val('#field-x')) === movedX, 'drag');

  await page.click(layer(origImage.id)); await page.fileInput('#replace-file', png);
  await until('embedded replacement image', async () => (await image()) === src);
  await undoRedo(async () => (await image()) === origImage.src, async () => (await image()) === src, 'replacement');
  const width = origImage.w - 24, focus = 81, focusY = 28;
  await setField('#field-w', width);
  await undoRedo(async () => Number(await val('#field-w')) === origImage.w, async () => Number(await val('#field-w')) === width, 'resize');
  await setField('#field-fx', 0);
  assert.deepEqual(await centerPixel(coverArt), [54,108,122], 'left crop actually displays the teal half');
  await setField('#field-fx', focus);
  assert.deepEqual(await centerPixel(coverArt), [235,159,79], 'right crop actually displays the ochre half');
  await undoRedo(async () => Number(await val('#field-fx')) === 0, async () => Number(await val('#field-fx')) === focus, 'crop');
  await setField('#field-fy', focusY); const alt = '试点标识：左青右橙'; await setField('#field-alt', alt);
  const beforeOrder = await order();
  const up = await page.evaluate(() => !document.querySelector('#layer-up').disabled);
  await page.click(up ? '#layer-up' : '#layer-down');
  const afterOrder = await order(); assert.notDeepEqual(beforeOrder, afterOrder);
  const sameOrder = expected => async () => JSON.stringify(await order()) === JSON.stringify(expected);
  await undoRedo(sameOrder(beforeOrder), sameOrder(afterOrder), 'layer order');

  // Invalid import must not replace the active deck, clear its edits, or run file code.
  const bad = path.join(tmp, 'unsupported.html');
  await fs.writeFile(bad, html0.replace('</head>', '<script>globalThis.fixtureRan=true</script></head>'));
  const statusBefore = await text('#message'); await page.fileInput('#open-file', bad);
  await until('visible rejection', async () => { const msg = await text('#message'); return msg.trim() && msg !== statusBefore; });
  assert.notEqual(await page.evaluate(() => globalThis.fixtureRan), true);
  await undoRedo(sameOrder(beforeOrder), sameOrder(afterOrder), 'history retained after rejection');
  const human = await download(page, editing, path.join(tmp, 'download-one'));
  const expected = structuredClone(deck0);
  const titleCard = expected.slides[0].cards.find(c => c.id === origTitle.id);
  Object.assign(titleCard, { text: revisedTitle, x: movedX, y: movedY });
  const imageCard = expected.slides[0].cards.find(c => c.id === origImage.id);
  Object.assign(imageCard, { src, alt, w:width, fx:focus, fy:focusY });
  expected.slides[0].cards = afterOrder.map(id => expected.slides[0].cards.find(c => c.id === id));
  assert.deepEqual(human.deck, expected, 'only intentional UI edits are in the exported model');
  assert.equal(await fs.readFile(sample, 'utf8'), html0, 'source file was not overwritten');
  assert.doesNotMatch(human.html, /file:|[A-Za-z]:\\(?:Users|Documents)\\/i, 'no local paths are disclosed');
  const exportDir = process.env.GAOSUO_ARTIFACTS || process.env.GAOSUO_ACCEPTANCE_DIR;
  if (exportDir) {
    await fs.mkdir(exportDir, { recursive:true });
    await fs.copyFile(human.file, path.join(exportDir, 'human-edited.html'), constants.COPYFILE_EXCL);
  }

  const humanFile = path.join(tmp, 'human-edited.html'); await fs.copyFile(human.file, humanFile);
  await page.fileInput('#open-file', humanFile); await contains('#file-name', 'human-edited'); await contains(coverTitle, revisedTitle);
  assert.ok(await page.evaluate(() => document.querySelector('#undo').disabled), 'successful open starts new history');
  assert.equal(await image(), src);
  if (exportDir) {
    const clip = await page.evaluate(() => { const c = document.querySelector('#canvas');
      c.scrollIntoView({block: 'center'}); const r = c.getBoundingClientRect();
      return {x: r.x + scrollX, y: r.y + scrollY, width: r.width, height: r.height, scale: 1}; });
    const shot = await page.call('Page.captureScreenshot', {format: 'png', clip, captureBeyondViewport: true});
    await fs.writeFile(path.join(exportDir, 'screenshot.png'), Buffer.from(shot.data, 'base64'), {flag:'wx'});
  }
  // This is a deterministic stand-in for a second author, not a live-model evaluation.
  const solo = path.join(tmp, 'delivery'); await fs.mkdir(solo);
  const delivered = path.join(solo, 'final.html'); const revised = targetedEdit(human.html); await fs.writeFile(delivered, revised);
  const aiExpected = structuredClone(expected);
  aiExpected.slides.find(s => s.id === 's-budget').cards.find(c => c.id === 'c-budget-total').text = '30 万元（上限）';
  assert.deepEqual(parseDeck(revised), aiExpected, 'only the addressed card text differs after source edit');
  await page.fileInput('#open-file', delivered); await contains('#file-name','final');
  await page.click('#slides [data-slide-id="s-budget"]'); await contains(canvas('c-budget-total'), '30 万元（上限）');
  assert.deepEqual((await download(page, editing, path.join(tmp, 'download-two'))).deck, aiExpected);
  assert.deepEqual(page.requests.filter(u => /^(?:https?|wss?|ftp):/i.test(u)), [], 'editor made no network requests');
  assert.deepEqual(page.errors, []); await editing.close(); editing = null;
  // Independent browser profile, only the delivered file in its directory. The sample
  // gets a separate desktop rendering check; the delivered version must work at both sizes.
  assert.deepEqual(await fs.readdir(solo), ['final.html']); reading = await launch();
  await checkReader(reading, sample, deck0, 1440, 900, false);
  await checkReader(reading, delivered, aiExpected, 1440, 900, false);
  await checkReader(reading, delivered, aiExpected, 390, 844, true);
});
