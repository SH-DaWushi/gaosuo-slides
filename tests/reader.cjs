'use strict';
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const { until } = require('./chromium.cjs');

// Open only the delivered HTML in a fresh tab. Compare actual CSS boxes, reading order,
// visible text and decoded images, not merely what our parser thinks the bytes mean.
async function checkReader(browser, file, deck, width, height, mobile) {
  const page = await browser.newTab();
  await page.call('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile });
  await page.open(file);
  await until('all embedded images decoded', () => page.evaluate(() =>
    [...document.images].every(i => i.complete && i.naturalWidth > 0 && i.naturalHeight > 0)));
  const facts = await page.evaluate(() => {
    const narrow = document.querySelector('meta[name=viewport]')?.content ?? '';
    return { online: navigator.onLine, title: document.title, pageWidth: innerWidth,
      scrollWidth: document.documentElement.scrollWidth, viewport: narrow, scripts: document.scripts.length,
      slides: [...document.querySelectorAll('main[data-gaosuo] > section')].map(s => {
        s.scrollIntoView({block:'center'}); const b = s.getBoundingClientRect();
        return { id: s.dataset.slide, w: b.width, h: b.height, inView: b.bottom > 0 && b.top < innerHeight,
          cards: [...s.querySelectorAll(':scope > article')].map(a => { const r = a.getBoundingClientRect();
            const item = a.firstElementChild, st = getComputedStyle(item);
            return { id: a.dataset.card, text: item.textContent, x: (r.left - b.left) * 1280/b.width,
              y: (r.top - b.top) * 720/b.height, w: r.width * 1280/b.width, h: r.height * 720/b.height,
              overflowY: a.scrollHeight - a.clientHeight, overflowX: a.scrollWidth - a.clientWidth,
              font: parseFloat(st.fontSize), visible: st.display !== "none" && st.visibility === "visible",
              size: item.naturalWidth || null, src: item.getAttribute("src"), alt: item.getAttribute("alt"),
              fit: st.objectFit, focus: st.objectPosition }; }) }; }) };
  });
  assert.equal(facts.online, false); assert.equal(facts.title, deck.title); assert.equal(facts.scripts, 0);
  assert.equal(facts.pageWidth, width); assert.ok(facts.scrollWidth <= width + 1, "no horizontal scroll");
  assert.match(facts.viewport, /width=device-width/); assert.doesNotMatch(facts.viewport, /user-scalable=no|maximum-scale=1(?:[, ]|$)/i);
  assert.deepEqual(facts.slides.map(s => s.id), deck.slides.map(s => s.id));
  for (const [i, s] of facts.slides.entries()) {
    assert.ok(s.inView, `page ${s.id} can be reached by scrolling`);
    assert.ok(s.w > 0 && Math.abs(s.w * 9/16 - s.h) < 2, `${s.id} aspect ratio`);
    assert.deepEqual(s.cards.map(c => c.id), deck.slides[i].cards.map(c => c.id));
    for (const [n, c] of s.cards.entries()) {
      const expect = deck.slides[i].cards[n];
      assert.ok(c.visible);
      for (const k of ['x', 'y', 'w', 'h']) {
        assert.ok(Math.abs(c[k] - expect[k]) < 3, `${c.id}.${k}: rendered ${c[k]}, expected ${expect[k]}`);
      }
      if (expect.kind === 'image') { assert.equal(c.src, expect.src); assert.equal(c.alt, expect.alt);
        assert.ok(c.size > 0); assert.equal(c.fit, 'cover'); assert.equal(c.focus, `${expect.fx}% ${expect.fy}%`);
      } else {
        assert.equal(c.text, expect.text);
        const floor = (expect.kind === 'title' ? 48 : 24) * s.w / 1280;
        assert.ok(c.font >= floor, `${c.id}: text must scale with page width`);
        assert.ok(c.overflowY <= 2 && c.overflowX <= 2, `${c.id}: sample text clipped by ${c.overflowX}×${c.overflowY}px at ${width}px`);
      }
    }
  }
  assert.deepEqual(page.errors, []);
  assert.deepEqual(page.requests.filter(u => u !== pathToFileURL(file).href), [], "only the standalone file was requested");
}
module.exports = { checkReader };
