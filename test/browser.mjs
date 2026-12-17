// Parte comune dei test: serve la cartella del gioco e apre Chrome senza finestra.
// Il modulo src/game.js viene servito con una riga in piu' in fondo (window.__ev), cosi' i test leggono lo stato del gioco
// senza che nel gioco ci sia niente per i test.
import http from 'node:http'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { spawn } from 'node:child_process'; import { fileURLToPath } from 'node:url';
export const ROOT = path.resolve(process.env.ROOT || path.join(path.dirname(fileURLToPath(import.meta.url)), '..'));
export const sleep = ms => new Promise(r => setTimeout(r, ms));
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
export async function serve() {
  const srv = http.createServer((q, r) => {
    const u = decodeURIComponent(q.url.split('?')[0]), f = path.join(ROOT, u === '/' ? 'index.html' : u);
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    if (u === '/src/game.js') return r.end(fs.readFileSync(f, 'utf8') + '\nwindow.__ev=s=>eval(s);\n');
    fs.createReadStream(f).pipe(r);
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); return srv;
}
// GPU=gl (predefinito): scheda video vera con WebGL2 · GPU=webgpu: WebGPU su Vulkan · GPU=soft: disegno in software (senza scheda video)
const CHROME = process.env.CHROME || ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(f => fs.existsSync(f)) || 'google-chrome';
const GPU = { gl: [...(process.platform === 'linux' ? ['--use-angle=gl-egl'] : []), '--ignore-gpu-blocklist', '--enable-gpu'],
  webgpu: ['--enable-unsafe-webgpu', '--enable-features=Vulkan', '--ignore-gpu-blocklist', '--enable-gpu'],
  soft: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] };
export async function chrome() {
  const mode = process.env.GPU || 'gl', port = 9300 + Math.floor(Math.random() * 600), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bdm-test-'));
  const ch = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${dir}`, '--no-first-run', '--no-default-browser-check', '--hide-scrollbars', '--mute-audio',
    '--autoplay-policy=no-user-gesture-required', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', ...(process.env.FPS ? ['--disable-gpu-vsync', '--disable-frame-rate-limit'] : []), ...GPU[mode], 'about:blank'], { stdio: 'ignore' });
  for (let k = 0; ; k++) { try { await (await fetch(`http://127.0.0.1:${port}/json/version`)).json(); break; } catch (e) { if (k > 100) throw new Error('Chrome non parte'); await sleep(100); } }
  const close = async () => { ch.kill('SIGKILL'); await sleep(200); fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 }); };
  return { port, close };
}
export async function page(port, url, { w = 1280, h = 800, dpr = 1, touch = false } = {}) {
  const t = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
  const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
  let id = 0; const pend = new Map(), errors = [], warns = [];
  ws.onmessage = m => { const d = JSON.parse(m.data);
    if (d.id) { pend.get(d.id)?.(d); pend.delete(d.id); return; }
    if (d.method === 'Runtime.exceptionThrown') errors.push((d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text).slice(0, 700));
    if (d.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(d.params.type)) (d.params.type === 'error' ? errors : warns).push('[console] ' + d.params.args.map(a => a.value ?? a.description ?? '').join(' ').slice(0, 500));
    if (d.method === 'Log.entryAdded' && d.params.entry.level === 'error') errors.push(`[log] ${d.params.entry.text} ${d.params.entry.url || ''}`.slice(0, 400)); };
  const send = (method, params = {}) => new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async e => { const r = await send('Runtime.evaluate', { expression: `window.__ev(${JSON.stringify(e)})`, returnByValue: true, awaitPromise: true }), x = r.result?.exceptionDetails;
    if (x) throw new Error(x.exception?.description || x.text); return r.result?.result?.value; };
  const shot = async f => { const r = await send('Page.captureScreenshot', { format: 'png' }); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, Buffer.from(r.result.data, 'base64')); };
  for (const m of ['Runtime.enable', 'Page.enable', 'Log.enable']) await send(m);
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, screenWidth: w, screenHeight: h, deviceScaleFactor: dpr, mobile: touch });
  if (touch) await send('Emulation.setTouchEmulationEnabled', { enabled: true });
  await send('Page.navigate', { url });
  for (let k = 0; ; k++) { const r = await send('Runtime.evaluate', { expression: 'typeof window.__ev' }); if (r.result?.result?.value === 'function') break;
    if (k > 400) throw new Error('il gioco non si e\' caricato: ' + JSON.stringify(errors.slice(0, 4))); await sleep(100); }
  return { send, ev, shot, errors, warns };
}
