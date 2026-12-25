// Headless Chrome over CDP with Node's own WebSocket. No dependencies.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';

const CHROME = process.env.CHROME || [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  join(process.env.LOCALAPPDATA || homedir(), 'Google/Chrome/Application/chrome.exe'),
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
].find(existsSync);

export const ffmpeg = () => process.env.FFMPEG || 'ffmpeg';

// Another process deletes it, so nobody waits: Windows needs 6 to 20 s to let go of Chrome's files
const forget = (profile) => spawn(process.execPath, ['-e',
  `try { require('fs').rmSync(process.argv[1], { recursive: true, force: true, maxRetries: 120, retryDelay: 50 }) } catch {}`, profile],
{ detached: true, stdio: 'ignore', windowsHide: true }).unref();

// If the script dies halfway, its Chrome goes with it
const opened = new Set();
process.on('exit', () => opened.forEach((end) => end()));

export async function open({ width = 1920, height = 1080, scale = 1 } = {}) {
  if (!CHROME) throw new Error('Chrome was not found: set the CHROME variable to its path');
  const profile = mkdtempSync(join(tmpdir(), 'telstar-chrome-'));
  const proc = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--hide-scrollbars',
    '--no-first-run', '--allow-file-access-from-files', '--force-color-profile=srgb',
    ...(process.getuid?.() === 0 ? ['--no-sandbox'] : []), ...(process.env.CHROME_ARGS?.split(' ') ?? []), 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const end = () => { opened.delete(end); proc.kill('SIGKILL'); forget(profile); };
  opened.add(end);
  const url = await new Promise((ok, no) => {
    let text = '';
    const clock = setTimeout(() => no(new Error('Chrome did not start')), 60000);
    proc.stderr.on('data', (d) => {
      const m = (text += d).match(/ws:\/\/\S+/);
      if (m) { clearTimeout(clock); ok(m[0]); }
    });
    proc.on('error', no);
  });
  const ws = new WebSocket(url);
  await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = () => no(new Error('Could not connect to Chrome')); });
  let id = 0, session, loaded;
  const waiting = new Map(), errors = [], requests = new Set();
  ws.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    if (m.id) {
      const { ok, no } = waiting.get(m.id);
      waiting.delete(m.id);
      return m.error ? no(new Error(m.error.message)) : ok(m.result);
    }
    if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') errors.push(`${m.params.entry.text} ${m.params.entry.url || ''}`);
    if (m.method === 'Network.requestWillBeSent') requests.add(m.params.request.url);
    if (m.method === 'Page.loadEventFired') loaded?.();
  };
  const cdp = (method, params = {}) => new Promise((ok, no) => {
    waiting.set(++id, { ok, no });
    ws.send(JSON.stringify({ id, method, params, sessionId: session }));
  });
  const { targetId } = await cdp('Target.createTarget', { url: 'about:blank' });
  session = (await cdp('Target.attachToTarget', { targetId, flatten: true })).sessionId;
  await Promise.all(['Page.enable', 'Runtime.enable', 'Log.enable', 'Network.enable'].map((m) => cdp(m)));
  await cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale, mobile: false });

  return {
    cdp, errors, requests,
    async go(to) {
      const load = new Promise((ok) => { loaded = ok; });
      const r = await cdp('Page.navigate', { url: to });
      if (r.errorText) throw new Error(`${r.errorText}: ${to}`);
      await load;
    },
    async evaluate(expression) {
      const r = await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
      return r.result.value;
    },
    async shot(format = 'png', quality) {
      return Buffer.from((await cdp('Page.captureScreenshot', { format, quality })).data, 'base64');
    },
    async close() {
      const closed = new Promise((ok) => ws.addEventListener('close', ok, { once: true }));
      ws.close(); // before killing it: a dead Chrome holds the socket, and Node, for half a minute
      await Promise.race([closed, new Promise((ok) => setTimeout(ok, 1000))]);
      end();
      proc.stderr?.destroy();
      proc.unref();
    },
  };
}
