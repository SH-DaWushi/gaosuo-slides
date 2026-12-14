'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { parseDeck, serializeDeck, validateDeck, DECK_CSS } = require('../core.js');
const { src } = require('./fixture.cjs');

const deck = { version: 1, title: '演示 & 说明', slides: [{ id: 'page', cards: [
  { id: 'heading', kind: 'title', x: 0, y: 0, w: 1280, h: 80, text: '中文 <标题> 🧪' },
  { id: 'paragraph', kind: 'text', x: 32, y: 100, w: 400, h: 350, text: '  A & B\n第二行\t\r终\n' },
  { id: 'picture', kind: 'image', x: 500, y: 500, w: 780, h: 220, src, alt: '" <图> &', fx: 0, fy: 100 },
  ] }, { id: 'end', cards: [] }] };

test('canonical HTML round-trips the whole deck and stabilizes after one save', () => {
  validateDeck(deck);
  const html = serializeDeck(deck);
  assert.ok(DECK_CSS.length > 0 && html.includes(DECK_CSS));
  assert.match(html, /<meta\s+[^>]*name="viewport"/i);
  assert.deepEqual(parseDeck(html), deck);
  assert.equal(serializeDeck(parseDeck(html)), html);
});

// Authored independently of serializeDeck: this also checks that both codec paths
// cannot accidentally agree on a private non-HTML format.
const handwritten = [
  '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>稿 &amp; 画</title></head>',
  '<body><main data-gaosuo="1"><section data-slide="slide-one">',
  '<article data-kind="text" style="--h:20; --w:90; --y:9; --x:6;" data-card="hello">',
  '<p>  文&#x5B57;\n&lt;&amp;&gt;  </p></article></section></main></body></html>',
].join('');
test('handwritten HTML with omitted theme, varying prop order, and ordinary entities', () => {
  const actual = parseDeck(handwritten);
  assert.deepEqual(actual, { version: 1, title: '稿 & 画', slides: [{ id: 'slide-one', cards: [
    { id: 'hello', kind: 'text', x: 6, y: 9, w: 90, h: 20, text: '  文字\n<&>  ' } ] }] });
  assert.deepEqual(parseDeck(serializeDeck(actual)), actual);
});

test('invalid model is rejected without silent rounding, clamping or omission', () => {
  const changes = [
    d => d.version++, d => { d.title = '  '; }, d => { d.slides = []; },
    d => { d.slides[0].id = 'UPPER'; }, d => { d.slides[1].id = 'picture'; },
    d => { d.slides[0].cards[0].id = 'x'.repeat(65); },
    d => { d.slides[0].cards[0].kind = 'unknown'; },
    d => { d.slides[0].cards[0].x = Infinity; }, d => { d.slides[0].cards[0].y = 0.5; },
    d => { d.slides[0].cards[0].w = 0; }, d => { d.slides[0].cards[0].h = 721; },
    d => { d.slides[0].cards[2].x += 1; }, d => { d.slides[0].cards[2].y += 1; },
    d => { d.slides[0].cards[2].fx = -1; }, d => { d.slides[0].cards[2].fy = 101; },
    d => { d.slides[0].cards[2].src = 'https://example.invalid/picture'; },
    d => { d.slides[0].cards[2].src = src.replace('image/png', 'image/webp'); },
    d => { d.slides[0].cards[2].src = 'data:image/png;base64,QQ=='; },
    d => { delete d.slides[0].cards[2].alt; }, d => { d.slides[0].cards[1].text = 'x'.repeat(32769); },
  ];
  for (const change of changes) {
    const bad = structuredClone(deck); change(bad);
    assert.throws(() => validateDeck(bad), undefined, String(change));
    assert.throws(() => serializeDeck(bad), undefined, String(change));
  }
});

test('unsupported HTML fails closed instead of dropping attributes, resources, or text', () => {
  const pairs = [
    ['data-gaosuo="1"', 'data-gaosuo="2"'], ['<!doctype html>', ''],
    ['<p>', '<p class="foreign">'], ['<p>', '<p onclick="void 0">'],
    ['</head>', '<style>article{color: red}</style></head>'],
    ['</head>', '<link rel="stylesheet" href="https://example.invalid/a.css"></head>'],
    ['</main>', '<aside>Unrepresented content</aside></main>'],
    ['</p>', '<em>style</em></p>'], ['</html>', '</html>trailing'],
    ['<body>', '<body><script>/* unsupported */</script>'],
    ['data-card="hello"', 'data-card="hello" data-card="other"'],
    ['data-card="hello"', 'data-card="slide-one"'],
    ['--h:20', '--h:0'], ['--w:90', '--w:9999'], ['--x:6;', '--x:6; --x:7'],
    ['--x:6;', '--x:6; opacity:0'], ['--x:6;', 'left:6px'],
    ['&amp;', '&bogus;'], ['<p>', 'stray<p>'],
  ];
  for (const [before, after] of pairs) {
    const bad = handwritten.replace(before, after); assert.notEqual(bad, handwritten);
    assert.throws(() => parseDeck(bad), undefined, after);
  }
});

test('all three supported raster MIME types preserve actual image bytes', () => {
  // 4×4 solid-color JPEG / lossless WebP, generated from scratch with Pillow.
  const images = [src, 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAAEAAQDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAf/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFAEBAAAAAAAAAAAAAAAAAAAABf/EABQRAQAAAAAAAAAAAAAAAAAAAAD/2gAMAwEAAhEDEQA/AJ2ATGv/2Q==',
    'data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvA8AAAAfQoYJUrP+BiOh/AAA='];
  for (const image of images) {
    const d = structuredClone(deck); d.slides[0].cards[2].src = image;
    assert.deepEqual(parseDeck(serializeDeck(d)), d);
  }
});

test('caps are inclusive and excessive or unrepresented content is rejected', () => {
  const d = {version:1, title:'t'.repeat(512), slides:[{id:'one', cards:[]}]};
  const card = i => ({id: 'c-' + i, kind:'text', x:0, y:0, w:1, h:1, text:''});
  d.slides[0].cards = Array.from({length:256}, (_,i) => card(i));
  validateDeck(d); d.slides[0].cards.push(card(256)); assert.throws(() => validateDeck(d));
  d.slides = Array.from({length:100}, (_,i) => ({id:`s-${i}`, cards:[]}));
  validateDeck(d); d.slides.push({id:"last", cards:[]}); assert.throws(() => validateDeck(d));
  d.slides.length = 1; d.title += "!"; assert.throws(() => validateDeck(d));
  d.title = 'ok'; d.slides[0].cards.push({...card(1), hidden:true}); assert.throws(() => validateDeck(d));
  delete d.slides[0].cards[0].hidden; d.slides[0].cards[0].text = "c".repeat(32768);
  validateDeck(d); d.slides[0].cards[0].text += "!"; assert.throws(() => validateDeck(d));
});

test('public six-slide HTML and the offline starter have the identical full model', () => {
  const sample = fs.readFileSync(path.join(__dirname, '../examples/demo.html'), 'utf8');
  require('../demo.js');
  const actual = parseDeck(sample);
  assert.deepEqual(actual, globalThis.GAOSUO_DEMO);
  assert.equal(actual.slides.length, 6);
  assert.ok(actual.slides.find(s => s.id === 's-budget')?.cards.some(c => c.id === 'c-budget-total'));
  assert.deepEqual(parseDeck(serializeDeck(actual)), actual);
});
