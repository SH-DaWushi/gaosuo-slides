'use strict';
const fs = require('node:fs/promises'), path = require('node:path');
const { parseDeck } = require('../core.js');
const { until } = require('./chromium.cjs');

// Only drive the installed editor via its UI. No internal functions, store mutation or
// network server; the artifacts under test are actual browser downloads.
async function download(page, browser, dir) {
  await fs.mkdir(dir); await browser.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: dir });
  await page.click('#save-as');
  return until('completed HTML download', async () => {
    const files = await fs.readdir(dir);
    const name = files.find(x => x.toLowerCase().endsWith('.html'));
    if (!name || files.some(x => x.endsWith('.crdownload'))) return false;
    const file = path.join(dir, name);
    const html = await fs.readFile(file, 'utf8');
    return html.trimEnd().endsWith('</html>') && { file, html, deck: parseDeck(html) };
  });
}
module.exports = { download };
