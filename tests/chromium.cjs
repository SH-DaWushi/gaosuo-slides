'use strict';
// File-based end-to-end testing, with Node built-ins only. Debugging listens only
// on the loopback interface and uses an empty, temporary browser profile.
const { spawn } = require('node:child_process');
const fs = require('node:fs/promises');
const { existsSync } = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { once } = require('node:events');
const { setTimeout: delay } = require('node:timers/promises');

async function until(label, check, ms = 10000) {
  const start = Date.now();
  do {
    const result = await check(); if (result) return result;
    await delay(40);
  } while (Date.now() - start < ms);
  throw Error(`Timed out waiting for ${label}`);
}
function executable() {
  if (process.env.CHROME_PATH) {
    if (!existsSync(process.env.CHROME_PATH)) throw Error("CHROME_PATH does not point to an installed browser");
    return process.env.CHROME_PATH;
  }
  const candidates = [
    ...[process.env.ProgramFiles, process.env['ProgramFiles(x86)'], process.env.LOCALAPPDATA]
      .filter(Boolean).flatMap(root => ['Google/Chrome/Application/chrome.exe', 'Microsoft/Edge/Application/msedge.exe'].map(p => path.join(root, p))),
    '/usr/bin/google-chrome', '/opt/google/chrome/chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ].filter(Boolean);
  const result = candidates.find(p => existsSync(p));
  if (!result) throw Error('Real Chrome/Chromium not found; set CHROME_PATH to its executable.');
  return result;
}
async function launch() {
  const program = executable();
  const profile = await fs.mkdtemp(path.join(os.tmpdir(), 'gs-browser-'));
  const child = spawn(program, ['--headless=new', '--disable-extensions', '--disable-default-apps',
    '--disable-background-networking', '--disable-component-update', '--disable-sync', '--disable-breakpad',
    '--metrics-recording-only', '--no-first-run', '--no-default-browser-check', '--window-size=1520,1050',
    '--remote-debugging-address=127.0.0.1', '--remote-debugging-port=0', '--user-data-dir=' + profile, 'about:blank'],
    { stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true });
  let diagnostic = '', launchError;
  child.stderr.on('data', b => { diagnostic = (diagnostic + b).slice(-1200); });
  child.on('error', e => { launchError = e; });
  const exited = once(child, 'exit').catch(() => []);
  let ws, seq = 0; const pending = new Map(), listeners = new Set();
  const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
    const id = ++seq;
    const timer = setTimeout(() => { pending.delete(id); reject(Error(`No reply: ${method}`)); }, 8000);
    pending.set(id, { resolve, reject, timer, method });
    ws.send(JSON.stringify({ id, method, params, sessionId }));
  });
  async function close() {
    if (ws?.readyState === 1) {
      await send('Browser.close').catch(() => {}); ws.close();
    }
    if (child.exitCode === null && child.signalCode === null && !launchError) {
      await Promise.race([exited, delay(1800, undefined, { ref: false })]);
      if (child.exitCode === null && child.signalCode === null) { child.kill(); await exited; }
    }
    await fs.rm(profile, { recursive: true, force: true, maxRetries: 6, retryDelay: 150 });
  }
  try {
    const endpoint = await until('temporary Chrome debugging endpoint', async () => {
      if (launchError) throw launchError;
      if (child.exitCode !== null || child.signalCode !== null) throw Error(`Chrome exited: ${diagnostic}`);
      const data = await fs.readFile(path.join(profile, 'DevToolsActivePort'), 'utf8').catch(() => '');
      const [port, name] = data.trim().split(/\r?\n/);
      return /^\d+$/.test(port) && name?.startsWith('/devtools/browser/') && `ws://127.0.0.1:${port}${name}`;
    }, 20000);
    ws = new WebSocket(endpoint); await once(ws, 'open');
    ws.addEventListener('message', event => {
      const m = JSON.parse(event.data);
      const p = pending.get(m.id);
      if (p) { clearTimeout(p.timer); pending.delete(m.id);
        if (m.error) p.reject(Error(`${p.method}: ${m.error.message}`)); else p.resolve(m.result);
      } else if (m.method) for (const fn of listeners) fn(m);
    });
    ws.addEventListener('close', () => {
      for (const p of pending.values()) { clearTimeout(p.timer); p.reject(Error('Chrome disconnected: ' + p.method)); }
      pending.clear();
    });
    async function newTab() {
      const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
      const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
      const call = (method, params) => send(method, params, sessionId);
      const requests = [], errors = [], dialogs = [];
      listeners.add(m => {
        if (m.sessionId !== sessionId) return;
        if (m.method === 'Network.requestWillBeSent') {
          const url = m.params.request.url;
          if (!url.startsWith('data:')) requests.push(url);
        }
        if (m.method === 'Network.webSocketCreated') requests.push(m.params.url);
        if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
        if (m.method === 'Page.javascriptDialogOpening') { dialogs.push(m.params.type);
          call('Page.handleJavaScriptDialog', { accept: true }).catch(e => errors.push(String(e))); }
      });
      await Promise.all(['Page.enable', 'Runtime.enable', 'Network.enable', 'DOM.enable'].map(x => call(x)));
      await call('Network.setBlockedURLs', { urls: ['http://*', 'https://*', 'ws://*', 'wss://*', 'ftp://*'] });
      await call('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
      async function evaluate(fn, ...args) {
        const expression = `(${fn.toString()})(...${JSON.stringify(args)})`;
        const r = await call('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
        if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
        return r.result.value;
      }
      async function open(file) {
        const url = pathToFileURL(file).href;
        const r = await call('Page.navigate', { url }); if (r.errorText) throw Error('Navigation: ' + r.errorText);
        await until('file page ready', () => evaluate(expected => location.href === expected && document.readyState === 'complete', url));
      }
      async function point(sel) {
        return evaluate(s => { const e = document.querySelector(s); if (!e) throw Error(`Missing ${s}`);
          e.scrollIntoView({ block: 'nearest', inline: 'nearest' }); const r = e.getBoundingClientRect();
          if (r.width <= 0 || r.height <= 0) throw Error(`Hidden ${s}`);
          return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, sel);
      }
      const mouse = (type, pos, more = {}) => call('Input.dispatchMouseEvent', { type, ...pos, ...more });
      async function click(sel, count = 1) {
        const p = await point(sel);
        await mouse('mouseMoved', p);
        for (let i = 1; i <= count; i++) {
          await mouse('mousePressed', p, { button: 'left', buttons: 1, clickCount: i });
          await mouse('mouseReleased', p, { button: 'left', buttons: 0, clickCount: i });
        }
      }
      async function fileInput(sel, filename) {
        const { root } = await call('DOM.getDocument');
        const { nodeId } = await call('DOM.querySelector', { nodeId: root.nodeId, selector: sel });
        if (!nodeId) throw Error(`Missing file input: ${sel}`);
        await call('DOM.setFileInputFiles', { nodeId, files: [filename] });
      }
      return { call, evaluate, open, point, mouse, click, fileInput, requests, errors, dialogs };
    }
    return { newTab, send, close };
  } catch (e) { await close(); throw e; }
}
module.exports = { launch, until };
