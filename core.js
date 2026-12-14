/* 稿梭 V1 • codec for one intentionally small, offline HTML dialect. */
(function (root, factory) {
  'use strict';
  const api = Object.freeze(factory());
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.GaosuoCore = api;
})(globalThis, function () {
  'use strict';

  const DECK_CSS = [
    ':root { color-scheme: light; scroll-snap-type: y proximity; }',
    'body { margin: 0; background: #deeaec; }',
    'main[data-gaosuo="1"] { display: grid; grid-template-columns: minmax(0,1fr); grid-auto-rows: 100vh; grid-auto-rows: 100svh; place-items: center; }',
    'main[data-gaosuo="1"] > [data-slide] { width: min(100%,177.777778vh,1280px); width: min(100%,177.777778svh,1280px); scroll-snap-align: center; }',
    '[data-slide] { position: relative; box-sizing: border-box; aspect-ratio: 16/9; container-type: inline-size; isolation: isolate; overflow: hidden; background: #fff; }',
    '[data-slide] [data-card] { position: absolute; box-sizing: border-box; left: calc(var(--x)*100%/1280); top: calc(var(--y)*100%/720); width: calc(var(--w)*100%/1280); height: calc(var(--h)*100%/720); overflow: hidden; }',
    '[data-slide] h2, [data-slide] p { box-sizing: border-box; margin: 0; padding: 0; font-family: "Segoe UI","PingFang SC","Microsoft YaHei",sans-serif; white-space: pre-wrap; overflow-wrap: anywhere; text-align: start; }',
    '[data-slide] [data-kind="title"] h2 { color: #152b38; font-size: 4.6875cqw; line-height: 1.16; font-weight: 700; letter-spacing: -.03em; }',
    '[data-slide] [data-kind="text"] p { color: #355361; font-size: 2.34375cqw; line-height: 1.48; font-weight: 400; letter-spacing: normal; }',
    '[data-slide] [data-kind="image"] img { display: block; width: 100%; height: 100%; object-fit: cover; }',
    '@page { size: 320mm 180mm; margin: 0; }',
    '@media print { :root { scroll-snap-type: none; } body { background: white; } main[data-gaosuo="1"] { display: block; } main[data-gaosuo="1"] > [data-slide] { width: 100%; break-inside: avoid; break-after: page; } main[data-gaosuo="1"] > [data-slide]:last-child { break-after: auto; } }'
  ].join('\n');

  const Mi = 1024 * 1024;
  const MAX = Object.freeze({ html: 32*Mi, image: 4*Mi, images: 16*Mi, strings: Mi, slides: 100, cardsPerSlide: 256, cards: 4096 });
  const VIEWPORT = 'width=device-width, initial-scale=1';
  const own = (o, key) => Object.prototype.hasOwnProperty.call(o, key);
  function fail(message) { throw new Error('稿梭 V1：' + message); }
  function integer(n, min, max, where) {
    if (!Number.isInteger(n) || n < min || n > max || Object.is(n, -0)) fail(where + '须为 ' + min + ' 到 ' + max + ' 的整数');
  }
  const forbidden = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\ud800-\udfff]/u;
  function string(s, limit, where) {
    if (typeof s !== 'string' || s.length > limit || forbidden.test(s)) fail(where + '超长或含不支持的字符');
  }
  function fields(obj, keys, where) {
    if (!obj || typeof obj !== 'object' || Array.isArray(obj) || Reflect.ownKeys(obj).length !== keys.length ||
        !keys.every(k => { const d = Object.getOwnPropertyDescriptor(obj, k); return d && own(d, 'value') && d.enumerable; })) fail(where + '字段不符合格式');
  }
  function list(arr, min, max, where) {
    if (!Array.isArray(arr) || arr.length < min || arr.length > max || Reflect.ownKeys(arr).length !== arr.length + 1) fail(where + '数量或数组格式错误');
    for (let i = 0; i < arr.length; i++) {
      const d = Object.getOwnPropertyDescriptor(arr, i);
      if (!d || !own(d, 'value') || !d.enumerable) fail(where + '不能包含空位或访问器');
    }
  }

  // Decode only strict, canonical RFC 4648. No image decoder, DOM, fetch or URL parser is involved.
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const alphabetIndex = new Int16Array(128).fill(-1);
  for (let i = 0; i < alphabet.length; i++) alphabetIndex[alphabet.charCodeAt(i)] = i;
  function base64(src, offset) {
    const count = src.length - offset;
    if (!count || count % 4 || count > Math.ceil(MAX.image / 3) * 4) fail('图片 base64 长度不正确或超过 4 MiB');
    const pad = src.endsWith('==') ? 2 : src.endsWith('=') ? 1 : 0;
    const n = count / 4 * 3 - pad;
    if (n > MAX.image) fail('每张图片限 4 MiB');
    const bytes = new Uint8Array(n);
    let acc = 0, bits = 0, out = 0;
    for (let i = offset; i < src.length - pad; i++) {
      const code = src.charCodeAt(i), digit = code < 128 ? alphabetIndex[code] : -1;
      if (digit < 0) fail('图片须为无空白的标准 base64');
      acc = (acc << 6) | digit; bits += 6;
      if (bits >= 8) { bits -= 8; bytes[out++] = (acc >> bits) & 255; acc &= (1 << bits) - 1; }
    }
    if (acc || out !== n) fail('图片 base64 填充无效');
    return bytes;
  }
  const four = (b, i) => String.fromCharCode(b[i], b[i+1], b[i+2], b[i+3]);
  const be16 = (b, i) => (b[i] << 8) + b[i+1];
  const be32 = (b, i) => b[i]*0x1000000 + (b[i+1]<<16) + (b[i+2]<<8) + b[i+3];
  const le24 = (b, i) => b[i] + (b[i+1]<<8) + (b[i+2]<<16);
  const le32 = (b, i) => le24(b, i) + b[i+3]*0x1000000;
  function dimensions(w, h) {
    if (!(w > 0 && h > 0 && w <= 8192 && h <= 8192 && w*h <= 24000000)) fail('图片超过尺寸限制或没有有效尺寸');
  }
  function badRaster() { fail('图片数据残缺、格式不受支持或与声明类型不符'); }
  function checkPng(b) {
    if (b.length < 45 || be32(b,0) !== 0x89504e47 || be32(b,4) !== 0x0d0a1a0a) badRaster();
    let data = false;
    for (let i=8; i+12 <= b.length;) {
      const len = be32(b,i), name = four(b,i+4), end = i+12+len;
      if (end > b.length || (i === 8 && name !== 'IHDR')) badRaster();
      if (name === 'IHDR') {
        if (i !== 8 || len !== 13) badRaster();
        dimensions(be32(b,i+8), be32(b,i+12));
      } else if (name === 'acTL' || name === 'fcTL' || name === 'fdAT') fail('请使用单帧 PNG');
      else if (name === 'IDAT' && len > 0) data = true;
      else if (name === 'IEND') { if (!data || len || end !== b.length) badRaster(); return; }
      i = end;
    }
    badRaster();
  }
  function checkJpeg(b) {
    if (be16(b,0) !== 0xffd8) badRaster();
    let frame = false, scan = false, i = 2;
    while (i < b.length) {
      if (b[i++] !== 255) badRaster();
      while (i < b.length && b[i] === 255) i++;
      const m = b[i++];
      if (m === 0xd9) { if (!frame || !scan || i !== b.length) badRaster(); return; }
      if (m === 0xd8 || m === 0 || m === 1 || (m >= 0xd0 && m <= 0xd7) || i + 2 > b.length) badRaster();
      const len = be16(b,i), end = i + len;
      if (len < 2 || end > b.length) badRaster();
      if (m >= 0xc0 && m <= 0xc2) {
        if (frame || len < 11 || len !== 8 + 3 * b[i+7]) badRaster();
        dimensions(be16(b,i+5),be16(b,i+3)); frame = true;
      }
      if (m !== 0xda) { i = end; continue; }
      if (!frame || len < 8 || len !== 6 + 2*b[i+2]) badRaster();
      i = end; scan = true;
      // Skip compressed bytes, stuffed FF00 and restart markers; progressive files have multiple scans.
      for (;;) {
        i = b.indexOf(255,i); if (i < 0) badRaster();
        let j = i+1; while (b[j] === 255) j++;
        const marker = b[j]; if (marker === 0 || (marker >= 0xd0 && marker <= 0xd7)) i = j+1; else break;
      }
    }
    badRaster();
  }
  function checkWebp(b) {
    if (b.length < 20 || four(b,0) !== 'RIFF' || le32(b,4) !== b.length-8 || four(b,8) !== 'WEBP') badRaster();
    let frame = false, cw = null, ch = null, i = 12;
    while (i+8 <= b.length) {
      const name = four(b,i), len = le32(b,i+4), p = i+8, end = p + len + (len%2);
      if (end > b.length) badRaster();
      if (name === 'ANIM' || name === 'ANMF') fail('请使用单帧 WebP');
      if (name === 'VP8X') {
        if (i !== 12 || len !== 10 || (b[p]&2)) badRaster();
        cw = le24(b,p+4)+1; ch = le24(b,p+7)+1; dimensions(cw,ch);
      } else if (name === 'VP8 ' || name === 'VP8L') {
        if (frame) badRaster();
        let w, h;
        if (name === 'VP8 ') {
          if (len <= 10 || (b[p]&1) || b[p+3] !== 0x9d || b[p+4] !== 1 || b[p+5] !== 0x2a) badRaster();
          w = (b[p+6]+(b[p+7]<<8))&0x3fff; h = (b[p+8]+(b[p+9]<<8))&0x3fff;
        } else {
          if (len <= 5 || b[p] !== 0x2f || (b[p+4] & 0xe0)) badRaster();
          const v = le32(b,p+1); w = (v & 0x3fff)+1; h = ((v>>>14)&0x3fff)+1;
        }
        dimensions(w,h); if (cw !== null && (cw !== w || ch !== h)) badRaster(); frame = true;
      }
      i = end;
    }
    if (!frame || i !== b.length) badRaster();
  }

  // Cache immutable, previously checked sources. Bound both entries and retained image bytes.
  const recentImages = new Map();
  let cachedBytes = 0;
  function imageSize(src) {
    if (typeof src !== 'string') badRaster();
    if (recentImages.has(src)) return recentImages.get(src);
    const m = /^data:image\/(png|jpeg|webp);base64,/.exec(src);
    if (!m) fail('图片必须是内嵌的 PNG、JPEG 或 WebP，不能是 URL');
    const b = base64(src,m[0].length);
    if (m[1] === 'png') checkPng(b); else if (m[1] === 'jpeg') checkJpeg(b); else checkWebp(b);
    while (recentImages.size >= 128 || cachedBytes + b.length > MAX.images) {
      const first = recentImages.keys().next().value; cachedBytes -= recentImages.get(first); recentImages.delete(first);
    }
    cachedBytes += b.length;
    recentImages.set(src,b.length); return b.length;
  }

  function validateDeck(deck) {
    fields(deck, ['version','title','slides'], '稿件');
    if (deck.version !== 1) fail('仅支持版本 1');
    string(deck.title,512,'稿名'); if (!deck.title.trim()) fail('请填写稿名');
    list(deck.slides,1,MAX.slides,'页面');
    const ids = new Set();
    let texts = deck.title.length, images = 0, cards = 0;
    function id(value) {
      if (typeof value !== 'string' || !/^[a-z][a-z0-9-]{0,63}$/.test(value)) fail('页面或卡片的稳定标识不合法');
      if (ids.has(value)) fail('页面或卡片的稳定标识重复：' + value); ids.add(value);
    }
    for (const s of deck.slides) {
      fields(s,['id','cards'],'页面'); id(s.id); list(s.cards,0,MAX.cardsPerSlide,'单页卡片');
      cards += s.cards.length; if (cards > MAX.cards) fail('整稿最多 4096 张卡片');
      for (const c of s.cards) {
        const kind = c && Object.getOwnPropertyDescriptor(c,'kind');
        const img = kind && kind.value === 'image';
        fields(c, ['id','kind','x','y','w','h'].concat(img ? ['src','alt','fx','fy'] : ['text']), '卡片');
        id(c.id);
        integer(c.x,0,1279,'横坐标'); integer(c.y,0,719,'纵坐标');
        integer(c.w,1,1280-c.x,'图框宽度'); integer(c.h,1,720-c.y,'图框高度');
        if (img) {
          string(c.alt,2048,'图片说明'); texts += c.alt.length;
          integer(c.fx,0,100,'水平焦点'); integer(c.fy,0,100,'垂直焦点');
          images += imageSize(c.src); if (images > MAX.images) fail('整稿图片合计不能超过 16 MiB');
        } else {
          if (c.kind !== 'text' && c.kind !== 'title') fail('不支持的卡片类型');
          string(c.text,32768,'卡片文字'); texts += c.text.length;
        }
        if (texts > MAX.strings) fail('整稿文字合计超出范围');
      }
    }
  }

  // Deliberately *not* an HTML tree builder. Read only the grammar below, from a string.
  // A browser never sees the original input, not even in an inert DOM or template.
  const ws = c => c === ' ' || c === '\t' || c === '\n';
  const named = Object.freeze({ amp:'&', lt:'<', gt:'>', quot:'"', apos:"'", nbsp:'\u00a0' });
  function decode(raw, limit) {
    if (raw.indexOf('&') < 0) { string(raw,limit,'文字或属性'); return raw; }
    const ref = /&(amp|lt|gt|quot|apos|nbsp|#[0-9]+|#[xX][0-9a-fA-F]+);/y;
    let at = 0, amp, total = 0; const chunks = [], fragments = [];
    while ((amp = raw.indexOf('&',at)) >= 0) {
      ref.lastIndex = amp; const m = ref.exec(raw);
      if (!m) fail('不支持的字符引用；字面 & 请用 &amp;');
      let val = named[m[1]];
      if (val === undefined) {
        const hex = m[1][1] === 'x' || m[1][1] === 'X';
        const n = Number.parseInt(m[1].slice(hex ? 2 : 1),hex ? 16 : 10);
        if (!(n <= 0x10ffff) || (n >= 0xd800 && n <= 0xdfff)) fail('数字字符引用不是 Unicode 标量');
        val = String.fromCodePoint(n);
      }
      total += amp-at + val.length; if (total > limit) fail('文字或属性超长');
      fragments.push(raw.slice(at,amp),val); at = ref.lastIndex;
      if (fragments.length === 2048) { chunks.push(fragments.join('')); fragments.length = 0; }
    }
    if (total + raw.length-at > limit) fail('文字或属性超长');
    chunks.push(fragments.join(''),raw.slice(at)); const value = chunks.join(''); string(value,limit,'文字或属性'); return value;
  }
  const ALLOWED = Object.freeze({
    html:['lang'], head:[], meta:['charset','name','content'], title:[], style:[], body:[], main:['data-gaosuo'],
    section:['data-slide'], article:['data-card','data-kind','style'], h2:[], p:[], img:['alt','src','style']
  });
  class Reader {
    constructor(html) {
      if (typeof html !== 'string' || html.length > MAX.html) fail('输入须为不超过 32 Mi 个 UTF-16 码元的 HTML');
      this.source = html.includes('\r') ? html.replace(/\r\n?/g,'\n') : html;
      this.i = this.source.charCodeAt(0) === 0xfeff ? 1 : 0;
      this.word = /[A-Za-z][A-Za-z0-9-]*/y;
    }
    error(s) { fail('第 ' + (this.i+1) + ' 个字符附近：' + s); }
    space() { const start = this.i; while (ws(this.source[this.i])) this.i++; return this.i !== start; }
    match(literal) {
      if (this.source.startsWith(literal,this.i)) { this.i += literal.length; return true; }
      return false;
    }
    require(literal) { if (!this.match(literal)) this.error('应为 ' + literal); }
    name() {
      this.word.lastIndex = this.i; const m = this.word.exec(this.source);
      if (!m || m[0].length > 20) this.error('元素或属性名不受支持');
      this.i = this.word.lastIndex; return m[0].toLowerCase();
    }
    open(want) {
      this.space(); this.require('<'); const tag = this.name();
      if (tag !== want) this.error('需要 <' + want + '>');
      const attrs = Object.create(null);
      for (;;) {
        const separated = this.space(); if (this.match('>')) break;
        if ((tag === 'img' || tag === 'meta') && this.match('/>')) break;
        if (!separated) this.error('属性前缺少空白或标签不完整');
        const key = this.name();
        if (!ALLOWED[tag].includes(key) || own(attrs,key)) this.error('不支持的属性或属性重复');
        this.space(); this.require('='); this.space(); const q = this.source[this.i++];
        if (q !== '"' && q !== "'") this.error('属性值必须使用引号');
        const end = this.source.indexOf(q,this.i); if (end < 0) this.error('属性引号未结束');
        const raw = this.source.slice(this.i,end); if (raw.indexOf('<') >= 0) this.error('属性中的 < 须转义');
        const limit = key === 'src' ? 32+Math.ceil(MAX.image/3)*4 : key === 'alt' ? 2048 : key === 'style' ? MAX.html : 128;
        attrs[key] = decode(raw,limit); this.i = end+1;
      }
      return attrs;
    }
    end(tag, skipSpace=true) {
      if (skipSpace) this.space(); this.require('</'); if (this.name() !== tag) this.error('需要 </' + tag + '>');
      this.space(); this.require('>');
    }
    peek() {
      this.space(); if (this.source.startsWith('</',this.i)) return '/';
      if (this.source[this.i] !== '<') this.error('元素之间不应有其他内容');
      this.word.lastIndex = this.i+1; const m = this.word.exec(this.source);
      if (!m || m[0].length > 20) this.error('未知元素或标记');
      return m[0].toLowerCase();
    }
    text(tag, limit, stylesheet=false) {
      this.open(tag); const end = this.source.indexOf('<',this.i); if (end < 0) this.error('文字元素未结束');
      const raw = this.source.slice(this.i,end); this.i = end; this.end(tag,false);
      return stylesheet ? raw : decode(raw,limit);
    }
    doctype() {
      this.space(); const re = /<!doctype[ \t\n]+html[ \t\n]*>/iy; re.lastIndex = this.i;
      if (!re.test(this.source)) this.error('须以 <!doctype html> 开始'); this.i = re.lastIndex;
    }
  }
  function geometry(style) {
    if (typeof style !== 'string') fail('缺少卡片图框参数');
    const rule = /[ \t\n]*--([xywh])[ \t\n]*:[ \t\n]*(0|[1-9][0-9]{0,3})[ \t\n]*/y;
    const result = Object.create(null); let at = 0;
    for (let n=0; n<4; n++) {
      rule.lastIndex = at; const m = rule.exec(style);
      if (!m || own(result,m[1])) fail('图框样式须恰有四项不重复的整数：--x、--y、--w、--h');
      result[m[1]] = Number(m[2]); at = rule.lastIndex;
      if (n !== 3 && style[at++] !== ';') fail('图框样式缺少分号');
    }
    if (style[at] === ';') at++; while (ws(style[at])) at++;
    if (at !== style.length) fail('有多余的图框样式');
    return result;
  }
  function focus(style) {
    const m = typeof style === 'string' && /^[ \t\n]*object-position[ \t\n]*:[ \t\n]*(0|[1-9][0-9]{0,2})%[ \t\n]+(0|[1-9][0-9]{0,2})%/.exec(style);
    if (!m) fail('图片样式须为 object-position:F% G%');
    let at = m[0].length; while (ws(style[at])) at++;
    if (style[at] === ';') at++; while (ws(style[at])) at++;
    if (at !== style.length) fail('有多余的图片样式');
    return {fx:Number(m[1]),fy:Number(m[2])};
  }
  function parseDeck(html) {
    const r = new Reader(html); r.doctype(); const lang = r.open('html').lang;
    if (lang !== undefined && lang !== 'zh-CN') fail('html 的 lang 仅支持 zh-CN');
    r.open('head'); let title, charset=false, viewport=false, style=false;
    for (let tag=r.peek(); tag !== '/'; tag=r.peek()) {
      if (tag === 'title' && title === undefined) title = r.text('title',512);
      else if (tag === 'style' && !style) {
        const raw = r.text('style',0,true);
        const a = raw[0] === '\n' ? 1 : 0, z = raw.endsWith('\n') ? raw.length-1 : raw.length;
        if (raw.slice(a,z) !== DECK_CSS) fail('只接受固定阅读样式；可以完全省略 style 元素'); style = true;
      } else if (tag === 'meta') {
        const a = r.open('meta'), keys = Object.keys(a).length;
        if (keys === 1 && typeof a.charset === 'string' && a.charset.toLowerCase() === 'utf-8' && !charset) charset = true;
        else if (keys === 2 && a.name === 'viewport' && a.content === VIEWPORT && !viewport) viewport = true;
        else r.error('meta 声明不支持或重复');
      } else r.error('head 内容不支持或重复');
    }
    if (!charset || title === undefined) fail('须声明 UTF-8 并填写 title'); r.end('head');
    r.open('body'); if (r.open('main')['data-gaosuo'] !== '1') fail('需要 data-gaosuo="1"');
    const deck = {version:1,title,slides:[]}; let count=0;
    while (r.peek() !== '/') {
      if (deck.slides.length >= MAX.slides) fail('页面超过上限');
      const s = {id:r.open('section')['data-slide'],cards:[]}; deck.slides.push(s);
      while (r.peek() !== '/') {
        if (s.cards.length >= MAX.cardsPerSlide || ++count > MAX.cards) fail('卡片超过上限');
        const a = r.open('article'), kind = a['data-kind'];
        const c = {id:a['data-card'],kind,...geometry(a.style)};
        if (kind === 'title' || kind === 'text') c.text = r.text(kind === 'title' ? 'h2' : 'p',32768);
        else if (kind === 'image') {
          const im = r.open('img'); c.src = im.src; c.alt = im.alt; Object.assign(c,focus(im.style));
        } else fail('不支持的卡片类型');
        r.end('article'); s.cards.push(c);
      }
      r.end('section');
    }
    r.end('main'); r.end('body'); r.end('html'); r.space();
    if (r.i !== r.source.length) r.error('文档已经结束');
    validateDeck(deck); return deck;
  }

  const escaped = Object.freeze({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&apos;', '\r':'&#13;' });
  const escape = value => value.replace(/[&<>"'\r]/g,ch => escaped[ch]);
  function serializeDeck(deck) {
    validateDeck(deck);
    const rows = ['<!doctype html>', '<html lang="zh-CN">','<head>','<meta charset="utf-8">',
      '<meta name="viewport" content="'+VIEWPORT+'">','<title>'+escape(deck.title)+'</title>',
      '<style>',DECK_CSS,'</style>','</head>','<body>','<main data-gaosuo="1">'];
    for (const s of deck.slides) {
      rows.push('<section data-slide="'+s.id+'">');
      for (const c of s.cards) {
        const box = '--x:'+c.x+';--y:'+c.y+';--w:'+c.w+';--h:'+c.h;
        const tag = c.kind === 'title' ? 'h2' : 'p';
        const content = c.kind === 'image' ? '<img src="'+c.src+'" alt="'+escape(c.alt)+'" style="object-position:'+c.fx+'% '+c.fy+'%">'
          : '<'+tag+'>'+escape(c.text)+'</'+tag+'>';
        rows.push('<article data-card="'+c.id+'" data-kind="'+c.kind+'" style="'+box+'">'+content+'</article>');
      }
      rows.push('</section>');
    }
    rows.push('</main>','</body>','</html>',''); return rows.join('\n');
  }
  return {parseDeck,serializeDeck,validateDeck,DECK_CSS};
});
