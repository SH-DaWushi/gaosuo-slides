'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs/promises'), path = require('node:path'), os = require('node:os');
const { parseDeck } = require('../core.js');
const { launch, until } = require('./chromium.cjs');
const { download } = require('./download.cjs');
const { checkReader } = require('./reader.cjs');

// Verify a caller-provided handoff without modifying it. Only parse strict GSHTML; do
// not navigate to an unverified file. The standalone view is the validated UI export.
async function verify(file) {
  const input = await fs.readFile(file), expected = parseDeck(input.toString("utf8"));
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'gs-reopen-')); let browser;
  try {
    const copy = path.join(tmp, 'handoff-input.html'); await fs.writeFile(copy, input);
    browser = await launch(); const page = await browser.newTab();
    await page.open(path.resolve(__dirname, '../index.html')); await page.fileInput('#open-file', copy);
    await until('validated handoff selected', () => page.evaluate(() => document.querySelector('#file-name')?.textContent.includes('handoff-input')));
    const output = await download(page, browser, path.join(tmp, 'export'));
    assert.deepEqual(output.deck, expected, 'the full re-exported model must equal the external input');
    assert.deepEqual(page.requests.filter(u => /^(?:https?|wss?|ftp):/i.test(u)), []); assert.deepEqual(page.errors, []);
    const folder = path.join(tmp, 'reader'); await fs.mkdir(folder);
    const solo = path.join(folder, 'one-file.html'); await fs.copyFile(output.file, solo);
    // Some headless profiles discard their browser-managed downloads on close.
    await browser.close(); browser = undefined;
    browser = await launch(); await checkReader(browser, solo, expected, 1440, 900, false);
    await checkReader(browser, solo, expected, 390, 844, true);
    assert.deepEqual(await fs.readFile(file), input, 'the supplied artifact is unchanged');
    process.stdout.write(`OK: editor reopened and re-exported ${expected.slides.length} slides; full model equal; desktop and mobile readers passed offline.\n`);
  } finally { try { await browser?.close(); } finally { await fs.rm(tmp, {recursive:true,force:true,maxRetries:5,retryDelay:100}); } }
}
if (process.argv.length !== 3) { console.error('Usage: node tests/reopen.cjs <GSHTML-file>'); process.exitCode = 2; }
else verify(path.resolve(process.argv[2])).catch(e => { console.error(e.message); process.exitCode = 1; });
