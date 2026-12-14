'use strict';
// Compare semantic GSHTML, not source formatting. The report hashes the original bytes.
const fs = require('node:fs');
const { createHash } = require('node:crypto');
const { parseDeck } = require('../core.js');

const report = { ok: false };
function load(file, key) {
  const bytes = fs.readFileSync(file);
  report[key] = { file, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') };
  return parseDeck(new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes));
}

// Arrays are positional, including slide and card order; use old stable IDs in diagnostics.
function changes(a, b, path, out) {
  if (a === b) return;
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    if (Array.isArray(a) && a.length !== b.length) out.push(path + '/length');
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
      changes(a[k], b[k], path + '/' + (Array.isArray(a) ? (a[k]?.id ?? b[k]?.id ?? k) : k), out);
    }
  } else out.push(path);
}

const categories = [
  [/车辆|车费|用车|车险|保险|油费|燃油|交通|租车/u, 6],
  [/图书|书籍|书箱|购书|藏书|设备|书费/u, 6],
  [/人员|人力|人工|排班|物流|用工|劳务/u, 9],
  [/活动|无障碍|物料/u, 2],
  [/备用|备付|预备|应急|机动/u, 2],
];
const normalize = s => s.normalize('NFKC').replace(/两/g, '二');
// Permit common Chinese or Arabic figures, standalone 元 and 万/万元. Consume the
// complete numeric token so 125万元, -25万元 and 6.5万元 cannot match accidentally.
const figures = /([+-]?(?:\d+(?:,\d{3})*(?:\.\d+)?|[零一二三四五六七八九十百千万亿]+?))\s*(万元?|元)(?![元万亿])/gu;
function amount(token, unit) {
  const digits = '零一二三四五六七八九';
  let n = Number(token.replaceAll(',', ''));
  if (!Number.isFinite(n)) {
    if (token.length === 1 && digits.includes(token)) n = digits.indexOf(token);
    else if (/^[一二三四五六七八九]?十[一二三四五六七八九]?$/u.test(token)) {
      const [a,b] = token.split('十'); n = (a ? digits.indexOf(a) : 1) * 10 + (b ? digits.indexOf(b) : 0);
    }
  }
  return unit === '元' ? n / 10000 : n;
}
function total(text, want) {
  const hits = [...normalize(text).matchAll(figures)];
  if (hits.length !== 1 || amount(hits[0][1], hits[0][2]) !== want) {
    throw Error(`c-budget-total: expected one total of ${want} 万元`);
  }
}
function items(text) {
  const src = normalize(text);
  const commonUnit = /(?:单位\s*[:：]?\s*万元|[（(]\s*万元\s*[)）])/u;
  const shared = commonUnit.test(src);
  const clean = src.replace(commonUnit, '');
  const token = shared ? /([+-]?\d+(?:\.\d+)?|[零一二三四五六七八九十]+)\s*(万元?|元)?/gu : figures;
  const seen = new Set(); let from = 0;
  for (const match of clean.matchAll(token)) {
    const label = clean.slice(from, match.index); from = match.index + match[0].length;
    const names = categories.filter(([pattern]) => pattern.test(label));
    const n = amount(match[1], match[2] || '万元');
    if (names.length !== 1 || seen.has(names[0]) || names[0][1] !== n) {
      throw Error(`c-budget-lines: unknown, repeated or incorrect category/amount at ${match.index}: ${match[0]}`);
    }
    seen.add(names[0]);
  }
  if (seen.size !== categories.length || /[\d零一二三四五六七八九十]/u.test(clean.slice(from))) {
    throw Error('c-budget-lines: expected five labeled allocations of 6, 6, 9, 2, 2 万元');
  }
}

try {
  const args = process.argv.slice(2);
  if (args.length !== 2) throw Error('Usage: node tools/verify-relay.cjs before.html after.html');
  const before = load(args[0], 'before'), after = load(args[1], 'after');
  const found = []; changes(before, after, '', found);
  report.changeCount = found.length; report.changedPaths = found.slice(0, 20);
  const prefix = '/slides/s-budget/cards/';
  if (found.length !== 2 || !['c-budget-total','c-budget-lines'].every(id => found.includes(prefix + id + '/text'))) {
    throw Error('Expected exactly the two designated text changes, and no other model differences');
  }
  const text = (d, id) => d.slides.find(s => s.id === 's-budget').cards.find(c => c.id === id).text;
  total(text(before, 'c-budget-total'), 30); total(text(after, 'c-budget-total'), 25);
  items(text(after, 'c-budget-lines'));
  report.totalWan = { before: 30, after: 25 }; report.itemsWan = categories.map(c => c[1]);
  report.ok = true;
} catch (e) { report.error = e.message; process.exitCode = 1; }
console.log(JSON.stringify(report, null, 2));
